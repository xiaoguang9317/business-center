// Package httpx holds the HTTP plumbing shared by every module: JSON
// helpers, error responses, middleware, rate limiting and the router.
package httpx

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"businesscenter/internal/platform/database"
)

// JSON writes v with the given status code.
func JSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

// Error writes {"error": msg}.
func Error(w http.ResponseWriter, code int, msg string) {
	JSON(w, code, map[string]string{"error": msg})
}

// NoContent writes 204.
func NoContent(w http.ResponseWriter) { w.WriteHeader(http.StatusNoContent) }

// Decode reads a JSON body (max 64 KiB, unknown fields rejected) into v.
// On failure it writes a 400 and returns false.
func Decode(w http.ResponseWriter, r *http.Request, v any) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		Error(w, 400, "invalid JSON body: "+err.Error())
		return false
	}
	return true
}

// StoreError maps database sentinel errors to responses; anything else is
// logged and becomes a 500. `what` names the thing, e.g. "product".
func StoreError(w http.ResponseWriter, err error, what string) {
	switch {
	case errors.Is(err, database.ErrNotFound):
		Error(w, 404, what+" not found")
	case errors.Is(err, database.ErrConflict):
		Error(w, 409, what+" already exists")
	case errors.Is(err, database.ErrInUse):
		Error(w, 409, what+" is still in use")
	default:
		slog.Error("store", "what", what, "err", err)
		Error(w, 500, "internal error")
	}
}

// TrustProxy makes ClientIP honour X-Forwarded-For (set from TRUST_PROXY).
var TrustProxy bool

// ClientIP is the connecting address, or the first X-Forwarded-For hop when
// TrustProxy is set.
func ClientIP(r *http.Request) string {
	if TrustProxy {
		if fwd, _, _ := strings.Cut(r.Header.Get("X-Forwarded-For"), ","); strings.TrimSpace(fwd) != "" {
			return strings.TrimSpace(fwd)
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// ValidUUID reports whether s is a canonical UUID string.
func ValidUUID(s string) bool {
	var u pgtype.UUID
	return len(s) == 36 && u.Scan(s) == nil
}
