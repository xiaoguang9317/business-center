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
	"businesscenter/internal/platform/images"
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

func (m *Module) config(w http.ResponseWriter, _ *http.Request) {
	g, ms := m.gmail(), m.outlook()
	httpx.JSON(w, 200, map[string]any{
		"providers":              m.providerStatus(),
		"google_configured":      g.Enabled(),
		"google_redirect_url":    g.cfg.RedirectURL,
		"microsoft_redirect_url": ms.cfg.RedirectURL,
		"redirect_url":           g.cfg.RedirectURL,
		"app_url":                m.appURL,
	})
}

// clientFor returns an authorised HTTP client for a connection's provider.
// Rotated refresh tokens are sealed and saved as they arrive.
func (m *Module) clientFor(ctx context.Context, c Connection) (*http.Client, provider, error) {
	p, ok := m.provider(c.Provider)
	if !ok || !p.Enabled() {
		return nil, nil, errors.New(providerLabel(c.Provider) + " sign-in is not configured on the server")
	}
	refresh, err := m.sealer.Open(c.Credentials)
	if err != nil {
		return nil, nil, errors.New("stored credentials can't be decrypted (was the secret key changed?) — reconnect this calendar")
	}
	id := c.ID
	rotate := func(newRefresh string) {
		if sealed, err := m.sealer.Seal([]byte(newRefresh)); err == nil {
			if err := m.store.UpdateCredentials(context.Background(), id, sealed); err != nil {
				slog.Warn("save rotated refresh token", "err", err)
			}
		}
	}
	return m.tok().client(ctx, p, c.ID, string(refresh), rotate), p, nil
}

func providerLabel(id string) string {
	switch id {
	case "microsoft":
		return "Microsoft"
	case "imap":
		return "IMAP"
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

// setConnectionPhoto uploads a person's photo (the request body, up to 3 MB).
func (m *Module) setConnectionPhoto(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "calendar not found")
		return
	}
	if _, err := m.store.Connection(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "calendar")
		return
	}
	by := authz.FromContext(r.Context()).ID
	data, mime, ok := images.Read(w, r, by)
	if !ok {
		return
	}
	img, err := images.New(m.store.db).Put(r.Context(), data, mime, &by)
	if err != nil {
		httpx.StoreError(w, err, "image")
		return
	}
	m.saveConnectionPhoto(w, r, id, &img)
}

// clearConnectionPhoto removes a person's photo.
func (m *Module) clearConnectionPhoto(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "calendar not found")
		return
	}
	m.saveConnectionPhoto(w, r, id, nil)
}

func (m *Module) saveConnectionPhoto(w http.ResponseWriter, r *http.Request, id string, img *string) {
	store := images.New(m.store.db)
	old, err := m.store.SetConnectionPhoto(r.Context(), id, img)
	if err != nil {
		if img != nil {
			store.Delete(r.Context(), *img)
		}
		httpx.StoreError(w, err, "calendar")
		return
	}
	if old != nil {
		store.Delete(r.Context(), *old)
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
	if c.PhotoID != nil {
		images.New(m.store.db).Delete(context.WithoutCancel(ctx), *c.PhotoID)
	}
	m.tok().forget(id)
	if p, ok := m.provider(c.Provider); ok {
		if tok, err := m.sealer.Open(c.Credentials); err == nil {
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
func (m *Module) newInvite(r *http.Request, personName, email string, want wants, self bool) (Invite, string, error) {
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
	inv, err := m.store.CreateInvite(r.Context(), hashToken(token), sealed, personName, email, want, self, &by, time.Now().Add(ttl))
	return inv, token, err
}

func (m *Module) createInvite(w http.ResponseWriter, r *http.Request) {
	var in struct {
		PersonName   string `json:"person_name"`
		Email        string `json:"email"`
		WantCalendar *bool  `json:"want_calendar"` // default true
		WantMail     bool   `json:"want_mail"`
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
	want := wants{Calendar: in.WantCalendar == nil || *in.WantCalendar, Mail: in.WantMail}
	if !want.Calendar && !want.Mail {
		httpx.Error(w, 400, "choose calendar, mail or both")
		return
	}
	inv, token, err := m.newInvite(r, in.PersonName, in.Email, want, false)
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
		PersonName   string `json:"person_name"`
		Provider     string `json:"provider"`
		WantCalendar *bool  `json:"want_calendar"` // default true
		WantMail     bool   `json:"want_mail"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	if in.Provider == "" {
		in.Provider = "google"
	}
	want := wants{Calendar: in.WantCalendar == nil || *in.WantCalendar, Mail: in.WantMail}
	if !want.Calendar && !want.Mail {
		httpx.Error(w, 400, "choose calendar, mail or both")
		return
	}
	p, ok := m.provider(in.Provider)
	if !ok || !p.Enabled() {
		httpx.Error(w, 400, providerLabel(in.Provider)+" sign-in is not configured on the server yet")
		return
	}
	name := strings.TrimSpace(in.PersonName)
	if name == "" {
		name = authz.FromContext(r.Context()).Username
	}
	_, token, err := m.newInvite(r, name, "", want, true)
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
	out := map[string]any{"status": st, "providers": m.providerStatus(), "google_configured": m.gmail().Enabled()}
	if st != inviteMissing {
		out["person_name"] = inv.PersonName
		out["email_hint"] = inv.EmailHint
		out["invited_by"] = inv.CreatedBy
		out["expires_at"] = inv.ExpiresAt
		out["want_calendar"] = inv.WantCalendar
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
	p, ok := m.provider(pid)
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
	http.Redirect(w, r, p.AuthCodeURL(state, inv.EmailHint, wants{Calendar: inv.WantCalendar, Mail: inv.WantMail}), http.StatusFound)
}

// oauthCallback finishes a provider's flow: exchange the code, check what was
// granted, identify the account, store the sealed refresh token, close the invite.
func (m *Module) oauthCallback(providerID string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		p, _ := m.provider(providerID)
		q := r.URL.Query()
		state := q.Get("state")
		if state == "" || p == nil || !p.Enabled() {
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
		// at least one of the things asked for must have been granted
		calendar, mail := p.Granted(tok)
		if !(calendar && inv.WantCalendar) && !(mail && inv.WantMail) {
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
		connID, err := m.store.UpsertConnection(ctx, NewConnection{
			Provider: providerID, PersonName: inv.PersonName, Email: acct.Email, AccountID: acct.ID,
			Credentials: sealed, Calendar: calendar, Mail: mail,
		})
		if err != nil {
			slog.Error("store calendar connection", "err", err)
			m.result(w, r, "failed", inv.PersonName)
			return
		}
		m.tok().forget(connID) // a reconnect brings a new refresh token
		m.store.MarkInviteUsed(ctx, inv.ID, connID)
		slog.Info("account connected", "person", inv.PersonName, "provider", providerID, "email", acct.Email, "calendar", calendar, "mail", mail)

		extra := []string{"provider", providerID}
		if inv.WantCalendar && !calendar {
			extra = append(extra, "calendar", "declined")
		}
		if inv.WantMail {
			if mail {
				extra = append(extra, "mail", "granted")
			} else {
				extra = append(extra, "mail", "declined")
			}
		}
		m.result(w, r, "connected", inv.PersonName, extra...)
	}
}
