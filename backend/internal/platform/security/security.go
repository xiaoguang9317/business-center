// Package security issues and validates HS256 JWTs and hashes passwords.
package security

import (
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

const issuer = "business-center"

type TokenManager struct {
	secret []byte
	ttl    time.Duration
}

func NewTokenManager(secret string, ttl time.Duration) *TokenManager {
	return &TokenManager{secret: []byte(secret), ttl: ttl}
}

type Claims struct {
	Username string `json:"username"`
	// TokenVersion must match the user's current token_version; bumping it
	// (password change, disable) invalidates every older token.
	TokenVersion int `json:"tv"`
	// SessionID is the user_sessions row behind this token.
	SessionID string `json:"sid,omitempty"`
	jwt.RegisteredClaims
}

// TTL is how long a session token is valid.
func (m *TokenManager) TTL() time.Duration { return m.ttl }

// Issue returns a signed session token expiring at exp.
func (m *TokenManager) Issue(userID, username, sessionID string, tokenVersion int, exp time.Time) (string, error) {
	now := time.Now()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		Username:     username,
		TokenVersion: tokenVersion,
		SessionID:    sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    issuer,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(exp),
		},
	})
	return tok.SignedString(m.secret)
}

// audienceMFA marks the short-lived ticket between the password and the
// two-factor code; it is not a session and Parse refuses it.
const audienceMFA = "mfa"

// Parse validates a session token and returns its claims.
func (m *TokenManager) Parse(tok string) (*Claims, error) {
	c, err := m.parse(tok)
	if err != nil {
		return nil, err
	}
	for _, a := range c.Audience {
		if a == audienceMFA {
			return nil, errors.New("not a session token")
		}
	}
	return c, nil
}

func (m *TokenManager) parse(tok string, opts ...jwt.ParserOption) (*Claims, error) {
	c := &Claims{}
	opts = append([]jwt.ParserOption{
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(issuer),
		jwt.WithExpirationRequired(),
	}, opts...)
	if _, err := jwt.ParseWithClaims(tok, c, func(*jwt.Token) (any, error) { return m.secret, nil }, opts...); err != nil {
		return nil, err
	}
	return c, nil
}

// IssueMFATicket proves the password was right; it is exchanged for a
// session together with a two-factor code within 5 minutes.
func (m *TokenManager) IssueMFATicket(userID string, tokenVersion int) (string, error) {
	now := time.Now()
	return jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		TokenVersion: tokenVersion,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject: userID, Issuer: issuer, Audience: jwt.ClaimStrings{audienceMFA},
			IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(5 * time.Minute)),
		},
	}).SignedString(m.secret)
}

// ParseMFATicket validates a ticket from IssueMFATicket.
func (m *TokenManager) ParseMFATicket(tok string) (*Claims, error) {
	return m.parse(tok, jwt.WithAudience(audienceMFA))
}

func HashPassword(pw string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.DefaultCost)
	return string(b), err
}

// CheckPassword reports whether pw matches hash.
func CheckPassword(hash, pw string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(pw)) == nil
}

// dummyHash lets failed lookups spend the same time as real checks.
var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("timing-equaliser"), bcrypt.DefaultCost)

// BurnTime performs a throwaway bcrypt comparison.
func BurnTime() { _ = bcrypt.CompareHashAndPassword(dummyHash, []byte("x")) }

var ErrBadCredentials = errors.New("invalid username or password")

// PasswordProblem returns why pw is unacceptable, or "" if it is fine.
// bcrypt only uses the first 72 bytes, so longer passwords are refused.
func PasswordProblem(pw string) string {
	switch {
	case len(pw) < 8:
		return "password must be at least 8 characters"
	case len(pw) > 72:
		return "password must be at most 72 bytes"
	}
	return ""
}
