// Package keys implements Ed25519 license signing and the
// xxxx-xxxx-xxxx-xxxx key/payload code format.
//
// A license is a set of Claims serialised to JSON and signed with Ed25519.
// The 64-byte signature is too long to type, so the human-facing license key
// is a fingerprint of it: the first 80 bits of SHA-256(signature), written as
// 16 Crockford base32 characters. Verification checks the stored signature
// against the public key AND that the key really is that signature's
// fingerprint, so a key can't be forged without the private key.
package keys

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"businesscenter/internal/platform/security"
)

// Crockford base32: no I, L, O, U, so codes are easy to read aloud and type.
const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

// CodeLen is the number of significant characters in a payload or key.
const CodeLen = 16

var ErrMalformed = errors.New("code must be 16 characters: letters and digits, e.g. ABCD-1234-EFGH-5678")

// Claims is the signed content of a license. Field order is fixed by the
// struct, so json.Marshal is deterministic.
type Claims struct {
	Version   int      `json:"v"`
	LicenseID string   `json:"lid"`
	Product   string   `json:"prd"`
	Payload   string   `json:"pl"`
	Customer  string   `json:"sub,omitempty"`
	Features  []string `json:"ftr,omitempty"`
	IssuedAt  int64    `json:"iat"`
	ExpiresAt int64    `json:"exp,omitempty"`
	KeyID     string   `json:"kid"`
}

// Signer holds the active Ed25519 signing key.
type Signer struct {
	priv  ed25519.PrivateKey
	Pub   ed25519.PublicKey
	KeyID string
}

// LoadOrCreateSigner uses seedB64 (a base64 32-byte seed) when set, otherwise
// reads the seed from path, generating and saving a new one if it is missing.
func LoadOrCreateSigner(seedB64, path string) (*Signer, bool, error) {
	created := false
	var seed []byte
	switch {
	case seedB64 != "":
		b, err := security.DecodeKey("SIGNING_KEY", seedB64, ed25519.SeedSize)
		if err != nil {
			return nil, false, err
		}
		seed = b
	default:
		b, err := os.ReadFile(path)
		switch {
		case err == nil:
			seed, err = base64.StdEncoding.DecodeString(strings.TrimSpace(string(b)))
			if err != nil {
				return nil, false, fmt.Errorf("%s: %w", path, err)
			}
		case errors.Is(err, os.ErrNotExist):
			seed = make([]byte, ed25519.SeedSize)
			if _, err := rand.Read(seed); err != nil {
				return nil, false, err
			}
			if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
				return nil, false, err
			}
			if err := os.WriteFile(path, []byte(base64.StdEncoding.EncodeToString(seed)+"\n"), 0o600); err != nil {
				return nil, false, err
			}
			created = true
		default:
			return nil, false, err
		}
	}
	if len(seed) != ed25519.SeedSize {
		return nil, false, fmt.Errorf("signing seed must be %d bytes, got %d", ed25519.SeedSize, len(seed))
	}
	priv := ed25519.NewKeyFromSeed(seed)
	pub := priv.Public().(ed25519.PublicKey)
	return &Signer{priv: priv, Pub: pub, KeyID: KeyIDFor(pub)}, created, nil
}

// KeyIDFor returns a short stable identifier for a public key.
func KeyIDFor(pub ed25519.PublicKey) string {
	sum := sha256.Sum256(pub)
	return hex.EncodeToString(sum[:4])
}

// Sign serialises and signs the claims, returning the exact signed bytes, the
// signature and the derived 16-character license key.
func (s *Signer) Sign(c Claims) (msg, sig []byte, key string, err error) {
	c.KeyID = s.KeyID
	msg, err = json.Marshal(c)
	if err != nil {
		return nil, nil, "", err
	}
	sig = ed25519.Sign(s.priv, msg)
	return msg, sig, DeriveKey(sig), nil
}

// DeriveKey turns a signature into its 16-character fingerprint.
func DeriveKey(sig []byte) string {
	sum := sha256.Sum256(sig)
	return encode(sum[:10]) // 80 bits -> exactly 16 base32 chars
}

// Verify checks the signature over msg and that key is its fingerprint.
func Verify(pub ed25519.PublicKey, msg, sig []byte, key string) bool {
	if len(pub) != ed25519.PublicKeySize || !ed25519.Verify(pub, msg, sig) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(DeriveKey(sig)), []byte(key)) == 1
}

// Token packs the signed claims for offline verification:
// base64url(claims) "." base64url(signature).
func Token(msg, sig []byte) string {
	return base64.RawURLEncoding.EncodeToString(msg) + "." + base64.RawURLEncoding.EncodeToString(sig)
}

// ParseToken splits a token and decodes its claims without verifying it.
func ParseToken(tok string) (msg, sig []byte, c Claims, err error) {
	a, b, ok := strings.Cut(strings.TrimSpace(tok), ".")
	if !ok {
		return nil, nil, c, errors.New("token must have two parts separated by '.'")
	}
	if msg, err = base64.RawURLEncoding.DecodeString(a); err != nil {
		return nil, nil, c, errors.New("token claims are not valid base64url")
	}
	if sig, err = base64.RawURLEncoding.DecodeString(b); err != nil {
		return nil, nil, c, errors.New("token signature is not valid base64url")
	}
	if err = json.Unmarshal(msg, &c); err != nil {
		return nil, nil, c, errors.New("token claims are not valid JSON")
	}
	return msg, sig, c, nil
}

// Normalize strips separators/whitespace, upper-cases, and maps the
// characters Crockford treats as look-alikes (O->0, I/L->1). It returns the
// 16 significant characters or ErrMalformed.
func Normalize(s string) (string, error) {
	var b strings.Builder
	for _, r := range strings.ToUpper(s) {
		switch {
		case r == '-' || r == ' ' || r == '\t':
			continue
		case r == 'O':
			r = '0'
		case r == 'I' || r == 'L':
			r = '1'
		}
		if !strings.ContainsRune(alphabet, r) {
			return "", ErrMalformed
		}
		b.WriteRune(r)
	}
	if b.Len() != CodeLen {
		return "", ErrMalformed
	}
	return b.String(), nil
}

// Format renders 16 characters as xxxx-xxxx-xxxx-xxxx.
func Format(code string) string {
	if len(code) != CodeLen {
		return code
	}
	return code[0:4] + "-" + code[4:8] + "-" + code[8:12] + "-" + code[12:16]
}

// RandomCode returns a random 16-character code (80 bits of entropy).
func RandomCode() (string, error) {
	b := make([]byte, 10)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return encode(b), nil
}

// encode writes bytes as base32 using the Crockford alphabet, no padding.
func encode(b []byte) string {
	var out strings.Builder
	var buf uint64
	bits := 0
	for _, x := range b {
		buf = buf<<8 | uint64(x)
		bits += 8
		for bits >= 5 {
			bits -= 5
			out.WriteByte(alphabet[(buf>>uint(bits))&31])
		}
	}
	if bits > 0 {
		out.WriteByte(alphabet[(buf<<uint(5-bits))&31])
	}
	return out.String()
}
