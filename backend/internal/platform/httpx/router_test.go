package httpx

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestSplitPattern(t *testing.T) {
	for in, want := range map[string][2]string{
		"GET /api/users": {"GET", "/api/users"},
		"DELETE /api/tickets/{id}/images/{image}": {"DELETE", "/api/tickets/:id/images/:image"},
		"POST /api/calls/connect/{token}/imap":    {"POST", "/api/calls/connect/:token/imap"},
	} {
		m, p := SplitPattern(in)
		if m != want[0] || p != want[1] {
			t.Errorf("%q → %q %q, want %q %q", in, m, p, want[0], want[1])
		}
	}
}

// Handlers keep reading path parameters with r.PathValue; static routes win over a parameter.
func TestRouterPathValuesAndStaticRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	e := gin.New()
	guard := func(h http.HandlerFunc, _ ...string) http.Handler { return h }
	r := NewRouter(e, guard)
	r.Public("GET /api/x/{id}/y/{sub}", func(w http.ResponseWriter, req *http.Request) {
		w.Write([]byte(req.PathValue("id") + "," + req.PathValue("sub")))
	})
	r.Private("POST /api/x/self", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("self")) })
	r.Private("POST /api/x/{id}", func(w http.ResponseWriter, req *http.Request) { w.Write([]byte("id=" + req.PathValue("id"))) })

	for _, c := range []struct{ method, path, want string }{
		{"GET", "/api/x/42/y/abc", "42,abc"},
		{"POST", "/api/x/self", "self"},
		{"POST", "/api/x/7", "id=7"},
	} {
		w := httptest.NewRecorder()
		e.ServeHTTP(w, httptest.NewRequest(c.method, c.path, nil))
		if w.Body.String() != c.want {
			t.Errorf("%s %s → %q, want %q", c.method, c.path, w.Body.String(), c.want)
		}
	}
}
