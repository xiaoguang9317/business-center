package calls

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"golang.org/x/oauth2"
)

// wants is what a person is asked to share.
type wants struct{ Calendar, Mail bool }

// provider is an OAuth source (Google, Microsoft) for calendars and mail.
// Each one knows its consent URL, how to identify the account, and how to
// list events.
type provider interface {
	ID() string // "google" | "microsoft"
	Label() string
	Enabled() bool
	OAuth() *oauth2.Config
	HTTP() *http.Client
	// AuthCodeURL starts consent for read-only calendar and/or mail access.
	AuthCodeURL(state, loginHint string, want wants) string
	// Granted reports which capabilities the person actually approved.
	Granted(tok *oauth2.Token) (calendar, mail bool)
	Identify(ctx context.Context, client *http.Client) (account, error)
	Events(ctx context.Context, client *http.Client, from, to time.Time) ([]providerEvent, error)
	Revoke(ctx context.Context, refreshToken string)
}

type account struct{ ID, Email, Name string }

// providerEvent is a calendar event normalised across providers.
type providerEvent struct {
	ID         string
	Title      string
	Start, End time.Time
	AllDay     bool // Start/End are UTC midnights of the (floating) dates
	Location   string
	MeetingURL string
	Link       string
	Busy       bool
}

// errProviderAuth means the stored grant no longer works (revoked, expired).
var errProviderAuth = errors.New("calendar access was revoked or expired — ask the person to reconnect")

// errClientChanged means the grant was issued to a different (or deleted)
// OAuth client than the one configured now.
var errClientChanged = errors.New("connected through a previous Google or Microsoft app (the client ID was changed or deleted) — reconnect")

// grantError explains why a stored grant stopped working.
func grantError(err error) error {
	var re *oauth2.RetrieveError
	if errors.As(err, &re) {
		switch re.ErrorCode {
		case "invalid_client", "unauthorized_client", "deleted_client":
			return errClientChanged
		}
	}
	return errProviderAuth
}

// tokens caches one access-token source per connection, so loading the
// schedule doesn't refresh every token every time. When a provider rotates
// the refresh token (Microsoft does), onRotate persists the new one.
type tokens struct {
	mu      sync.Mutex
	sources map[string]oauth2.TokenSource
}

func newTokens() *tokens { return &tokens{sources: map[string]oauth2.TokenSource{}} }

func (t *tokens) client(ctx context.Context, p provider, connID, refresh string, onRotate func(string)) *http.Client {
	t.mu.Lock()
	ts, ok := t.sources[connID]
	if !ok {
		// background context: the cached source outlives this request
		base := p.OAuth().TokenSource(context.WithValue(context.Background(), oauth2.HTTPClient, p.HTTP()), &oauth2.Token{RefreshToken: refresh})
		ts = oauth2.ReuseTokenSource(nil, &rotating{base: base, last: refresh, onRotate: onRotate})
		t.sources[connID] = ts
	}
	t.mu.Unlock()
	return oauth2.NewClient(context.WithValue(ctx, oauth2.HTTPClient, p.HTTP()), ts)
}

func (t *tokens) forget(connID string) {
	t.mu.Lock()
	delete(t.sources, connID)
	t.mu.Unlock()
}

type rotating struct {
	base     oauth2.TokenSource
	mu       sync.Mutex
	last     string
	onRotate func(string)
}

func (r *rotating) Token() (*oauth2.Token, error) {
	tok, err := r.base.Token()
	if err != nil {
		return nil, err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if tok.RefreshToken != "" && tok.RefreshToken != r.last {
		r.last = tok.RefreshToken
		if r.onRotate != nil {
			r.onRotate(tok.RefreshToken)
		}
	}
	return tok, nil
}

// isAuthError reports whether err means the grant is unusable.
func isAuthError(err error) bool {
	var re *oauth2.RetrieveError
	return errors.As(err, &re) || isStatus(err, http.StatusUnauthorized)
}

type statusError struct {
	code int
	body string
}

func (e *statusError) Error() string { return fmt.Sprintf("api: %d %s", e.code, e.body) }

func isStatus(err error, code int) bool {
	var se *statusError
	return errors.As(err, &se) && se.code == code
}

func getJSON(ctx context.Context, client *http.Client, u string, v any, headers ...string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return err
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(io.LimitReader(res.Body, 512))
		return &statusError{code: res.StatusCode, body: strings.TrimSpace(string(b))}
	}
	return json.NewDecoder(res.Body).Decode(v)
}

func scopeIncludes(tok *oauth2.Token, scope string) bool {
	granted, _ := tok.Extra("scope").(string)
	for _, s := range strings.Fields(granted) {
		if strings.EqualFold(s, scope) {
			return true
		}
	}
	return false
}
