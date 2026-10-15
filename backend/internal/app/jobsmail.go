package app

import (
	"context"
	"time"

	"businesscenter/internal/modules/calls"
	"businesscenter/internal/modules/jobs"
)

// jobsMail lets the Job Applications module read the Call Manager's
// mailboxes without either module importing the other.
type jobsMail struct{ calls *calls.Module }

func (a jobsMail) Mailboxes(ctx context.Context) ([]jobs.Mailbox, error) {
	list, err := a.calls.Mailboxes(ctx)
	out := make([]jobs.Mailbox, len(list))
	for i, b := range list {
		out[i] = jobs.Mailbox{ID: b.ID, Person: b.Person, Email: b.Email, Provider: b.Provider, Status: b.Status}
	}
	return out, err
}

func (a jobsMail) SearchSubjects(ctx context.Context, id string, words []string, since time.Time, page string, limit int) ([]jobs.Mail, string, error) {
	list, next, err := a.calls.SearchSubjects(ctx, id, words, since, page, limit)
	out := make([]jobs.Mail, len(list))
	for i, m := range list {
		out[i] = jobs.Mail{ID: m.ID, From: m.From, Subject: m.Subject, Snippet: m.Snippet, Date: m.Date}
	}
	return out, next, err
}
