package security

import (
	"bytes"
	"strings"
	"testing"
	"time"
)

// RFC 6238 appendix B, SHA-1 key "12345678901234567890" (last 6 of the 8 digits).
func TestTOTPRFCVectors(t *testing.T) {
	secret := b32.EncodeToString([]byte("12345678901234567890"))
	for unix, want := range map[int64]string{59: "287082", 1111111109: "081804", 1111111111: "050471", 1234567890: "005924", 2000000000: "279037"} {
		got, err := TOTPCode(secret, TOTPStep(time.Unix(unix, 0)))
		if err != nil || got != want {
			t.Errorf("t=%d: got %s, want %s (%v)", unix, got, want, err)
		}
	}
}

func TestVerifyTOTP(t *testing.T) {
	secret := NewTOTPSecret()
	now := time.Unix(1_800_000_000, 0)
	code, _ := TOTPCode(secret, TOTPStep(now))
	step, ok := VerifyTOTP(secret, code, now, 0)
	if !ok || step != TOTPStep(now) {
		t.Fatal("current code must verify")
	}
	if _, ok := VerifyTOTP(secret, code, now, step); ok {
		t.Fatal("a used step must be refused (no replay)")
	}
	prev, _ := TOTPCode(secret, TOTPStep(now)-1)
	if _, ok := VerifyTOTP(secret, prev, now, 0); !ok {
		t.Fatal("previous step allowed for clock drift")
	}
	old, _ := TOTPCode(secret, TOTPStep(now)-3)
	if _, ok := VerifyTOTP(secret, old, now, 0); ok {
		t.Fatal("codes older than one step must fail")
	}
	if _, ok := VerifyTOTP(secret, "12345", now, 0); ok {
		t.Fatal("wrong length must fail")
	}
	if _, ok := VerifyTOTP(secret, code[:3]+" "+code[3:], now, 0); !ok {
		t.Fatal("a space in the middle is fine")
	}
	if u := TOTPURI("天下 Business Center", "guang", secret); !strings.HasPrefix(u, "otpauth://totp/") || !strings.Contains(u, "secret="+secret) {
		t.Fatalf("uri = %s", u)
	}
}

func TestRecoveryCodes(t *testing.T) {
	codes := NewRecoveryCodes(10)
	seen := map[string]bool{}
	for _, c := range codes {
		if len(c) != 14 || strings.Count(c, "-") != 2 || seen[c] {
			t.Fatalf("bad or duplicate code %q", c)
		}
		seen[c] = true
	}
	if !bytes.Equal(HashRecoveryCode(codes[0]), HashRecoveryCode(" "+strings.ToUpper(strings.ReplaceAll(codes[0], "-", ""))+" ")) {
		t.Fatal("hash must ignore case, spaces and dashes")
	}
}

func TestMFATicketIsNotASession(t *testing.T) {
	m := NewTokenManager("secret", time.Hour)
	ticket, err := m.IssueMFATicket("u1", 3)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Parse(ticket); err == nil {
		t.Fatal("a 2FA ticket must not work as a session token")
	}
	c, err := m.ParseMFATicket(ticket)
	if err != nil || c.Subject != "u1" || c.TokenVersion != 3 {
		t.Fatalf("ticket: %+v %v", c, err)
	}
	session, _ := m.Issue("u1", "ann", "s1", 3, time.Now().Add(time.Hour))
	if _, err := m.ParseMFATicket(session); err == nil {
		t.Fatal("a session token must not work as a 2FA ticket")
	}
}
