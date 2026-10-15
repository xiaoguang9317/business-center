package calls

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-imap/v2"
	"github.com/emersion/go-imap/v2/imapclient"
	"github.com/emersion/go-message/charset"
	"github.com/emersion/go-message/mail"
)

// Read-only mailboxes over IMAP: QQ, 163/126, Yahoo, iCloud, Aliyun and
// Tencent business mail, company servers… The login is sealed in the
// connection's credentials; the INBOX is opened read-only (EXAMINE) and
// bodies are fetched with PEEK, so reading never marks mail as read.

// IMAPLogin is how to sign in to an IMAP server.
type IMAPLogin struct {
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Security string `json:"security"` // tls (port 993) | starttls (port 143)
	Username string `json:"username"`
	Password string `json:"password"` // often an app password / authorization code (授权码)
}

func (l *IMAPLogin) normalize() error {
	l.Host = strings.ToLower(strings.TrimSpace(l.Host))
	l.Username = strings.TrimSpace(l.Username)
	if l.Security == "" {
		l.Security = "tls"
	}
	if l.Port == 0 {
		l.Port = 993
		if l.Security == "starttls" {
			l.Port = 143
		}
	}
	switch {
	case l.Host == "" || len(l.Host) > 253 || strings.ContainsAny(l.Host, " /:@"):
		return errors.New("enter the IMAP server, e.g. imap.qq.com")
	case l.Security != "tls" && l.Security != "starttls":
		return errors.New("security must be SSL/TLS or STARTTLS")
	case l.Port < 1 || l.Port > 65535:
		return errors.New("port must be between 1 and 65535")
	case l.Username == "" || len(l.Username) > 200:
		return errors.New("enter the username (usually the email address)")
	case l.Password == "" || len(l.Password) > 500:
		return errors.New("enter the password or authorization code")
	}
	return nil
}

func (l IMAPLogin) server() string { return net.JoinHostPort(l.Host, strconv.Itoa(l.Port)) }

// imapLoginError means the server rejected the username or password.
type imapLoginError struct{ msg string }

func (e *imapLoginError) Error() string { return "login failed: " + e.msg }

// test hooks: talk to a server on 127.0.0.1 with a test certificate
var (
	allowLocalIMAP = false
	imapRootCAs    *x509.CertPool
)

// checkIMAPHost refuses loopback, link-local (cloud metadata) and other
// special addresses, so a mailbox form can't be used to probe the server's
// own network. Private ranges stay allowed for company mail servers.
func checkIMAPHost(ctx context.Context, host string) error {
	ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
	if err != nil || len(ips) == 0 {
		return fmt.Errorf("can't find the server %s — check the address", host)
	}
	for _, ip := range ips {
		a := ip.IP
		if allowLocalIMAP && a.IsLoopback() {
			continue
		}
		if a.IsLoopback() || a.IsLinkLocalUnicast() || a.IsLinkLocalMulticast() || a.IsUnspecified() || a.IsMulticast() {
			return fmt.Errorf("%s points to an address that isn't allowed", host)
		}
	}
	return nil
}

// dialIMAP signs in and opens the INBOX read-only. Closing ctx aborts it.
func dialIMAP(ctx context.Context, l IMAPLogin) (*imapclient.Client, *imap.SelectData, error) {
	if err := checkIMAPHost(ctx, l.Host); err != nil {
		return nil, nil, err
	}
	opts := &imapclient.Options{
		Dialer:      &net.Dialer{Timeout: 15 * time.Second},
		TLSConfig:   &tls.Config{ServerName: l.Host, MinVersion: tls.VersionTLS12, RootCAs: imapRootCAs},
		WordDecoder: &mime.WordDecoder{CharsetReader: charset.Reader}, // GBK, Big5… subjects
	}
	var (
		c   *imapclient.Client
		err error
	)
	if l.Security == "starttls" {
		c, err = imapclient.DialStartTLS(l.server(), opts)
	} else {
		c, err = imapclient.DialTLS(l.server(), opts)
	}
	if err != nil {
		return nil, nil, fmt.Errorf("can't connect to %s: %w", l.server(), err)
	}
	stop := context.AfterFunc(ctx, func() { c.Close() })
	fail := func(err error) (*imapclient.Client, *imap.SelectData, error) {
		stop()
		c.Close()
		return nil, nil, err
	}

	if err := c.Login(l.Username, l.Password).Wait(); err != nil {
		var ie *imap.Error
		if errors.As(err, &ie) {
			return fail(&imapLoginError{msg: strings.TrimSpace(ie.Text)})
		}
		return fail(err)
	}
	// NetEase (163/126) refuses SELECT until the client identifies itself
	if c.Caps().Has(imap.CapID) {
		c.ID(&imap.IDData{Name: "Tianxia Business Center", Version: "1.0", Vendor: "Tianxia"}).Wait()
	}
	sel, err := c.Select("INBOX", &imap.SelectOptions{ReadOnly: true}).Wait()
	if err != nil {
		return fail(fmt.Errorf("can't open the inbox: %w", err))
	}
	return c, sel, nil
}

func closeIMAP(c *imapclient.Client) {
	done := make(chan struct{})
	go func() { c.Logout().Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
	}
	c.Close()
}

// testIMAP checks a login before it is saved.
func testIMAP(ctx context.Context, l IMAPLogin) error {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	c, _, err := dialIMAP(ctx, l)
	if err != nil {
		return err
	}
	closeIMAP(c)
	return nil
}

type imapBox struct{ login IMAPLogin }

var summaryFetch = &imap.FetchOptions{
	UID: true, Envelope: true, Flags: true, InternalDate: true,
	BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
}

// List pages through the INBOX newest first; page is the number of
// messages already shown.
func (b imapBox) List(ctx context.Context, query, page string, limit int) ([]MailSummary, string, error) {
	offset := 0
	if page != "" {
		n, err := strconv.Atoi(page)
		if err != nil || n < 0 {
			return nil, "", errBadPage
		}
		offset = n
	}
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	c, sel, err := dialIMAP(ctx, b.login)
	if err != nil {
		return nil, "", err
	}
	defer closeIMAP(c)

	var (
		msgs []*imapclient.FetchMessageBuffer
		more bool
	)
	if query == "" {
		total := int(sel.NumMessages)
		hi := total - offset
		if hi <= 0 {
			return []MailSummary{}, "", nil
		}
		lo := max(1, hi-limit+1)
		var set imap.SeqSet
		set.AddRange(uint32(lo), uint32(hi))
		msgs, err = c.Fetch(set, summaryFetch).Collect()
		more = lo > 1
	} else {
		data, serr := c.UIDSearch(imapCriteria(query), nil).Wait()
		if serr != nil {
			return nil, "", serr
		}
		uids := data.AllUIDs()
		slices.SortFunc(uids, func(a, b imap.UID) int { return int(b) - int(a) })
		if offset >= len(uids) {
			return []MailSummary{}, "", nil
		}
		end := min(offset+limit, len(uids))
		more = end < len(uids)
		msgs, err = c.Fetch(imap.UIDSetNum(uids[offset:end]...), summaryFetch).Collect()
	}
	if err != nil {
		return nil, "", err
	}
	slices.SortFunc(msgs, func(a, b *imapclient.FetchMessageBuffer) int { return int(b.UID) - int(a.UID) })
	out := make([]MailSummary, len(msgs))
	for i, m := range msgs {
		out[i] = imapSummary(m)
	}
	next := ""
	if more {
		next = strconv.Itoa(offset + limit)
	}
	return out, next, nil
}

// biggest message we download to display
const maxIMAPMessage = 20 << 20

func (b imapBox) Get(ctx context.Context, id string) (MailMessage, error) {
	n, err := strconv.ParseUint(id, 10, 32)
	if err != nil || n == 0 {
		return MailMessage{}, errMailNotFound
	}
	uid := imap.UID(n)
	ctx, cancel := context.WithTimeout(ctx, 40*time.Second)
	defer cancel()
	c, _, err := dialIMAP(ctx, b.login)
	if err != nil {
		return MailMessage{}, err
	}
	defer closeIMAP(c)

	head, err := c.Fetch(imap.UIDSetNum(uid), &imap.FetchOptions{
		UID: true, Envelope: true, Flags: true, InternalDate: true, RFC822Size: true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
	}).Collect()
	if err != nil {
		return MailMessage{}, err
	}
	if len(head) == 0 {
		return MailMessage{}, errMailNotFound
	}
	msg := MailMessage{MailSummary: imapSummary(head[0]), Attachments: []string{}}
	if env := head[0].Envelope; env != nil {
		msg.Cc = joinIMAPAddrs(env.Cc)
	}
	if head[0].RFC822Size > maxIMAPMessage {
		msg.Text = "(This message is too large to show here.)"
		return msg, nil
	}

	section := &imap.FetchItemBodySection{Peek: true}
	body, err := c.Fetch(imap.UIDSetNum(uid), &imap.FetchOptions{UID: true, BodySection: []*imap.FetchItemBodySection{section}}).Collect()
	if err != nil {
		return MailMessage{}, err
	}
	if len(body) == 0 {
		return MailMessage{}, errMailNotFound
	}
	parseMIME(body[0].FindBodySection(section), &msg)
	return msg, nil
}

// parseMIME fills the text/HTML bodies and attachment names; charsets such
// as GBK and GB18030 are decoded to UTF-8.
func parseMIME(raw []byte, msg *MailMessage) {
	r, err := mail.CreateReader(strings.NewReader(string(raw)))
	if r == nil {
		if err != nil {
			msg.Text = string(raw)
		}
		return
	}
	defer r.Close()
	for {
		p, err := r.NextPart()
		if err == io.EOF {
			break
		}
		if err != nil {
			if p == nil {
				break
			}
		}
		switch h := p.Header.(type) {
		case *mail.InlineHeader:
			ct, _, _ := h.ContentType()
			switch {
			case ct == "text/plain" && msg.Text == "":
				b, _ := io.ReadAll(io.LimitReader(p.Body, 2<<20))
				msg.Text = string(b)
			case ct == "text/html" && msg.HTML == "":
				b, _ := io.ReadAll(io.LimitReader(p.Body, 4<<20))
				msg.HTML = string(b)
			}
		case *mail.AttachmentHeader:
			if name, _ := h.Filename(); name != "" {
				msg.Attachments = append(msg.Attachments, name)
			}
		}
	}
}

func imapSummary(m *imapclient.FetchMessageBuffer) MailSummary {
	s := MailSummary{ID: strconv.FormatUint(uint64(m.UID), 10), Date: m.InternalDate.UTC(), Unread: !slices.Contains(m.Flags, imap.FlagSeen)}
	if env := m.Envelope; env != nil {
		s.Subject = env.Subject
		s.From = joinIMAPAddrs(env.From)
		s.To = joinIMAPAddrs(env.To)
		s.ThreadID = env.MessageID
		if !env.Date.IsZero() {
			s.Date = env.Date.UTC()
		}
	}
	if m.BodyStructure != nil {
		m.BodyStructure.Walk(func(_ []int, part imap.BodyStructure) bool {
			if sp, ok := part.(*imap.BodyStructureSinglePart); ok && sp.Filename() != "" {
				s.Attachments = true
			}
			return true
		})
	}
	return s
}

func joinIMAPAddrs(as []imap.Address) string {
	out := make([]string, 0, len(as))
	for _, a := range as {
		addr := a.Addr()
		switch {
		case a.Name != "" && addr != "":
			out = append(out, a.Name+" <"+addr+">")
		case addr != "":
			out = append(out, addr)
		case a.Name != "":
			out = append(out, a.Name)
		}
	}
	return strings.Join(out, ", ")
}

// imapCriteria turns a Gmail-style search into IMAP SEARCH:
// "from:a@x.com OR to:a@x.com", "subject:offer", "is:unread", plain words.
func imapCriteria(q string) *imap.SearchCriteria {
	var groups [][]string
	cur := []string{}
	for _, tok := range strings.Fields(q) {
		if tok == "OR" {
			groups = append(groups, cur)
			cur = []string{}
			continue
		}
		cur = append(cur, tok)
	}
	groups = append(groups, cur)

	var crit *imap.SearchCriteria
	for _, g := range groups {
		if len(g) == 0 {
			continue
		}
		c := termCriteria(g)
		if crit == nil {
			crit = c
		} else {
			crit = &imap.SearchCriteria{Or: [][2]imap.SearchCriteria{{*crit, *c}}}
		}
	}
	if crit == nil {
		return &imap.SearchCriteria{}
	}
	return crit
}

func termCriteria(terms []string) *imap.SearchCriteria {
	c := &imap.SearchCriteria{}
	for _, t := range terms {
		key, val, ok := strings.Cut(t, ":")
		key = strings.ToLower(key)
		switch {
		case ok && val != "" && (key == "from" || key == "to" || key == "cc" || key == "subject"):
			c.Header = append(c.Header, imap.SearchCriteriaHeaderField{Key: strings.ToUpper(key[:1]) + key[1:], Value: val})
		case ok && key == "is" && strings.EqualFold(val, "unread"):
			c.NotFlag = append(c.NotFlag, imap.FlagSeen)
		case ok && key == "is" && strings.EqualFold(val, "read"):
			c.Flag = append(c.Flag, imap.FlagSeen)
		case ok && key == "after":
			if d, err := time.Parse("2006/01/02", val); err == nil {
				c.Since = d
			}
		default:
			c.Text = append(c.Text, t)
		}
	}
	return c
}

// sealIMAPLogin / openIMAPLogin store the login in the connection's credentials.
func (m *Module) sealIMAPLogin(l IMAPLogin) ([]byte, error) {
	b, err := json.Marshal(l)
	if err != nil {
		return nil, err
	}
	return m.sealer.Seal(b)
}

func (m *Module) openIMAPLogin(c Connection) (IMAPLogin, error) {
	var l IMAPLogin
	plain, err := m.sealer.Open(c.Credentials)
	if err != nil {
		return l, errors.New("stored credentials can't be decrypted (was the secret key changed?) — add this mailbox again")
	}
	return l, json.Unmarshal(plain, &l)
}
