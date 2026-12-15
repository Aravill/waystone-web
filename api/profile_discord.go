package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strings"
	"time"
	"waystone-web/db"
	"waystone-web/discord"
)

// HandleProfileDiscord serves the signed-in user's own Discord link on Profile:
// GET (state), PUT {sessions, signups, characters, consent} (DM toggles) and DELETE (disconnect).
func HandleProfileDiscord(w http.ResponseWriter, r *http.Request) {
	userID, _ := r.Context().Value("user_id").(string)
	switch r.Method {
	case http.MethodGet:
		getProfileDiscord(w, r, userID)
	case http.MethodPut:
		link, err := db.GetDiscordLink(userID)
		if err != nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to load the Discord link")
			return
		}
		if link == nil {
			writeJSONError(w, http.StatusNotFound, "Discord isn't connected")
			return
		}
		// A field missing from the body keeps its stored value.
		req := struct {
			Sessions   bool `json:"sessions"`
			Signups    bool `json:"signups"`
			Characters bool `json:"characters"`
			Consent    bool `json:"consent"`
		}{link.DMSessions, link.DMSignups, link.DMCharacters, link.DMConsent}
		if !codexDecode(w, r, 4<<10, &req) {
			return
		}
		if err := db.SetDiscordToggles(userID, req.Sessions, req.Signups, req.Characters, req.Consent); err != nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to save")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
	case http.MethodDelete:
		// Without a password, the link is the only way in.
		u, err := db.GetUserByID(userID)
		if err != nil || u == nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to disconnect")
			return
		}
		if u.PasswordHash == "" {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "Set a password first, or you won't be able to log in.", "code": "password_required"})
			return
		}
		if err := db.DeleteDiscordLink(userID); err != nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to disconnect")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
	default:
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func getProfileDiscord(w http.ResponseWriter, r *http.Request, userID string) {
	out := map[string]interface{}{
		"enabled": discordEnabled(), "can_link": discordCanLink(), "linked": false,
		"username": "", "toggles": map[string]bool{"sessions": true, "signups": true, "characters": true, "consent": true},
		"in_guild": nil, "invite_url": "", "dm_error": "", "dm_error_at": "",
	}
	if !discordEnabled() {
		writeJSON(w, http.StatusOK, out)
		return
	}
	settings, err := db.GetDiscordSettings()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load settings")
		return
	}
	out["invite_url"] = settings.InviteURL
	link, err := db.GetDiscordLink(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the Discord link")
		return
	}
	if link == nil {
		writeJSON(w, http.StatusOK, out)
		return
	}
	out["linked"] = true
	out["username"] = link.DiscordUsername
	out["toggles"] = map[string]bool{"sessions": link.DMSessions, "signups": link.DMSignups, "characters": link.DMCharacters, "consent": link.DMConsent}
	out["dm_error"] = link.DMError
	out["dm_error_at"] = link.DMErrorAt
	if settings.GuildID != "" {
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()
		if m, err := discordConf().client.GuildMember(ctx, settings.GuildID, link.DiscordUserID); err == nil {
			out["in_guild"] = m != nil
		}
	}
	writeJSON(w, http.StatusOK, out)
}

// HandleProfileDiscordTest (POST /api/profile/discord/test) sends the user a test DM right away.
func HandleProfileDiscordTest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	if !discordEnabled() {
		writeJSONError(w, http.StatusConflict, "Discord isn't set up")
		return
	}
	userID, _ := r.Context().Value("user_id").(string)
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	err := sendDM(ctx, userID, discordPayload("Test message from Waystone. DMs work.", discordButtonFor("Notification settings", "/profile/notifications")))
	switch {
	case err == nil:
		writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
	case err == errNoDiscordLink:
		writeJSONError(w, http.StatusConflict, "Discord isn't connected")
	case discord.HasCode(err, discord.CodeCannotDM):
		writeJSONError(w, http.StatusBadGateway, "Discord can't reach you: rejoin the server or allow DMs from server members")
	default:
		log.Printf("discord test dm: %v", err)
		writeJSONError(w, http.StatusBadGateway, "Discord didn't accept the message")
	}
}

var errDiscordAvatarDownload = errors.New("could not download the Discord picture")

// copyDiscordAvatar downloads a Discord CDN picture and stores it as the user's avatar.
// errDiscordAvatarDownload means the download failed or the file isn't an accepted picture.
func copyDiscordAvatar(ctx context.Context, userID, src string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, src, nil)
	if err != nil {
		return errDiscordAvatarDownload
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return errDiscordAvatarDownload
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxAvatarBytes+1))
	contentType := http.DetectContentType(data)
	if err != nil || resp.StatusCode != http.StatusOK || len(data) == 0 || len(data) > maxAvatarBytes || !allowedLogoTypes[contentType] {
		return errDiscordAvatarDownload
	}
	return db.SetUserAvatar(userID, data, contentType)
}

// HandleProfileDiscordImport (POST /api/profile/discord/import, {name, avatar}) copies the linked
// Discord account's display name into the nickname and/or its picture into the avatar.
func HandleProfileDiscordImport(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	if !discordEnabled() {
		writeJSONError(w, http.StatusConflict, "Discord isn't set up")
		return
	}
	userID, _ := r.Context().Value("user_id").(string)
	var body struct {
		Name   bool `json:"name"`
		Avatar bool `json:"avatar"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	link, err := db.GetDiscordLink(userID)
	if err != nil || link == nil {
		writeJSONError(w, http.StatusConflict, "Discord isn't connected")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	du, err := discordConf().client.GetUser(ctx, link.DiscordUserID)
	if err != nil {
		log.Printf("discord import: %v", err)
		writeJSONError(w, http.StatusBadGateway, "Could not reach Discord. Try again.")
		return
	}
	if body.Name {
		name := strings.TrimSpace(du.GlobalName)
		if name == "" {
			name = du.Username
		}
		if rs := []rune(name); len(rs) > 32 {
			name = string(rs[:32])
		}
		if err := db.SetUserProfile(userID, nil, &name); err != nil {
			log.Printf("discord import name: %v", err)
			writeJSONError(w, http.StatusInternalServerError, "failed to save the name")
			return
		}
	}
	if body.Avatar {
		src := discord.AvatarURL(du)
		if src == "" {
			writeJSONError(w, http.StatusConflict, "Your Discord account has no profile picture")
			return
		}
		if err := copyDiscordAvatar(ctx, userID, src); err != nil {
			if errors.Is(err, errDiscordAvatarDownload) {
				writeJSONError(w, http.StatusBadGateway, "Could not download the picture from Discord")
				return
			}
			log.Printf("discord import avatar: %v", err)
			writeJSONError(w, http.StatusInternalServerError, "failed to save the picture")
			return
		}
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{"status": "success"})
}
