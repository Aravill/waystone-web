package api

import (
	"net/http"
	"strings"
	"unicode/utf8"
	"waystone-web/db"
	"waystone-web/models"
)

func HandleAdminConsentPage(w http.ResponseWriter, r *http.Request) {
	caller, err := getAdminCaller(r)
	if err != nil || caller == nil {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	http.ServeFile(w, r, "./static/admin-consent.html")
}

// consentNoticeRecipients are the people told about new topics: everyone with a started form and
// the DMs of games with a content list that aren't finished or cancelled; blocked and deleted
// users are left out.
func consentNoticeRecipients() ([]string, error) {
	ids, err := db.GetStartedConsentUserIDs()
	if err != nil {
		return nil, err
	}
	campaigns, err := db.GetAllCampaigns()
	if err != nil {
		return nil, err
	}
	for _, c := range campaigns {
		if c.ContentSavedAt != "" && c.Status != models.Finished && c.Status != models.Cancelled {
			ids = append(ids, c.DM)
		}
	}
	users, err := db.GetAllUsers()
	if err != nil {
		return nil, err
	}
	ok := map[string]bool{}
	for _, u := range users {
		if !u.Blocked && !u.Deleted {
			ok[u.ID] = true
		}
	}
	seen := map[string]bool{}
	out := []string{}
	for _, id := range ids {
		if ok[id] && !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	return out, nil
}

// adminConsentJSON is the editor's data: every group with its topics, retired ones included.
func adminConsentJSON(callerID string) (map[string]interface{}, error) {
	groups, topics, err := db.GetConsentCatalog()
	if err != nil {
		return nil, err
	}
	out := make([]map[string]interface{}, 0, len(groups))
	for _, g := range groups {
		ts := []map[string]interface{}{}
		for _, t := range topics {
			if t.GroupID == g.ID {
				ts = append(ts, map[string]interface{}{"id": t.ID, "name": t.Name, "hint": t.Hint, "retired": t.RetiredAt != "", "created_at": t.CreatedAt})
			}
		}
		out = append(out, map[string]interface{}{"id": g.ID, "name": g.Name, "retired": g.RetiredAt != "", "created_at": g.CreatedAt, "topics": ts})
	}
	recipients, err := consentNoticeRecipients()
	if err != nil {
		return nil, err
	}
	n := 0
	for _, id := range recipients {
		if id != callerID {
			n++
		}
	}
	return map[string]interface{}{"groups": out, "recipients": n}, nil
}

// HandleAdminConsent handles /api/admin/consent (GET the editor's data, PUT the whole draft).
func HandleAdminConsent(w http.ResponseWriter, r *http.Request) {
	caller, err := getAdminCaller(r)
	if err != nil || caller == nil {
		adminForbidden(w)
		return
	}
	switch r.Method {
	case http.MethodGet:
		out, err := adminConsentJSON(caller.ID)
		if err != nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to load the consent topics")
			return
		}
		writeJSON(w, http.StatusOK, out)
	case http.MethodPut:
		putAdminConsent(w, r, caller)
	default:
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func oneLine(s string) bool { return !strings.ContainsAny(s, "\r\n") }

// validateConsentDraft trims the draft in place and returns an error response (status, body) or nil.
func validateConsentDraft(draft []models.ConsentDraftGroup) (int, map[string]string) {
	bad := func(msg string) (int, map[string]string) {
		return http.StatusBadRequest, map[string]string{"error": msg}
	}
	groups, topics, err := db.GetConsentCatalog()
	if err != nil {
		return http.StatusInternalServerError, map[string]string{"error": "failed to load the consent topics"}
	}
	knownGroup, knownTopic := map[string]bool{}, map[string]bool{}
	for _, g := range groups {
		knownGroup[g.ID] = true
	}
	for _, t := range topics {
		knownTopic[t.ID] = true
	}
	seenGroup, seenTopic := map[string]bool{}, map[string]bool{}
	groupNames, topicNames := map[string]bool{}, map[string]bool{}
	taken := func(name string) (int, map[string]string) {
		return http.StatusBadRequest, map[string]string{"error": "The name \"" + name + "\" is already used.", "code": "name_taken", "name": name}
	}
	for gi := range draft {
		g := &draft[gi]
		g.Name = strings.TrimSpace(g.Name)
		if n := utf8.RuneCountInString(g.Name); n == 0 || n > models.ConsentGroupMax || !oneLine(g.Name) {
			return bad("A group name must be 1 to 40 characters on one line.")
		}
		if key := db.NormName(g.Name); groupNames[key] {
			return taken(g.Name)
		} else {
			groupNames[key] = true
		}
		if g.ID != "" {
			if !knownGroup[g.ID] {
				return bad("Unknown group.")
			}
			if seenGroup[g.ID] {
				return bad("A group is listed twice.")
			}
			seenGroup[g.ID] = true
		}
		for ti := range g.Topics {
			t := &g.Topics[ti]
			t.Name, t.Hint = strings.TrimSpace(t.Name), strings.TrimSpace(t.Hint)
			if n := utf8.RuneCountInString(t.Name); n == 0 || n > models.ConsentTopicMax || !oneLine(t.Name) {
				return bad("A topic name must be 1 to 60 characters on one line.")
			}
			if utf8.RuneCountInString(t.Hint) > models.ConsentHintMax || !oneLine(t.Hint) {
				return bad("A hint must be at most 120 characters on one line.")
			}
			if key := db.NormName(t.Name); topicNames[key] {
				return taken(t.Name)
			} else {
				topicNames[key] = true
			}
			if g.Retired && !t.Retired {
				return bad("A retired group can only hold retired topics.")
			}
			if t.ID != "" {
				if !knownTopic[t.ID] {
					return bad("Unknown topic.")
				}
				if seenTopic[t.ID] {
					return bad("A topic is listed twice.")
				}
				seenTopic[t.ID] = true
			}
		}
	}
	for id := range knownGroup {
		if !seenGroup[id] {
			return http.StatusConflict, map[string]string{"error": "The topics changed since you opened this page. Reload and try again.", "code": "stale_draft"}
		}
	}
	for id := range knownTopic {
		if !seenTopic[id] {
			return http.StatusConflict, map[string]string{"error": "The topics changed since you opened this page. Reload and try again.", "code": "stale_draft"}
		}
	}
	return 0, nil
}

func putAdminConsent(w http.ResponseWriter, r *http.Request, caller *models.User) {
	var req struct {
		Groups []models.ConsentDraftGroup `json:"groups"`
	}
	if !codexDecode(w, r, 1<<20, &req) {
		return
	}
	if status, body := validateConsentDraft(req.Groups); status != 0 {
		writeJSON(w, status, body)
		return
	}
	created, err := db.SaveConsentCatalog(req.Groups)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save the consent topics")
		return
	}
	notified := 0
	if len(created) > 0 {
		recipients, err := consentNoticeRecipients()
		if err != nil {
			writeJSONError(w, http.StatusInternalServerError, "saved, but failed to find who to tell")
			return
		}
		names := make([]string, 0, len(created))
		for _, t := range created {
			names = append(names, t.Name)
		}
		if n := notify(caller.ID, recipients, models.NotificationConsentTopicsAdded, nil, "", map[string]string{"topics": strings.Join(names, "\n")}); n > 0 {
			notified = n
		}
	}
	out, err := adminConsentJSON(caller.ID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "saved, but failed to reload the topics")
		return
	}
	out["notified"] = notified
	writeJSON(w, http.StatusOK, out)
}
