package calls

import (
	"context"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Read-only Outlook / Microsoft 365 mail through Microsoft Graph (Mail.Read).

type graphRecipient struct {
	EmailAddress struct {
		Name    string `json:"name"`
		Address string `json:"address"`
	} `json:"emailAddress"`
}

func (r graphRecipient) String() string {
	if r.EmailAddress.Name != "" && r.EmailAddress.Name != r.EmailAddress.Address {
		return r.EmailAddress.Name + " <" + r.EmailAddress.Address + ">"
	}
	return r.EmailAddress.Address
}

func joinRecipients(rs []graphRecipient) string {
	out := make([]string, len(rs))
	for i, r := range rs {
		out[i] = r.String()
	}
	return strings.Join(out, ", ")
}

type graphMessage struct {
	ID               string           `json:"id"`
	ConversationID   string           `json:"conversationId"`
	Subject          string           `json:"subject"`
	BodyPreview      string           `json:"bodyPreview"`
	ReceivedDateTime time.Time        `json:"receivedDateTime"`
	IsRead           bool             `json:"isRead"`
	HasAttachments   bool             `json:"hasAttachments"`
	From             *graphRecipient  `json:"from"`
	ToRecipients     []graphRecipient `json:"toRecipients"`
	CcRecipients     []graphRecipient `json:"ccRecipients"`
	Body             *struct {
		ContentType string `json:"contentType"` // html | text
		Content     string `json:"content"`
	} `json:"body"`
}

func (g graphMessage) summary() MailSummary {
	s := MailSummary{
		ID: g.ID, ThreadID: g.ConversationID, Subject: g.Subject, Snippet: strings.TrimSpace(g.BodyPreview),
		To: joinRecipients(g.ToRecipients), Date: g.ReceivedDateTime.UTC(), Unread: !g.IsRead, Attachments: g.HasAttachments,
	}
	if g.From != nil {
		s.From = g.From.String()
	}
	return s
}

const graphMailFields = "id,conversationId,subject,bodyPreview,receivedDateTime,isRead,hasAttachments,from,toRecipients"

type outlookBox struct {
	ms     *microsoft
	client *http.Client
}

// List returns the newest messages, or those matching a KQL search
// (e.g. from:jane@x.com). page is the @odata.nextLink of the previous page.
func (b outlookBox) List(ctx context.Context, query, page string, max int) ([]MailSummary, string, error) {
	next := page
	if next != "" {
		// only follow links back to Graph itself
		if !strings.HasPrefix(next, b.ms.cfg.GraphURL+"/") {
			return nil, "", errBadPage
		}
	} else {
		q := url.Values{"$top": {strconv.Itoa(max)}, "$select": {graphMailFields}}
		if query != "" {
			q.Set("$search", `"`+strings.ReplaceAll(query, `"`, `\"`)+`"`)
		} else {
			q.Set("$orderby", "receivedDateTime desc")
		}
		next = b.ms.cfg.GraphURL + "/me/messages?" + q.Encode()
	}
	var p struct {
		Value    []graphMessage `json:"value"`
		NextLink string         `json:"@odata.nextLink"`
	}
	if err := getJSON(ctx, b.client, next, &p); err != nil {
		return nil, "", err
	}
	out := make([]MailSummary, len(p.Value))
	for i, m := range p.Value {
		out[i] = m.summary()
	}
	return out, p.NextLink, nil
}

func (b outlookBox) Get(ctx context.Context, id string) (MailMessage, error) {
	base := b.ms.cfg.GraphURL + "/me/messages/" + url.PathEscape(id)
	var g graphMessage
	q := url.Values{"$select": {graphMailFields + ",ccRecipients,body"}}
	if err := getJSON(ctx, b.client, base+"?"+q.Encode(), &g); err != nil {
		return MailMessage{}, err
	}
	msg := MailMessage{MailSummary: g.summary(), Cc: joinRecipients(g.CcRecipients), Attachments: []string{}}
	if g.Body != nil {
		if strings.EqualFold(g.Body.ContentType, "html") {
			msg.HTML = g.Body.Content
		} else {
			msg.Text = g.Body.Content
		}
	}
	if g.HasAttachments {
		var a struct {
			Value []struct {
				Name     string `json:"name"`
				IsInline bool   `json:"isInline"`
			} `json:"value"`
		}
		if err := getJSON(ctx, b.client, base+"/attachments?$select=name,isInline", &a); err == nil {
			for _, f := range a.Value {
				if !f.IsInline && f.Name != "" {
					msg.Attachments = append(msg.Attachments, f.Name)
				}
			}
		}
	}
	return msg, nil
}
