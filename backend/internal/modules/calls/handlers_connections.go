package calls

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"golang.org/x/oauth2"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

const (
	inviteTTL = 7 * 24 * time.Hour
	stateTTL  = 15 * time.Minute
)

func randomToken() string {
	b := make([]byte, 32)
	rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

func hashToken(t string) []byte {
	h := sha256.Sum256([]byte(t))
	return h[:]
}

// providerStatus tells the UI which sign-in buttons to offer.
func (m *Module) providerStatus() map[string]bool {
	out := map[string]bool{}
	for id, p := range m.providers {
		out[id] = p.Enabled()
	}
	return out
}

func (m *Module) config(w http.ResponseWriter, _ *http.Request) {
	httpx.JSON(w, 200, map[string]any{
		"providers":              m.providerStatus(),
		"google_configured":      m.google.Enabled(),
		"google_redirect_url":    m.google.cfg.RedirectURL,
		"microsoft_redirect_url": m.providers["microsoft"].OAuth().RedirectURL,
		"redirect_url":           m.google.cfg.RedirectURL,
		"app_url":                m.appURL,
	})
}

// clientFor returns an authorised HTTP client for a connection's provider.
// Rotated refresh tokens are sealed and saved as they arrive.
func (m *Module) clientFor(ctx context.Context, c Connection) (*http.Client, provider, error) {
	p, ok := m.providers[c.Provider]
	if !ok || !p.Enabled() {
		return nil, nil, errors.New(providerLabel(c.Provider) + " sign-in is not configured on the server")
	}
	refresh, err := m.sealer.Open(c.RefreshToken)
	if err != nil {
		return nil, nil, errors.New("stored credentials can't be decrypted (was the secret key changed?) — reconnect this calendar")
	}
	id := c.ID
	rotate := func(newRefresh string) {
		if sealed, err := m.sealer.Seal([]byte(newRefresh)); err == nil {
			if err := m.store.UpdateRefreshToken(context.Background(), id, sealed); err != nil {
				slog.Warn("save rotated refresh token", "err", err)
			}
		}
	}
	return m.tokens.client(ctx, p, c.ID, string(refresh), rotate), p, nil
}

func providerLabel(id string) string {
	if id == "microsoft" {
		return "Microsoft"
	}
	return "Google"
}

// ---- connections ----

func (m *Module) listConnections(w http.ResponseWriter, r *http.Request) {
	cs, err := m.store.Connections(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "connections")
		return
	}
	if cs == nil {
		cs = []Connection{}
	}
	httpx.JSON(w, 200, cs)
}

func (m *Module) updateConnection(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "calendar not found")
		return
	}
	var in struct {
		PersonName string `json:"person_name"`
		Color      int    `json:"color"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.PersonName = strings.TrimSpace(in.PersonName)
	if in.PersonName == "" || len(in.PersonName) > 120 {
		httpx.Error(w, 400, "name is required (max 120 characters)")
		return
	}
	if in.Color < 0 || in.Color >= paletteSize {
		httpx.Error(w, 400, "unknown color")
		return
	}
	if err := m.store.UpdateConnection(r.Context(), id, in.PersonName, in.Color); err != nil {
		httpx.StoreError(w, err, "calendar")
		return
	}
	c, err := m.store.Connection(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "calendar")
		return
	}
	httpx.JSON(w, 200, c)
}

// deleteConnection removes the calendar and revokes the grant where the
// provider supports it. Interviews linked to it keep the interviewer's name.
func (m *Module) deleteConnection(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "calendar not found")
		return
	}
	ctx := r.Context()
	c, err := m.store.Connection(ctx, id)
	if err != nil {
		httpx.StoreError(w, err, "calendar")
		return
	}
	m.store.db.Exec(ctx, `UPDATE interviews SET interviewer_name = $2 WHERE connection_id = $1`, id, c.PersonName)
	if err := m.store.DeleteConnection(ctx, id); err != nil {
		httpx.StoreError(w, err, "calendar")
		return
	}
	m.tokens.forget(id)
	if p, ok := m.providers[c.Provider]; ok {
		if tok, err := m.sealer.Open(c.RefreshToken); err == nil {
			p.Revoke(ctx, string(tok))
		}
	}
	slog.Info("calendar disconnected", "person", c.PersonName, "provider", c.Provider, "by", authz.FromContext(ctx).Username)
	httpx.NoContent(w)
}

// ---- invites ----

type inviteView struct {
	Invite
	URL string `json:"url"`
}

func (m *Module) inviteURL(token string) string { return m.appURL + "/connect/" + token }

func (m *Module) view(i Invite) inviteView {
	v := inviteView{Invite: i}
	if tok, err := m.sealer.Open(i.TokenSealed); err == nil {
		v.URL = m.inviteURL(string(tok))
	}
	return v
}

func (m *Module) listInvites(w http.ResponseWriter, r *http.Request) {
	is, err := m.store.PendingInvites(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "invites")
		return
	}
	out := make([]inviteView, len(is))
	for i, inv := range is {
		out[i] = m.view(inv)
	}
	httpx.JSON(w, 200, out)
}

// newInvite stores an invite and returns it with its plain token.
func (m *Module) newInvite(r *http.Request, personName, email string, wantMail, self bool) (Invite, string, error) {
	token := randomToken()
	sealed, err := m.sealer.Seal([]byte(token))
	if err != nil {
		return Invite{}, "", err
	}
	by := authz.FromContext(r.Context()).ID
	ttl := inviteTTL
	if self {
		ttl = stateTTL
	}
	inv, err := m.store.CreateInvite(r.Context(), hashToken(token), sealed, personName, email, wantMail, self, &by, time.Now().Add(ttl))
	return inv, token, err
}

func (m *Module) createInvite(w http.ResponseWriter, r *http.Request) {
	var in struct {
		PersonName string `json:"person_name"`
		Email      string `json:"email"`
		WantMail   bool   `json:"want_mail"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.PersonName = strings.TrimSpace(in.PersonName)
	in.Email = strings.TrimSpace(in.Email)
	if in.PersonName == "" || len(in.PersonName) > 120 {
		httpx.Error(w, 400, "name is required (max 120 characters)")
		return
	}
	if len(in.Email) > 200 || (in.Email != "" && !strings.Contains(in.Email, "@")) {
		httpx.Error(w, 400, "email looks invalid")
		return
	}
	inv, token, err := m.newInvite(r, in.PersonName, in.Email, in.WantMail, false)
	if err != nil {
		httpx.StoreError(w, err, "invite")
		return
	}
	httpx.JSON(w, 201, inviteView{Invite: inv, URL: m.inviteURL(token)})
}

func (m *Module) deleteInvite(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "invite not found")
		return
	}
	if err := m.store.DeleteInvite(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "invite")
		return
	}
	httpx.NoContent(w)
}

// connectSelf lets a signed-in manager connect their own calendar: it makes
// a one-off invite and returns the URL that starts the provider's flow.
func (m *Module) connectSelf(w http.ResponseWriter, r *http.Request) {
	var in struct {
		PersonName string `json:"person_name"`
		Provider   string `json:"provider"`
		WantMail   bool   `json:"want_mail"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	if in.Provider == "" {
		in.Provider = "google"
	}
	p, ok := m.providers[in.Provider]
	if !ok || !p.Enabled() {
		httpx.Error(w, 400, providerLabel(in.Provider)+" sign-in is not configured on the server yet")
		return
	}
	name := strings.TrimSpace(in.PersonName)
	if name == "" {
		name = authz.FromContext(r.Context()).Username
	}
	_, token, err := m.newInvite(r, name, "", in.WantMail && in.Provider == "google", true)
	if err != nil {
		httpx.StoreError(w, err, "invite")
		return
	}
	httpx.JSON(w, 200, map[string]string{"url": "/api/calls/oauth/start?" + url.Values{"token": {token}, "provider": {in.Provider}}.Encode()})
}

// ---- public: connect page + OAuth ----

type inviteStatus string

const (
	inviteValid   inviteStatus = "valid"
	inviteExpired inviteStatus = "expired"
	inviteUsed    inviteStatus = "used"
	inviteMissing inviteStatus = "not_found"
)

func (m *Module) lookupInvite(r *http.Request, token string) (Invite, inviteStatus, error) {
	if len(token) < 20 || len(token) > 100 {
		return Invite{}, inviteMissing, nil
	}
	inv, err := m.store.InviteByTokenHash(r.Context(), hashToken(token))
	switch {
	case errors.Is(err, database.ErrNotFound):
		return inv, inviteMissing, nil
	case err != nil:
		return inv, "", err
	case inv.UsedAt != nil:
		return inv, inviteUsed, nil
	case time.Now().After(inv.ExpiresAt):
		return inv, inviteExpired, nil
	}
	return inv, inviteValid, nil
}

// inviteInfo powers the public "Connect your calendar" page.
func (m *Module) inviteInfo(w http.ResponseWriter, r *http.Request) {
	if !m.limit.Allow(httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many requests")
		return
	}
	inv, st, err := m.lookupInvite(r, r.PathValue("token"))
	if err != nil {
		httpx.StoreError(w, err, "invite")
		return
	}
	out := map[string]any{"status": st, "providers": m.providerStatus(), "google_configured": m.google.Enabled()}
	if st != inviteMissing {
		out["person_name"] = inv.PersonName
		out["email_hint"] = inv.EmailHint
		out["invited_by"] = inv.CreatedBy
		out["expires_at"] = inv.ExpiresAt
		out["want_mail"] = inv.WantMail
	}
	httpx.JSON(w, 200, out)
}

// result sends the browser back to the UI's result page.
func (m *Module) result(w http.ResponseWriter, r *http.Request, status, name string, extra ...string) {
	q := url.Values{"status": {status}}
	if name != "" {
		q.Set("name", name)
	}
	for i := 0; i+1 < len(extra); i += 2 {
		q.Set(extra[i], extra[i+1])
	}
	http.Redirect(w, r, m.appURL+"/connect/result?"+q.Encode(), http.StatusFound)
}

// oauthStart validates the invite and redirects to the chosen provider's consent screen.
func (m *Module) oauthStart(w http.ResponseWriter, r *http.Request) {
	if !m.limit.Allow(httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many requests")
		return
	}
	pid := r.URL.Query().Get("provider")
	if pid == "" {
		pid = "google"
	}
	p, ok := m.providers[pid]
	if !ok || !p.Enabled() {
		m.result(w, r, "not_configured", "")
		return
	}
	inv, st, err := m.lookupInvite(r, r.URL.Query().Get("token"))
	if err != nil {
		httpx.StoreError(w, err, "invite")
		return
	}
	if st != inviteValid {
		m.result(w, r, string(st), "")
		return
	}
	state := randomToken()
	if err := m.store.SetInviteState(r.Context(), inv.ID, state, pid, time.Now().Add(stateTTL)); err != nil {
		httpx.StoreError(w, err, "invite")
		return
	}
	http.Redirect(w, r, p.AuthCodeURL(state, inv.EmailHint, inv.WantMail), http.StatusFound)
}

// oauthCallback finishes a provider's flow: exchange the code, check what was
// granted, identify the account, store the sealed refresh token, close the invite.
func (m *Module) oauthCallback(providerID string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		p := m.providers[providerID]
		q := r.URL.Query()
		state := q.Get("state")
		if state == "" || p == nil {
			m.result(w, r, "invalid", "")
			return
		}
		inv, err := m.store.InviteByState(ctx, state)
		if err != nil || inv.UsedAt != nil || inv.StateExpiry == nil || time.Now().After(*inv.StateExpiry) ||
			inv.Provider == nil || *inv.Provider != providerID {
			m.result(w, r, "invalid", "")
			return
		}
		if e := q.Get("error"); e != "" {
			m.result(w, r, "denied", inv.PersonName)
			return
		}

		hctx := context.WithValue(ctx, oauth2.HTTPClient, p.HTTP())
		tok, err := p.OAuth().Exchange(hctx, q.Get("code"))
		if err != nil {
			slog.Warn("token exchange failed", "provider", providerID, "err", err)
			m.result(w, r, "failed", inv.PersonName)
			return
		}
		calendar, mail := p.Granted(tok)
		if !calendar {
			m.result(w, r, "scope", inv.PersonName)
			return
		}
		if tok.RefreshToken == "" {
			m.result(w, r, "no_refresh", inv.PersonName)
			return
		}
		acct, err := p.Identify(ctx, p.OAuth().Client(hctx, tok))
		if err != nil {
			slog.Warn("identify account failed", "provider", providerID, "err", err)
			m.result(w, r, "failed", inv.PersonName)
			return
		}
		sealed, err := m.sealer.Seal([]byte(tok.RefreshToken))
		if err != nil {
			m.result(w, r, "failed", inv.PersonName)
			return
		}
		connID, err := m.store.UpsertConnection(ctx, providerID, inv.PersonName, acct.Email, acct.ID, sealed, mail, nil)
		if err != nil {
			slog.Error("store calendar connection", "err", err)
			m.result(w, r, "failed", inv.PersonName)
			return
		}
		m.tokens.forget(connID) // a reconnect brings a new refresh token
		m.store.MarkInviteUsed(ctx, inv.ID, connID)
		slog.Info("calendar connected", "person", inv.PersonName, "provider", providerID, "email", acct.Email, "mail", mail)

		extra := []string{"provider", providerID}
		if inv.WantMail && providerID == "google" {
			if mail {
				extra = append(extra, "mail", "granted")
			} else {
				extra = append(extra, "mail", "declined")
			}
		}
		m.result(w, r, "connected", inv.PersonName, extra...)
	}
}
