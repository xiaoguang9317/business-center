package calls

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"errors"
	"math/big"
	"net"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-imap/v2"
	"github.com/emersion/go-imap/v2/imapclient"
	"github.com/emersion/go-imap/v2/imapserver"
	"github.com/emersion/go-imap/v2/imapserver/imapmemserver"
	"golang.org/x/text/encoding/simplifiedchinese"
)

// newFakeIMAP starts an in-memory IMAP server over TLS on 127.0.0.1 with
// three messages in the INBOX and returns a login for it.
func newFakeIMAP(t *testing.T) IMAPLogin {
	t.Helper()
	cert, pool := selfSignedCert(t)

	mem := imapmemserver.New()
	user := imapmemserver.NewUser("ann@example.com", "auth-code")
	user.Create("INBOX", nil)
	mem.AddUser(user)
	srv := imapserver.New(&imapserver.Options{
		NewSession: func(*imapserver.Conn) (imapserver.Session, *imapserver.GreetingData, error) {
			return mem.NewSession(), nil, nil
		},
		Caps:         imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapID: {}},
		InsecureAuth: true,
	})
	ln, err := tls.Listen("tcp", "127.0.0.1:0", &tls.Config{Certificates: []tls.Certificate{cert}})
	if err != nil {
		t.Fatal(err)
	}
	go srv.Serve(ln)
	t.Cleanup(func() { go srv.Close() }) // Close blocks on this Windows setup

	allowLocalIMAP, imapRootCAs = true, pool
	t.Cleanup(func() { allowLocalIMAP, imapRootCAs = false, nil })

	port := ln.Addr().(*net.TCPAddr).Port
	login := IMAPLogin{Host: "127.0.0.1", Port: port, Security: "tls", Username: "ann@example.com", Password: "auth-code"}

	// seed the INBOX
	c, err := imapclient.DialTLS(login.server(), &imapclient.Options{TLSConfig: &tls.Config{RootCAs: pool, ServerName: "127.0.0.1"}})
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	if err := c.Login(login.Username, login.Password).Wait(); err != nil {
		t.Fatal(err)
	}
	gbkSubject, _ := simplifiedchinese.GBK.NewEncoder().String("面试安排")
	gbkBody, _ := simplifiedchinese.GBK.NewEncoder().String("您好，周二上午九点半可以吗？")
	b64 := func(s string) string { return base64.StdEncoding.EncodeToString([]byte(s)) }
	msgs := []struct {
		raw   string
		flags []imap.Flag
	}{
		{"From: Jane Smith <jane@example.com>\r\nTo: ann@example.com\r\nSubject: Interview availability\r\nDate: Mon, 12 Oct 2026 09:00:00 +0000\r\n" +
			"MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=b1\r\n\r\n" +
			"--b1\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nTuesday 9:30 works for me.\r\n" +
			"--b1\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename=Jane_Smith_CV.pdf\r\nContent-Transfer-Encoding: base64\r\n\r\nJVBERi0xLjQK\r\n--b1--\r\n", nil},
		{"From: =?utf-8?B?" + b64("张三") + "?= <zhang@163.com>\r\nTo: ann@example.com\r\nSubject: =?GBK?B?" + b64(gbkSubject) + "?=\r\nDate: Tue, 13 Oct 2026 09:00:00 +0800\r\n" +
			"MIME-Version: 1.0\r\nContent-Type: text/plain; charset=GBK\r\nContent-Transfer-Encoding: base64\r\n\r\n" + b64(gbkBody) + "\r\n", nil},
		{"From: Bob <bob@acme.com>\r\nTo: ann@example.com\r\nSubject: Weekly update\r\nDate: Wed, 14 Oct 2026 09:00:00 +0000\r\n" +
			"MIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<h1>Update</h1><p>All good.</p>\r\n", []imap.Flag{imap.FlagSeen}},
	}
	for _, m := range msgs {
		cmd := c.Append("INBOX", int64(len(m.raw)), &imap.AppendOptions{Flags: m.flags, Time: time.Now()})
		cmd.Write([]byte(m.raw))
		cmd.Close()
		if _, err := cmd.Wait(); err != nil {
			t.Fatal(err)
		}
	}
	return login
}

func TestIMAPListGetAndSearch(t *testing.T) {
	login := newFakeIMAP(t)
	box := imapBox{login: login}
	ctx := context.Background()

	list, next, err := box.List(ctx, "", "", 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || next != "2" {
		t.Fatalf("first page: %d messages, next %q", len(list), next)
	}
	if list[0].Subject != "Weekly update" || list[0].Unread {
		t.Errorf("newest first and read: %+v", list[0])
	}
	if list[1].Subject != "面试安排" || !list[1].Unread || !strings.Contains(list[1].From, "张三") {
		t.Errorf("GBK subject / UTF-8 name decoded: %+v", list[1])
	}
	rest, next, err := box.List(ctx, "", next, 2)
	if err != nil || len(rest) != 1 || next != "" || !rest[0].Attachments {
		t.Fatalf("second page: %+v next=%q err=%v", rest, next, err)
	}

	found, _, err := box.List(ctx, "from:jane@example.com", "", 25)
	if err != nil || len(found) != 1 || found[0].Subject != "Interview availability" {
		t.Fatalf("search from: %+v err=%v", found, err)
	}
	either, _, err := box.List(ctx, "from:jane@example.com OR from:bob@acme.com", "", 25)
	if err != nil || len(either) != 2 {
		t.Fatalf("search OR: %d err=%v", len(either), err)
	}
	unread, _, _ := box.List(ctx, "is:unread", "", 25)
	if len(unread) != 2 {
		t.Fatalf("is:unread = %d", len(unread))
	}

	cn, err := box.Get(ctx, list[1].ID)
	if err != nil || !strings.Contains(cn.Text, "周二上午九点半") {
		t.Fatalf("GBK body: %q err=%v", cn.Text, err)
	}
	cv, err := box.Get(ctx, rest[0].ID)
	if err != nil || !strings.Contains(cv.Text, "Tuesday 9:30") || len(cv.Attachments) != 1 || cv.Attachments[0] != "Jane_Smith_CV.pdf" {
		t.Fatalf("multipart: %+v err=%v", cv, err)
	}
	html, err := box.Get(ctx, list[0].ID)
	if err != nil || !strings.Contains(html.HTML, "<h1>Update</h1>") {
		t.Fatalf("html: %+v err=%v", html, err)
	}

	// reading must not mark anything as read
	again, _, _ := box.List(ctx, "is:unread", "", 25)
	if len(again) != 2 {
		t.Fatalf("reading changed flags: %d unread", len(again))
	}
	if _, err := box.Get(ctx, "999"); !errors.Is(err, errMailNotFound) {
		t.Fatalf("missing uid: %v", err)
	}
	if _, _, err := box.List(ctx, "", "x", 5); !errors.Is(err, errBadPage) {
		t.Fatalf("bad page: %v", err)
	}
}

func TestIMAPWrongPassword(t *testing.T) {
	login := newFakeIMAP(t)
	login.Password = "wrong"
	var le *imapLoginError
	if err := testIMAP(context.Background(), login); !errors.As(err, &le) {
		t.Fatalf("want login error, got %v", err)
	}
}

func TestIMAPHostGuard(t *testing.T) {
	ctx := context.Background()
	for _, h := range []string{"127.0.0.1", "localhost", "169.254.169.254", "0.0.0.0"} {
		if err := checkIMAPHost(ctx, h); err == nil {
			t.Errorf("%s should be refused", h)
		}
	}
	if err := checkIMAPHost(ctx, "10.1.2.3"); err != nil {
		t.Errorf("private company servers stay allowed: %v", err)
	}
}

func TestIMAPLoginNormalize(t *testing.T) {
	l := IMAPLogin{Host: " IMAP.QQ.com ", Username: "ann@qq.com", Password: "code"}
	if err := l.normalize(); err != nil || l.Host != "imap.qq.com" || l.Port != 993 || l.Security != "tls" {
		t.Fatalf("defaults: %+v %v", l, err)
	}
	s := IMAPLogin{Host: "mail.acme.com", Security: "starttls", Username: "a", Password: "b"}
	if err := s.normalize(); err != nil || s.Port != 143 {
		t.Fatalf("starttls default port: %+v %v", s, err)
	}
	for _, bad := range []IMAPLogin{
		{Host: "", Username: "a", Password: "b"},
		{Host: "http://x", Username: "a", Password: "b"},
		{Host: "x.com", Username: "", Password: "b"},
		{Host: "x.com", Username: "a", Password: ""},
		{Host: "x.com", Username: "a", Password: "b", Security: "none"},
	} {
		if err := bad.normalize(); err == nil {
			t.Errorf("%+v should be rejected", bad)
		}
	}
}

func TestIMAPCriteria(t *testing.T) {
	c := imapCriteria("from:jane@x.com OR to:jane@x.com")
	if len(c.Or) != 1 || c.Or[0][0].Header[0].Key != "From" || c.Or[0][1].Header[0].Key != "To" {
		t.Fatalf("OR: %+v", c)
	}
	c = imapCriteria("subject:offer is:unread hello")
	if len(c.Header) != 1 || c.Header[0].Key != "Subject" || len(c.NotFlag) != 1 || len(c.Text) != 1 || c.Text[0] != "hello" {
		t.Fatalf("terms: %+v", c)
	}
}

// selfSignedCert makes a certificate for 127.0.0.1 and a pool that trusts it.
func selfSignedCert(t *testing.T) (tls.Certificate, *x509.CertPool) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1), NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}, KeyUsage: x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, IsCA: true, BasicConstraintsValid: true,
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	leaf, _ := x509.ParseCertificate(der)
	pool := x509.NewCertPool()
	pool.AddCert(leaf)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key, Leaf: leaf}, pool
}
