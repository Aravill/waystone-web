package api

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
	"waystone-web/db"
	"waystone-web/discord"
	"waystone-web/middleware"
	"waystone-web/models"
)

const (
	discordLoginStateKey = "discord_login_state"
	discordLoginNextKey  = "discord_login_next"
	// discordRequestKey holds the outcome of a login that ended in an access request (JSON), so
	// /auth/discord/request can show who asked without trusting the query string.
	discordRequestKey = "discord_request"
)

type discordRequestOutcome struct {
	DiscordUserID   string `json:"discord_user_id"`
	Status          string `json:"status"`
	DisplayName     string `json:"display_name"`
	DiscordUsername string `json:"discord_username"`
	AvatarURL       string `json:"avatar_url"`
}

func discordLoginRedirectURI() string {
	return discordConf().publicURL + "/auth/discord/login/callback"
}

// loginDiscordRedirect sends the browser back to the login page with an outcome code.
func loginDiscordRedirect(w http.ResponseWriter, r *http.Request, code string) {
	http.Redirect(w, r, "/login.html?discord="+code, http.StatusSeeOther)
}

// safeNext keeps only a same-origin relative path.
func safeNext(raw string) string {
	if !strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "//") || strings.HasPrefix(raw, "/\\") {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "" || u.Host != "" {
		return ""
	}
	return raw
}

// HandleDiscordLogin (GET /auth/discord/login[?next=]) sends the browser to Discord to approve the
// identify scope. The state (and the page to return to) wait in the cookie session.
func HandleDiscordLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if _, on := discordLoginGuild(); !on {
		http.Redirect(w, r, "/login.html", http.StatusSeeOther)
		return
	}
	state, err := newToken()
	if err != nil {
		loginDiscordRedirect(w, r, "failed")
		return
	}
	if err := middleware.SetSessionValue(w, r, discordLoginStateKey, state); err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	if next := safeNext(r.URL.Query().Get("next")); next != "" {
		if err := middleware.SetSessionValue(w, r, discordLoginNextKey, next); err != nil {
			log.Printf("discord login: %v", err)
		}
	}
	c := discordConf()
	http.Redirect(w, r, discord.AuthorizeURL(c.authorizeBase, c.clientID, discordLoginRedirectURI(), state), http.StatusFound)
}

// HandleDiscordLoginCallback (GET /auth/discord/login/callback) checks the state, trades the code for
// the Discord user, checks they are in the server and then logs a linked account in or records an
// access request.
func HandleDiscordLoginCallback(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	guild, on := discordLoginGuild()
	if !on {
		loginDiscordRedirect(w, r, "off")
		return
	}
	want, _ := middleware.TakeSessionValue(w, r, discordLoginStateKey)
	got := r.URL.Query().Get("state")
	if want == "" || subtle.ConstantTimeCompare([]byte(want), []byte(got)) != 1 {
		loginDiscordRedirect(w, r, "failed")
		return
	}
	if r.URL.Query().Get("error") != "" {
		loginDiscordRedirect(w, r, "cancelled")
		return
	}
	code := r.URL.Query().Get("code")
	if code == "" {
		loginDiscordRedirect(w, r, "failed")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	c := discordConf()
	token, err := discord.ExchangeCode(ctx, c.apiBase, c.clientID, c.clientSecret, code, discordLoginRedirectURI())
	if err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	du, err := discord.OAuthUser(ctx, c.apiBase, token)
	if err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	// Nobody gets in without a definite yes from the server.
	member, err := c.client.GuildMember(ctx, guild, du.ID)
	if err != nil {
		log.Printf("discord login: membership check: %v", err)
		loginDiscordRedirect(w, r, "check_failed")
		return
	}
	if member == nil {
		loginDiscordRedirect(w, r, "not_member")
		return
	}

	link, err := db.GetDiscordLinkByDiscordID(du.ID)
	if err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	if link != nil {
		discordLoginLinked(w, r, link.UserID)
		return
	}

	display := strings.TrimSpace(member.Nick)
	if display == "" {
		display = strings.TrimSpace(du.GlobalName)
	}
	if display == "" {
		display = du.Username
	}
	avatar := discord.AvatarURL(du)
	existing, err := db.GetAccessRequest(du.ID)
	if err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	outcome := discordRequestOutcome{DiscordUserID: du.ID, Status: models.AccessRequestPending, DisplayName: display, DiscordUsername: du.Username, AvatarURL: avatar}
	if existing == nil {
		created, err := db.CreateAccessRequest(models.AccessRequest{DiscordUserID: du.ID, DiscordUsername: du.Username, DisplayName: display, AvatarURL: avatar})
		if err != nil {
			log.Printf("discord login: %v", err)
			loginDiscordRedirect(w, r, "failed")
			return
		}
		if created {
			admins, err := activeAdminIDs()
			if err != nil {
				log.Printf("discord login: admins: %v", err)
			}
			notify("", admins, models.NotificationAccessRequested, nil, "",
				map[string]string{"display_name": display, "discord_username": du.Username})
		}
	} else {
		outcome.Status = existing.Status
		outcome.DisplayName, outcome.DiscordUsername, outcome.AvatarURL = existing.DisplayName, existing.DiscordUsername, existing.AvatarURL
	}
	data, _ := json.Marshal(outcome)
	if err := middleware.SetSessionValue(w, r, discordRequestKey, string(data)); err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	http.Redirect(w, r, "/auth/discord/request", http.StatusSeeOther)
}

// discordLoginLinked signs in the user a verified Discord account is linked to.
func discordLoginLinked(w http.ResponseWriter, r *http.Request, userID string) {
	user, err := db.GetUserByID(userID)
	if err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	if user == nil || user.Deleted {
		loginDiscordRedirect(w, r, "failed")
		return
	}
	if user.Blocked {
		loginDiscordRedirect(w, r, "blocked")
		return
	}
	if user.MustChangePassword {
		// Discord proves who they are, so an old temporary password no longer needs changing.
		if err := db.ClearMustChangePassword(user.ID); err != nil {
			log.Printf("discord login: %v", err)
			loginDiscordRedirect(w, r, "failed")
			return
		}
		if user, err = db.GetUserByID(userID); err != nil || user == nil {
			loginDiscordRedirect(w, r, "failed")
			return
		}
	}
	middleware.TakeSessionValue(w, r, discordRequestKey)
	next, _ := middleware.TakeSessionValue(w, r, discordLoginNextKey)
	if err := middleware.SetSession(w, r, user); err != nil {
		log.Printf("discord login: %v", err)
		loginDiscordRedirect(w, r, "failed")
		return
	}
	dest := safeNext(next)
	if dest == "" {
		dest = "/"
		if user.NeedsProfileSetup {
			dest = "/profile"
		}
	}
	http.Redirect(w, r, dest, http.StatusSeeOther)
}

// HandleDiscordRequestPage (GET /auth/discord/request) serves the login page, which shows the
// waiting or declined card from /auth/discord/status.
func HandleDiscordRequestPage(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	http.ServeFile(w, r, "./static/login.html")
}

// HandleDiscordStatus (GET /auth/discord/status, public) says whether Discord login is on and,
// from the cookie session, what became of this browser's last access request.
func HandleDiscordStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	_, on := discordLoginGuild()
	out := map[string]interface{}{"enabled": on, "invite_url": "", "request": nil}
	if on {
		if st, err := db.GetDiscordSettings(); err == nil {
			out["invite_url"] = st.InviteURL
		}
	}
	if raw := middleware.GetSessionValue(r, discordRequestKey); raw != "" {
		var o discordRequestOutcome
		if json.Unmarshal([]byte(raw), &o) == nil && o.DiscordUserID != "" {
			status := "gone"
			if req, err := db.GetAccessRequest(o.DiscordUserID); err == nil && req != nil {
				status = req.Status
			}
			o.Status = status
			o.DiscordUserID = ""
			out["request"] = o
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, out)
}
