package app

import (
	"context"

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
