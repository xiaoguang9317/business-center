package keys

import (
	"path/filepath"
	"testing"
)

func newSigner(t *testing.T) *Signer {
	t.Helper()
	s, created, err := LoadOrCreateSigner("", filepath.Join(t.TempDir(), "k.seed"))
	if err != nil || !created {
		t.Fatalf("LoadOrCreateSigner: created=%v err=%v", created, err)
	}
	return s
}

func TestSignVerifyRoundTrip(t *testing.T) {
	s := newSigner(t)
	msg, sig, key, err := s.Sign(Claims{Version: 1, LicenseID: "x", Product: "APP", Payload: "ABCD1234EFGH5678", IssuedAt: 1})
	if err != nil {
		t.Fatal(err)
	}
	if len(key) != CodeLen {
		t.Fatalf("key length %d", len(key))
	}
	if _, err := Normalize(Format(key)); err != nil {
		t.Fatalf("derived key does not normalize: %v", err)
	}
	if !Verify(s.Pub, msg, sig, key) {
		t.Fatal("valid license failed verification")
	}

	tampered := append([]byte{}, msg...)
	tampered[len(tampered)-2] ^= 1
	if Verify(s.Pub, tampered, sig, key) {
		t.Fatal("tampered message verified")
	}
	other, _ := RandomCode()
	if Verify(s.Pub, msg, sig, other) {
		t.Fatal("wrong key verified")
	}
	if Verify(newSigner(t).Pub, msg, sig, key) {
		t.Fatal("verified under a different public key")
	}
}

func TestSignerReloadsSameKey(t *testing.T) {
	path := filepath.Join(t.TempDir(), "k.seed")
	a, _, err := LoadOrCreateSigner("", path)
	if err != nil {
		t.Fatal(err)
	}
	b, created, err := LoadOrCreateSigner("", path)
	if err != nil || created {
		t.Fatalf("reload: created=%v err=%v", created, err)
	}
	if a.KeyID != b.KeyID {
		t.Fatal("reloaded signer has a different key")
	}
}

func TestNormalize(t *testing.T) {
	cases := map[string]string{
		"abcd-1234-efgh-5678":  "ABCD1234EFGH5678",
		" ABCD 1234 EFGH 5678": "ABCD1234EFGH5678",
		"OOOO-IIII-LLLL-0000":  "0000111111110000",
	}
	for in, want := range cases {
		got, err := Normalize(in)
		if err != nil || got != want {
			t.Errorf("Normalize(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, bad := range []string{"", "ABCD-1234-EFGH", "ABCD-1234-EFGH-567U", "ABCD-1234-EFGH-56789", "ABCD_1234_EFGH_5678"} {
		if _, err := Normalize(bad); err == nil {
			t.Errorf("Normalize(%q) accepted", bad)
		}
	}
}

func TestToken(t *testing.T) {
	s := newSigner(t)
	msg, sig, _, _ := s.Sign(Claims{Version: 1, LicenseID: "id", Product: "APP", Payload: "P", IssuedAt: 5})
	m2, s2, c, err := ParseToken(Token(msg, sig))
	if err != nil {
		t.Fatal(err)
	}
	if string(m2) != string(msg) || string(s2) != string(sig) || c.LicenseID != "id" || c.KeyID != s.KeyID {
		t.Fatalf("token round trip mismatch: %+v", c)
	}
}
