package api

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
	"waystone-web/auth"
	"waystone-web/db"
	"waystone-web/models"
)

type accessRequestJSON struct {
	models.AccessRequest
	SuggestedUsername string `json:"suggested_username,omitempty"`
}

// suggestUsername cleans a Discord account name to the username rules and avoids names in taken
// (lower-cased) by adding -2, -3 and so on.
func suggestUsername(name string, taken map[string]bool) string {
	var b strings.Builder
	for _, r := range strings.ToLower(name) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '_' || r == '-' {
			b.WriteRune(r)
		}
	}
	base := b.String()
	if len(base) > 32 {
		base = base[:32]
	}
	if len(base) < 2 {
		base = "user"
	}
	if !taken[base] {
		return base
	}
	for n := 2; ; n++ {
		sfx := "-" + strconv.Itoa(n)
		cand := base
		if len(cand)+len(sfx) > 32 {
			cand = cand[:32-len(sfx)]
		}
		if cand += sfx; !taken[cand] {
			return cand
		}
	}
}

// HandleAdminAccessRequests (GET /api/admin/access-requests) lists the pending and refused requests.
func HandleAdminAccessRequests(w http.ResponseWriter, r *http.Request) {
	if caller, err := getAdminCaller(r); err != nil || caller == nil {
		adminForbidden(w)
		return
	}
	if r.Method != http.MethodGet {
		adminError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	reqs, err := db.GetAccessRequests()
	if err != nil {
		adminError(w, http.StatusInternalServerError, "failed to fetch requests")
		return
	}
	users, err := db.GetAllUsers()
	if err != nil {
		adminError(w, http.StatusInternalServerError, "failed to fetch users")
		return
	}
	taken := make(map[string]bool, len(users))
	for _, u := range users {
		taken[strings.ToLower(u.Username)] = true
	}
	pending, refused := []accessRequestJSON{}, []accessRequestJSON{}
	for _, q := range reqs {
		if q.Status == models.AccessRequestPending {
			pending = append(pending, accessRequestJSON{q, suggestUsername(q.DiscordUsername, taken)})
		} else {
			refused = append(refused, accessRequestJSON{AccessRequest: q})
		}
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"pending": pending, "refused": refused})
}

func accessRequestError(w http.ResponseWriter, status int, msg, code string) {
	writeJSON(w, status, map[string]string{"error": msg, "code": code})
}

// HandleAdminAccessRequestActions handles POST .../{id}/approve, POST .../{id}/refuse and DELETE .../{id}.
func HandleAdminAccessRequestActions(w http.ResponseWriter, r *http.Request) {
	caller, err := getAdminCaller(r)
	if err != nil || caller == nil {
		adminForbidden(w)
		return
	}
	parts := strings.SplitN(strings.TrimPrefix(r.URL.Path, "/api/admin/access-requests/"), "/", 2)
	id, action := parts[0], ""
	if len(parts) == 2 {
		action = parts[1]
	}
	if id == "" {
		adminError(w, http.StatusBadRequest, "request id required")
		return
	}
	notFound := func() { accessRequestError(w, http.StatusNotFound, "request not found", "request_not_found") }

	switch {
	case r.Method == http.MethodPost && action == "approve":
		var body struct {
			Username string `json:"username"`
			Nickname string `json:"nickname"`
		}
		if !codexDecode(w, r, 4<<10, &body) {
			return
		}
		username, err := auth.ParseUsername(body.Username)
		if err != nil {
			adminError(w, http.StatusBadRequest, err.Error())
			return
		}
		nick := strings.TrimSpace(body.Nickname)
		if len([]rune(nick)) > 32 {
			adminError(w, http.StatusBadRequest, "nickname must be 32 characters or fewer")
			return
		}
		existing, err := db.GetUserByUsername(username)
		if err != nil {
			adminError(w, http.StatusInternalServerError, "failed to check username")
			return
		}
		if existing != nil {
			accessRequestError(w, http.StatusConflict, "username already taken", "username_taken")
			return
		}
		now := time.Now().UTC()
		u := models.User{ID: db.GenerateUUID(), Username: username, Nickname: nick, Roles: []string{models.RoleUser}, CreatedAt: now, UpdatedAt: now}
		req, err := db.ApproveAccessRequest(id, u)
		switch {
		case errors.Is(err, db.ErrAccessRequestNotFound):
			notFound()
			return
		case errors.Is(err, db.ErrAccessRequestNotPending):
			accessRequestError(w, http.StatusConflict, "that request was already decided", "request_not_pending")
			return
		case errors.Is(err, db.ErrUsernameTaken):
			accessRequestError(w, http.StatusConflict, "username already taken", "username_taken")
			return
		case errors.Is(err, db.ErrDiscordAccountTaken):
			accessRequestError(w, http.StatusConflict, "That Discord account was linked to another user meanwhile; the request was removed.", "discord_taken")
			return
		case err != nil:
			log.Printf("approve access request: %v", err)
			adminError(w, http.StatusInternalServerError, "failed to approve the request")
			return
		}
		if req.AvatarURL != "" {
			ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
			if err := copyDiscordAvatar(ctx, u.ID, req.AvatarURL); err != nil {
				log.Printf("approve access request: avatar: %v", err)
			}
			cancel()
		}
		notify(caller.ID, []string{u.ID}, models.NotificationAccessApproved, nil, "", nil)
		writeJSON(w, http.StatusCreated, map[string]interface{}{"user": toAdminUserJSON(u)})

	case r.Method == http.MethodPost && action == "refuse":
		switch err := db.RefuseAccessRequest(id, caller.ID); {
		case errors.Is(err, db.ErrAccessRequestNotFound):
			notFound()
		case err != nil:
			adminError(w, http.StatusInternalServerError, "failed to refuse the request")
		default:
			writeJSON(w, http.StatusOK, map[string]string{"status": "refused"})
		}

	case r.Method == http.MethodDelete && action == "":
		switch err := db.DeleteAccessRequest(id); {
		case errors.Is(err, db.ErrAccessRequestNotFound):
			notFound()
		case errors.Is(err, db.ErrAccessRequestPending):
			accessRequestError(w, http.StatusConflict, "refuse the request before removing it", "request_pending")
		case err != nil:
			adminError(w, http.StatusInternalServerError, "failed to remove the request")
		default:
			writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
		}

	default:
		adminError(w, http.StatusNotFound, "not found")
	}
}
