package db

import (
	"database/sql"
	"encoding/json"
	"time"
	"waystone-web/models"
)

const accessRequestCols = `discord_user_id, discord_username, display_name, avatar_url, status, created_at, decided_at, decided_by`

func scanAccessRequest(r rowScanner) (models.AccessRequest, error) {
	var a models.AccessRequest
	err := r.Scan(&a.DiscordUserID, &a.DiscordUsername, &a.DisplayName, &a.AvatarURL, &a.Status, &a.CreatedAt, &a.DecidedAt, &a.DecidedBy)
	return a, err
}

func (s *SQLiteStore) GetAccessRequest(discordUserID string) (*models.AccessRequest, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	a, err := scanAccessRequest(s.db.QueryRow(`SELECT `+accessRequestCols+` FROM access_requests WHERE discord_user_id = ?`, discordUserID))
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

func (s *SQLiteStore) GetAccessRequests() ([]models.AccessRequest, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`SELECT ` + accessRequestCols + ` FROM access_requests ORDER BY created_at ASC, discord_user_id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.AccessRequest{}
	for rows.Next() {
		a, err := scanAccessRequest(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func (s *SQLiteStore) CreateAccessRequest(r models.AccessRequest) (bool, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if r.CreatedAt == "" {
		r.CreatedAt = nowUTC()
	}
	res, err := s.db.Exec(`INSERT INTO access_requests (`+accessRequestCols+`) VALUES (?, ?, ?, ?, ?, ?, '', '')
		ON CONFLICT(discord_user_id) DO NOTHING`,
		r.DiscordUserID, r.DiscordUsername, r.DisplayName, r.AvatarURL, models.AccessRequestPending, r.CreatedAt)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n > 0, err
}

func (s *SQLiteStore) ApproveAccessRequest(discordUserID string, u models.User) (*models.AccessRequest, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	req, err := scanAccessRequest(tx.QueryRow(`SELECT `+accessRequestCols+` FROM access_requests WHERE discord_user_id = ?`, discordUserID))
	if err == sql.ErrNoRows {
		return nil, ErrAccessRequestNotFound
	}
	if err != nil {
		return nil, err
	}
	if req.Status != models.AccessRequestPending {
		return nil, ErrAccessRequestNotPending
	}
	var one int
	err = tx.QueryRow(`SELECT 1 FROM discord_links WHERE discord_user_id = ?`, discordUserID).Scan(&one)
	if err != nil && err != sql.ErrNoRows {
		return nil, err
	}
	if err == nil {
		// Linked meanwhile: the request is moot.
		if _, err := tx.Exec(`DELETE FROM access_requests WHERE discord_user_id = ?`, discordUserID); err != nil {
			return nil, err
		}
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		return nil, ErrDiscordAccountTaken
	}
	err = tx.QueryRow(`SELECT 1 FROM users WHERE username = ? COLLATE NOCASE`, u.Username).Scan(&one)
	if err != nil && err != sql.ErrNoRows {
		return nil, err
	}
	if err == nil {
		return nil, ErrUsernameTaken
	}
	rolesJSON, err := json.Marshal(u.Roles)
	if err != nil {
		return nil, err
	}
	// Same columns as SaveUser; the account has no password and needs no profile setup.
	if _, err := tx.Exec(`INSERT INTO users (id, username, password_hash, must_change_password, needs_profile_setup, name, nickname, roles, blocked, deleted, session_version, created_at, updated_at)
		VALUES (?, ?, '', 0, 0, '', ?, ?, 0, 0, 0, ?, ?)`,
		u.ID, u.Username, u.Nickname, string(rolesJSON),
		u.CreatedAt.Format("2006-01-02T15:04:05Z07:00"), u.UpdatedAt.Format("2006-01-02T15:04:05Z07:00")); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`INSERT INTO discord_links (user_id, discord_user_id, discord_username, linked_at) VALUES (?, ?, ?, ?)`,
		u.ID, discordUserID, req.DiscordUsername, time.Now().UTC().Format(time.RFC3339)); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`DELETE FROM access_requests WHERE discord_user_id = ?`, discordUserID); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &req, nil
}

// RefuseAccessRequest marks a pending request refused; an already refused one is left as it is.
func (s *SQLiteStore) RefuseAccessRequest(discordUserID, adminID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	res, err := s.db.Exec(`UPDATE access_requests SET status = ?, decided_at = ?, decided_by = ? WHERE discord_user_id = ? AND status = ?`,
		models.AccessRequestRefused, nowUTC(), adminID, discordUserID, models.AccessRequestPending)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n > 0 {
		return nil
	}
	var one int
	err = s.db.QueryRow(`SELECT 1 FROM access_requests WHERE discord_user_id = ?`, discordUserID).Scan(&one)
	if err == sql.ErrNoRows {
		return ErrAccessRequestNotFound
	}
	return err
}

// DeleteAccessRequest removes a refused request so the person can ask again; a pending one is refused.
func (s *SQLiteStore) DeleteAccessRequest(discordUserID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	var status string
	err := s.db.QueryRow(`SELECT status FROM access_requests WHERE discord_user_id = ?`, discordUserID).Scan(&status)
	if err == sql.ErrNoRows {
		return ErrAccessRequestNotFound
	}
	if err != nil {
		return err
	}
	if status == models.AccessRequestPending {
		return ErrAccessRequestPending
	}
	_, err = s.db.Exec(`DELETE FROM access_requests WHERE discord_user_id = ?`, discordUserID)
	return err
}
