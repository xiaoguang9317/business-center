package security

import (
	"bytes"
	"path/filepath"
	"testing"
)

func TestSealerRoundTripAndPersistence(t *testing.T) {
	path := filepath.Join(t.TempDir(), "secret.key")
	a, created, err := LoadOrCreateSealer("", path)
	if err != nil || !created {
		t.Fatalf("create: created=%v err=%v", created, err)
	}
	sealed, err := a.Seal([]byte("refresh-token"))
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(sealed, []byte("refresh-token")) {
		t.Fatal("plaintext visible in sealed output")
	}

	b, created, err := LoadOrCreateSealer("", path) // reload the same key
	if err != nil || created {
		t.Fatalf("reload: created=%v err=%v", created, err)
	}
	plain, err := b.Open(sealed)
	if err != nil || string(plain) != "refresh-token" {
		t.Fatalf("open = %q, %v", plain, err)
	}

	sealed[len(sealed)-1] ^= 1
	if _, err := b.Open(sealed); err == nil {
		t.Fatal("tampered value opened")
	}
}
