package calls

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/httpx"
)

type imapInput struct {
	PersonName string `json:"person_name"`
	Email      string `json:"email"`
	IMAPLogin
}

// saveIMAP checks the login against the server, then stores the mailbox.
// Adding the same account again (same user on the same server) updates it.
func (m *Module) saveIMAP(w http.ResponseWriter, r *http.Request, in imapInput, by *string) (string, bool) {
	in.PersonName = strings.TrimSpace(in.PersonName)
	in.Email = strings.TrimSpace(in.Email)
	if in.PersonName == "" || len(in.PersonName) > 120 {
		httpx.Error(w, 400, "name is required (max 120 characters)")
		return "", false
	}
	if err := in.IMAPLogin.normalize(); err != nil {
		httpx.Error(w, 400, err.Error())
		return "", false
	}
	if in.Email == "" && strings.Contains(in.Username, "@") {
		in.Email = in.Username
	}
	if len(in.Email) > 200 || (in.Email != "" && !strings.Contains(in.Email, "@")) {
		httpx.Error(w, 400, "email looks invalid")
		return "", false
	}
	if err := testIMAP(r.Context(), in.IMAPLogin); err != nil {
		var le *imapLoginError
		if errors.As(err, &le) {
			httpx.Error(w, 400, "the mail server rejected the login: "+le.msg+" — for QQ, 163, 126 and Yahoo mail use the authorization code (app password), not your normal password, and make sure IMAP is turned on in the mailbox settings")
			return "", false
		}
		httpx.Error(w, 400, err.Error())
		return "", false
	}
	sealed, err := m.sealIMAPLogin(in.IMAPLogin)
	if err != nil {
		httpx.StoreError(w, err, "mailbox")
		return "", false
	}
	id, err := m.store.UpsertConnection(r.Context(), NewConnection{
		Provider: "imap", PersonName: in.PersonName, Email: in.Email,
		AccountID: strings.ToLower(in.Username) + "@" + in.IMAPLogin.server(), Credentials: sealed,
		Calendar: false, Mail: true, Server: in.IMAPLogin.server(), By: by,
	})
	if err != nil {
		httpx.StoreError(w, err, "mailbox")
		return "", false
	}
	slog.Info("mailbox connected", "person", in.PersonName, "provider", "imap", "server", in.IMAPLogin.server(), "email", in.Email)
	return id, true
}

// addIMAP: a manager adds a mailbox directly (e.g. a shared company inbox).
func (m *Module) addIMAP(w http.ResponseWriter, r *http.Request) {
	var in imapInput
	if !httpx.Decode(w, r, &in) {
		return
	}
	by := authz.FromContext(r.Context()).ID
	id, ok := m.saveIMAP(w, r, in, &by)
	if !ok {
		return
	}
	c, err := m.store.Connection(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "mailbox")
		return
	}
	httpx.JSON(w, 201, c)
}

// inviteIMAP: the invited person signs in to their own mailbox from the
// connect page, so nobody else has to handle their password.
func (m *Module) inviteIMAP(w http.ResponseWriter, r *http.Request) {
	if !m.limit.Allow(httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many requests")
		return
	}
	inv, st, err := m.lookupInvite(r, r.PathValue("token"))
	if err != nil {
		httpx.StoreError(w, err, "invite")
		return
	}
	if st != inviteValid {
		httpx.Error(w, 410, "this link is no longer valid — ask for a new one")
		return
	}
	if !inv.WantMail {
		httpx.Error(w, 400, "this link is for sharing a calendar, not a mailbox")
		return
	}
	var in imapInput
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.PersonName = inv.PersonName
	id, ok := m.saveIMAP(w, r, in, nil)
	if !ok {
		return
	}
	m.store.MarkInviteUsed(r.Context(), inv.ID, id)
	httpx.JSON(w, 200, map[string]string{"status": "connected", "name": inv.PersonName})
}
