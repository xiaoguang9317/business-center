package calls

import (
	"context"
	"encoding/base64"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Read-only Gmail access through the Gmail API.

type MailSummary struct {
	ID          string    `json:"id"`
	ThreadID    string    `json:"thread_id"`
	From        string    `json:"from"`
	To          string    `json:"to"`
	Subject     string    `json:"subject"`
	Snippet     string    `json:"snippet"`
	Date        time.Time `json:"date"`
	Unread      bool      `json:"unread"`
	Attachments bool      `json:"attachments"`
}

type MailMessage struct {
	MailSummary
	Cc          string   `json:"cc"`
	Text        string   `json:"text"`
	HTML        string   `json:"html"`
	Attachments []string `json:"attachment_names"`
}

type gmailPart struct {
	MimeType string `json:"mimeType"`
	Filename string `json:"filename"`
	Headers  []struct {
		Name  string `json:"name"`
		Value string `json:"value"`
	} `json:"headers"`
	Body struct {
		Data string `json:"data"`
		Size int    `json:"size"`
	} `json:"body"`
	Parts []gmailPart `json:"parts"`
}

type gmailMessage struct {
	ID           string    `json:"id"`
	ThreadID     string    `json:"threadId"`
	LabelIDs     []string  `json:"labelIds"`
	Snippet      string    `json:"snippet"`
	InternalDate string    `json:"internalDate"` // ms since epoch
	Payload      gmailPart `json:"payload"`
}

func (p gmailPart) header(name string) string {
	for _, h := range p.Headers {
		if strings.EqualFold(h.Name, name) {
			return h.Value
		}
	}
	return ""
}

func (m gmailMessage) summary() MailSummary {
	s := MailSummary{
		ID: m.ID, ThreadID: m.ThreadID, Snippet: htmlUnescape(m.Snippet),
		From: m.Payload.header("From"), To: m.Payload.header("To"), Subject: m.Payload.header("Subject"),
	}
	if ms, err := strconv.ParseInt(m.InternalDate, 10, 64); err == nil {
		s.Date = time.UnixMilli(ms).UTC()
	}
	for _, l := range m.LabelIDs {
		if l == "UNREAD" {
			s.Unread = true
		}
	}
	var walk func(gmailPart)
	walk = func(p gmailPart) {
		if p.Filename != "" {
			s.Attachments = true
		}
		for _, c := range p.Parts {
			walk(c)
		}
	}
	walk(m.Payload)
	return s
}

// gmailList searches the mailbox (Gmail search syntax) and returns message
// summaries plus the next page token.
func (g *google) gmailList(ctx context.Context, client *http.Client, query, pageToken string, max int) ([]MailSummary, string, error) {
	q := url.Values{"maxResults": {strconv.Itoa(max)}}
	if query != "" {
		q.Set("q", query)
	}
	if pageToken != "" {
		q.Set("pageToken", pageToken)
	}
	var list struct {
		Messages []struct {
			ID string `json:"id"`
		} `json:"messages"`
		NextPageToken string `json:"nextPageToken"`
	}
	if err := getJSON(ctx, client, g.cfg.APIURL+"/gmail/v1/users/me/messages?"+q.Encode(), &list); err != nil {
		return nil, "", err
	}

	// fetch headers for each message in parallel (the list call only returns ids)
	out := make([]MailSummary, len(list.Messages))
	errs := make([]error, len(list.Messages))
	var wg sync.WaitGroup
	sem := make(chan struct{}, 8)
	meta := url.Values{"format": {"metadata"}, "metadataHeaders": {"From", "To", "Subject", "Date"}}
	for i, msg := range list.Messages {
		wg.Add(1)
		go func(i int, id string) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			var m gmailMessage
			errs[i] = getJSON(ctx, client, g.cfg.APIURL+"/gmail/v1/users/me/messages/"+url.PathEscape(id)+"?"+meta.Encode(), &m)
			out[i] = m.summary()
		}(i, msg.ID)
	}
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			return nil, "", err
		}
	}
	return out, list.NextPageToken, nil
}

// gmailGet returns one message with its text and HTML bodies.
func (g *google) gmailGet(ctx context.Context, client *http.Client, id string) (MailMessage, error) {
	var m gmailMessage
	if err := getJSON(ctx, client, g.cfg.APIURL+"/gmail/v1/users/me/messages/"+url.PathEscape(id)+"?format=full", &m); err != nil {
		return MailMessage{}, err
	}
	msg := MailMessage{MailSummary: m.summary(), Cc: m.Payload.header("Cc")}
	var walk func(gmailPart)
	walk = func(p gmailPart) {
		switch {
		case p.Filename != "":
			msg.Attachments = append(msg.Attachments, p.Filename)
		case p.MimeType == "text/plain" && msg.Text == "":
			msg.Text = decodeB64URL(p.Body.Data)
		case p.MimeType == "text/html" && msg.HTML == "":
			msg.HTML = decodeB64URL(p.Body.Data)
		}
		for _, c := range p.Parts {
			walk(c)
		}
	}
	walk(m.Payload)
	if msg.Attachments == nil {
		msg.Attachments = []string{}
	}
	return msg, nil
}

func decodeB64URL(s string) string {
	b, err := base64.URLEncoding.DecodeString(s)
	if err != nil {
		b, err = base64.RawURLEncoding.DecodeString(s)
		if err != nil {
			return ""
		}
	}
	return string(b)
}

var unescaper = strings.NewReplacer("&amp;", "&", "&lt;", "<", "&gt;", ">", "&quot;", `"`, "&#39;", "'")

func htmlUnescape(s string) string { return unescaper.Replace(s) }
