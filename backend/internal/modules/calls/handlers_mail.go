package calls

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/httpx"
)

// mailbox is a read-only view of one connected mailbox (Gmail, Outlook or IMAP).
type mailbox interface {
	// List searches the mailbox, newest first. page is the token returned by
	// the previous call ("" for the first page).
	List(ctx context.Context, query, page string, max int) ([]MailSummary, string, error)
	Get(ctx context.Context, id string) (MailMessage, error)
}

// mailboxFor opens the right mailbox for a connection that shares mail.
func (m *Module) mailboxFor(ctx context.Context, c Connection) (mailbox, error) {
	if c.Provider == "imap" {
		login, err := m.openIMAPLogin(c)
		if err != nil {
			return nil, err
		}
		return imapBox{login: login}, nil
	}
	client, _, err := m.clientFor(ctx, c)
	if err != nil {
		return nil, err
	}
	if c.Provider == "microsoft" {
		return outlookBox{ms: m.outlook(), client: client}, nil
	}
	return gmailBox{g: m.gmail(), client: client}, nil
}

// mailConnection loads a connection that shares its mailbox.
func (m *Module) mailConnection(w http.ResponseWriter, r *http.Request) (Connection, mailbox, bool) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "mailbox not found")
		return Connection{}, nil, false
	}
	c, err := m.store.Connection(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "mailbox")
		return Connection{}, nil, false
	}
	if !c.Mail {
		httpx.Error(w, 400, c.PersonName+" hasn't shared their mailbox — send them a new link with mail access")
		return Connection{}, nil, false
	}
	box, err := m.mailboxFor(r.Context(), c)
	if err != nil {
		httpx.Error(w, 502, err.Error())
		return Connection{}, nil, false
	}
	return c, box, true
}

func (m *Module) mailError(w http.ResponseWriter, c Connection, err error) {
	var loginErr *imapLoginError
	switch {
	case errors.As(err, &loginErr):
		httpx.Error(w, 502, "the mail server rejected the login for "+c.PersonName+" — update the password or authorization code")
	case errors.Is(err, errMailNotFound) || isStatus(err, http.StatusNotFound):
		httpx.Error(w, 404, "message not found")
	case errors.Is(err, errBadPage):
		httpx.Error(w, 400, "invalid page")
	case c.Provider != "imap" && isAuthError(err):
		m.tok().forget(c.ID)
		httpx.Error(w, 502, grantError(err).Error())
	case isStatus(err, http.StatusForbidden):
		httpx.Error(w, 502, providerLabel(c.Provider)+" refused mail access for "+c.PersonName+" — ask them to reconnect with mail access")
	default:
		slog.Warn("mail", "provider", c.Provider, "mailbox", c.Email, "err", err)
		httpx.Error(w, 502, "couldn't reach the mail server, try again")
	}
}

var (
	errMailNotFound = errors.New("message not found")
	errBadPage      = errors.New("invalid page")
)

// listMail searches a mailbox. Gmail and Outlook take their own search
// syntax; IMAP understands from:, to:, subject:, is:unread, OR and words.
func (m *Module) listMail(w http.ResponseWriter, r *http.Request) {
	c, box, ok := m.mailConnection(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	max := 25
	if v, err := strconv.Atoi(q.Get("limit")); err == nil && v > 0 && v <= 50 {
		max = v
	}
	query := strings.TrimSpace(q.Get("q"))
	if len(query) > 500 {
		httpx.Error(w, 400, "search is too long")
		return
	}
	page := q.Get("page")
	if len(page) > 2048 {
		httpx.Error(w, 400, "invalid page")
		return
	}
	list, next, err := box.List(r.Context(), query, page, max)
	if err != nil {
		m.mailError(w, c, err)
		return
	}
	if list == nil {
		list = []MailSummary{}
	}
	httpx.JSON(w, 200, map[string]any{"messages": list, "next_page": next})
}

// message ids: Gmail hex, Outlook base64url, IMAP UIDs
var msgIDPattern = regexp.MustCompile(`^[A-Za-z0-9_=+/-]{1,512}$`)

// getMail returns one message. Reads are logged: mailboxes are sensitive.
func (m *Module) getMail(w http.ResponseWriter, r *http.Request) {
	c, box, ok := m.mailConnection(w, r)
	if !ok {
		return
	}
	msgID := r.PathValue("msg")
	if !msgIDPattern.MatchString(msgID) {
		httpx.Error(w, 404, "message not found")
		return
	}
	msg, err := box.Get(r.Context(), msgID)
	if err != nil {
		m.mailError(w, c, err)
		return
	}
	if msg.Attachments == nil {
		msg.Attachments = []string{}
	}
	slog.Info("mail read", "mailbox", c.Email, "provider", c.Provider, "message", msgID, "by", authz.FromContext(r.Context()).Username)
	httpx.JSON(w, 200, msg)
}

// ---- Gmail ----

type gmailBox struct {
	g      *google
	client *http.Client
}

func (b gmailBox) List(ctx context.Context, query, page string, max int) ([]MailSummary, string, error) {
	return b.g.gmailList(ctx, b.client, query, page, max)
}

func (b gmailBox) Get(ctx context.Context, id string) (MailMessage, error) {
	return b.g.gmailGet(ctx, b.client, id)
}
