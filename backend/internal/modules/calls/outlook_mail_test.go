package calls

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"golang.org/x/oauth2"
)

func TestOutlookMail(t *testing.T) {
	var lastQuery string
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1.0/me/messages", func(w http.ResponseWriter, r *http.Request) {
		lastQuery = r.URL.RawQuery
		if r.URL.Query().Get("page") == "2" {
			json.NewEncoder(w).Encode(map[string]any{"value": []map[string]any{
				{"id": "m3", "subject": "Older", "receivedDateTime": "2026-10-10T08:00:00Z", "isRead": true},
			}})
			return
		}
		json.NewEncoder(w).Encode(map[string]any{
			"value": []map[string]any{
				{"id": "m1", "conversationId": "c1", "subject": "Offer letter", "bodyPreview": " Please find attached ",
					"receivedDateTime": "2026-10-12T07:00:00Z", "isRead": false, "hasAttachments": true,
					"from":         map[string]any{"emailAddress": map[string]string{"name": "Jane Smith", "address": "jane@example.com"}},
					"toRecipients": []map[string]any{{"emailAddress": map[string]string{"name": "omar@contoso.com", "address": "omar@contoso.com"}}}},
				{"id": "m2", "subject": "Lunch?", "receivedDateTime": "2026-10-11T07:00:00Z", "isRead": true},
			},
			"@odata.nextLink": "http://" + r.Host + "/v1.0/me/messages?page=2",
		})
	})
	mux.HandleFunc("GET /v1.0/me/messages/m1", func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.URL.Query().Get("$select"), "body") {
			t.Error("message must select the body")
		}
		json.NewEncoder(w).Encode(map[string]any{
			"id": "m1", "subject": "Offer letter", "receivedDateTime": "2026-10-12T07:00:00Z", "hasAttachments": true,
			"from":         map[string]any{"emailAddress": map[string]string{"name": "Jane Smith", "address": "jane@example.com"}},
			"ccRecipients": []map[string]any{{"emailAddress": map[string]string{"name": "HR", "address": "hr@contoso.com"}}},
			"body":         map[string]string{"contentType": "html", "content": "<p>Welcome aboard</p>"},
		})
	})
	mux.HandleFunc("GET /v1.0/me/messages/m1/attachments", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]any{"value": []map[string]any{
			{"name": "Offer.pdf", "isInline": false},
			{"name": "logo.png", "isInline": true},
		}})
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.CloseClientConnections)

	box := outlookBox{ms: newMicrosoft(MicrosoftConfig{ClientID: "a", ClientSecret: "b", RedirectURL: "c", GraphURL: srv.URL + "/v1.0"}), client: srv.Client()}
	ctx := context.Background()

	list, next, err := box.List(ctx, "", "", 25)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(lastQuery, "orderby=receivedDateTime") || strings.Contains(lastQuery, "search") {
		t.Errorf("newest-first listing query = %s", lastQuery)
	}
	if len(list) != 2 || list[0].From != "Jane Smith <jane@example.com>" || list[0].To != "omar@contoso.com" ||
		!list[0].Unread || !list[0].Attachments || list[0].Snippet != "Please find attached" || list[1].Unread {
		t.Fatalf("summaries: %+v", list)
	}
	more, next2, err := box.List(ctx, "", next, 25)
	if err != nil || len(more) != 1 || next2 != "" {
		t.Fatalf("next page: %+v %q %v", more, next2, err)
	}
	if _, _, err := box.List(ctx, "", "https://evil.example/steal", 25); !errors.Is(err, errBadPage) {
		t.Fatalf("foreign next link must be refused, got %v", err)
	}

	box.List(ctx, `from:jane@example.com "offer"`, "", 25)
	if !strings.Contains(lastQuery, "%24search=%22from%3Ajane%40example.com+%5C%22offer%5C%22%22") || strings.Contains(lastQuery, "orderby") {
		t.Errorf("search query = %s", lastQuery)
	}

	msg, err := box.Get(ctx, "m1")
	if err != nil {
		t.Fatal(err)
	}
	if msg.HTML != "<p>Welcome aboard</p>" || msg.Cc != "HR <hr@contoso.com>" || len(msg.Attachments) != 1 || msg.Attachments[0] != "Offer.pdf" {
		t.Fatalf("message: %+v", msg)
	}
	if _, err := box.Get(ctx, "nope"); !isStatus(err, http.StatusNotFound) {
		t.Fatalf("missing message: %v", err)
	}
}

func TestMicrosoftGrantedMail(t *testing.T) {
	m := newMicrosoft(MicrosoftConfig{ClientID: "a", ClientSecret: "b", RedirectURL: "c"})
	for scope, want := range map[string][2]bool{
		"openid offline_access User.Read Calendars.Read Mail.Read":                    {true, true},
		"https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/User.Read": {false, true},
		"https://graph.microsoft.com/Calendars.Read offline_access":                   {true, false},
	} {
		cal, mail := m.Granted(tokenWithScope(scope))
		if cal != want[0] || mail != want[1] {
			t.Errorf("%q: calendar=%v mail=%v, want %v", scope, cal, mail, want)
		}
	}
}

func tokenWithScope(scope string) *oauth2.Token {
	return (&oauth2.Token{AccessToken: "a"}).WithExtra(map[string]any{"scope": scope})
}
