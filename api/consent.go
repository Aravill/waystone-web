package api

import (
	"net/http"
	"sort"
	"strings"
	"unicode/utf8"
	"waystone-web/db"
	"waystone-web/models"
)

// consentCatalog is the topic list as forms see it: active groups and topics (not retired, in a
// group that isn't retired) in form order, plus every topic by id for the retired ones.
type consentCatalog struct {
	groups []models.ConsentGroup
	topics []models.ConsentTopic
	active map[string]models.ConsentTopic
	all    map[string]models.ConsentTopic
}

func loadConsentCatalog() (*consentCatalog, error) {
	groups, topics, err := db.GetConsentCatalog()
	if err != nil {
		return nil, err
	}
	cat := &consentCatalog{active: map[string]models.ConsentTopic{}, all: map[string]models.ConsentTopic{}}
	for _, t := range topics {
		cat.all[t.ID] = t
	}
	for _, g := range groups {
		if g.RetiredAt != "" {
			continue
		}
		cat.groups = append(cat.groups, g)
		for _, t := range topics {
			if t.GroupID == g.ID && t.RetiredAt == "" {
				cat.topics = append(cat.topics, t)
				cat.active[t.ID] = t
			}
		}
	}
	return cat, nil
}

func (c *consentCatalog) groupsJSON() []map[string]string {
	out := make([]map[string]string, 0, len(c.groups))
	for _, g := range c.groups {
		out = append(out, map[string]string{"id": g.ID, "name": g.Name})
	}
	return out
}

func (c *consentCatalog) topicsJSON() []map[string]string {
	out := make([]map[string]string, 0, len(c.topics))
	for _, t := range c.topics {
		out = append(out, map[string]string{"id": t.ID, "group_id": t.GroupID, "name": t.Name, "hint": t.Hint, "created_at": t.CreatedAt})
	}
	return out
}

// answered counts the answers on active topics.
func (c *consentCatalog) answered(ans map[string]models.ConsentAnswer) int {
	n := 0
	for id := range ans {
		if _, ok := c.active[id]; ok {
			n++
		}
	}
	return n
}

func (c *consentCatalog) complete(ans map[string]models.ConsentAnswer) bool {
	return len(c.topics) > 0 && c.answered(ans) == len(c.topics)
}

// newTopics are the active, unanswered topics created after the form was started (none until then).
func (c *consentCatalog) newTopics(form models.ConsentForm, ans map[string]models.ConsentAnswer) []models.ConsentTopic {
	var out []models.ConsentTopic
	if form.StartedAt == "" {
		return out
	}
	for _, t := range c.topics {
		if _, ok := ans[t.ID]; !ok && t.CreatedAt > form.StartedAt {
			out = append(out, t)
		}
	}
	return out
}

// answersJSON is {topicId: {value, changed_at}} for active topics.
func (c *consentCatalog) answersJSON(ans map[string]models.ConsentAnswer) map[string]map[string]interface{} {
	out := map[string]map[string]interface{}{}
	for id, a := range ans {
		if _, ok := c.active[id]; ok {
			out[id] = map[string]interface{}{"value": a.Value, "changed_at": a.ChangedAt}
		}
	}
	return out
}

func loadOneConsent(userID string) (models.ConsentForm, map[string]models.ConsentAnswer, error) {
	forms, err := db.GetConsentForms([]string{userID})
	if err != nil {
		return models.ConsentForm{}, nil, err
	}
	answers, err := db.GetConsentAnswers([]string{userID})
	if err != nil {
		return models.ConsentForm{}, nil, err
	}
	return forms[userID], answers[userID], nil
}

// consentSummary is the short state of a user's form, for the sign-up response.
func consentSummary(userID string) map[string]interface{} {
	out := map[string]interface{}{"started": false, "answered": 0, "total": 0, "complete": false}
	cat, err := loadConsentCatalog()
	if err != nil {
		return out
	}
	form, ans, err := loadOneConsent(userID)
	if err != nil {
		return out
	}
	out["started"] = form.StartedAt != ""
	out["answered"] = cat.answered(ans)
	out["total"] = len(cat.topics)
	out["complete"] = cat.complete(ans)
	return out
}

// homeConsent is the Home card: progress, the new topics left and whether the card shows.
func homeConsent(userID string) map[string]interface{} {
	out := map[string]interface{}{"answered": 0, "total": 0, "new_topics": []string{}, "show": false}
	cat, err := loadConsentCatalog()
	if err != nil {
		return out
	}
	form, ans, err := loadOneConsent(userID)
	if err != nil {
		return out
	}
	names := []string{}
	for _, t := range cat.newTopics(form, ans) {
		names = append(names, t.Name)
	}
	show := len(cat.topics) > 0 && !cat.complete(ans)
	if show && form.NudgeHiddenAt != "" {
		show = false
		for _, t := range cat.topics {
			if t.CreatedAt > form.NudgeHiddenAt {
				show = true
				break
			}
		}
	}
	out["answered"], out["total"], out["new_topics"], out["show"] = cat.answered(ans), len(cat.topics), names, show
	return out
}

// consentFormJSON is the body of a form: the catalog, the answers and the dates.
func consentFormJSON(cat *consentCatalog, form models.ConsentForm, ans map[string]models.ConsentAnswer) map[string]interface{} {
	return map[string]interface{}{
		"groups":     cat.groupsJSON(),
		"topics":     cat.topicsJSON(),
		"answers":    cat.answersJSON(ans),
		"other":      form.OtherText,
		"started_at": form.StartedAt,
		"updated_at": form.UpdatedAt,
		"answered":   cat.answered(ans),
		"total":      len(cat.topics),
	}
}

func contentActive(cat *consentCatalog, ids []string) []string {
	ticked := map[string]bool{}
	for _, id := range ids {
		ticked[id] = true
	}
	out := []string{}
	for _, t := range cat.topics {
		if ticked[t.ID] {
			out = append(out, t.ID)
		}
	}
	return out
}

// gameContentJSON is {saved_at, topic_ids} of a game's content list, nil until the DM saved one.
func gameContentJSON(cat *consentCatalog, c *models.Campaign) (map[string]interface{}, error) {
	if c.ContentSavedAt == "" {
		return nil, nil
	}
	ids, err := db.GetCampaignContent(c.ID)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{"saved_at": c.ContentSavedAt, "topic_ids": contentActive(cat, ids)}, nil
}

// HandleConsentRoutes serves /api/consent and /api/consent/...: the signed-in user's own form and,
// through /users/{id}, someone else's when canReadConsent allows it.
func HandleConsentRoutes(w http.ResponseWriter, r *http.Request) {
	userID, _ := r.Context().Value("user_id").(string)
	if userID == "" {
		writeJSONError(w, http.StatusUnauthorized, "not authenticated")
		return
	}
	rest := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/consent"), "/")
	parts := strings.Split(rest, "/")
	switch {
	case rest == "":
		if r.Method != http.MethodGet {
			writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		getConsent(w, userID)
	case len(parts) == 2 && parts[0] == "answers":
		if r.Method != http.MethodPut {
			writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		putConsentAnswer(w, r, userID, parts[1])
	case rest == "other":
		if r.Method != http.MethodPut {
			writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		putConsentOther(w, r, userID)
	case rest == "hide-nudge":
		if r.Method != http.MethodPost {
			writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		if err := db.HideConsentNudge(userID); err != nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to save")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
	case len(parts) == 2 && parts[0] == "users":
		if r.Method != http.MethodGet {
			writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		getConsentOf(w, userID, parts[1])
	default:
		writeJSONError(w, http.StatusNotFound, "not found")
	}
}

func getConsent(w http.ResponseWriter, userID string) {
	cat, err := loadConsentCatalog()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent form")
		return
	}
	form, ans, err := loadOneConsent(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent form")
		return
	}
	out := consentFormJSON(cat, form, ans)
	newIDs := []string{}
	for _, t := range cat.newTopics(form, ans) {
		newIDs = append(newIDs, t.ID)
	}
	out["new_topic_ids"] = newIDs

	// Games the user runs whose content list predates some active topic.
	stale := []map[string]interface{}{}
	campaigns, err := db.GetAllCampaigns()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent form")
		return
	}
	for _, c := range campaigns {
		if c.DM != userID || c.ContentSavedAt == "" || c.Status == models.Finished || c.Status == models.Cancelled {
			continue
		}
		names := []string{}
		for _, t := range cat.topics {
			if t.CreatedAt > c.ContentSavedAt {
				names = append(names, t.Name)
			}
		}
		if len(names) > 0 {
			stale = append(stale, map[string]interface{}{"id": c.ID, "title": c.Title, "new_topics": names})
		}
	}
	out["stale_games"] = stale
	writeJSON(w, http.StatusOK, out)
}

func putConsentAnswer(w http.ResponseWriter, r *http.Request, userID, topicID string) {
	var req struct {
		Value int `json:"value"`
	}
	if !codexDecode(w, r, 1<<10, &req) {
		return
	}
	if req.Value < 1 || req.Value > 4 {
		writeJSONError(w, http.StatusBadRequest, "value must be 1 to 4")
		return
	}
	cat, err := loadConsentCatalog()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save")
		return
	}
	if _, ok := cat.active[topicID]; !ok {
		writeJSONError(w, http.StatusBadRequest, "unknown topic")
		return
	}
	a, form, err := db.SetConsentAnswer(userID, topicID, req.Value)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save")
		return
	}
	_, ans, err := loadOneConsent(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save")
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"answer":     map[string]interface{}{"value": a.Value, "changed_at": a.ChangedAt},
		"answered":   cat.answered(ans),
		"total":      len(cat.topics),
		"updated_at": form.UpdatedAt,
	})
}

func putConsentOther(w http.ResponseWriter, r *http.Request, userID string) {
	var req struct {
		Text string `json:"text"`
	}
	if !codexDecode(w, r, 16<<10, &req) {
		return
	}
	text := strings.TrimSpace(req.Text)
	if utf8.RuneCountInString(text) > models.ConsentOtherMax {
		writeJSONError(w, http.StatusBadRequest, "other topics must be at most 2000 characters")
		return
	}
	form, err := db.SetConsentOther(userID, text)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save")
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"other": form.OtherText, "updated_at": form.UpdatedAt})
}

func getConsentOf(w http.ResponseWriter, viewerID, subjectID string) {
	notFound := func() { writeJSONError(w, http.StatusNotFound, "consent form not found") }
	subject, err := db.GetUserByID(subjectID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent form")
		return
	}
	if subject == nil || subject.Deleted {
		notFound()
		return
	}
	ok, err := canReadConsent(viewerID, subjectID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent form")
		return
	}
	if !ok {
		notFound()
		return
	}
	cat, err := loadConsentCatalog()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent form")
		return
	}
	form, ans, err := loadOneConsent(subjectID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent form")
		return
	}
	out := consentFormJSON(cat, form, ans)
	out["user"] = userDisplayObject(subject)
	writeJSON(w, http.StatusOK, out)
}

// handleGetCampaignConsent serves GET /api/campaigns/{id}/consent: the table's grid data.
func handleGetCampaignConsent(w http.ResponseWriter, r *http.Request, campaignID string) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	campaign, userID, ok := loadCampaignAndUser(w, r, campaignID)
	if !ok {
		return
	}
	viewer, err := db.GetUserByID(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent forms")
		return
	}
	if viewer == nil || !canSeeGameConsent(userID, viewer.IsAdmin(), campaign) {
		writeJSONError(w, http.StatusNotFound, "game not found")
		return
	}
	cat, err := loadConsentCatalog()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent forms")
		return
	}
	allUsers, err := db.GetAllUsers()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent forms")
		return
	}
	users := map[string]*models.User{}
	for i := range allUsers {
		users[allUsers[i].ID] = &allUsers[i]
	}
	ids := consentTable(*campaign)
	forms, err := db.GetConsentForms(ids)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent forms")
		return
	}
	answers, err := db.GetConsentAnswers(ids)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent forms")
		return
	}

	// The DM comes first, and only with a started form; the players follow in display-name order.
	players := []*models.User{}
	for _, id := range campaign.Players {
		if u := users[id]; u != nil && !u.Deleted {
			players = append(players, u)
		}
	}
	sort.SliceStable(players, func(a, b int) bool {
		return strings.ToLower(players[a].DisplayName()) < strings.ToLower(players[b].DisplayName())
	})
	type member struct {
		user *models.User
		role string
	}
	var order []member
	if dm := users[campaign.DM]; dm != nil && !dm.Deleted && forms[dm.ID].StartedAt != "" {
		order = append(order, member{dm, "dm"})
	}
	for _, p := range players {
		order = append(order, member{p, "player"})
	}
	people := []map[string]interface{}{}
	answersOut := map[string]map[string]map[string]interface{}{}
	others := []map[string]interface{}{}
	for _, m := range order {
		form := forms[m.user.ID]
		obj := userDisplayObject(m.user)
		obj["role"], obj["started"], obj["updated_at"] = m.role, form.StartedAt != "", form.UpdatedAt
		people = append(people, obj)
		answersOut[m.user.ID] = cat.answersJSON(answers[m.user.ID])
		if form.OtherText != "" {
			others = append(others, map[string]interface{}{"user_id": m.user.ID, "text": form.OtherText, "updated_at": form.UpdatedAt})
		}
	}
	content, err := gameContentJSON(cat, campaign)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load the consent forms")
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"groups": cat.groupsJSON(), "topics": cat.topicsJSON(), "people": people,
		"answers": answersOut, "others": others, "content": content,
	})
}

// handlePutCampaignContent serves PUT /api/campaigns/{id}/content {topic_ids}: the DM's (or an
// admin's) content list. Unknown and retired ids are refused. No notification.
func handlePutCampaignContent(w http.ResponseWriter, r *http.Request, campaignID string) {
	if r.Method != http.MethodPut {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	campaign, ok := loadManagedCampaign(w, r, campaignID)
	if !ok {
		return
	}
	var req struct {
		TopicIDs []string `json:"topic_ids"`
	}
	if !codexDecode(w, r, 64<<10, &req) {
		return
	}
	cat, err := loadConsentCatalog()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save")
		return
	}
	for _, id := range req.TopicIDs {
		if _, ok := cat.active[id]; !ok {
			writeJSONError(w, http.StatusBadRequest, "unknown topic")
			return
		}
	}
	savedAt, err := db.SetCampaignContent(campaign.ID, req.TopicIDs)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save")
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"content": map[string]interface{}{"saved_at": savedAt, "topic_ids": contentActive(cat, req.TopicIDs)},
	})
}

// consentForSignups returns a function giving each sign-up's consent summary: started, progress,
// the lines (answers 1 and 2 in form order), the Other topics text and the clashes with the game's
// content list. Pending and Accepted rows only are meant to use it.
func consentForSignups(c *models.Campaign, signups []models.CampaignSignup) (func(userID string) map[string]interface{}, error) {
	cat, err := loadConsentCatalog()
	if err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(signups)+len(c.Players))
	for _, s := range signups {
		ids = append(ids, s.UserID)
	}
	ids = append(ids, c.Players...)
	forms, err := db.GetConsentForms(ids)
	if err != nil {
		return nil, err
	}
	answers, err := db.GetConsentAnswers(ids)
	if err != nil {
		return nil, err
	}
	ticked := map[string]bool{}
	if c.ContentSavedAt != "" {
		contentIDs, err := db.GetCampaignContent(c.ID)
		if err != nil {
			return nil, err
		}
		for _, id := range contentActive(cat, contentIDs) {
			ticked[id] = true
		}
	}
	return func(userID string) map[string]interface{} {
		form, ans := forms[userID], answers[userID]
		lines, clashes := []map[string]interface{}{}, []string{}
		for _, t := range cat.topics {
			if a, ok := ans[t.ID]; ok && (a.Value == 1 || a.Value == 2) {
				lines = append(lines, map[string]interface{}{"topic_id": t.ID, "name": t.Name, "value": a.Value})
				if ticked[t.ID] {
					clashes = append(clashes, t.ID)
				}
			}
		}
		return map[string]interface{}{
			"started": form.StartedAt != "", "answered": cat.answered(ans), "total": len(cat.topics),
			"updated_at": form.UpdatedAt, "lines": lines, "other": form.OtherText, "clashes": clashes,
		}
	}, nil
}

// addGameConsent adds the content list, the viewer's clashes with it and whether the viewer may see
// the table's consent data to a game payload.
func addGameConsent(obj map[string]interface{}, c *models.Campaign, v *campaignViewer) error {
	cat, err := loadConsentCatalog()
	if err != nil {
		return err
	}
	content, err := gameContentJSON(cat, c)
	if err != nil {
		return err
	}
	clashes := []string{}
	if content != nil {
		_, ans, err := loadOneConsent(v.userID)
		if err != nil {
			return err
		}
		for _, id := range content["topic_ids"].([]string) {
			if a, ok := ans[id]; ok && (a.Value == 1 || a.Value == 2) {
				clashes = append(clashes, id)
			}
		}
	}
	obj["content"], obj["content_clashes"] = content, clashes
	obj["can_see_consent"] = canSeeGameConsent(v.userID, v.isAdmin, c)
	return nil
}

// canReadConsentOf is the profile's can_read_consent: someone else's live profile whose form the viewer may read.
func canReadConsentOf(viewerID string, subject *models.User, isSelf bool) bool {
	if isSelf || subject.Deleted {
		return false
	}
	ok, err := canReadConsent(viewerID, subject.ID)
	return err == nil && ok
}
