package calls

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"golang.org/x/oauth2"
)

// fakeGoogle imitates the OAuth token, userinfo, Calendar and Gmail endpoints.
type fakeGoogle struct {
	*httptest.Server
	refreshes atomic.Int32
	revoked   atomic.Bool
	scope     string
}

func newFakeGoogle(t *testing.T) *fakeGoogle {
	f := &fakeGoogle{scope: "openid email profile " + ScopeCalendarRead + " " + ScopeGmailRead}
	authed := func(w http.ResponseWriter, r *http.Request) bool {
		if !strings.HasPrefix(r.Header.Get("Authorization"), "Bearer at-") {
			w.WriteHeader(401)
			return false
		}
		return true
	}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /token", func(w http.ResponseWriter, r *http.Request) {
		r.ParseForm()
		w.Header().Set("Content-Type", "application/json")
		switch r.Form.Get("grant_type") {
		case "authorization_code":
			if r.Form.Get("code") != "good-code" || r.Form.Get("client_secret") != "secret" {
				w.WriteHeader(400)
				w.Write([]byte(`{"error":"invalid_grant"}`))
				return
			}
			json.NewEncoder(w).Encode(map[string]any{"access_token": "at-1", "refresh_token": "rt-1", "expires_in": 3600, "token_type": "Bearer", "scope": f.scope})
		case "refresh_token":
			if r.Form.Get("refresh_token") != "rt-1" || f.revoked.Load() {
				w.WriteHeader(400)
				w.Write([]byte(`{"error":"invalid_grant"}`))
				return
			}
			f.refreshes.Add(1)
			json.NewEncoder(w).Encode(map[string]any{"access_token": "at-2", "expires_in": 3600, "token_type": "Bearer"})
		}
	})
	mux.HandleFunc("GET /userinfo", func(w http.ResponseWriter, r *http.Request) {
		if authed(w, r) {
			json.NewEncoder(w).Encode(map[string]string{"sub": "1234", "email": "ann@example.com", "name": "Ann"})
		}
	})
	mux.HandleFunc("GET /calendar/v3/calendars/primary/events", func(w http.ResponseWriter, r *http.Request) {
		if !authed(w, r) {
			return
		}
		if r.URL.Query().Get("singleEvents") != "true" {
			t.Error("recurring events must be expanded (singleEvents=true)")
		}
		if r.URL.Query().Get("pageToken") == "" {
			w.Write([]byte(`{"items":[
				{"id":"a","status":"confirmed","summary":"Standup","start":{"dateTime":"2026-10-12T09:00:00+03:00"},"end":{"dateTime":"2026-10-12T09:15:00+03:00"},"hangoutLink":"https://meet.google.com/x"},
				{"id":"b","status":"cancelled","summary":"Gone","start":{"dateTime":"2026-10-12T10:00:00Z"},"end":{"dateTime":"2026-10-12T11:00:00Z"}}
			],"nextPageToken":"p2"}`))
			return
		}
		w.Write([]byte(`{"items":[{"id":"c","status":"confirmed","summary":"Holiday","transparency":"transparent","start":{"date":"2026-10-13"},"end":{"date":"2026-10-14"}}]}`))
	})
	body := base64.URLEncoding.EncodeToString([]byte("Hello Ann,\nsee you Tuesday."))
	mux.HandleFunc("GET /gmail/v1/users/me/messages", func(w http.ResponseWriter, r *http.Request) {
		if !authed(w, r) {
			return
		}
		if r.URL.Query().Get("q") != "from:jane@example.com" {
			t.Errorf("gmail q = %q", r.URL.Query().Get("q"))
		}
		w.Write([]byte(`{"messages":[{"id":"m1"},{"id":"m2"}],"nextPageToken":"n2"}`))
	})
	mux.HandleFunc("GET /gmail/v1/users/me/messages/{id}", func(w http.ResponseWriter, r *http.Request) {
		if !authed(w, r) {
			return
		}
		id := r.PathValue("id")
		json.NewEncoder(w).Encode(map[string]any{
			"id": id, "threadId": "t-" + id, "labelIds": []string{"INBOX", "UNREAD"}, "snippet": "see you &amp; bye", "internalDate": "1791500000000",
			"payload": map[string]any{
				"mimeType": "multipart/mixed",
				"headers":  []map[string]string{{"name": "From", "value": "Jane <jane@example.com>"}, {"name": "Subject", "value": "Interview " + id}},
				"parts": []map[string]any{
					{"mimeType": "text/plain", "body": map[string]any{"data": body}},
					{"mimeType": "application/pdf", "filename": "cv.pdf", "body": map[string]any{"size": 10}},
				},
			},
		})
	})
	mux.HandleFunc("POST /revoke", func(w http.ResponseWriter, r *http.Request) { f.revoked.Store(true) })
	f.Server = httptest.NewServer(mux)
	// Only drop connections: on some Windows setups httptest.Server.Close hangs
	// closing the listener; the process exit releases it.
	t.Cleanup(f.CloseClientConnections)
	return f
}

func (f *fakeGoogle) client() *google {
	return newGoogle(GoogleConfig{
		ClientID: "cid", ClientSecret: "secret", RedirectURL: "http://app/api/calls/oauth/callback",
		AuthURL: f.URL + "/auth", TokenURL: f.URL + "/token", APIURL: f.URL, UserInfoURL: f.URL + "/userinfo", RevokeURL: f.URL + "/revoke",
	})
}

func exchange(t *testing.T, p provider, code string) (*oauth2.Token, error) {
	t.Helper()
	return p.OAuth().Exchange(context.WithValue(context.Background(), oauth2.HTTPClient, p.HTTP()), code)
}

func TestGoogleAuthURLScopes(t *testing.T) {
	g := newFakeGoogle(t).client()
	parse := func(want wants) url.Values {
		u, err := url.Parse(g.AuthCodeURL("st4te", "ann@example.com", want))
		if err != nil {
			t.Fatal(err)
		}
		return u.Query()
	}
	q := parse(wants{Calendar: true})
	for k, want := range map[string]string{"access_type": "offline", "prompt": "consent", "state": "st4te", "login_hint": "ann@example.com", "client_id": "cid"} {
		if q.Get(k) != want {
			t.Errorf("%s = %q, want %q", k, q.Get(k), want)
		}
	}
	if !strings.Contains(q.Get("scope"), ScopeCalendarRead) || strings.Contains(q.Get("scope"), "gmail") || strings.Contains(q.Get("scope"), "calendar.events") {
		t.Errorf("calendar-only scope = %q", q.Get("scope"))
	}
	if s := parse(wants{Calendar: true, Mail: true}).Get("scope"); !strings.Contains(s, ScopeGmailRead) || !strings.Contains(s, ScopeCalendarRead) {
		t.Errorf("calendar+mail scope = %q", s)
	}
	if s := parse(wants{Mail: true}).Get("scope"); !strings.Contains(s, ScopeGmailRead) || strings.Contains(s, "calendar") {
		t.Errorf("mail-only scope = %q", s)
	}
}

func TestGoogleExchangeIdentifyEventsAndTokenCache(t *testing.T) {
	f := newFakeGoogle(t)
	g := f.client()
	ctx := context.Background()

	tok, err := exchange(t, g, "good-code")
	if err != nil {
		t.Fatal(err)
	}
	if cal, mail := g.Granted(tok); tok.RefreshToken != "rt-1" || !cal || !mail {
		t.Fatalf("token = %+v cal=%v mail=%v", tok, cal, mail)
	}
	acct, err := g.Identify(ctx, g.OAuth().Client(context.WithValue(ctx, oauth2.HTTPClient, g.HTTP()), tok))
	if err != nil || acct.ID != "1234" || acct.Email != "ann@example.com" {
		t.Fatalf("identify = %+v, %v", acct, err)
	}
	if _, err := exchange(t, g, "bad-code"); err == nil {
		t.Fatal("bad code accepted")
	}

	tk := newTokens()
	client := tk.client(ctx, g, "conn-1", "rt-1", nil)
	from := time.Date(2026, 10, 12, 0, 0, 0, 0, time.UTC)
	events, err := g.Events(ctx, client, from, from.AddDate(0, 0, 7))
	if err != nil {
		t.Fatal(err)
	}
	if len(events) != 2 {
		t.Fatalf("got %d events, want 2 (cancelled skipped, second page followed)", len(events))
	}
	if e := events[0]; e.AllDay || !e.Busy || e.MeetingURL == "" || e.End.Sub(e.Start) != 15*time.Minute {
		t.Fatalf("timed event = %+v", e)
	}
	if e := events[1]; !e.AllDay || e.Busy {
		t.Fatalf("all-day event = %+v (all-day and transparent events are not busy)", e)
	}
	// a second load reuses the cached access token
	if _, err := g.Events(ctx, tk.client(ctx, g, "conn-1", "rt-1", nil), from, from.AddDate(0, 0, 7)); err != nil {
		t.Fatal(err)
	}
	if n := f.refreshes.Load(); n != 1 {
		t.Fatalf("refreshed %d times, want 1", n)
	}
}

func TestGoogleRevokedTokenIsAuthError(t *testing.T) {
	f := newFakeGoogle(t)
	g := f.client()
	g.Revoke(context.Background(), "rt-1")
	_, err := g.Events(context.Background(), newTokens().client(context.Background(), g, "c", "rt-1", nil), time.Now(), time.Now().Add(time.Hour))
	if !isAuthError(err) {
		t.Fatalf("err = %v, want an auth error", err)
	}
}

func TestGoogleMissingScopesDetected(t *testing.T) {
	f := newFakeGoogle(t)
	f.scope = "openid email profile " + ScopeCalendarRead // person unticked Gmail
	tok, err := exchange(t, f.client(), "good-code")
	if err != nil {
		t.Fatal(err)
	}
	if cal, mail := f.client().Granted(tok); !cal || mail {
		t.Fatalf("cal=%v mail=%v, want calendar only", cal, mail)
	}
	f.scope = "openid email profile" // and calendar too
	tok, _ = exchange(t, f.client(), "good-code")
	if cal, _ := f.client().Granted(tok); cal {
		t.Fatal("calendar reported as granted")
	}
}

func TestGmailListAndGet(t *testing.T) {
	f := newFakeGoogle(t)
	g := f.client()
	ctx := context.Background()
	client := newTokens().client(ctx, g, "c", "rt-1", nil)

	list, next, err := g.gmailList(ctx, client, "from:jane@example.com", "", 25)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || next != "n2" {
		t.Fatalf("list = %+v next=%q", list, next)
	}
	if s := list[0]; s.Subject != "Interview m1" || !s.Unread || !s.Attachments || s.Snippet != "see you & bye" || s.Date.IsZero() {
		t.Fatalf("summary = %+v", s)
	}
	msg, err := g.gmailGet(ctx, client, "m1")
	if err != nil {
		t.Fatal(err)
	}
	if msg.Text != "Hello Ann,\nsee you Tuesday." || len(msg.Attachments) != 1 || msg.Attachments[0] != "cv.pdf" {
		t.Fatalf("message = %+v", msg)
	}
}

func TestRotatedRefreshTokenIsSaved(t *testing.T) {
	var saved string
	r := &rotating{base: oauth2.StaticTokenSource(&oauth2.Token{AccessToken: "a", RefreshToken: "new-rt"}), last: "old-rt", onRotate: func(s string) { saved = s }}
	if _, err := r.Token(); err != nil {
		t.Fatal(err)
	}
	if saved != "new-rt" {
		t.Fatalf("saved = %q", saved)
	}
	saved = ""
	r.Token()
	if saved != "" {
		t.Fatal("unchanged token saved again")
	}
	if !errors.Is(errProviderAuth, errProviderAuth) {
		t.Fatal("unreachable")
	}
}
