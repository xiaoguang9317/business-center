package identity

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/security"
)

// Two-factor authentication: after the password, users who turned it on
// enter a 6-digit code from an authenticator app, or a one-time recovery code.

const recoveryCodeCount = 10

// secondFactor checks a TOTP code or a recovery code for u and consumes it.
func (m *Module) secondFactor(r *http.Request, u *User, code string) bool {
	code = strings.TrimSpace(code)
	if code == "" || len(code) > 40 {
		return false
	}
	if digits := strings.ReplaceAll(code, " ", ""); len(digits) == 6 && strings.Trim(digits, "0123456789") == "" {
		secret, err := m.totpSecret(u)
		if err != nil {
			return false
		}
		step, ok := security.VerifyTOTP(secret, digits, time.Now(), u.TOTPLastStep)
		return ok && m.store.UseTOTPStep(r.Context(), u.ID, step)
	}
	if m.store.UseRecoveryCode(r.Context(), u.ID, security.HashRecoveryCode(code)) {
		slog.Info("recovery code used", "username", u.Username)
		return true
	}
	return false
}

func (m *Module) totpSecret(u *User) (string, error) {
	plain, err := m.sealer.Open(u.TOTPSecret)
	return string(plain), err
}

// loginSecondStep exchanges the ticket from /login plus a code for a session.
func (m *Module) loginSecondStep(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow("2fa:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		Ticket string `json:"ticket"`
		Code   string `json:"code"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	claims, err := m.tokens.ParseMFATicket(in.Ticket)
	if err != nil {
		httpx.Error(w, 401, "sign-in expired — enter your password again")
		return
	}
	u, err := m.store.UserByID(r.Context(), claims.Subject)
	if err != nil || !u.Active || !u.TwoFactor || u.TokenVersion != claims.TokenVersion {
		httpx.Error(w, 401, "sign-in expired — enter your password again")
		return
	}
	if !m.secondFactor(r, &u, in.Code) {
		httpx.Error(w, 401, "that code isn't right — check the time on your phone or use a recovery code")
		return
	}
	m.session(w, 200, u)
}

func (m *Module) twoFactorStatus(w http.ResponseWriter, r *http.Request) {
	me := m.me(r)
	left := 0
	if me.TwoFactor {
		n, err := m.store.RecoveryCodesLeft(r.Context(), me.ID)
		if err != nil {
			httpx.StoreError(w, err, "recovery codes")
			return
		}
		left = n
	}
	httpx.JSON(w, 200, map[string]any{"enabled": me.TwoFactor, "recovery_codes_left": left})
}

// twoFactorSetup starts setup (password required) and returns the secret
// for the authenticator app. Nothing changes until it's confirmed.
func (m *Module) twoFactorSetup(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow("pw:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		Password string `json:"password"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	me := m.me(r)
	if me.TwoFactor {
		httpx.Error(w, 409, "two-factor authentication is already on")
		return
	}
	if !security.CheckPassword(me.PasswordHash, in.Password) {
		httpx.Error(w, 400, "current password is incorrect")
		return
	}
	secret := security.NewTOTPSecret()
	sealed, err := m.sealer.Seal([]byte(secret))
	if err != nil {
		httpx.Error(w, 500, "could not start setup")
		return
	}
	if err := m.store.SetTOTPSecret(r.Context(), me.ID, sealed); err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	httpx.JSON(w, 200, map[string]string{"secret": secret, "uri": security.TOTPURI(m.issuer, me.Username, secret)})
}

// twoFactorEnable confirms setup with a code, turns 2FA on and returns the
// recovery codes (shown once) plus a new session — other sessions end.
func (m *Module) twoFactorEnable(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow("2fa:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		Code string `json:"code"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	me := m.me(r)
	if me.TwoFactor {
		httpx.Error(w, 409, "two-factor authentication is already on")
		return
	}
	if me.TOTPSecret == nil {
		httpx.Error(w, 400, "start the setup first")
		return
	}
	secret, err := m.totpSecret(me)
	if err != nil {
		httpx.Error(w, 400, "start the setup again")
		return
	}
	step, ok := security.VerifyTOTP(secret, in.Code, time.Now(), 0)
	if !ok {
		httpx.Error(w, 400, "that code isn't right — check the time on your phone and try the newest code")
		return
	}
	codes := security.NewRecoveryCodes(recoveryCodeCount)
	if _, err := m.store.EnableTOTP(r.Context(), me.ID, step, hashCodes(codes)); err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	u, err := m.store.UserByID(r.Context(), me.ID)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	slog.Info("two-factor authentication enabled", "username", u.Username)
	tok, exp, err := m.tokens.Issue(u.ID, u.Username, u.TokenVersion)
	if err != nil {
		httpx.Error(w, 500, "could not issue token")
		return
	}
	httpx.JSON(w, 200, map[string]any{"token": tok, "expires_at": exp, "user": u, "recovery_codes": codes})
}

// twoFactorDisable needs the password and a current code (or recovery code).
func (m *Module) twoFactorDisable(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow("2fa:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		Password string `json:"password"`
		Code     string `json:"code"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	me := m.me(r)
	if !me.TwoFactor {
		httpx.Error(w, 400, "two-factor authentication is off")
		return
	}
	if !security.CheckPassword(me.PasswordHash, in.Password) {
		httpx.Error(w, 400, "current password is incorrect")
		return
	}
	if !m.secondFactor(r, me, in.Code) {
		httpx.Error(w, 400, "that code isn't right — check the time on your phone or use a recovery code")
		return
	}
	if err := m.store.DisableTOTP(r.Context(), me.ID, false); err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	slog.Info("two-factor authentication disabled", "username", me.Username)
	u, err := m.store.UserByID(r.Context(), me.ID)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	httpx.JSON(w, 200, u)
}

// twoFactorRecoveryCodes replaces the recovery codes (needs a current code).
func (m *Module) twoFactorRecoveryCodes(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow("2fa:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		Code string `json:"code"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	me := m.me(r)
	if !me.TwoFactor {
		httpx.Error(w, 400, "two-factor authentication is off")
		return
	}
	if !m.secondFactor(r, me, in.Code) {
		httpx.Error(w, 400, "that code isn't right — check the time on your phone or use a recovery code")
		return
	}
	codes := security.NewRecoveryCodes(recoveryCodeCount)
	if err := m.store.ReplaceRecoveryCodes(r.Context(), me.ID, hashCodes(codes)); err != nil {
		httpx.StoreError(w, err, "recovery codes")
		return
	}
	slog.Info("recovery codes regenerated", "username", me.Username)
	httpx.JSON(w, 200, map[string]any{"recovery_codes": codes})
}

// resetTwoFactor is the admin escape hatch for a lost phone: 2FA goes off
// and the user is signed out everywhere.
func (m *Module) resetTwoFactor(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "user not found")
		return
	}
	if id == m.me(r).ID {
		httpx.Error(w, 400, "use Account settings to turn off your own two-factor authentication")
		return
	}
	u, err := m.store.UserByID(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	if err := m.store.DisableTOTP(r.Context(), id, true); err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	slog.Info("two-factor authentication reset", "username", u.Username, "by", m.me(r).Username)
	httpx.NoContent(w)
}

func hashCodes(codes []string) [][]byte {
	out := make([][]byte, len(codes))
	for i, c := range codes {
		out[i] = security.HashRecoveryCode(c)
	}
	return out
}
