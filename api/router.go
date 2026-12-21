package api

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"waystone-web/config"
	"waystone-web/middleware"
)

// ServePageWithFallback returns an HTTP handler that serves a specific page
// If the page doesn't exist, it serves index.html as fallback for SPA routing
func ServePageWithFallback(pageName string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Construct the file path
		filePath := filepath.Join("./static", pageName)

		// Check if file exists
		if _, err := os.Stat(filePath); err == nil {
			// File exists, serve it
			http.ServeFile(w, r, filePath)
		} else {
			// File doesn't exist, return 404
			http.NotFound(w, r)
		}
	}
}

// RevalidateUnversioned makes browsers check back (a cheap 304) before reusing anything requested
// without a ?v= cache-busting query, so a deploy's new pages, which point at the new ?v= assets,
// show at once. Handlers that set their own Cache-Control (immutable uploads) override it.
func RevalidateUnversioned(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("v") == "" {
			w.Header().Set("Cache-Control", "no-cache")
		}
		next.ServeHTTP(w, r)
	})
}

func RegisterRoutes() {
	// Public auth endpoints
	http.HandleFunc("/auth/login", HandleLogin)
	http.HandleFunc("/auth/change-password", HandleChangePassword)
	http.HandleFunc("/auth/logout", HandleLogout)
	http.HandleFunc("/auth/current-user", HandleGetCurrentUser)

	// Public web app files: the manifest and the push service worker (served from the root so its
	// scope covers the whole site)
	http.HandleFunc("/manifest.webmanifest", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/manifest+json")
		http.ServeFile(w, r, "./static/manifest.webmanifest")
	})
	http.HandleFunc("/sw.js", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFile(w, r, "./static/sw.js")
	})

	// Public calendar feed (authenticated by the unguessable token in the URL)
	http.HandleFunc("/calendar/", HandleCalendarFeed)

	// Public invite links (authenticated by the unguessable token in the URL)
	http.HandleFunc("/invite/", HandleInvitePage)
	http.HandleFunc("/api/invite/", HandleInviteAPI)

	// Public Discord login (the Discord account is the credential; membership is checked at every login)
	http.HandleFunc("/auth/discord/login", HandleDiscordLogin)
	http.HandleFunc("/auth/discord/login/callback", HandleDiscordLoginCallback)
	http.HandleFunc("/auth/discord/request", HandleDiscordRequestPage)
	http.HandleFunc("/auth/discord/status", HandleDiscordStatus)

	// Protected API endpoints (wrapped with auth middleware)
	http.Handle("/api/campaigns", middleware.AuthMiddleware(http.HandlerFunc(HandleCampaigns)))
	http.Handle("/api/campaigns/", middleware.AuthMiddleware(http.HandlerFunc(HandleCampaignRoutes)))
	http.Handle("/api/codices", middleware.AuthMiddleware(codexGate(http.HandlerFunc(HandleCodexRoutes))))
	http.Handle("/api/codices/", middleware.AuthMiddleware(codexGate(http.HandlerFunc(HandleCodexRoutes))))
	http.Handle("/api/push", middleware.AuthMiddleware(http.HandlerFunc(HandlePushRoutes)))
	http.Handle("/api/push/", middleware.AuthMiddleware(http.HandlerFunc(HandlePushRoutes)))
	http.Handle("/api/characters", middleware.AuthMiddleware(http.HandlerFunc(HandleCharacters)))
	http.Handle("/api/characters/", middleware.AuthMiddleware(http.HandlerFunc(HandleCharacterRoutes)))
	http.Handle("/api/version", middleware.AuthMiddleware(http.HandlerFunc(HandleVersion)))
	http.Handle("/api/agenda", middleware.AuthMiddleware(http.HandlerFunc(HandleAgenda)))
	http.Handle("/api/calendar", middleware.AuthMiddleware(http.HandlerFunc(HandleUserCalendar)))
	http.Handle("/api/systems", middleware.AuthMiddleware(http.HandlerFunc(HandleSystems)))
	http.Handle("/api/profile/password", middleware.AuthMiddleware(http.HandlerFunc(HandleProfilePassword)))
	http.Handle("/api/profile/avatar", middleware.AuthMiddleware(http.HandlerFunc(HandleProfileAvatar)))
	http.Handle("/api/users/", middleware.AuthMiddleware(http.HandlerFunc(HandleUserRoutes)))
	http.Handle("/api/systems/", middleware.AuthMiddleware(http.HandlerFunc(HandleSystemRoutes)))
	http.Handle("/api/notifications", middleware.AuthMiddleware(http.HandlerFunc(HandleNotifications)))
	http.Handle("/api/notifications/", middleware.AuthMiddleware(http.HandlerFunc(HandleNotificationRoutes)))
	http.Handle("/api/profile", middleware.AuthMiddleware(http.HandlerFunc(HandleProfile)))
	http.Handle("/api/profile/setup-complete", middleware.AuthMiddleware(http.HandlerFunc(HandleProfileSetupComplete)))
	http.Handle("/api/profile/home-steps/hide", middleware.AuthMiddleware(http.HandlerFunc(HandleProfileHomeStepsHide)))
	http.Handle("/api/profile/calendar", middleware.AuthMiddleware(http.HandlerFunc(HandleCalendarToken)))
	http.Handle("/api/jukebox/live", middleware.AuthMiddleware(http.HandlerFunc(HandleJukeboxLive)))

	// Static files - MUST be registered BEFORE "/" handler to take precedence
	fs := http.FileServer(http.Dir("./static"))

	// Individual static file handlers for CSS, JS (no auth required)
	http.HandleFunc("/dashboard.css", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/dashboard.css")
	})
	http.HandleFunc("/dashboard.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/dashboard.js")
	})
	http.HandleFunc("/styles.css", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/styles.css")
	})
	http.HandleFunc("/script.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/script.js")
	})
	http.HandleFunc("/campaigns.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/campaigns.js")
	})
	http.HandleFunc("/profile.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/profile.js")
	})
	http.HandleFunc("/login.html", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/login.html")
	})
	http.HandleFunc("/blocked.html", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/blocked.html")
	})
	http.HandleFunc("/change-password.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/change-password.js")
	})

	// /static/ prefix for any other static assets
	http.Handle("/static/", http.StripPrefix("/static/", fs))

	// Protected page routes - serve authenticated pages
	http.Handle("/", middleware.AuthMiddleware(http.HandlerFunc(ServePageWithFallback("dashboard.html"))))
	http.Handle("/campaigns", middleware.AuthMiddleware(http.HandlerFunc(ServePageWithFallback("campaigns.html"))))
	// /calendar is the user calendar page; /calendar/{token}.ics (the public feed) is a different pattern
	http.Handle("/calendar", middleware.AuthMiddleware(http.HandlerFunc(ServePageWithFallback("user-calendar.html"))))
	gamePage := ServePageWithFallback("game.html")
	calendarPage := ServePageWithFallback("calendar.html")
	jukeboxPage := ServePageWithFallback("jukebox.html")
	http.Handle("/games/", middleware.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// /games/{id}/calendar is the calendar page, /games/{id}/journal/{sessionId}[/edit|/history]
		// the old journal URLs (they redirect to the codex page); every other /games/ path (including
		// /games/{id}/content, the Content & consent tab) is the game page
		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		if len(parts) == 3 && parts[2] == "calendar" {
			calendarPage(w, r)
			return
		}
		if len(parts) == 3 && parts[2] == "jukebox" {
			jukeboxPage(w, r)
			return
		}
		if (len(parts) == 4 || len(parts) == 5 && (parts[4] == "edit" || parts[4] == "history")) && parts[2] == "journal" {
			redirectOldJournalURL(w, r, parts)
			return
		}
		gamePage(w, r)
	})))
	charactersPage := ServePageWithFallback("characters.html")
	characterPage := ServePageWithFallback("character.html")
	http.Handle("/characters", middleware.AuthMiddleware(http.HandlerFunc(charactersPage)))
	http.Handle("/characters/", middleware.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// /characters/ alone is the list; the detail page reads the id from the path
		if strings.Trim(r.URL.Path, "/") == "characters" {
			charactersPage(w, r)
			return
		}
		characterPage(w, r)
	})))
	codexPage := ServePageWithFallback("codex.html")
	http.Handle("/codices", middleware.AuthMiddleware(codexGate(codexPage)))
	http.Handle("/codex", http.HandlerFunc(redirectOldCodexURL))
	http.Handle("/codices/", middleware.AuthMiddleware(codexGate(codexPage)))
	http.Handle("/codex/", http.HandlerFunc(redirectOldCodexURL))
	http.Handle("/games", http.RedirectHandler("/campaigns", http.StatusSeeOther))
	http.Handle("/auth/discord/start", middleware.AuthMiddleware(http.HandlerFunc(HandleDiscordStart)))
	http.Handle("/auth/discord/callback", middleware.AuthMiddleware(http.HandlerFunc(HandleDiscordCallback)))
	http.Handle("/api/profile/discord", middleware.AuthMiddleware(http.HandlerFunc(HandleProfileDiscord)))
	http.Handle("/api/profile/discord/test", middleware.AuthMiddleware(http.HandlerFunc(HandleProfileDiscordTest)))
	http.Handle("/api/profile/discord/import", middleware.AuthMiddleware(http.HandlerFunc(HandleProfileDiscordImport)))
	http.Handle("/profile", middleware.AuthMiddleware(http.HandlerFunc(ServePageWithFallback("profile.html"))))
	http.Handle("/profile/notifications", middleware.AuthMiddleware(http.HandlerFunc(ServePageWithFallback("profile-notifications.html"))))
	http.Handle("/profile/consent", middleware.AuthMiddleware(http.HandlerFunc(ServePageWithFallback("profile-consent.html"))))
	http.Handle("/api/consent", middleware.AuthMiddleware(http.HandlerFunc(HandleConsentRoutes)))
	http.Handle("/api/consent/", middleware.AuthMiddleware(http.HandlerFunc(HandleConsentRoutes)))
	http.Handle("/change-password", middleware.AuthMiddleware(http.HandlerFunc(ServePageWithFallback("change-password.html"))))

	// Admin page
	http.Handle("/admin/users", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminUsersPage)))
	http.Handle("/admin/access", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminAccessPage)))
	http.Handle("/admin/systems", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminSystemsPage)))
	http.Handle("/admin/integrations", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminIntegrationsPage)))
	http.Handle("/admin/discord", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminDiscordPage)))
	http.Handle("/admin/consent", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminConsentPage)))
	http.Handle("/admin", middleware.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/admin/users", http.StatusSeeOther)
	})))

	// Admin API
	http.Handle("/api/admin/users", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminUsers)))
	http.Handle("/api/admin/users/", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminUserActions)))
	http.Handle("/api/admin/access-requests", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminAccessRequests)))
	http.Handle("/api/admin/access-requests/", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminAccessRequestActions)))
	http.Handle("/api/admin/access", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminAccess)))
	http.Handle("/api/admin/access/", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminAccessActions)))
	http.Handle("/api/admin/integrations", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminIntegrations)))
	http.Handle("/api/admin/discord", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminDiscord)))
	http.Handle("/api/admin/discord/", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminDiscordActions)))
	http.Handle("/api/admin/campaigns/", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminCampaignActions)))
	http.Handle("/api/admin/consent", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminConsent)))
	http.Handle("/api/admin/systems", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminSystems)))
	http.Handle("/api/admin/systems/", middleware.AuthMiddleware(http.HandlerFunc(HandleAdminSystemActions)))

	// Admin static
	http.HandleFunc("/admin-users.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/admin-users.js")
	})
	http.HandleFunc("/admin-access.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/admin-access.js")
	})
	http.HandleFunc("/admin-systems.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/admin-systems.js")
	})
	http.HandleFunc("/admin-integrations.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/admin-integrations.js")
	})
	http.HandleFunc("/admin-discord.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "./static/admin-discord.js")
	})
}

func HandleCampaignRoutes(w http.ResponseWriter, r *http.Request) {
	// Handle nested campaign routes like /api/campaigns/{id}/sessions...
	path := r.URL.Path

	// For other nested campaign routes, dispatch based on path
	parts := strings.Split(strings.TrimPrefix(path, "/api/campaigns/"), "/")
	if len(parts) >= 2 && parts[1] == "sessions" {
		// Handle session list and creation
		if len(parts) == 2 {
			HandleSessions(w, r)
		} else {
			// Handle session-specific actions
			HandleSessionActions(w, r)
		}
		return
	}

	if len(parts) == 3 && parts[1] == "jukebox" && parts[2] == "ws" {
		HandleJukeboxWS(w, r)
		return
	}
	if len(parts) == 2 && parts[1] == "consent" {
		handleGetCampaignConsent(w, r, parts[0])
		return
	}
	if len(parts) == 2 && parts[1] == "content" {
		handlePutCampaignContent(w, r, parts[0])
		return
	}
	if len(parts) == 2 && parts[1] == "poll-schedule" {
		HandlePollSchedule(w, r)
		return
	}

	if len(parts) >= 2 && parts[1] == "polls" {
		HandlePolls(w, r)
		return
	}

	if len(parts) >= 3 && parts[1] == "journal" {
		HandleJournal(w, r)
		return
	}

	if len(parts) >= 2 && parts[1] == "played-sessions" {
		HandlePlayedSessions(w, r)
		return
	}

	if len(parts) >= 2 && parts[1] == "signups" {
		if len(parts) == 2 {
			HandleCampaignSignups(w, r)
		} else {
			HandleCampaignSignupActions(w, r)
		}
		return
	}
	if len(parts) == 2 && parts[1] == "character" {
		HandleCampaignCharacter(w, r)
		return
	}
	if len(parts) == 2 && parts[1] == "follow" {
		HandleCampaignFollow(w, r)
		return
	}
	if len(parts) == 2 && parts[1] == "signups-open" {
		HandleCampaignSignupsOpen(w, r)
		return
	}
	if len(parts) == 3 && parts[1] == "players" {
		HandleCampaignPlayerActions(w, r)
		return
	}

	if len(parts) == 1 && parts[0] != "" {
		HandleCampaignActions(w, r)
		return
	}
	if len(parts) == 2 && parts[1] == "status" {
		HandleCampaignStatus(w, r)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusNotFound)
	fmt.Fprintf(w, `{"error": "not found"}`)
}

// HandleVersion returns the deployed app version (GET /api/version).
func HandleVersion(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"version": config.Version})
}
