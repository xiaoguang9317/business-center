package calls

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"golang.org/x/oauth2"
)

func newFakeMicrosoft(t *testing.T) (*httptest.Server, *microsoft) {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /token", func(w http.ResponseWriter, r *http.Request) {
		r.ParseForm()
		w.Header().Set("Content-Type", "application/json")
		switch r.Form.Get("grant_type") {
		case "authorization_code":
			json.NewEncoder(w).Encode(map[string]any{"access_token": "at-ms", "refresh_token": "rt-ms-1", "expires_in": 3600, "token_type": "Bearer",
				"scope": "openid profile email offline_access User.Read Calendars.Read"})
		case "refresh_token":
			// Microsoft rotates the refresh token on every refresh
			json.NewEncoder(w).Encode(map[string]any{"access_token": "at-ms", "refresh_token": "rt-ms-2", "expires_in": 3600, "token_type": "Bearer"})
		}
	})
	mux.HandleFunc("GET /v1.0/me", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]string{"id": "ms-42", "displayName": "Omar", "userPrincipalName": "omar@contoso.com"})
	})
	mux.HandleFunc("GET /v1.0/me/calendarView", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Prefer") != `outlook.timezone="UTC"` {
			t.Error("calendarView must ask for UTC times")
		}
		if r.URL.Query().Get("page") == "" {
			json.NewEncoder(w).Encode(map[string]any{
				"value": []map[string]any{
					{"id": "e1", "subject": "Sprint planning", "showAs": "busy", "webLink": "https://outlook.office.com/x",
						"start": map[string]string{"dateTime": "2026-10-12T07:00:00.0000000"}, "end": map[string]string{"dateTime": "2026-10-12T08:30:00.0000000"},
						"location": map[string]string{"displayName": "Teams"}, "onlineMeeting": map[string]string{"joinUrl": "https://teams.microsoft.com/l/x"}},
					{"id": "e2", "subject": "Cancelled", "isCancelled": true,
						"start": map[string]string{"dateTime": "2026-10-12T09:00:00.0000000"}, "end": map[string]string{"dateTime": "2026-10-12T10:00:00.0000000"}},
				},
				"@odata.nextLink": "http://" + r.Host + "/v1.0/me/calendarView?page=2",
			})
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"value": []map[string]any{
			{"id": "e3", "subject": "Lunch block", "showAs": "free",
				"start": map[string]string{"dateTime": "2026-10-12T10:00:00.0000000"}, "end": map[string]string{"dateTime": "2026-10-12T11:00:00.0000000"}},
			{"id": "e4", "subject": "Company holiday", "isAllDay": true, "showAs": "oof",
				"start": map[string]string{"dateTime": "2026-10-16T00:00:00.0000000"}, "end": map[string]string{"dateTime": "2026-10-17T00:00:00.0000000"}},
		}})
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.CloseClientConnections)
	return srv, newMicrosoft(MicrosoftConfig{
		ClientID: "ms-cid", ClientSecret: "ms-secret", RedirectURL: "http://app/api/calls/oauth/microsoft/callback",
		AuthURL: srv.URL + "/authorize", TokenURL: srv.URL + "/token", GraphURL: srv.URL + "/v1.0",
	})
}

func TestMicrosoftDefaultsToCommonTenant(t *testing.T) {
	m := newMicrosoft(MicrosoftConfig{ClientID: "a", ClientSecret: "b", RedirectURL: "c"})
	if !strings.Contains(m.oauth.Endpoint.AuthURL, "/common/oauth2/v2.0/authorize") {
		t.Fatalf("auth url = %s", m.oauth.Endpoint.AuthURL)
	}
	scope := func(want wants) string {
		u, _ := url.Parse(m.AuthCodeURL("s", "omar@contoso.com", want))
		return u.Query().Get("scope")
	}
	if s := scope(wants{Calendar: true}); !strings.Contains(s, "Calendars.Read") || !strings.Contains(s, "offline_access") || strings.Contains(s, "Mail.") {
		t.Fatalf("scope = %q (calendar only, with offline access)", s)
	}
	if s := scope(wants{Mail: true}); !strings.Contains(s, "Mail.Read") || strings.Contains(s, "Calendars.") || !strings.Contains(s, "offline_access") {
		t.Fatalf("scope = %q (mail only, with offline access)", s)
	}
}

func TestMicrosoftFlowAndEvents(t *testing.T) {
	_, m := newFakeMicrosoft(t)
	ctx := context.Background()
	tok, err := exchange(t, m, "code")
	if err != nil {
		t.Fatal(err)
	}
	if cal, mail := m.Granted(tok); !cal || mail {
		t.Fatalf("granted cal=%v mail=%v", cal, mail)
	}
	acct, err := m.Identify(ctx, m.OAuth().Client(context.WithValue(ctx, oauth2.HTTPClient, m.HTTP()), tok))
	if err != nil || acct.ID != "ms-42" || acct.Email != "omar@contoso.com" {
		t.Fatalf("identify = %+v, %v (falls back to userPrincipalName)", acct, err)
	}

	var rotated string
	client := newTokens().client(ctx, m, "conn-ms", "rt-ms-1", func(s string) { rotated = s })
	from := time.Date(2026, 10, 12, 0, 0, 0, 0, time.UTC)
	events, err := m.Events(ctx, client, from, from.AddDate(0, 0, 7))
	if err != nil {
		t.Fatal(err)
	}
	if rotated != "rt-ms-2" {
		t.Fatalf("rotated refresh token not saved (got %q)", rotated)
	}
	if len(events) != 3 {
		t.Fatalf("got %d events, want 3 (cancelled skipped, nextLink followed)", len(events))
	}
	e := events[0]
	if e.Start != time.Date(2026, 10, 12, 7, 0, 0, 0, time.UTC) || !e.Busy || e.MeetingURL == "" || e.Location != "Teams" {
		t.Fatalf("event = %+v", e)
	}
	if events[1].Busy {
		t.Fatal("showAs=free must not be busy")
	}
	if !events[2].AllDay || events[2].Start != time.Date(2026, 10, 16, 0, 0, 0, 0, time.UTC) {
		t.Fatalf("all-day = %+v", events[2])
	}
}
