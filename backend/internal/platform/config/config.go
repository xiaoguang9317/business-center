// Package config reads settings from the environment (and an optional .env).
package config

import (
	"bufio"
	"os"
	"strings"
	"time"
)

type Config struct {
	Addr           string
	DatabaseURL    string
	JWTSecret      string
	JWTTTL         time.Duration
	AdminUsername  string
	AdminPassword  string
	SigningKey     string // base64 Ed25519 seed; overrides SigningKeyFile
	SigningKeyFile string

	AllowRegistration bool // self-service sign-up on the login page

	// TrustProxy takes the client IP from X-Forwarded-For. Enable it only when
	// the server is reachable solely through a proxy (e.g. Vercel rewrites).
	TrustProxy bool

	// AppURL is the address people open the UI at (used in emailed/copied links
	// and OAuth redirects back to the UI).
	AppURL string
	// SecretKey (base64, 32 bytes) or SecretKeyFile encrypts stored secrets
	// such as Google refresh tokens.
	SecretKey     string
	SecretKeyFile string

	Google    GoogleConfig
	Microsoft MicrosoftConfig
}

// MicrosoftConfig is an app registration in Microsoft Entra ID (Outlook calendars).
type MicrosoftConfig struct {
	ClientID     string
	ClientSecret string
	RedirectURL  string
	Tenant       string // "common" = work/school and personal accounts
	// endpoint overrides, for tests only
	AuthURL, TokenURL, GraphURL string
}

// GoogleConfig is the OAuth client from Google Cloud Console (Call Manager).
type GoogleConfig struct {
	ClientID     string
	ClientSecret string
	RedirectURL  string
	// endpoint overrides, for tests only
	AuthURL, TokenURL, APIURL, UserInfoURL, RevokeURL string
}

// listenAddr is ADDR, else :$PORT (Vercel, Render, Fly…), else :8080.
func listenAddr() string {
	if a := os.Getenv("ADDR"); a != "" {
		return a
	}
	if p := os.Getenv("PORT"); p != "" {
		return ":" + p
	}
	return ":8080"
}

// Serverless reports whether we run on a platform with a read-only,
// throw-away disk and several instances (Vercel), where keys can't be
// generated and saved on first start.
func Serverless() bool { return os.Getenv("VERCEL") != "" }

func Load() Config {
	loadDotEnv(".env")
	ttl, err := time.ParseDuration(get("JWT_TTL", "12h"))
	if err != nil {
		ttl = 12 * time.Hour
	}
	c := Config{
		Addr:           listenAddr(),
		DatabaseURL:    get("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/license_key?sslmode=disable"),
		JWTSecret:      os.Getenv("JWT_SECRET"),
		JWTTTL:         ttl,
		AdminUsername:  get("ADMIN_USERNAME", "guang"),
		AdminPassword:  get("ADMIN_PASSWORD", "weilechenggong"),
		SigningKey:     os.Getenv("SIGNING_KEY"),
		SigningKeyFile: get("SIGNING_KEY_FILE", "data/ed25519.seed"),

		AllowRegistration: get("ALLOW_REGISTRATION", "true") == "true",
		TrustProxy:        get("TRUST_PROXY", "false") == "true",

		AppURL:        strings.TrimRight(get("APP_URL", "http://localhost:8080"), "/"),
		SecretKey:     os.Getenv("SECRET_KEY"),
		SecretKeyFile: get("SECRET_KEY_FILE", "data/secret.key"),
	}
	c.Google = GoogleConfig{
		ClientID:     os.Getenv("GOOGLE_CLIENT_ID"),
		ClientSecret: os.Getenv("GOOGLE_CLIENT_SECRET"),
		RedirectURL:  get("GOOGLE_REDIRECT_URL", c.AppURL+"/api/calls/oauth/callback"),
		AuthURL:      os.Getenv("GOOGLE_AUTH_URL"),
		TokenURL:     os.Getenv("GOOGLE_TOKEN_URL"),
		APIURL:       os.Getenv("GOOGLE_API_URL"),
		UserInfoURL:  os.Getenv("GOOGLE_USERINFO_URL"),
		RevokeURL:    os.Getenv("GOOGLE_REVOKE_URL"),
	}
	c.Microsoft = MicrosoftConfig{
		ClientID:     os.Getenv("MICROSOFT_CLIENT_ID"),
		ClientSecret: os.Getenv("MICROSOFT_CLIENT_SECRET"),
		RedirectURL:  get("MICROSOFT_REDIRECT_URL", c.AppURL+"/api/calls/oauth/microsoft/callback"),
		Tenant:       get("MICROSOFT_TENANT", "common"),
		AuthURL:      os.Getenv("MICROSOFT_AUTH_URL"),
		TokenURL:     os.Getenv("MICROSOFT_TOKEN_URL"),
		GraphURL:     os.Getenv("MICROSOFT_GRAPH_URL"),
	}
	return c
}

func get(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

// loadDotEnv sets KEY=VALUE pairs from path without overriding variables
// already present in the environment.
func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		k = strings.TrimSpace(k)
		v = strings.Trim(strings.TrimSpace(v), `"'`)
		if _, set := os.LookupEnv(k); !set {
			os.Setenv(k, v)
		}
	}
}
