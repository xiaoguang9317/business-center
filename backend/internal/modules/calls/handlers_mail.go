package calls

import (
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/httpx"
)

// mailConnection loads a connection that granted read-only Gmail access.
func (m *Module) mailConnection(w http.ResponseWriter, r *http.Request) (Connection, *http.Client, bool) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "mailbox not found")
		return Connection{}, nil, false
	}
	c, err := m.store.Connection(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "mailbox")
		return Connection{}, nil, false
	}
	if c.Provider != "google" || !c.Mail {
		httpx.Error(w, 400, c.PersonName+" hasn't granted mail access — send them a new link with Gmail access")
		return Connection{}, nil, false
	}
	client, _, err := m.clientFor(r.Context(), c)
	if err != nil {
		httpx.Error(w, 502, err.Error())
		return Connection{}, nil, false
	}
	return c, client, true
}

func (m *Module) mailError(w http.ResponseWriter, c Connection, err error) {
	switch {
	case isAuthError(err):
		m.tokens.forget(c.ID)
		httpx.Error(w, 502, errProviderAuth.Error())
	case isStatus(err, http.StatusForbidden):
		httpx.Error(w, 502, "Google refused mail access for "+c.PersonName+" — ask them to reconnect with Gmail access")
	case isStatus(err, http.StatusNotFound):
		httpx.Error(w, 404, "message not found")
	default:
		slog.Warn("gmail", "err", err)
		httpx.Error(w, 502, "couldn't reach Gmail, try again")
	}
}

// listMail searches a connected Gmail (Gmail search syntax, e.g. from:jane@x.com).
func (m *Module) listMail(w http.ResponseWriter, r *http.Request) {
	c, client, ok := m.mailConnection(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	max := 25
	if v, err := strconv.Atoi(q.Get("limit")); err == nil && v > 0 && v <= 50 {
		max = v
	}
	query := strings.TrimSpace(q.Get("q"))
	if len(query) > 500 {
		httpx.Error(w, 400, "search is too long")
		return
	}
	list, next, err := m.google.gmailList(r.Context(), client, query, q.Get("page"), max)
	if err != nil {
		m.mailError(w, c, err)
		return
	}
	if list == nil {
		list = []MailSummary{}
	}
	httpx.JSON(w, 200, map[string]any{"messages": list, "next_page": next})
}

// getMail returns one message. Reads are logged: mailboxes are sensitive.
func (m *Module) getMail(w http.ResponseWriter, r *http.Request) {
	c, client, ok := m.mailConnection(w, r)
	if !ok {
		return
	}
	msgID := r.PathValue("msg")
	if msgID == "" || len(msgID) > 64 {
		httpx.Error(w, 404, "message not found")
		return
	}
	msg, err := m.google.gmailGet(r.Context(), client, msgID)
	if err != nil {
		m.mailError(w, c, err)
		return
	}
	slog.Info("mail read", "mailbox", c.Email, "message", msgID, "by", authz.FromContext(r.Context()).Username)
	httpx.JSON(w, 200, msg)
}
