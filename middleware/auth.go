package middleware

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/gorilla/sessions"
	"waystone-web/db"
	"waystone-web/models"
)

var sessionStore sessions.Store

const (
	SessionName         = "auth_session"
	minSessionSecretLen = 32
	// sessionRenewAfter limits renewal to one new cookie a day per browser.
	sessionRenewAfter = 24 * time.Hour
)

// Placeholder secrets that shipped in earlier code/config; anyone could forge cookies with them.
var knownPlaceholderSecrets = []string{
	"default-insecure-secret-change-this",
	"your-secret-key-change-me",
	"change-me-to-random-secret-in-production",
}

// InitAuth exits the process if SESSION_SECRET is missing, a known placeholder, or too short.
func InitAuth() {
	sessionSecret := os.Getenv("SESSION_SECRET")
	const hint = "generate one with: openssl rand -base64 32"
	switch {
	case sessionSecret == "":
		log.Fatalf("SESSION_SECRET is not set; %s", hint)
	case slices.Contains(knownPlaceholderSecrets, sessionSecret):
		log.Fatalf("SESSION_SECRET is a known placeholder value; %s", hint)
	case len(sessionSecret) < minSessionSecretLen:
		log.Fatalf("SESSION_SECRET must be at least %d characters (got %d); %s", minSessionSecretLen, len(sessionSecret), hint)
	}

	store := sessions.NewCookieStore([]byte(sessionSecret))
	// Every session copies these Options (gorilla's store.New), so the
	// MaxAge -1 deletion cookie in ClearSession carries the same flags.
	store.Options = &sessions.Options{
		Path:     "/",
		HttpOnly: true,
		Secure:   sessionCookieSecure(),
		SameSite: http.SameSiteLaxMode,
	}
	// MaxAge sets both the cookie lifetime and securecookie's server-side
	// expiry check, so the two can't drift apart.
	store.MaxAge(30 * 24 * 60 * 60)
	sessionStore = store
}

// sessionCookieSecure reads SESSION_COOKIE_SECURE (default true). Browsers
// silently drop Secure cookies on plain-HTTP origins other than localhost:
// http://localhost:8080 still works, but logging in via http://<lan-ip>:8080
// without the TLS proxy returns 200 yet the cookie never sticks. Set it to
// false only for such plain-HTTP setups.
func sessionCookieSecure() bool {
	v := os.Getenv("SESSION_COOKIE_SECURE")
	if v == "" {
		return true
	}
	secure, err := strconv.ParseBool(v)
	if err != nil {
		log.Printf("WARNING: invalid SESSION_COOKIE_SECURE %q; keeping session cookies Secure", v)
		return true
	}
	if !secure {
		log.Printf("WARNING: SESSION_COOKIE_SECURE=false: session cookies are sent over plain HTTP")
	}
	return secure
}

// SetSession stores the user ID, session version and renewal time; everything else is read
// from the DB per request. An undecodable cookie (e.g. after rotating SESSION_SECRET) comes
// back as a usable new session plus an error, so it is simply overwritten.
func SetSession(w http.ResponseWriter, r *http.Request, user *models.User) error {
	session, err := sessionStore.Get(r, SessionName)
	if session == nil {
		return err
	}

	session.Values["user_id"] = user.ID
	session.Values["session_version"] = user.SessionVersion
	session.Values["renewed_at"] = time.Now().Unix()

	return session.Save(r, w)
}

// SetSessionValue stores one extra value (such as an OAuth state) in the cookie session.
func SetSessionValue(w http.ResponseWriter, r *http.Request, key, value string) error {
	session, err := sessionStore.Get(r, SessionName)
	if session == nil {
		return err
	}
	session.Values[key] = value
	return session.Save(r, w)
}

// GetSessionValue reads an extra session value without removing it.
func GetSessionValue(r *http.Request, key string) string {
	session, err := sessionStore.Get(r, SessionName)
	if err != nil || session == nil {
		return ""
	}
	v, _ := session.Values[key].(string)
	return v
}

// TakeSessionValue returns an extra session value and removes it, so it works once.
func TakeSessionValue(w http.ResponseWriter, r *http.Request, key string) (string, error) {
	session, err := sessionStore.Get(r, SessionName)
	if err != nil {
		return "", err
	}
	v, _ := session.Values[key].(string)
	if _, ok := session.Values[key]; ok {
		delete(session.Values, key)
		if err := session.Save(r, w); err != nil {
			return v, err
		}
	}
	return v, nil
}

// renewSessionIfDue restarts the cookie's 30 days for an active user, so only
// inactivity logs them out. Cookies from before renewed_at existed count as due.
func renewSessionIfDue(w http.ResponseWriter, r *http.Request, user *models.User) {
	session, err := sessionStore.Get(r, SessionName)
	if err != nil {
		return
	}
	last, _ := session.Values["renewed_at"].(int64)
	if time.Since(time.Unix(last, 0)) < sessionRenewAfter {
		return
	}
	if err := SetSession(w, r, user); err != nil {
		log.Printf("failed to renew session: %v", err)
	}
}

// loginRedirectURL sends the user back to the requested page after login.
func loginRedirectURL(r *http.Request) string {
	if r.Method != http.MethodGet || r.URL.RequestURI() == "/" {
		return "/login.html"
	}
	return "/login.html?next=" + url.QueryEscape(r.URL.RequestURI())
}

func GetSession(r *http.Request) (map[interface{}]interface{}, error) {
	session, err := sessionStore.Get(r, SessionName)
	if err != nil {
		return nil, err
	}

	if session.IsNew {
		return nil, fmt.Errorf("not authenticated")
	}

	return session.Values, nil
}

func ClearSession(w http.ResponseWriter, r *http.Request) error {
	session, err := sessionStore.Get(r, SessionName)
	if session == nil {
		return err
	}

	session.Options.MaxAge = -1
	return session.Save(r, w)
}

// SessionUser loads the session's user from the DB. It returns (nil, nil) and
// clears the cookie when the session is missing, the user is gone, or the
// cookie's session_version no longer matches (password changed, blocked, ...).
// Blocked users are returned as-is so callers can respond accordingly.
func SessionUser(w http.ResponseWriter, r *http.Request) (*models.User, error) {
	session, err := GetSession(r)
	if err != nil {
		return nil, nil
	}
	userID, _ := session["user_id"].(string)
	if userID == "" {
		ClearSession(w, r)
		return nil, nil
	}
	user, err := db.GetUserByID(userID)
	if err != nil {
		return nil, err
	}
	if user == nil || user.Deleted {
		ClearSession(w, r)
		return nil, nil
	}
	if user.Blocked {
		return user, nil
	}
	if version, ok := session["session_version"].(int); !ok || version != user.SessionVersion {
		ClearSession(w, r)
		return nil, nil
	}
	return user, nil
}

func AuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		isAPI := strings.HasPrefix(r.URL.Path, "/api/")
		dbUser, err := SessionUser(w, r)
		if err != nil {
			// Fail closed on DB errors: we can't verify the session.
			log.Printf("AuthMiddleware: DB error: %v", err)
			if isAPI {
				writeJSONError(w, http.StatusInternalServerError, "failed to verify session")
			} else {
				http.Error(w, "failed to verify session", http.StatusInternalServerError)
			}
			return
		}
		if dbUser == nil {
			if isAPI {
				writeJSONError(w, http.StatusUnauthorized, "session expired")
			} else {
				http.Redirect(w, r, loginRedirectURL(r), http.StatusSeeOther)
			}
			return
		}
		if dbUser.Blocked {
			ClearSession(w, r)
			if isAPI {
				writeJSONError(w, http.StatusForbidden, "account blocked")
			} else {
				http.Redirect(w, r, "/blocked.html", http.StatusSeeOther)
			}
			return
		}
		if dbUser.MustChangePassword {
			if isAPI {
				writeJSONError(w, http.StatusForbidden, "password change required")
				return
			}
			if r.URL.Path != "/change-password" {
				http.Redirect(w, r, "/change-password", http.StatusSeeOther)
				return
			}
		}

		// Page loads only: a slow API response could re-set the cookie after logout.
		if !isAPI && r.Method == http.MethodGet {
			renewSessionIfDue(w, r, dbUser)
		}

		ctx := context.WithValue(r.Context(), "user_id", dbUser.ID)

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func writeJSONError(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
