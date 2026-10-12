package httpx

import "net/http"

// Guard wraps a handler so it only runs for a signed-in user holding at
// least one of perms (none = any signed-in user). The identity module
// provides the implementation.
type Guard func(h http.HandlerFunc, perms ...string) http.Handler

// Router is what modules register their endpoints on.
type Router struct {
	mux   *http.ServeMux
	guard Guard
}

func NewRouter(mux *http.ServeMux, guard Guard) *Router {
	return &Router{mux: mux, guard: guard}
}

// Public registers an endpoint anyone can call.
func (r *Router) Public(pattern string, h http.HandlerFunc) {
	r.mux.HandleFunc(pattern, h)
}

// Private registers an endpoint for signed-in users holding any of perms.
func (r *Router) Private(pattern string, h http.HandlerFunc, perms ...string) {
	r.mux.Handle(pattern, r.guard(h, perms...))
}
