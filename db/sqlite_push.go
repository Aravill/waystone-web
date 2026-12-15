package db

import (
	"database/sql"
	"strings"
	"time"
	"waystone-web/models"
)

const maxPushDevices = 20

func (s *SQLiteStore) GetPushVAPIDKeys() (string, string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	return s.readPushKeys(s.db)
}

type queryRower interface {
	QueryRow(query string, args ...interface{}) *sql.Row
}

func (s *SQLiteStore) readPushKeys(q queryRower) (pub, priv string, err error) {
	if err = q.QueryRow(`SELECT value FROM app_settings WHERE key = 'push_vapid_public'`).Scan(&pub); err != nil && err != sql.ErrNoRows {
		return "", "", err
	}
	if err = q.QueryRow(`SELECT value FROM app_settings WHERE key = 'push_vapid_private'`).Scan(&priv); err != nil && err != sql.ErrNoRows {
		return "", "", err
	}
	return pub, priv, nil
}

// InitPushVAPIDKeys stores the pair unless one exists, then returns what is stored.
func (s *SQLiteStore) InitPushVAPIDKeys(pub, priv string) (string, string, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return "", "", err
	}
	defer tx.Rollback()
	for k, v := range map[string]string{"push_vapid_public": pub, "push_vapid_private": priv} {
		if _, err := tx.Exec(`INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING`, k, v); err != nil {
			return "", "", err
		}
	}
	p, q, err := s.readPushKeys(tx)
	if err != nil {
		return "", "", err
	}
	return p, q, tx.Commit()
}

// SavePushSubscription stores a device. The same endpoint of the same user keeps its id (created
// false); an endpoint of another user is taken over. A user keeps at most maxPushDevices.
func (s *SQLiteStore) SavePushSubscription(sub models.PushSubscription) (models.PushSubscription, bool, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return sub, false, err
	}
	defer tx.Rollback()

	var id, owner string
	err = tx.QueryRow(`SELECT id, user_id FROM push_subscriptions WHERE endpoint = ?`, sub.Endpoint).Scan(&id, &owner)
	if err != nil && err != sql.ErrNoRows {
		return sub, false, err
	}
	created := true
	switch {
	case err == nil && owner == sub.UserID:
		created = false
		sub.ID = id
		if _, err := tx.Exec(`UPDATE push_subscriptions SET p256dh = ?, auth = ?, label = ? WHERE id = ?`, sub.P256dh, sub.Auth, sub.Label, id); err != nil {
			return sub, false, err
		}
	default:
		if err == nil {
			if _, err := tx.Exec(`DELETE FROM push_outbox WHERE subscription_id = ?`, id); err != nil {
				return sub, false, err
			}
			if _, err := tx.Exec(`DELETE FROM push_subscriptions WHERE id = ?`, id); err != nil {
				return sub, false, err
			}
		}
		sub.ID = GenerateUUID()
		sub.CreatedAt = time.Now().UTC().Format(time.RFC3339)
		sub.LastOKAt = ""
		if _, err := tx.Exec(`INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, label, created_at, last_ok_at) VALUES (?, ?, ?, ?, ?, ?, ?, '')`,
			sub.ID, sub.UserID, sub.Endpoint, sub.P256dh, sub.Auth, sub.Label, sub.CreatedAt); err != nil {
			return sub, false, err
		}
	}
	if created {
		const old = `SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET ?`
		if _, err := tx.Exec(`DELETE FROM push_outbox WHERE subscription_id IN (`+old+`)`, sub.UserID, maxPushDevices); err != nil {
			return sub, false, err
		}
		if _, err := tx.Exec(`DELETE FROM push_subscriptions WHERE id IN (`+old+`)`, sub.UserID, maxPushDevices); err != nil {
			return sub, false, err
		}
	}
	if !created {
		if err := tx.QueryRow(`SELECT created_at, last_ok_at FROM push_subscriptions WHERE id = ?`, sub.ID).Scan(&sub.CreatedAt, &sub.LastOKAt); err != nil {
			return sub, false, err
		}
	}
	return sub, created, tx.Commit()
}

const pushSubCols = `id, user_id, endpoint, p256dh, auth, label, created_at, last_ok_at`

func scanPushSub(r rowScanner) (models.PushSubscription, error) {
	var p models.PushSubscription
	err := r.Scan(&p.ID, &p.UserID, &p.Endpoint, &p.P256dh, &p.Auth, &p.Label, &p.CreatedAt, &p.LastOKAt)
	return p, err
}

func (s *SQLiteStore) GetPushSubscriptionByEndpoint(endpoint string) (*models.PushSubscription, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	p, err := scanPushSub(s.db.QueryRow(`SELECT `+pushSubCols+` FROM push_subscriptions WHERE endpoint = ?`, endpoint))
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (s *SQLiteStore) GetPushSubscriptions(userID string) ([]models.PushSubscription, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	rows, err := s.db.Query(`SELECT `+pushSubCols+` FROM push_subscriptions WHERE user_id = ? ORDER BY created_at, rowid`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []models.PushSubscription
	for rows.Next() {
		p, err := scanPushSub(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// DeletePushSubscription removes a device and its queued pushes; userID "" matches any owner.
func (s *SQLiteStore) DeletePushSubscription(id, userID string) (bool, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	var found string
	if err := tx.QueryRow(`SELECT id FROM push_subscriptions WHERE id = ? AND (? = '' OR user_id = ?)`, id, userID, userID).Scan(&found); err != nil {
		if err == sql.ErrNoRows {
			return false, nil
		}
		return false, err
	}
	if _, err := tx.Exec(`DELETE FROM push_outbox WHERE subscription_id = ?`, id); err != nil {
		return false, err
	}
	if _, err := tx.Exec(`DELETE FROM push_subscriptions WHERE id = ?`, id); err != nil {
		return false, err
	}
	return true, tx.Commit()
}

func (s *SQLiteStore) CountPushSubscriptions() (map[string]int, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	rows, err := s.db.Query(`SELECT user_id, COUNT(*) FROM push_subscriptions GROUP BY user_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var id string
		var n int
		if err := rows.Scan(&id, &n); err != nil {
			return nil, err
		}
		out[id] = n
	}
	return out, rows.Err()
}

func (s *SQLiteStore) GetPushToggles(userID string) (models.PushToggles, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	t := models.PushToggles{Sessions: true, Signups: true, Characters: true, Consent: true}
	err := s.db.QueryRow(`SELECT push_sessions, push_signups, push_characters FROM users WHERE id = ?`, userID).Scan(&t.Sessions, &t.Signups, &t.Characters)
	if err == sql.ErrNoRows {
		return t, nil
	}
	return t, err
}

func (s *SQLiteStore) SetPushToggles(userID string, t models.PushToggles) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	_, err := s.db.Exec(`UPDATE users SET push_sessions = ?, push_signups = ?, push_characters = ?, push_consent = ? WHERE id = ?`, t.Sessions, t.Signups, t.Characters, t.Consent, userID)
	return err
}

// GetPushTargets returns toggles and devices for the given users that have at least one device,
// leaving out blocked and deleted users.
func (s *SQLiteStore) GetPushTargets(userIDs []string) (map[string]models.PushTarget, error) {
	out := map[string]models.PushTarget{}
	if len(userIDs) == 0 {
		return out, nil
	}
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	args := make([]interface{}, len(userIDs))
	for i, id := range userIDs {
		args[i] = id
	}
	rows, err := s.db.Query(`SELECT u.id, u.push_sessions, u.push_signups, u.push_characters, u.push_consent, p.id
		FROM users u JOIN push_subscriptions p ON p.user_id = u.id
		WHERE u.blocked = 0 AND u.deleted = 0 AND u.id IN (`+strings.TrimSuffix(strings.Repeat("?,", len(userIDs)), ",")+`)
		ORDER BY p.created_at, p.rowid`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var uid, sid string
		var t models.PushToggles
		if err := rows.Scan(&uid, &t.Sessions, &t.Signups, &t.Characters, &t.Consent, &sid); err != nil {
			return nil, err
		}
		tg := out[uid]
		tg.Toggles = t
		tg.SubscriptionIDs = append(tg.SubscriptionIDs, sid)
		out[uid] = tg
	}
	return out, rows.Err()
}

func (s *SQLiteStore) EnqueuePush(rows []models.PushOutboxRow) error {
	if len(rows) == 0 {
		return nil
	}
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, r := range rows {
		if _, err := tx.Exec(`INSERT INTO push_outbox (subscription_id, payload, next_attempt_at, created_at) VALUES (?, ?, ?, ?)`,
			r.SubscriptionID, r.Payload, r.NextAttemptAt, r.CreatedAt); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// NextPushOutbox returns the oldest due row joined with its subscription, or nil.
func (s *SQLiteStore) NextPushOutbox(now string) (*models.PushOutboxRow, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	var o models.PushOutboxRow
	err := s.db.QueryRow(`SELECT o.id, o.subscription_id, o.payload, o.attempts, o.next_attempt_at, o.created_at, p.endpoint, p.p256dh, p.auth
		FROM push_outbox o JOIN push_subscriptions p ON p.id = o.subscription_id
		WHERE o.next_attempt_at <= ? ORDER BY o.id LIMIT 1`, now).
		Scan(&o.ID, &o.SubscriptionID, &o.Payload, &o.Attempts, &o.NextAttemptAt, &o.CreatedAt, &o.Endpoint, &o.P256dh, &o.Auth)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &o, nil
}

// PushDelivered deletes the row and records the device's last accepted push.
func (s *SQLiteStore) PushDelivered(outboxID int64, subscriptionID, at string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM push_outbox WHERE id = ?`, outboxID); err != nil {
		return err
	}
	if _, err := tx.Exec(`UPDATE push_subscriptions SET last_ok_at = ? WHERE id = ?`, at, subscriptionID); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *SQLiteStore) RetryPushOutbox(id int64, attempts int, nextAttemptAt string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	_, err := s.db.Exec(`UPDATE push_outbox SET attempts = ?, next_attempt_at = ? WHERE id = ?`, attempts, nextAttemptAt, id)
	return err
}

func (s *SQLiteStore) DeletePushOutbox(id int64) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	_, err := s.db.Exec(`DELETE FROM push_outbox WHERE id = ?`, id)
	return err
}

// PrunePushOutbox deletes rows without a device and rows created before the cutoff (RFC3339 UTC).
func (s *SQLiteStore) PrunePushOutbox(createdBefore string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	_, err := s.db.Exec(`DELETE FROM push_outbox WHERE created_at < ? OR subscription_id NOT IN (SELECT id FROM push_subscriptions)`, createdBefore)
	return err
}
