package calls

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"

	"golang.org/x/oauth2"
)

// Google permissions requested (all read-only).
const (
	ScopeCalendarRead = "https://www.googleapis.com/auth/calendar.readonly"
	ScopeGmailRead    = "https://www.googleapis.com/auth/gmail.readonly"
)

// GoogleConfig holds the OAuth client from Google Cloud Console. The *URL
// fields default to Google's endpoints and exist so tests can point at a fake.
type GoogleConfig struct {
	ClientID     string
	ClientSecret string
	RedirectURL  string

	AuthURL     string
	TokenURL    string
	APIURL      string // base for Calendar and Gmail APIs, e.g. https://www.googleapis.com
	UserInfoURL string
	RevokeURL   string
}

func (c GoogleConfig) Enabled() bool {
	return c.ClientID != "" && c.ClientSecret != "" && c.RedirectURL != ""
}

func (c *GoogleConfig) applyDefaults() {
	def := func(p *string, v string) {
		if *p == "" {
			*p = v
		}
	}
	def(&c.AuthURL, "https://accounts.google.com/o/oauth2/v2/auth")
	def(&c.TokenURL, "https://oauth2.googleapis.com/token")
	def(&c.APIURL, "https://www.googleapis.com")
	def(&c.UserInfoURL, "https://openidconnect.googleapis.com/v1/userinfo")
	def(&c.RevokeURL, "https://oauth2.googleapis.com/revoke")
}

type google struct {
	cfg   GoogleConfig
	oauth *oauth2.Config
	http  *http.Client
}

func newGoogle(cfg GoogleConfig) *google {
	cfg.applyDefaults()
	return &google{
		cfg: cfg,
		oauth: &oauth2.Config{
			ClientID:     cfg.ClientID,
			ClientSecret: cfg.ClientSecret,
			RedirectURL:  cfg.RedirectURL,
			Scopes:       []string{"openid", "email", "profile"},
			Endpoint:     oauth2.Endpoint{AuthURL: cfg.AuthURL, TokenURL: cfg.TokenURL, AuthStyle: oauth2.AuthStyleInParams},
		},
		http: &http.Client{Timeout: 15 * time.Second},
	}
}

func (g *google) ID() string            { return "google" }
func (g *google) Label() string         { return "Google" }
func (g *google) Enabled() bool         { return g.cfg.Enabled() }
func (g *google) OAuth() *oauth2.Config { return g.oauth }
func (g *google) HTTP() *http.Client    { return g.http }

// AuthCodeURL: prompt=consent with offline access guarantees a refresh
// token even on reconnects; include_granted_scopes keeps earlier grants.
func (g *google) AuthCodeURL(state, loginHint string, want wants) string {
	scopes := append([]string{}, g.oauth.Scopes...)
	if want.Calendar {
		scopes = append(scopes, ScopeCalendarRead)
	}
	if want.Mail {
		scopes = append(scopes, ScopeGmailRead)
	}
	opts := []oauth2.AuthCodeOption{
		oauth2.AccessTypeOffline,
		oauth2.SetAuthURLParam("prompt", "consent"),
		oauth2.SetAuthURLParam("include_granted_scopes", "true"),
		oauth2.SetAuthURLParam("scope", strings.Join(scopes, " ")),
	}
	if loginHint != "" {
		opts = append(opts, oauth2.SetAuthURLParam("login_hint", loginHint))
	}
	return g.oauth.AuthCodeURL(state, opts...)
}

// Granted reads the scopes the person ticked (Google lets them untick each).
func (g *google) Granted(tok *oauth2.Token) (calendar, mail bool) {
	if s, _ := tok.Extra("scope").(string); s == "" {
		return true, false // no scope field: the requested basics were granted
	}
	return scopeIncludes(tok, ScopeCalendarRead), scopeIncludes(tok, ScopeGmailRead)
}

func (g *google) Identify(ctx context.Context, client *http.Client) (account, error) {
	var u struct {
		Sub   string `json:"sub"`
		Email string `json:"email"`
		Name  string `json:"name"`
	}
	if err := getJSON(ctx, client, g.cfg.UserInfoURL, &u); err != nil {
		return account{}, err
	}
	if u.Sub == "" {
		return account{}, errors.New("google did not return an account id")
	}
	return account{ID: u.Sub, Email: u.Email, Name: u.Name}, nil
}

// googleEvent is the subset of a Google Calendar event we use.
type googleEvent struct {
	ID           string `json:"id"`
	Status       string `json:"status"`
	Summary      string `json:"summary"`
	Location     string `json:"location"`
	HTMLLink     string `json:"htmlLink"`
	HangoutLink  string `json:"hangoutLink"`
	Transparency string `json:"transparency"`
	Start        struct {
		DateTime string `json:"dateTime"`
		Date     string `json:"date"`
	} `json:"start"`
	End struct {
		DateTime string `json:"dateTime"`
		Date     string `json:"date"`
	} `json:"end"`
}

// Events lists the primary calendar's events in [from, to), expanding recurring events.
func (g *google) Events(ctx context.Context, client *http.Client, from, to time.Time) ([]providerEvent, error) {
	q := url.Values{
		"timeMin":      {from.UTC().Format(time.RFC3339)},
		"timeMax":      {to.UTC().Format(time.RFC3339)},
		"singleEvents": {"true"},
		"orderBy":      {"startTime"},
		"maxResults":   {"250"},
		"fields":       {"items(id,status,summary,location,htmlLink,hangoutLink,transparency,start,end),nextPageToken"},
	}
	var out []providerEvent
	for page := 0; page < 24; page++ { // at most 6000 events per range (a busy year)
		var p struct {
			Items         []googleEvent `json:"items"`
			NextPageToken string        `json:"nextPageToken"`
		}
		if err := getJSON(ctx, client, g.cfg.APIURL+"/calendar/v3/calendars/primary/events?"+q.Encode(), &p); err != nil {
			return nil, err
		}
		for _, e := range p.Items {
			if e.Status == "cancelled" {
				continue
			}
			if ev, ok := googleToEvent(e); ok {
				out = append(out, ev)
			}
		}
		if p.NextPageToken == "" {
			break
		}
		q.Set("pageToken", p.NextPageToken)
	}
	return out, nil
}

func googleToEvent(e googleEvent) (providerEvent, bool) {
	ev := providerEvent{ID: e.ID, Title: e.Summary, Location: e.Location, MeetingURL: e.HangoutLink, Link: e.HTMLLink}
	var err error
	if e.Start.DateTime != "" {
		if ev.Start, err = time.Parse(time.RFC3339, e.Start.DateTime); err != nil {
			return ev, false
		}
		if ev.End, err = time.Parse(time.RFC3339, e.End.DateTime); err != nil {
			return ev, false
		}
		ev.Busy = e.Transparency != "transparent"
		return ev, true
	}
	if ev.Start, err = time.Parse("2006-01-02", e.Start.Date); err != nil {
		return ev, false
	}
	if ev.End, err = time.Parse("2006-01-02", e.End.Date); err != nil {
		return ev, false
	}
	ev.AllDay = true
	return ev, true
}

// Revoke tells Google to drop the grant (best effort).
func (g *google) Revoke(ctx context.Context, refreshToken string) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, g.cfg.RevokeURL, strings.NewReader(url.Values{"token": {refreshToken}}.Encode()))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	if res, err := g.http.Do(req); err == nil {
		res.Body.Close()
	}
}
