package security

import (
	"encoding/base64"
	"strings"
	"testing"
)

func TestDecodeKey(t *testing.T) {
	raw := make([]byte, 32)
	for i := range raw {
		raw[i] = byte(i * 7)
	}
	std := base64.StdEncoding.EncodeToString(raw)
	for _, in := range []string{std, " " + std + "\n", `"` + std + `"`, "'" + std + "'", "SECRET_KEY=" + std, strings.TrimRight(std, "="), base64.RawURLEncoding.EncodeToString(raw)} {
		b, err := DecodeKey("SECRET_KEY", in, 32)
		if err != nil || string(b) != string(raw) {
			t.Errorf("%q: %v", in, err)
		}
	}
	for _, bad := range []string{std + "x", std + std, "abc"} {
		if _, err := DecodeKey("SECRET_KEY", bad, 32); err == nil || strings.Contains(err.Error(), std) {
			t.Errorf("%q should fail without echoing the key: %v", bad, err)
		}
	}
}
