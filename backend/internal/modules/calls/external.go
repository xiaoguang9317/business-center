package calls

import (
	"context"
	"errors"
	"strings"
	"time"
)

// What other modules may use (wired in internal/app, so modules don't
// import each other): the list of shared mailboxes and a subject search.

// MailboxInfo describes a connected mailbox.
type MailboxInfo struct {
	ID       string
	Person   string
	Email    string
	Provider string // google | microsoft | imap
	Status   string // active | error
}

// Mailboxes lists every connection that shares its mailbox.
func (m *Module) Mailboxes(ctx context.Context) ([]MailboxInfo, error) {
	cs, err := m.store.Connections(ctx)
	if err != nil {
		return nil, err
	}
	out := []MailboxInfo{}
	for _, c := range cs {
		if c.Mail {
			out = append(out, MailboxInfo{ID: c.ID, Person: c.PersonName, Email: c.Email, Provider: c.Provider, Status: c.Status})
		}
	}
	return out, nil
}

// SearchSubjects finds messages whose subject contains any of words,
// received since the given day, newest first, in the provider's own search
// language. page continues a previous call ("" = first page).
func (m *Module) SearchSubjects(ctx context.Context, connectionID string, words []string, since time.Time, page string, limit int) ([]MailSummary, string, error) {
	c, err := m.store.Connection(ctx, connectionID)
	if err != nil {
		return nil, "", err
	}
	if !c.Mail {
		return nil, "", errors.New(c.PersonName + " hasn't shared their mailbox")
	}
	box, err := m.mailboxFor(ctx, c)
	if err != nil {
		return nil, "", err
	}
	list, next, err := box.List(ctx, subjectQuery(c.Provider, words, since), page, limit)
	if err != nil && c.Provider != "imap" && isAuthError(err) {
		m.tok().forget(c.ID)
		err = grantError(err)
	}
	return list, next, err
}

func subjectQuery(provider string, words []string, since time.Time) string {
	quoted := make([]string, len(words))
	for i, w := range words {
		if strings.ContainsAny(w, " \t") {
			w = `"` + w + `"`
		}
		quoted[i] = w
	}
	switch provider {
	case "microsoft": // KQL
		terms := make([]string, len(quoted))
		for i, w := range quoted {
			terms[i] = "subject:" + w
		}
		return "(" + strings.Join(terms, " OR ") + ") AND received>=" + since.Format("2006-01-02")
	case "imap":
		terms := make([]string, len(words))
		for i, w := range words {
			terms[i] = "subject:" + strings.ReplaceAll(w, " ", "") + " after:" + since.Format("2006/01/02")
		}
		return strings.Join(terms, " OR ")
	default: // Gmail
		return "subject:(" + strings.Join(quoted, " OR ") + ") after:" + since.Format("2006/01/02")
	}
}
