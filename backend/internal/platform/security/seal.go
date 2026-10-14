package security

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Sealer encrypts small secrets (OAuth refresh tokens, API keys) for storage
// with AES-256-GCM. Output is nonce || ciphertext.
type Sealer struct{ aead cipher.AEAD }

// LoadOrCreateSealer uses keyB64 (base64, 32 bytes) when set, otherwise reads
// the key from path, generating and saving a new one if it is missing.
// It reports whether a new key was created.
func LoadOrCreateSealer(keyB64, path string) (*Sealer, bool, error) {
	created := false
	var key []byte
	if keyB64 != "" {
		b, err := DecodeKey("SECRET_KEY", keyB64, 32)
		if err != nil {
			return nil, false, err
		}
		key = b
	} else {
		b, err := os.ReadFile(path)
		switch {
		case err == nil:
			if key, err = base64.StdEncoding.DecodeString(strings.TrimSpace(string(b))); err != nil {
				return nil, false, fmt.Errorf("%s: %w", path, err)
			}
		case errors.Is(err, os.ErrNotExist):
			key = make([]byte, 32)
			if _, err := rand.Read(key); err != nil {
				return nil, false, err
			}
			if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
				return nil, false, err
			}
			if err := os.WriteFile(path, []byte(base64.StdEncoding.EncodeToString(key)+"\n"), 0o600); err != nil {
				return nil, false, err
			}
			created = true
		default:
			return nil, false, err
		}
	}
	s, err := NewSealer(key)
	return s, created, err
}

func NewSealer(key []byte) (*Sealer, error) {
	if len(key) != 32 {
		return nil, fmt.Errorf("secret key must be 32 bytes, got %d", len(key))
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Sealer{aead: aead}, nil
}

func (s *Sealer) Seal(plain []byte) ([]byte, error) {
	nonce := make([]byte, s.aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	return s.aead.Seal(nonce, nonce, plain, nil), nil
}

func (s *Sealer) Open(sealed []byte) ([]byte, error) {
	n := s.aead.NonceSize()
	if len(sealed) < n {
		return nil, errors.New("sealed value too short")
	}
	return s.aead.Open(nil, sealed[:n], sealed[n:], nil)
}

// DecodeKey reads a base64 key from an environment variable, forgiving the
// usual copy-paste slips: surrounding quotes or spaces, a "NAME=" prefix,
// missing "=" padding, or the URL-safe alphabet.
func DecodeKey(name, value string, size int) ([]byte, error) {
	v := strings.TrimSpace(value)
	v = strings.TrimPrefix(v, name+"=")
	v = strings.Trim(v, "\"' \t\r\n")
	v = strings.TrimRight(v, "=")
	for _, enc := range []*base64.Encoding{base64.RawStdEncoding, base64.RawURLEncoding} {
		if b, err := enc.DecodeString(v); err == nil && len(b) == size {
			return b, nil
		}
	}
	return nil, fmt.Errorf("%s must be the 44-character base64 text from its key file (got %d characters after removing quotes and spaces) — paste the file's contents exactly", name, len(v))
}
