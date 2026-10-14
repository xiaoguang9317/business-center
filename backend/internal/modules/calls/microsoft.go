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

// Microsoft Graph read-only permissions.
const (
	ScopeOutlookCalendarRead = "Calendars.Read"
	ScopeOutlookMailRead     = "Mail.Read"
)

// MicrosoftConfig is an app registration from Microsoft Entra ID (Azure).
// Tenant "common" accepts both work/school and personal Microsoft accounts.
type MicrosoftConfig struct {
	ClientID     string
	ClientSecret string
	RedirectURL  string
	Tenant       string

	AuthURL  string // tests only
	TokenURL string
	GraphURL string // e.g. https://graph.microsoft.com/v1.0
}

func (c MicrosoftConfig) Enabled() bool {
	return c.ClientID != "" && c.ClientSecret != "" && c.RedirectURL != ""
}

type microsoft struct {
	cfg   MicrosoftConfig
	oauth *oauth2.Config
	http  *http.Client
}

func newMicrosoft(cfg MicrosoftConfig) *microsoft {
	if cfg.Tenant == "" {
		cfg.Tenant = "common"
	}
	base := "https://login.microsoftonline.com/" + url.PathEscape(cfg.Tenant) + "/oauth2/v2.0"
	if cfg.AuthURL == "" {
		cfg.AuthURL = base + "/authorize"
	}
	if cfg.TokenURL == "" {
		cfg.TokenURL = base + "/token"
	}
	if cfg.GraphURL == "" {
		cfg.GraphURL = "https://graph.microsoft.com/v1.0"
	}
	return &microsoft{
		cfg: cfg,
		oauth: &oauth2.Config{
			ClientID:     cfg.ClientID,
			ClientSecret: cfg.ClientSecret,
			RedirectURL:  cfg.RedirectURL,
			// offline_access returns a refresh token; User.Read identifies the account
			Scopes:   []string{"openid", "profile", "email", "offline_access", "User.Read"},
			Endpoint: oauth2.Endpoint{AuthURL: cfg.AuthURL, TokenURL: cfg.TokenURL, AuthStyle: oauth2.AuthStyleInParams},
		},
		http: &http.Client{Timeout: 15 * time.Second},
	}
}

func (m *microsoft) ID() string            { return "microsoft" }
func (m *microsoft) Label() string         { return "Microsoft" }
func (m *microsoft) Enabled() bool         { return m.cfg.Enabled() }
func (m *microsoft) OAuth() *oauth2.Config { return m.oauth }
func (m *microsoft) HTTP() *http.Client    { return m.http }

// AuthCodeURL starts Microsoft consent for the calendar and/or Outlook mail.
func (m *microsoft) AuthCodeURL(state, loginHint string, want wants) string {
	scopes := append([]string{}, m.oauth.Scopes...)
	if want.Calendar {
		scopes = append(scopes, ScopeOutlookCalendarRead)
	}
	if want.Mail {
		scopes = append(scopes, ScopeOutlookMailRead)
	}
	opts := []oauth2.AuthCodeOption{
		oauth2.SetAuthURLParam("prompt", "select_account"),
		oauth2.SetAuthURLParam("response_mode", "query"),
		oauth2.SetAuthURLParam("scope", strings.Join(scopes, " ")),
	}
	if loginHint != "" {
		opts = append(opts, oauth2.SetAuthURLParam("login_hint", loginHint))
	}
	return m.oauth.AuthCodeURL(state, opts...)
}

func (m *microsoft) Granted(tok *oauth2.Token) (calendar, mail bool) {
	granted, _ := tok.Extra("scope").(string)
	if granted == "" {
		return true, false
	}
	// Microsoft returns short names ("Calendars.Read") or full URIs
	has := func(scope string) bool {
		for _, s := range strings.Fields(granted) {
			if strings.EqualFold(s, scope) || strings.HasSuffix(strings.ToLower(s), "/"+strings.ToLower(scope)) {
				return true
			}
		}
		return false
	}
	return has(ScopeOutlookCalendarRead), has(ScopeOutlookMailRead)
}

func (m *microsoft) Identify(ctx context.Context, client *http.Client) (account, error) {
	var me struct {
		ID                string `json:"id"`
		DisplayName       string `json:"displayName"`
		Mail              string `json:"mail"`
		UserPrincipalName string `json:"userPrincipalName"`
	}
	if err := getJSON(ctx, client, m.cfg.GraphURL+"/me?$select=id,displayName,mail,userPrincipalName", &me); err != nil {
		return account{}, err
	}
	if me.ID == "" {
		return account{}, errors.New("microsoft did not return an account id")
	}
	email := me.Mail
	if email == "" {
		email = me.UserPrincipalName
	}
	return account{ID: me.ID, Email: email, Name: me.DisplayName}, nil
}

type graphEvent struct {
	ID          string `json:"id"`
	Subject     string `json:"subject"`
	IsAllDay    bool   `json:"isAllDay"`
	IsCancelled bool   `json:"isCancelled"`
	ShowAs      string `json:"showAs"` // free, tentative, busy, oof, workingElsewhere
	WebLink     string `json:"webLink"`
	Start       struct {
		DateTime string `json:"dateTime"`
	} `json:"start"`
	End struct {
		DateTime string `json:"dateTime"`
	} `json:"end"`
	Location struct {
		DisplayName string `json:"displayName"`
	} `json:"location"`
	OnlineMeeting *struct {
		JoinURL string `json:"joinUrl"`
	} `json:"onlineMeeting"`
}

// Events uses calendarView (recurrences expanded) with times in UTC.
func (m *microsoft) Events(ctx context.Context, client *http.Client, from, to time.Time) ([]providerEvent, error) {
	q := url.Values{
		"startDateTime": {from.UTC().Format(time.RFC3339)},
		"endDateTime":   {to.UTC().Format(time.RFC3339)},
		"$top":          {"250"},
		"$orderby":      {"start/dateTime"},
		"$select":       {"id,subject,isAllDay,isCancelled,showAs,webLink,start,end,location,onlineMeeting"},
	}
	next := m.cfg.GraphURL + "/me/calendarView?" + q.Encode()
	var out []providerEvent
	for page := 0; page < 24 && next != ""; page++ {
		var p struct {
			Value    []graphEvent `json:"value"`
			NextLink string       `json:"@odata.nextLink"`
		}
		if err := getJSON(ctx, client, next, &p, "Prefer", `outlook.timezone="UTC"`); err != nil {
			return nil, err
		}
		for _, e := range p.Value {
			if e.IsCancelled {
				continue
			}
			if ev, ok := graphToEvent(e); ok {
				out = append(out, ev)
			}
		}
		next = p.NextLink
	}
	return out, nil
}

// Graph returns "2026-10-12T09:00:00.0000000" (no zone; UTC via the Prefer header).
func parseGraphTime(s string) (time.Time, error) {
	return time.Parse("2006-01-02T15:04:05.9999999", s)
}

func graphToEvent(e graphEvent) (providerEvent, bool) {
	start, err1 := parseGraphTime(e.Start.DateTime)
	end, err2 := parseGraphTime(e.End.DateTime)
	if err1 != nil || err2 != nil {
		return providerEvent{}, false
	}
	ev := providerEvent{
		ID: e.ID, Title: e.Subject, Start: start, End: end, AllDay: e.IsAllDay,
		Location: e.Location.DisplayName, Link: e.WebLink,
		Busy: !e.IsAllDay && e.ShowAs != "free",
	}
	if e.OnlineMeeting != nil {
		ev.MeetingURL = e.OnlineMeeting.JoinURL
	}
	return ev, true
}

// Revoke: Microsoft has no per-token revoke endpoint for this flow; deleting
// the stored token is enough (the person can also remove the app in their account).
func (m *microsoft) Revoke(context.Context, string) {}
