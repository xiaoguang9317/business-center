package httpx

import (
	"net/http/httptest"
	"testing"
)

func TestClientIP(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.RemoteAddr = "10.0.0.1:5000"
	r.Header.Set("X-Forwarded-For", "203.0.113.7, 10.0.0.9")

	t.Cleanup(func() { TrustProxy = false })
	if got := ClientIP(r); got != "10.0.0.1" {
		t.Fatalf("untrusted: got %q, want connecting address", got)
	}
	TrustProxy = true
	if got := ClientIP(r); got != "203.0.113.7" {
		t.Fatalf("trusted: got %q, want first forwarded hop", got)
	}
	r.Header.Del("X-Forwarded-For")
	if got := ClientIP(r); got != "10.0.0.1" {
		t.Fatalf("trusted, no header: got %q", got)
	}
}
