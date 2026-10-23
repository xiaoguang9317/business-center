package httpx

import (
	"fmt"
	"net/http"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
)

// Guard wraps a handler so it only runs for a signed-in user holding at
// least one of perms (none = any signed-in user). The identity module
// provides the implementation.
type Guard func(h http.HandlerFunc, perms ...string) http.Handler

// Router is what modules register their endpoints on. Routes go onto a Gin
// engine; handlers stay plain http.HandlerFuncs (Gin's path parameters are
// passed on as r.PathValue, so modules don't depend on Gin).
type Router struct {
	engine *gin.Engine
	guard  Guard
}

func NewRouter(engine *gin.Engine, guard Guard) *Router {
	return &Router{engine: engine, guard: guard}
}

// Public registers an endpoint anyone can call. pattern is "METHOD /path/{param}".
func (r *Router) Public(pattern string, h http.HandlerFunc) {
	r.handle(pattern, h)
}

// Private registers an endpoint for signed-in users holding any of perms.
func (r *Router) Private(pattern string, h http.HandlerFunc, perms ...string) {
	r.handle(pattern, r.guard(h, perms...))
}

func (r *Router) handle(pattern string, h http.Handler) {
	method, path := SplitPattern(pattern)
	r.engine.Handle(method, path, Wrap(h))
}

var param = regexp.MustCompile(`\{([A-Za-z_][A-Za-z0-9_]*)\}`)

// SplitPattern turns "GET /api/users/{id}" into "GET" and Gin's "/api/users/:id".
func SplitPattern(pattern string) (method, path string) {
	method, path, ok := strings.Cut(pattern, " ")
	if !ok || method == "" || !strings.HasPrefix(path, "/") {
		panic(fmt.Sprintf("httpx: route %q must look like \"GET /path\"", pattern))
	}
	return method, param.ReplaceAllString(path, ":$1")
}

// Wrap runs a plain handler from Gin, with Gin's path parameters available
// as r.PathValue(name).
func Wrap(h http.Handler) gin.HandlerFunc {
	return func(c *gin.Context) {
		for _, p := range c.Params {
			c.Request.SetPathValue(p.Key, p.Value)
		}
		h.ServeHTTP(c.Writer, c.Request)
	}
}
