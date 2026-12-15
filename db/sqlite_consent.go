package db

import (
	"database/sql"
	"strings"
	"time"
	"waystone-web/models"
)

func consentNow() string { return time.Now().UTC().Format(time.RFC3339) }

func inClause(n int) string { return strings.TrimSuffix(strings.Repeat("?,", n), ",") }

func idArgs(ids []string) []interface{} {
	args := make([]interface{}, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	return args
}

// seedTopics are the topics a fresh database starts with (group, topic, hint), in form order.
var seedConsentGroups = []struct {
	Name   string
	Topics [][2]string // name, hint
}{
	{"Creatures", [][2]string{{"Bugs and insects", ""}, {"Spiders", ""}, {"Rats", ""}, {"Demons", ""}}},
	{"Gore and the body", [][2]string{{"Blood", ""}, {"Gore and entrails", ""}, {"Eye injuries", ""}, {"Paralysis", ""}, {"Cancer", ""}}},
	{"Romance and sex", [][2]string{{"Fade to black", "happens off-screen"}, {"Explicit", "described at the table"}, {"Between a player character and an NPC", ""}, {"Between player characters", ""}}},
	{"Prejudice and belief", [][2]string{{"Homophobia", ""}, {"Racism", ""}, {"Sexism", ""}, {"Religion", ""}}},
	{"Violence and abuse", [][2]string{{"Harm to animals", ""}, {"Harm to children", ""}, {"Sexual assault", ""}, {"Torture", ""}, {"Police brutality", ""}, {"Terrorism", ""}, {"Genocide", ""}}},
	{"Mind and body", [][2]string{{"Self-harm", ""}, {"Gaslighting", ""}, {"Claustrophobia", ""}, {"Pregnancy", ""}, {"Miscarriage", ""}, {"Abortion", ""}}},
	{"Survival", [][2]string{{"Freezing to death", ""}, {"Heatstroke", ""}, {"Dehydration", ""}, {"Starvation", ""}, {"Natural disasters", ""}}},
}

// seedConsentTopics inserts the starting topics once, when there are no groups at all, so an
// admin's later edits are never overwritten.
func (s *SQLiteStore) seedConsentTopics() error {
	var n int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM consent_groups`).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	now := consentNow()
	for gi, g := range seedConsentGroups {
		gid := GenerateUUID()
		if _, err := tx.Exec(`INSERT INTO consent_groups (id, name, position, created_at) VALUES (?, ?, ?, ?)`, gid, g.Name, gi, now); err != nil {
			return err
		}
		for ti, t := range g.Topics {
			if _, err := tx.Exec(`INSERT INTO consent_topics (id, group_id, name, hint, position, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
				GenerateUUID(), gid, t[0], t[1], ti, now); err != nil {
				return err
			}
		}
	}
	return tx.Commit()
}

// GetConsentCatalog returns every group and topic, retired ones included, in form order.
func (s *SQLiteStore) GetConsentCatalog() ([]models.ConsentGroup, []models.ConsentTopic, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	grows, err := s.db.Query(`SELECT id, name, position, created_at, retired_at FROM consent_groups ORDER BY position, rowid`)
	if err != nil {
		return nil, nil, err
	}
	defer grows.Close()
	var groups []models.ConsentGroup
	for grows.Next() {
		var g models.ConsentGroup
		if err := grows.Scan(&g.ID, &g.Name, &g.Position, &g.CreatedAt, &g.RetiredAt); err != nil {
			return nil, nil, err
		}
		groups = append(groups, g)
	}
	if err := grows.Err(); err != nil {
		return nil, nil, err
	}
	trows, err := s.db.Query(`SELECT id, group_id, name, hint, position, created_at, retired_at FROM consent_topics ORDER BY position, rowid`)
	if err != nil {
		return nil, nil, err
	}
	defer trows.Close()
	var topics []models.ConsentTopic
	for trows.Next() {
		var t models.ConsentTopic
		if err := trows.Scan(&t.ID, &t.GroupID, &t.Name, &t.Hint, &t.Position, &t.CreatedAt, &t.RetiredAt); err != nil {
			return nil, nil, err
		}
		topics = append(topics, t)
	}
	return groups, topics, trows.Err()
}

// SaveConsentCatalog applies the admin's whole draft in one transaction and returns the topics it
// created that are not retired. Retiring keeps the first retired_at; restoring clears it.
func (s *SQLiteStore) SaveConsentCatalog(draft []models.ConsentDraftGroup) ([]models.ConsentTopic, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	now := consentNow()
	retired := func(r bool) string {
		if r {
			return now
		}
		return ""
	}
	const keepRetired = `retired_at = CASE WHEN ? = 1 THEN (CASE WHEN retired_at = '' THEN ? ELSE retired_at END) ELSE '' END`
	b := func(v bool) int {
		if v {
			return 1
		}
		return 0
	}
	var created []models.ConsentTopic
	for gi, g := range draft {
		gid := g.ID
		if gid == "" {
			gid = GenerateUUID()
			if _, err := tx.Exec(`INSERT INTO consent_groups (id, name, position, created_at, retired_at) VALUES (?, ?, ?, ?, ?)`,
				gid, g.Name, gi, now, retired(g.Retired)); err != nil {
				return nil, err
			}
		} else if _, err := tx.Exec(`UPDATE consent_groups SET name = ?, position = ?, `+keepRetired+` WHERE id = ?`,
			g.Name, gi, b(g.Retired), now, gid); err != nil {
			return nil, err
		}
		for ti, t := range g.Topics {
			if t.ID == "" {
				t.ID = GenerateUUID()
				if _, err := tx.Exec(`INSERT INTO consent_topics (id, group_id, name, hint, position, created_at, retired_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
					t.ID, gid, t.Name, t.Hint, ti, now, retired(t.Retired)); err != nil {
					return nil, err
				}
				if !t.Retired && !g.Retired {
					created = append(created, models.ConsentTopic{ID: t.ID, GroupID: gid, Name: t.Name, Hint: t.Hint, Position: ti, CreatedAt: now})
				}
			} else if _, err := tx.Exec(`UPDATE consent_topics SET group_id = ?, name = ?, hint = ?, position = ?, `+keepRetired+` WHERE id = ?`,
				gid, t.Name, t.Hint, ti, b(t.Retired), now, t.ID); err != nil {
				return nil, err
			}
		}
	}
	return created, tx.Commit()
}

func (s *SQLiteStore) GetConsentForms(userIDs []string) (map[string]models.ConsentForm, error) {
	out := map[string]models.ConsentForm{}
	if len(userIDs) == 0 {
		return out, nil
	}
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	rows, err := s.db.Query(`SELECT user_id, other_text, started_at, updated_at, nudge_hidden_at FROM consent_forms WHERE user_id IN (`+inClause(len(userIDs))+`)`, idArgs(userIDs)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var f models.ConsentForm
		if err := rows.Scan(&f.UserID, &f.OtherText, &f.StartedAt, &f.UpdatedAt, &f.NudgeHiddenAt); err != nil {
			return nil, err
		}
		out[f.UserID] = f
	}
	return out, rows.Err()
}

// GetStartedConsentUserIDs lists users with a started form, leaving out blocked and deleted ones.
func (s *SQLiteStore) GetStartedConsentUserIDs() ([]string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	rows, err := s.db.Query(`SELECT f.user_id FROM consent_forms f JOIN users u ON u.id = f.user_id
		WHERE f.started_at <> '' AND u.blocked = 0 AND u.deleted = 0`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

func (s *SQLiteStore) GetConsentAnswers(userIDs []string) (map[string]map[string]models.ConsentAnswer, error) {
	out := map[string]map[string]models.ConsentAnswer{}
	if len(userIDs) == 0 {
		return out, nil
	}
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	rows, err := s.db.Query(`SELECT user_id, topic_id, value, answered_at, changed_at FROM consent_answers WHERE user_id IN (`+inClause(len(userIDs))+`)`, idArgs(userIDs)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var a models.ConsentAnswer
		if err := rows.Scan(&a.UserID, &a.TopicID, &a.Value, &a.AnsweredAt, &a.ChangedAt); err != nil {
			return nil, err
		}
		if out[a.UserID] == nil {
			out[a.UserID] = map[string]models.ConsentAnswer{}
		}
		out[a.UserID][a.TopicID] = a
	}
	return out, rows.Err()
}

func readConsentForm(tx *sql.Tx, userID string) (models.ConsentForm, error) {
	f := models.ConsentForm{UserID: userID}
	err := tx.QueryRow(`SELECT other_text, started_at, updated_at, nudge_hidden_at FROM consent_forms WHERE user_id = ?`, userID).
		Scan(&f.OtherText, &f.StartedAt, &f.UpdatedAt, &f.NudgeHiddenAt)
	if err == sql.ErrNoRows {
		err = nil
	}
	return f, err
}

// SetConsentAnswer saves one answer. A first answer starts the form; changed_at is set only when an
// existing answer changes value, and the form's updated_at only when something changed.
func (s *SQLiteStore) SetConsentAnswer(userID, topicID string, value int) (models.ConsentAnswer, models.ConsentForm, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	ans := models.ConsentAnswer{UserID: userID, TopicID: topicID, Value: value}
	tx, err := s.db.Begin()
	if err != nil {
		return ans, models.ConsentForm{}, err
	}
	defer tx.Rollback()
	now := consentNow()
	if _, err := tx.Exec(`INSERT INTO consent_forms (user_id) VALUES (?) ON CONFLICT(user_id) DO NOTHING`, userID); err != nil {
		return ans, models.ConsentForm{}, err
	}
	if _, err := tx.Exec(`UPDATE consent_forms SET started_at = ? WHERE user_id = ? AND started_at = ''`, now, userID); err != nil {
		return ans, models.ConsentForm{}, err
	}
	changed := false
	var oldValue int
	err = tx.QueryRow(`SELECT value, answered_at, changed_at FROM consent_answers WHERE user_id = ? AND topic_id = ?`, userID, topicID).
		Scan(&oldValue, &ans.AnsweredAt, &ans.ChangedAt)
	switch {
	case err == sql.ErrNoRows:
		ans.AnsweredAt = now
		changed = true
		if _, err := tx.Exec(`INSERT INTO consent_answers (user_id, topic_id, value, answered_at, changed_at) VALUES (?, ?, ?, ?, '')`, userID, topicID, value, now); err != nil {
			return ans, models.ConsentForm{}, err
		}
	case err != nil:
		return ans, models.ConsentForm{}, err
	case oldValue != value:
		ans.ChangedAt = now
		changed = true
		if _, err := tx.Exec(`UPDATE consent_answers SET value = ?, changed_at = ? WHERE user_id = ? AND topic_id = ?`, value, now, userID, topicID); err != nil {
			return ans, models.ConsentForm{}, err
		}
	}
	if changed {
		if _, err := tx.Exec(`UPDATE consent_forms SET updated_at = ? WHERE user_id = ?`, now, userID); err != nil {
			return ans, models.ConsentForm{}, err
		}
	}
	form, err := readConsentForm(tx, userID)
	if err != nil {
		return ans, form, err
	}
	return ans, form, tx.Commit()
}

// SetConsentOther saves the Other topics text; a first non-empty text starts the form.
func (s *SQLiteStore) SetConsentOther(userID, text string) (models.ConsentForm, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return models.ConsentForm{}, err
	}
	defer tx.Rollback()
	now := consentNow()
	if _, err := tx.Exec(`INSERT INTO consent_forms (user_id) VALUES (?) ON CONFLICT(user_id) DO NOTHING`, userID); err != nil {
		return models.ConsentForm{}, err
	}
	if _, err := tx.Exec(`UPDATE consent_forms SET other_text = ?, updated_at = ?,
		started_at = CASE WHEN started_at = '' AND ? <> '' THEN ? ELSE started_at END WHERE user_id = ?`, text, now, text, now, userID); err != nil {
		return models.ConsentForm{}, err
	}
	form, err := readConsentForm(tx, userID)
	if err != nil {
		return form, err
	}
	return form, tx.Commit()
}

func (s *SQLiteStore) HideConsentNudge(userID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	_, err := s.db.Exec(`INSERT INTO consent_forms (user_id, nudge_hidden_at) VALUES (?, ?)
		ON CONFLICT(user_id) DO UPDATE SET nudge_hidden_at = excluded.nudge_hidden_at`, userID, consentNow())
	return err
}

// GetCampaignContent returns the ticked topic ids, retired ones included.
func (s *SQLiteStore) GetCampaignContent(campaignID string) ([]string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	rows, err := s.db.Query(`SELECT topic_id FROM campaign_content WHERE campaign_id = ?`, campaignID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// SetCampaignContent replaces the ticked active topics in one transaction and stamps
// content_saved_at. Rows of retired topics survive, so a restore brings them back.
func (s *SQLiteStore) SetCampaignContent(campaignID string, topicIDs []string) (string, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	now := consentNow()
	if _, err := tx.Exec(`DELETE FROM campaign_content WHERE campaign_id = ? AND topic_id IN (
		SELECT t.id FROM consent_topics t JOIN consent_groups g ON g.id = t.group_id WHERE t.retired_at = '' AND g.retired_at = '')`, campaignID); err != nil {
		return "", err
	}
	for _, id := range topicIDs {
		if _, err := tx.Exec(`INSERT OR IGNORE INTO campaign_content (campaign_id, topic_id) VALUES (?, ?)`, campaignID, id); err != nil {
			return "", err
		}
	}
	if _, err := tx.Exec(`UPDATE campaigns SET content_saved_at = ? WHERE id = ?`, now, campaignID); err != nil {
		return "", err
	}
	return now, tx.Commit()
}
