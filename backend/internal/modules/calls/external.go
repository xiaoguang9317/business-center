package calls

import "context"

// What other modules may use (wired in internal/app, so modules don't
// import each other): the list of shared mailboxes.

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
