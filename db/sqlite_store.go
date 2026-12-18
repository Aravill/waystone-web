package db

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"waystone-web/models"

	_ "modernc.org/sqlite"
)

type SQLiteStore struct {
	db    *sql.DB
	mutex sync.RWMutex
}

func NewSQLiteStore(dbPath string) (*SQLiteStore, error) {
	// Ensure the directory exists
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create data directory: %w", err)
	}

	// Open SQLite database
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("failed to open sqlite database: %w", err)
	}

	// Test the connection
	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("failed to ping sqlite database: %w", err)
	}

	store := &SQLiteStore{db: db}

	// Initialize schema
	if err := store.initSchema(); err != nil {
		db.Close()
		return nil, err
	}

	return store, nil
}

func (s *SQLiteStore) initSchema() error {
	if err := s.renameWorldsToCodices(); err != nil {
		return err
	}
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT NOT NULL COLLATE NOCASE UNIQUE,
		password_hash TEXT NOT NULL DEFAULT '',
		must_change_password INTEGER NOT NULL DEFAULT 0,
		needs_profile_setup INTEGER NOT NULL DEFAULT 0,
		name TEXT,
		nickname TEXT,
		roles TEXT NOT NULL DEFAULT '[]',
		blocked INTEGER NOT NULL DEFAULT 0,
		deleted INTEGER NOT NULL DEFAULT 0,
		avatar BLOB,
		avatar_type TEXT NOT NULL DEFAULT '',
		avatar_version INTEGER NOT NULL DEFAULT 0,
		session_version INTEGER NOT NULL DEFAULT 0,
		home_steps_hidden INTEGER NOT NULL DEFAULT 0,
		push_sessions INTEGER NOT NULL DEFAULT 1,
		push_signups INTEGER NOT NULL DEFAULT 1,
		push_characters INTEGER NOT NULL DEFAULT 1,
		push_consent INTEGER NOT NULL DEFAULT 1,
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS campaigns (
		id TEXT PRIMARY KEY,
		title TEXT,
		status TEXT,
		type TEXT NOT NULL DEFAULT 'Campaign',
		system TEXT NOT NULL DEFAULT '',
		summary TEXT,
		description TEXT,
		players TEXT NOT NULL DEFAULT '[]',
		dm TEXT,
		desired_player_count TEXT,
		sign_ups_open INTEGER DEFAULT 0,
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS systems (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL COLLATE NOCASE UNIQUE,
		logo BLOB,
		logo_type TEXT NOT NULL DEFAULT '',
		logo_version INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS campaign_sessions (
		id TEXT PRIMARY KEY,
		campaign_id TEXT NOT NULL,
		date TEXT NOT NULL,
		time TEXT NOT NULL,
		duration INTEGER NOT NULL,
		status TEXT NOT NULL,
		timezone TEXT NOT NULL DEFAULT '',
		manual INTEGER NOT NULL DEFAULT 0,
		guests TEXT NOT NULL DEFAULT '[]',
		dm_absent INTEGER NOT NULL DEFAULT 0,
		poll_id TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS calendar_tokens (
		user_id TEXT PRIMARY KEY,
		token TEXT NOT NULL UNIQUE,
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		last_read_at TEXT NOT NULL DEFAULT ''
	);

	DROP TABLE IF EXISTS guest_tokens;

	CREATE TABLE IF NOT EXISTS password_invites (
		user_id TEXT PRIMARY KEY,
		token_hash TEXT NOT NULL UNIQUE,
		created_at TEXT NOT NULL,
		expires_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS session_responses (
		id TEXT PRIMARY KEY,
		session_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		participation TEXT NOT NULL,
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		UNIQUE(session_id, user_id),
		FOREIGN KEY (session_id) REFERENCES campaign_sessions(id) ON DELETE CASCADE,
		FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS campaign_signups (
		id TEXT PRIMARY KEY,
		campaign_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		status TEXT NOT NULL,
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		UNIQUE(campaign_id, user_id),
		FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
		FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS poll_schedules (
		campaign_id TEXT PRIMARY KEY,
		every_weeks INTEGER NOT NULL,
		lead_days INTEGER NOT NULL,
		timezone TEXT NOT NULL,
		slots TEXT NOT NULL,
		next_cycle INTEGER NOT NULL DEFAULT 1,
		paused INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS campaign_follows (
		campaign_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		PRIMARY KEY (campaign_id, user_id)
	);

	CREATE TABLE IF NOT EXISTS notifications (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		type TEXT NOT NULL,
		campaign_id TEXT NOT NULL DEFAULT '',
		session_id TEXT NOT NULL DEFAULT '',
		actor_id TEXT NOT NULL DEFAULT '',
		data TEXT NOT NULL DEFAULT '{}',
		created_at TEXT NOT NULL,
		read_at TEXT NOT NULL DEFAULT ''
	);

	CREATE TABLE IF NOT EXISTS journal_entries (
		id TEXT PRIMARY KEY,
		campaign_id TEXT NOT NULL,
		session_id TEXT NOT NULL UNIQUE,
		author_id TEXT NOT NULL,
		created_at TEXT NOT NULL,
		FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
		FOREIGN KEY (session_id) REFERENCES campaign_sessions(id) ON DELETE CASCADE,
		FOREIGN KEY (author_id) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS journal_revisions (
		entry_id TEXT NOT NULL,
		number INTEGER NOT NULL,
		author_id TEXT NOT NULL,
		name TEXT NOT NULL DEFAULT '',
		body TEXT NOT NULL,
		note TEXT NOT NULL DEFAULT '',
		restored_from INTEGER NOT NULL DEFAULT 0,
		merged_with INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		PRIMARY KEY (entry_id, number),
		FOREIGN KEY (entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE,
		FOREIGN KEY (author_id) REFERENCES users(id)
	);

	-- Credit outlives pruning: one row per person per entry.
	CREATE TABLE IF NOT EXISTS journal_contributors (
		entry_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		revisions INTEGER NOT NULL,
		first_revision INTEGER NOT NULL,
		PRIMARY KEY (entry_id, user_id),
		FOREIGN KEY (entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE,
		FOREIGN KEY (user_id) REFERENCES users(id)
	);

	-- Foreign keys are off: character cascades are done by hand.
	CREATE TABLE IF NOT EXISTS characters (
		id TEXT PRIMARY KEY,
		owner_id TEXT NOT NULL,
		system_id TEXT NOT NULL,
		name TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		background TEXT NOT NULL DEFAULT '',
		status TEXT NOT NULL DEFAULT 'alive',
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS character_assignments (
		id TEXT PRIMARY KEY,
		character_id TEXT NOT NULL,
		campaign_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		started_at TEXT NOT NULL,
		ended_at TEXT NOT NULL DEFAULT ''
	);

	CREATE TABLE IF NOT EXISTS character_pages (
		character_id TEXT NOT NULL,
		page_id TEXT NOT NULL,
		created_at TEXT NOT NULL,
		PRIMARY KEY (character_id, page_id)
	);

	CREATE INDEX IF NOT EXISTS idx_character_pages_page_id ON character_pages(page_id);
	CREATE INDEX IF NOT EXISTS idx_characters_owner_id ON characters(owner_id);
	CREATE INDEX IF NOT EXISTS idx_characters_system_id ON characters(system_id);
	CREATE INDEX IF NOT EXISTS idx_character_assignments_character_id ON character_assignments(character_id);
	CREATE INDEX IF NOT EXISTS idx_character_assignments_campaign_id ON character_assignments(campaign_id);
	CREATE UNIQUE INDEX IF NOT EXISTS idx_character_assignments_active ON character_assignments(campaign_id, user_id) WHERE ended_at = '';
	CREATE INDEX IF NOT EXISTS idx_journal_entries_campaign_id ON journal_entries(campaign_id);
	CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at);
	CREATE INDEX IF NOT EXISTS idx_notifications_campaign_id ON notifications(campaign_id);
	CREATE INDEX IF NOT EXISTS idx_campaign_follows_user_id ON campaign_follows(user_id);
	CREATE INDEX IF NOT EXISTS idx_campaign_signups_campaign_id ON campaign_signups(campaign_id);
	CREATE INDEX IF NOT EXISTS idx_campaign_signups_user_id ON campaign_signups(user_id);
	CREATE INDEX IF NOT EXISTS idx_campaign_sessions_campaign_id ON campaign_sessions(campaign_id);
	CREATE INDEX IF NOT EXISTS idx_campaign_sessions_date ON campaign_sessions(date);
	CREATE INDEX IF NOT EXISTS idx_session_responses_session_id ON session_responses(session_id);
	CREATE INDEX IF NOT EXISTS idx_session_responses_user_id ON session_responses(user_id);

	-- Codex. Foreign keys are off: cascades are done by hand (DeletePage, DeleteCodex).
	CREATE TABLE IF NOT EXISTS codices (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL COLLATE NOCASE UNIQUE,
		description TEXT NOT NULL DEFAULT '',
		language TEXT NOT NULL DEFAULT 'en',
		created_by TEXT NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	-- Access rights: per-user actions (codices.see, codices.edit) and per-codex levels (see, edit). Admins need no rows.
	CREATE TABLE IF NOT EXISTS user_rights (
		user_id TEXT NOT NULL,
		action TEXT NOT NULL,
		PRIMARY KEY (user_id, action)
	);
	CREATE TABLE IF NOT EXISTS codex_access (
		codex_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		level TEXT NOT NULL,
		PRIMARY KEY (codex_id, user_id)
	);
	CREATE INDEX IF NOT EXISTS idx_codex_access_user ON codex_access(user_id);
	CREATE TABLE IF NOT EXISTS pages (
		id TEXT PRIMARY KEY,
		kind TEXT NOT NULL,
		codex_id TEXT NOT NULL DEFAULT '',
		title TEXT NOT NULL,
		author_id TEXT NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	-- Folders nest inside one codex and only sort its pages (pages.folder_id '' = top level).
	CREATE TABLE IF NOT EXISTS codex_folders (
		id TEXT PRIMARY KEY,
		codex_id TEXT NOT NULL,
		parent_id TEXT NOT NULL DEFAULT '',
		name TEXT NOT NULL,
		created_by TEXT NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS page_revisions (
		page_id TEXT NOT NULL,
		number INTEGER NOT NULL,
		author_id TEXT NOT NULL,
		title TEXT NOT NULL,
		body TEXT NOT NULL,
		note TEXT NOT NULL DEFAULT '',
		restored_from INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		PRIMARY KEY (page_id, number)
	);
	CREATE TABLE IF NOT EXISTS codex_notes (
		id TEXT PRIMARY KEY,
		codex_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		body TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_codex_notes_owner ON codex_notes(codex_id, user_id, created_at);
	CREATE TABLE IF NOT EXISTS page_contributors (
		page_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		revisions INTEGER NOT NULL,
		first_revision INTEGER NOT NULL,
		PRIMARY KEY (page_id, user_id)
	);
	CREATE TABLE IF NOT EXISTS page_aliases (
		page_id TEXT NOT NULL,
		alias TEXT NOT NULL,
		PRIMARY KEY (page_id, alias)
	);
	CREATE TABLE IF NOT EXISTS page_links (
		from_page_id TEXT NOT NULL,
		target_text TEXT NOT NULL,
		to_page_id TEXT NOT NULL DEFAULT '',
		PRIMARY KEY (from_page_id, target_text)
	);
	CREATE TABLE IF NOT EXISTS map_images (
		id TEXT PRIMARY KEY,
		page_id TEXT NOT NULL,
		file TEXT NOT NULL,
		width INTEGER NOT NULL,
		height INTEGER NOT NULL,
		uploaded_by TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS map_pins (
		id TEXT PRIMARY KEY,
		map_page_id TEXT NOT NULL,
		x REAL NOT NULL,
		y REAL NOT NULL,
		target_text TEXT NOT NULL,
		to_page_id TEXT NOT NULL DEFAULT '',
		description TEXT NOT NULL DEFAULT '',
		icon TEXT NOT NULL DEFAULT 'place',
		color TEXT NOT NULL DEFAULT 'red',
		created_by TEXT NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS map_pin_events (
		id TEXT PRIMARY KEY,
		map_page_id TEXT NOT NULL,
		pin_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		action TEXT NOT NULL,
		before TEXT NOT NULL DEFAULT '',
		after TEXT NOT NULL DEFAULT '',
		undone_by TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS map_scales (
		page_id TEXT PRIMARY KEY,
		x1 REAL NOT NULL,
		y1 REAL NOT NULL,
		x2 REAL NOT NULL,
		y2 REAL NOT NULL,
		length REAL NOT NULL,
		unit TEXT NOT NULL,
		updated_by TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS codex_tags (
		id TEXT PRIMARY KEY,
		codex_id TEXT NOT NULL,
		name TEXT NOT NULL,
		created_by TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS page_tags (
		page_id TEXT NOT NULL,
		tag_id TEXT NOT NULL,
		PRIMARY KEY (page_id, tag_id)
	);
	CREATE TABLE IF NOT EXISTS page_images (
		id TEXT PRIMARY KEY,
		page_id TEXT NOT NULL,
		name TEXT NOT NULL,
		file TEXT NOT NULL,
		width INTEGER NOT NULL,
		height INTEGER NOT NULL,
		uploaded_by TEXT NOT NULL,
		created_at TEXT NOT NULL,
		removed_at TEXT NOT NULL DEFAULT ''
	);
	CREATE TABLE IF NOT EXISTS page_attachments (
		id TEXT PRIMARY KEY,
		page_id TEXT NOT NULL,
		name TEXT NOT NULL,
		file TEXT NOT NULL,
		size INTEGER NOT NULL,
		uploaded_by TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS codex_templates (
		id TEXT PRIMARY KEY,
		codex_id TEXT NOT NULL,
		name TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		body TEXT NOT NULL DEFAULT '',
		created_by TEXT NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS codex_template_tags (
		template_id TEXT NOT NULL,
		tag_id TEXT NOT NULL,
		PRIMARY KEY (template_id, tag_id)
	);
	CREATE TABLE IF NOT EXISTS timeline_events (
		id TEXT PRIMARY KEY,
		page_id TEXT NOT NULL,
		title TEXT NOT NULL,
		linked_page_id TEXT NOT NULL DEFAULT '',
		year INTEGER NOT NULL,
		month INTEGER NOT NULL DEFAULT 0,
		day INTEGER NOT NULL DEFAULT 0,
		created_by TEXT NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS timeline_calendars (
		page_id TEXT PRIMARY KEY,
		months TEXT NOT NULL DEFAULT '',
		era TEXT NOT NULL DEFAULT '',
		before_era TEXT NOT NULL DEFAULT '',
		updated_by TEXT NOT NULL DEFAULT '',
		updated_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
	CREATE TABLE IF NOT EXISTS discord_links (
		user_id TEXT PRIMARY KEY,
		discord_user_id TEXT NOT NULL UNIQUE,
		discord_username TEXT NOT NULL DEFAULT '',
		dm_channel_id TEXT NOT NULL DEFAULT '',
		dm_sessions INTEGER NOT NULL DEFAULT 1,
		dm_signups INTEGER NOT NULL DEFAULT 1,
		dm_characters INTEGER NOT NULL DEFAULT 1,
		dm_consent INTEGER NOT NULL DEFAULT 1,
		dm_error TEXT NOT NULL DEFAULT '',
		dm_error_at TEXT NOT NULL DEFAULT '',
		linked_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS access_requests (
		discord_user_id TEXT PRIMARY KEY,
		discord_username TEXT NOT NULL DEFAULT '',
		display_name TEXT NOT NULL DEFAULT '',
		avatar_url TEXT NOT NULL DEFAULT '',
		status TEXT NOT NULL DEFAULT 'pending',
		created_at TEXT NOT NULL,
		decided_at TEXT NOT NULL DEFAULT '',
		decided_by TEXT NOT NULL DEFAULT ''
	);
	CREATE TABLE IF NOT EXISTS discord_events (
		session_id TEXT PRIMARY KEY,
		campaign_id TEXT NOT NULL,
		guild_id TEXT NOT NULL,
		event_id TEXT NOT NULL,
		status TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS discord_outbox (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		kind TEXT NOT NULL,
		target TEXT NOT NULL,
		campaign_id TEXT NOT NULL DEFAULT '',
		payload TEXT NOT NULL,
		attempts INTEGER NOT NULL DEFAULT 0,
		next_attempt_at TEXT NOT NULL,
		last_error TEXT NOT NULL DEFAULT '',
		status TEXT NOT NULL DEFAULT 'queued',
		created_at TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_discord_outbox_due ON discord_outbox(status, next_attempt_at);
	CREATE TABLE IF NOT EXISTS push_subscriptions (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		endpoint TEXT NOT NULL UNIQUE,
		p256dh TEXT NOT NULL,
		auth TEXT NOT NULL,
		label TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL,
		last_ok_at TEXT NOT NULL DEFAULT ''
	);
	CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);
	CREATE TABLE IF NOT EXISTS push_outbox (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		subscription_id TEXT NOT NULL,
		payload TEXT NOT NULL,
		attempts INTEGER NOT NULL DEFAULT 0,
		next_attempt_at TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_push_outbox_due ON push_outbox(next_attempt_at);
	CREATE INDEX IF NOT EXISTS idx_push_outbox_sub ON push_outbox(subscription_id);
	CREATE INDEX IF NOT EXISTS idx_timeline_events_page ON timeline_events(page_id, year, month, day);
	CREATE INDEX IF NOT EXISTS idx_timeline_events_linked ON timeline_events(linked_page_id);
	CREATE INDEX IF NOT EXISTS idx_pages_codex ON pages(codex_id);
	CREATE INDEX IF NOT EXISTS idx_codex_templates_codex ON codex_templates(codex_id);
	CREATE INDEX IF NOT EXISTS idx_codex_template_tags_tag ON codex_template_tags(tag_id);
	CREATE INDEX IF NOT EXISTS idx_codex_tags_codex ON codex_tags(codex_id);
	CREATE INDEX IF NOT EXISTS idx_page_tags_tag ON page_tags(tag_id);
	CREATE INDEX IF NOT EXISTS idx_page_images_page ON page_images(page_id);
	CREATE INDEX IF NOT EXISTS idx_page_images_file ON page_images(file);
	CREATE INDEX IF NOT EXISTS idx_page_attachments_page ON page_attachments(page_id);
	CREATE INDEX IF NOT EXISTS idx_map_images_file ON map_images(file);
	CREATE INDEX IF NOT EXISTS idx_codex_folders_parent ON codex_folders(codex_id, parent_id);
	CREATE INDEX IF NOT EXISTS idx_page_links_to ON page_links(to_page_id);
	CREATE INDEX IF NOT EXISTS idx_map_pins_map ON map_pins(map_page_id);
	CREATE INDEX IF NOT EXISTS idx_map_pins_to ON map_pins(to_page_id);
	CREATE INDEX IF NOT EXISTS idx_map_images_page ON map_images(page_id);
	CREATE INDEX IF NOT EXISTS idx_map_pin_events_map ON map_pin_events(map_page_id, created_at);
	CREATE TABLE IF NOT EXISTS consent_groups (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		position INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		retired_at TEXT NOT NULL DEFAULT ''
	);
	CREATE TABLE IF NOT EXISTS consent_topics (
		id TEXT PRIMARY KEY,
		group_id TEXT NOT NULL,
		name TEXT NOT NULL,
		hint TEXT NOT NULL DEFAULT '',
		position INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		retired_at TEXT NOT NULL DEFAULT ''
	);
	CREATE INDEX IF NOT EXISTS idx_consent_topics_group ON consent_topics(group_id);
	CREATE TABLE IF NOT EXISTS consent_forms (
		user_id TEXT PRIMARY KEY,
		other_text TEXT NOT NULL DEFAULT '',
		started_at TEXT NOT NULL DEFAULT '',
		updated_at TEXT NOT NULL DEFAULT '',
		nudge_hidden_at TEXT NOT NULL DEFAULT ''
	);
	CREATE TABLE IF NOT EXISTS consent_answers (
		user_id TEXT NOT NULL,
		topic_id TEXT NOT NULL,
		value INTEGER NOT NULL,
		answered_at TEXT NOT NULL,
		changed_at TEXT NOT NULL DEFAULT '',
		PRIMARY KEY (user_id, topic_id)
	);
	CREATE TABLE IF NOT EXISTS campaign_content (
		campaign_id TEXT NOT NULL,
		topic_id TEXT NOT NULL,
		PRIMARY KEY (campaign_id, topic_id)
	);
	`

	if _, err := s.db.Exec(schema); err != nil {
		return fmt.Errorf("failed to initialize schema: %w", err)
	}

	// Add columns introduced after the first release to older databases.
	rows, err := s.db.Query(`PRAGMA table_info(campaigns)`)
	if err != nil {
		return fmt.Errorf("failed to inspect campaigns table: %w", err)
	}
	cols := map[string]bool{}
	for rows.Next() {
		var cid, notnull, pk int
		var name, ctype string
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			rows.Close()
			return fmt.Errorf("failed to inspect campaigns table: %w", err)
		}
		cols[name] = true
	}
	rows.Close()
	if !cols["type"] {
		if _, err := s.db.Exec(`ALTER TABLE campaigns ADD COLUMN type TEXT NOT NULL DEFAULT 'Campaign'`); err != nil {
			return fmt.Errorf("failed to add campaigns.type column: %w", err)
		}
	}
	if !cols["system"] {
		if _, err := s.db.Exec(`ALTER TABLE campaigns ADD COLUMN system TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add campaigns.system column: %w", err)
		}
	}

	if !cols["journal_folder_id"] {
		if _, err := s.db.Exec(`ALTER TABLE campaigns ADD COLUMN journal_folder_id TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add campaigns.journal_folder_id column: %w", err)
		}
	}
	if !cols["codex_id"] {
		if _, err := s.db.Exec(`ALTER TABLE campaigns ADD COLUMN codex_id TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add campaigns.codex_id column: %w", err)
		}
	}
	if !cols["discord_channel_id"] {
		if _, err := s.db.Exec(`ALTER TABLE campaigns ADD COLUMN discord_channel_id TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add campaigns.discord_channel_id column: %w", err)
		}
	}
	if !cols["discord_channel_name"] {
		if _, err := s.db.Exec(`ALTER TABLE campaigns ADD COLUMN discord_channel_name TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add campaigns.discord_channel_name column: %w", err)
		}
	}
	// Discord scheduled events per game (docs/design/discord-events.md).
	for _, col := range []struct{ name, def string }{
		{"discord_events", "INTEGER NOT NULL DEFAULT 0"},
		{"discord_voice_id", "TEXT NOT NULL DEFAULT ''"},
		{"discord_voice_name", "TEXT NOT NULL DEFAULT ''"},
		{"discord_event_cover", "TEXT NOT NULL DEFAULT ''"},
		{"content_saved_at", "TEXT NOT NULL DEFAULT ''"},
	} {
		if !cols[col.name] {
			if _, err := s.db.Exec(`ALTER TABLE campaigns ADD COLUMN ` + col.name + ` ` + col.def); err != nil {
				return fmt.Errorf("failed to add campaigns.%s column: %w", col.name, err)
			}
		}
	}

	// pages.folder_id was added after the Codex first shipped.
	rows, err = s.db.Query(`PRAGMA table_info(pages)`)
	if err != nil {
		return fmt.Errorf("failed to inspect pages table: %w", err)
	}
	pageHasFolder, pageHasCover, pageHasSession := false, false, false
	for rows.Next() {
		var cid, notnull, pk int
		var name, ctype string
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			rows.Close()
			return fmt.Errorf("failed to inspect pages table: %w", err)
		}
		switch name {
		case "folder_id":
			pageHasFolder = true
		case "cover_image_id":
			pageHasCover = true
		case "session_id":
			pageHasSession = true
		}
	}
	rows.Close()
	if !pageHasFolder {
		if _, err := s.db.Exec(`ALTER TABLE pages ADD COLUMN folder_id TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add pages.folder_id column: %w", err)
		}
	}
	if !pageHasCover {
		if _, err := s.db.Exec(`ALTER TABLE pages ADD COLUMN cover_image_id TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add pages.cover_image_id column: %w", err)
		}
	}
	if !pageHasSession {
		if _, err := s.db.Exec(`ALTER TABLE pages ADD COLUMN session_id TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add pages.session_id column: %w", err)
		}
	}
	// One journal page per session. Created after the ALTER, so older databases have the column.
	if _, err := s.db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_pages_session ON pages(session_id) WHERE session_id <> ''`); err != nil {
		return fmt.Errorf("failed to create idx_pages_session: %w", err)
	}
	var folderHasTemplate int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('codex_folders') WHERE name = 'default_template'`).Scan(&folderHasTemplate); err != nil {
		return fmt.Errorf("failed to inspect codex_folders table: %w", err)
	}
	if folderHasTemplate == 0 {
		if _, err := s.db.Exec(`ALTER TABLE codex_folders ADD COLUMN default_template TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add codex_folders.default_template column: %w", err)
		}
	}
	// The Settlement and Landmark built-in templates were merged into Place (retiredBuiltinIDs in api).
	if _, err := s.db.Exec(`UPDATE codex_folders SET default_template = 'builtin:place' WHERE default_template IN ('builtin:settlement', 'builtin:landmark')`); err != nil {
		return fmt.Errorf("failed to update retired folder templates: %w", err)
	}
	if has, err := s.columnExists("codices", "language"); err != nil {
		return fmt.Errorf("failed to inspect codices table: %w", err)
	} else if !has {
		if _, err := s.db.Exec(`ALTER TABLE codices ADD COLUMN language TEXT NOT NULL DEFAULT 'en'`); err != nil {
			return fmt.Errorf("failed to add codices.language column: %w", err)
		}
	}
	var charHasCodexURL int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('characters') WHERE name = 'codex_url'`).Scan(&charHasCodexURL); err != nil {
		return fmt.Errorf("failed to inspect characters table: %w", err)
	}
	if charHasCodexURL == 0 {
		if _, err := s.db.Exec(`ALTER TABLE characters ADD COLUMN codex_url TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add characters.codex_url column: %w", err)
		}
	}
	if err := s.migrateCharacterCodexURLs(); err != nil {
		return err
	}
	var tokenHasLastRead int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('calendar_tokens') WHERE name = 'last_read_at'`).Scan(&tokenHasLastRead); err != nil {
		return fmt.Errorf("failed to inspect calendar_tokens table: %w", err)
	}
	if tokenHasLastRead == 0 {
		if _, err := s.db.Exec(`ALTER TABLE calendar_tokens ADD COLUMN last_read_at TEXT NOT NULL DEFAULT ''`); err != nil {
			return fmt.Errorf("failed to add calendar_tokens.last_read_at column: %w", err)
		}
	}
	if err := s.rescueUnsortedPages(); err != nil {
		return err
	}
	if err := s.addMapPinColumns(); err != nil {
		return err
	}
	if err := s.convertOldMaps(); err != nil {
		return err
	}

	// Add users columns introduced after the table was first created.
	rows, err = s.db.Query(`PRAGMA table_info(users)`)
	if err != nil {
		return fmt.Errorf("failed to inspect users table: %w", err)
	}
	userCols := map[string]bool{}
	for rows.Next() {
		var cid, notnull, pk int
		var name, ctype string
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			rows.Close()
			return fmt.Errorf("failed to inspect users table: %w", err)
		}
		userCols[name] = true
	}
	rows.Close()
	for _, col := range []struct{ name, def string }{
		{"deleted", "INTEGER NOT NULL DEFAULT 0"},
		{"avatar", "BLOB"},
		{"avatar_type", "TEXT NOT NULL DEFAULT ''"},
		{"avatar_version", "INTEGER NOT NULL DEFAULT 0"},
		{"needs_profile_setup", "INTEGER NOT NULL DEFAULT 0"},
		{"session_version", "INTEGER NOT NULL DEFAULT 0"},
		{"home_steps_hidden", "INTEGER NOT NULL DEFAULT 0"},
		{"push_sessions", "INTEGER NOT NULL DEFAULT 1"},
		{"push_signups", "INTEGER NOT NULL DEFAULT 1"},
		{"push_characters", "INTEGER NOT NULL DEFAULT 1"},
		{"push_consent", "INTEGER NOT NULL DEFAULT 1"},
	} {
		if !userCols[col.name] {
			if _, err := s.db.Exec(`ALTER TABLE users ADD COLUMN ` + col.name + ` ` + col.def); err != nil {
				return fmt.Errorf("failed to add users.%s column: %w", col.name, err)
			}
		}
	}

	// Add campaign_sessions columns introduced after the table was first created.
	rows, err = s.db.Query(`PRAGMA table_info(campaign_sessions)`)
	if err != nil {
		return fmt.Errorf("failed to inspect campaign_sessions table: %w", err)
	}
	sessionCols := map[string]bool{}
	for rows.Next() {
		var cid, notnull, pk int
		var name, ctype string
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			rows.Close()
			return fmt.Errorf("failed to inspect campaign_sessions table: %w", err)
		}
		sessionCols[name] = true
	}
	rows.Close()
	for _, col := range []struct{ name, def string }{
		{"timezone", "TEXT NOT NULL DEFAULT ''"},
		{"manual", "INTEGER NOT NULL DEFAULT 0"},
		{"guests", "TEXT NOT NULL DEFAULT '[]'"},
		{"dm_absent", "INTEGER NOT NULL DEFAULT 0"},
		{"poll_id", "TEXT NOT NULL DEFAULT ''"},
	} {
		if !sessionCols[col.name] {
			if _, err := s.db.Exec(`ALTER TABLE campaign_sessions ADD COLUMN ` + col.name + ` ` + col.def); err != nil {
				return fmt.Errorf("failed to add campaign_sessions.%s column: %w", col.name, err)
			}
		}
	}
	// Every suggested date without a poll becomes its own one-date poll (idempotent).
	if _, err := s.db.Exec(`UPDATE campaign_sessions SET poll_id = id WHERE poll_id = '' AND status = 'Suggested' AND manual = 0`); err != nil {
		return fmt.Errorf("failed to backfill campaign_sessions.poll_id: %w", err)
	}
	if _, err := s.db.Exec(`CREATE INDEX IF NOT EXISTS idx_campaign_sessions_poll ON campaign_sessions(campaign_id, poll_id)`); err != nil {
		return fmt.Errorf("failed to index campaign_sessions.poll_id: %w", err)
	}

	if has, err := s.columnExists("discord_links", "dm_consent"); err != nil {
		return fmt.Errorf("failed to inspect discord_links table: %w", err)
	} else if !has {
		if _, err := s.db.Exec(`ALTER TABLE discord_links ADD COLUMN dm_consent INTEGER NOT NULL DEFAULT 1`); err != nil {
			return fmt.Errorf("failed to add discord_links.dm_consent column: %w", err)
		}
	}
	if err := s.seedConsentTopics(); err != nil {
		return err
	}

	if err := s.mergeNicknamesIntoNames(); err != nil {
		return err
	}

	// Journal entries of games that already have a codex move into it (idempotent).
	return s.migrateJournalToCodex()
}

// mergeNicknamesIntoNames: the profile keeps two identifiers, the login username and one display name.
// Everyone saw the nickname, so it becomes the name and is cleared (idempotent: cleared rows don't match).
// The users.nickname column stays, always '', so an older build still runs. The replaced names are kept in
// users_name_before_nickname_merge, so nothing is lost.
func (s *SQLiteStore) mergeNicknamesIntoNames() error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS users_name_before_nickname_merge (user_id TEXT PRIMARY KEY, name TEXT NOT NULL, nickname TEXT NOT NULL)`); err != nil {
		return fmt.Errorf("failed to create the nickname archive: %w", err)
	}
	if _, err := tx.Exec(`INSERT OR IGNORE INTO users_name_before_nickname_merge (user_id, name, nickname)
		SELECT id, name, nickname FROM users WHERE TRIM(COALESCE(nickname, '')) != ''`); err != nil {
		return fmt.Errorf("failed to archive names: %w", err)
	}
	if _, err := tx.Exec(`UPDATE users SET name = TRIM(nickname), nickname = '' WHERE TRIM(COALESCE(nickname, '')) != ''`); err != nil {
		return fmt.Errorf("failed to merge nicknames into names: %w", err)
	}
	return tx.Commit()
}

// Backup writes a consistent snapshot of the database to path (which must not exist).
func (s *SQLiteStore) Backup(path string) error {
	s.mutex.RLock()
	defer s.mutex.RUnlock()
	_, err := s.db.Exec("VACUUM INTO ?", path)
	return err
}

func (s *SQLiteStore) Close() error {
	if s.db != nil {
		return s.db.Close()
	}
	return nil
}

func (s *SQLiteStore) GetAllCampaigns() ([]models.Campaign, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query("SELECT id, title, status, type, system, codex_id, discord_channel_id, discord_channel_name, content_saved_at, summary, description, players, dm, desired_player_count, sign_ups_open FROM campaigns ORDER BY id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var campaigns []models.Campaign
	for rows.Next() {
		var campaign models.Campaign
		var playersJSON string
		var signUpsOpen int

		err := rows.Scan(
			&campaign.ID,
			&campaign.Title,
			&campaign.Status,
			&campaign.Type,
			&campaign.System,
			&campaign.CodexID,
		&campaign.DiscordChannelID,
		&campaign.DiscordChannelName,
			&campaign.ContentSavedAt,
			&campaign.Summary,
			&campaign.Description,
			&playersJSON,
			&campaign.DM,
			&campaign.DesiredPlayerCount,
			&signUpsOpen,
		)
		if err != nil {
			return nil, err
		}

		// Unmarshal players JSON
		if err := json.Unmarshal([]byte(playersJSON), &campaign.Players); err != nil {
			campaign.Players = []string{}
		}

		campaign.SignUpsOpen = signUpsOpen != 0

		campaigns = append(campaigns, campaign)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	return campaigns, nil
}

func (s *SQLiteStore) SaveCampaign(campaign models.Campaign) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	playersJSON, err := json.Marshal(campaign.Players)
	if err != nil {
		return err
	}

	signUpsOpen := 0
	if campaign.SignUpsOpen {
		signUpsOpen = 1
	}

	// codex_id (SetCampaignCodex) and discord_channel_id/name (SetCampaignDiscordChannel) are
	// deliberately not written here: only those change them, so the
	// many callers that save a campaign read-modify-write can't clobber it.
	query := `
	INSERT INTO campaigns (id, title, status, type, system, summary, description, players, dm, desired_player_count, sign_ups_open)
	VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(id) DO UPDATE SET
		title = excluded.title,
		status = excluded.status,
		type = excluded.type,
		system = excluded.system,
		summary = excluded.summary,
		description = excluded.description,
		players = excluded.players,
		dm = excluded.dm,
		desired_player_count = excluded.desired_player_count,
		sign_ups_open = excluded.sign_ups_open
	`

	_, err = s.db.Exec(
		query,
		campaign.ID,
		campaign.Title,
		campaign.Status,
		campaign.Type,
		campaign.System,
		campaign.Summary,
		campaign.Description,
		string(playersJSON),
		campaign.DM,
		campaign.DesiredPlayerCount,
		signUpsOpen,
	)

	return err
}

func (s *SQLiteStore) GetCampaignByID(id string) (*models.Campaign, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if id == "" {
		return nil, nil
	}

	var campaign models.Campaign
	var playersJSON string
	var signUpsOpen int

	query := `SELECT id, title, status, type, system, codex_id, discord_channel_id, discord_channel_name, content_saved_at, summary, description, players, dm, desired_player_count, sign_ups_open FROM campaigns WHERE id = ?`
	err := s.db.QueryRow(query, id).Scan(
		&campaign.ID,
		&campaign.Title,
		&campaign.Status,
		&campaign.Type,
		&campaign.System,
		&campaign.CodexID,
			&campaign.DiscordChannelID,
			&campaign.DiscordChannelName,
			&campaign.ContentSavedAt,
		&campaign.Summary,
		&campaign.Description,
		&playersJSON,
		&campaign.DM,
		&campaign.DesiredPlayerCount,
		&signUpsOpen,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	// Unmarshal players JSON
	if err := json.Unmarshal([]byte(playersJSON), &campaign.Players); err != nil {
		campaign.Players = []string{}
	}

	campaign.SignUpsOpen = signUpsOpen != 0

	return &campaign, nil
}

func (s *SQLiteStore) SaveUser(user models.User) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	rolesJSON, err := json.Marshal(user.Roles)
	if err != nil {
		return err
	}

	blockedInt := 0
	if user.Blocked {
		blockedInt = 1
	}

	mustChangeInt := 0
	if user.MustChangePassword {
		mustChangeInt = 1
	}

	needsSetupInt := 0
	if user.NeedsProfileSetup {
		needsSetupInt = 1
	}

	deletedInt := 0
	if user.Deleted {
		deletedInt = 1
	}
	homeStepsInt := 0
	if user.HomeStepsHidden {
		homeStepsInt = 1
	}

	query := `
	INSERT INTO users (id, username, password_hash, must_change_password, needs_profile_setup, name, nickname, roles, blocked, deleted, session_version, home_steps_hidden, created_at, updated_at)
	VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(id) DO UPDATE SET
		username = excluded.username,
		password_hash = excluded.password_hash,
		must_change_password = excluded.must_change_password,
		needs_profile_setup = excluded.needs_profile_setup,
		name = excluded.name,
		roles = excluded.roles,
		blocked = excluded.blocked,
		deleted = excluded.deleted,
		session_version = MAX(session_version, excluded.session_version),
		home_steps_hidden = MAX(home_steps_hidden, excluded.home_steps_hidden),
		updated_at = excluded.updated_at
	`

	_, err = s.db.Exec(
		query,
		user.ID,
		user.Username,
		user.PasswordHash,
		mustChangeInt,
		needsSetupInt,
		user.Name,
		string(rolesJSON),
		blockedInt,
		deletedInt,
		user.SessionVersion,
		homeStepsInt,
		user.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
		user.UpdatedAt.Format("2006-01-02T15:04:05Z07:00"),
	)

	return err
}

func (s *SQLiteStore) GetAllUsers() ([]models.User, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query("SELECT id, username, password_hash, must_change_password, needs_profile_setup, name, roles, blocked, deleted, avatar_type, avatar_version, session_version, home_steps_hidden, created_at, updated_at FROM users ORDER BY id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var user models.User
		var rolesJSON string
		var blockedInt, mustChangeInt, needsSetupInt, deletedInt, homeStepsInt int
		var createdAtStr, updatedAtStr string

		err := rows.Scan(
			&user.ID,
			&user.Username,
			&user.PasswordHash,
			&mustChangeInt,
			&needsSetupInt,
			&user.Name,
			&rolesJSON,
			&blockedInt,
			&deletedInt,
			&user.AvatarType,
			&user.AvatarVersion,
			&user.SessionVersion,
			&homeStepsInt,
			&createdAtStr,
			&updatedAtStr,
		)
		if err != nil {
			return nil, err
		}

		if err := json.Unmarshal([]byte(rolesJSON), &user.Roles); err != nil {
			user.Roles = []string{}
		}

		user.Blocked = blockedInt != 0
		user.Deleted = deletedInt != 0
		user.MustChangePassword = mustChangeInt != 0
		user.NeedsProfileSetup = needsSetupInt != 0
		user.HomeStepsHidden = homeStepsInt != 0

		// Parse timestamps
		if createdAtStr != "" {
			if t, err := parseTime(createdAtStr); err == nil {
				user.CreatedAt = t
			}
		}
		if updatedAtStr != "" {
			if t, err := parseTime(updatedAtStr); err == nil {
				user.UpdatedAt = t
			}
		}

		users = append(users, user)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	return users, nil
}

func (s *SQLiteStore) GetUserByUsername(username string) (*models.User, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if username == "" {
		return nil, nil
	}

	var user models.User
	var rolesJSON string
	var blockedInt, mustChangeInt, needsSetupInt, deletedInt, homeStepsInt int
	var createdAtStr, updatedAtStr string

	query := `SELECT id, username, password_hash, must_change_password, needs_profile_setup, name, roles, blocked, deleted, avatar_type, avatar_version, session_version, home_steps_hidden, created_at, updated_at FROM users WHERE username = ?`
	err := s.db.QueryRow(query, username).Scan(
		&user.ID,
		&user.Username,
		&user.PasswordHash,
		&mustChangeInt,
		&needsSetupInt,
		&user.Name,
		&rolesJSON,
		&blockedInt,
		&deletedInt,
		&user.AvatarType,
		&user.AvatarVersion,
		&user.SessionVersion,
		&homeStepsInt,
		&createdAtStr,
		&updatedAtStr,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	if err := json.Unmarshal([]byte(rolesJSON), &user.Roles); err != nil {
		user.Roles = []string{}
	}

	user.Blocked = blockedInt != 0
	user.Deleted = deletedInt != 0
	user.MustChangePassword = mustChangeInt != 0
	user.NeedsProfileSetup = needsSetupInt != 0
	user.HomeStepsHidden = homeStepsInt != 0

	// Parse timestamps
	if createdAtStr != "" {
		if t, err := parseTime(createdAtStr); err == nil {
			user.CreatedAt = t
		}
	}
	if updatedAtStr != "" {
		if t, err := parseTime(updatedAtStr); err == nil {
			user.UpdatedAt = t
		}
	}

	return &user, nil
}

func (s *SQLiteStore) GetUserByID(id string) (*models.User, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if id == "" {
		return nil, nil
	}

	var user models.User
	var rolesJSON string
	var blockedInt, mustChangeInt, needsSetupInt, deletedInt, homeStepsInt int
	var createdAtStr, updatedAtStr string

	query := `SELECT id, username, password_hash, must_change_password, needs_profile_setup, name, roles, blocked, deleted, avatar_type, avatar_version, session_version, home_steps_hidden, created_at, updated_at FROM users WHERE id = ?`
	err := s.db.QueryRow(query, id).Scan(
		&user.ID,
		&user.Username,
		&user.PasswordHash,
		&mustChangeInt,
		&needsSetupInt,
		&user.Name,
		&rolesJSON,
		&blockedInt,
		&deletedInt,
		&user.AvatarType,
		&user.AvatarVersion,
		&user.SessionVersion,
		&homeStepsInt,
		&createdAtStr,
		&updatedAtStr,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	if err := json.Unmarshal([]byte(rolesJSON), &user.Roles); err != nil {
		user.Roles = []string{}
	}

	user.Blocked = blockedInt != 0
	user.Deleted = deletedInt != 0
	user.MustChangePassword = mustChangeInt != 0
	user.NeedsProfileSetup = needsSetupInt != 0
	user.HomeStepsHidden = homeStepsInt != 0

	// Parse timestamps
	if createdAtStr != "" {
		if t, err := parseTime(createdAtStr); err == nil {
			user.CreatedAt = t
		}
	}
	if updatedAtStr != "" {
		if t, err := parseTime(updatedAtStr); err == nil {
			user.UpdatedAt = t
		}
	}

	return &user, nil
}

// SetUserProfile updates the display name; a nil name is left unchanged.
func (s *SQLiteStore) SetUserProfile(id string, name *string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	sets := []string{}
	args := []interface{}{}
	if name != nil {
		sets = append(sets, "name = ?")
		args = append(args, *name)
	}
	sets = append(sets, "updated_at = ?")
	args = append(args, time.Now().UTC().Format(time.RFC3339), id)
	res, err := s.db.Exec(`UPDATE users SET `+strings.Join(sets, ", ")+` WHERE id = ? AND deleted = 0`, args...)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrUserNotFound
	}
	return nil
}

// SetUserAvatar stores an avatar and bumps its version; empty data removes the avatar.
func (s *SQLiteStore) CompleteProfileSetup(id string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	res, err := s.db.Exec(`UPDATE users SET needs_profile_setup = 0, updated_at = ? WHERE id = ? AND deleted = 0`,
		time.Now().UTC().Format(time.RFC3339), id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrUserNotFound
	}
	return nil
}

// HideHomeSteps sets the flag that keeps Home's Getting started box away for good.
func (s *SQLiteStore) HideHomeSteps(id string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	_, err := s.db.Exec(`UPDATE users SET home_steps_hidden = 1 WHERE id = ? AND deleted = 0`, id)
	return err
}

func (s *SQLiteStore) SetUserAvatar(id string, data []byte, contentType string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	var avatar interface{}
	if len(data) > 0 {
		avatar = data
	} else {
		contentType = ""
	}
	res, err := s.db.Exec(`UPDATE users SET avatar = ?, avatar_type = ?, avatar_version = avatar_version + 1 WHERE id = ? AND deleted = 0`, avatar, contentType, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrUserNotFound
	}
	return nil
}

// GetUserAvatar returns the avatar bytes and content type; empty data means no avatar.
func (s *SQLiteStore) GetUserAvatar(id string) ([]byte, string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	var data []byte
	var contentType string
	err := s.db.QueryRow(`SELECT avatar, avatar_type FROM users WHERE id = ? AND deleted = 0`, id).Scan(&data, &contentType)
	if err == sql.ErrNoRows {
		return nil, "", ErrUserNotFound
	}
	return data, contentType, err
}

// AnonymizeUser erases a user's personal data and per-user rows but keeps the user row
// (marked deleted) so session responses and DM references stay intact.
func (s *SQLiteStore) AnonymizeUser(id string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if id == "" {
		return fmt.Errorf("user id cannot be empty")
	}

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	res, err := tx.Exec(`UPDATE users SET deleted = 1, username = ?, name = '', nickname = '', password_hash = '',
		must_change_password = 0, needs_profile_setup = 0, roles = '["user"]', blocked = 0, avatar = NULL, avatar_type = '',
		avatar_version = avatar_version + 1, updated_at = ? WHERE id = ? AND deleted = 0`,
		"deleted-"+id, time.Now().UTC().Format(time.RFC3339), id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrUserNotFound
	}

	for _, table := range []string{"campaign_signups", "campaign_follows", "calendar_tokens", "password_invites", "notifications", "user_rights", "codex_access", "codex_notes", "discord_links", "push_subscriptions", "consent_forms", "consent_answers"} {
		if _, err := tx.Exec(`DELETE FROM `+table+` WHERE user_id = ?`, id); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`DELETE FROM discord_outbox WHERE kind = 'dm' AND target = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM push_outbox WHERE subscription_id NOT IN (SELECT id FROM push_subscriptions)`); err != nil {
		return err
	}
	// Characters stay (owner shows as "Deleted user"); the user leaves every game, so end the assignments.
	if err := endUserAssignments(tx, ``, id, time.Now().UTC().Format(time.RFC3339)); err != nil {
		return err
	}

	return tx.Commit()
}

func (s *SQLiteStore) SetUserBlocked(id string, blocked bool) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	blockedInt := 0
	if blocked {
		blockedInt = 1
	}

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// Blocking bumps session_version so unblocking doesn't revive cookies issued before the block.
	if _, err := tx.Exec(
		`UPDATE users SET blocked=?, session_version=session_version+?, updated_at=? WHERE id=?`,
		blockedInt, blockedInt, time.Now().UTC().Format(time.RFC3339), id,
	); err != nil {
		return err
	}
	// A pending invite dies with the block and stays dead after unblocking.
	if blocked {
		if _, err := tx.Exec(`DELETE FROM password_invites WHERE user_id = ?`, id); err != nil {
			return err
		}
		if _, err := tx.Exec(`DELETE FROM push_outbox WHERE subscription_id IN (SELECT id FROM push_subscriptions WHERE user_id = ?)`, id); err != nil {
			return err
		}
		if _, err := tx.Exec(`DELETE FROM push_subscriptions WHERE user_id = ?`, id); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// UpdateUserRoles writes only the roles, so it can't undo a concurrent password or block change.
func (s *SQLiteStore) UpdateUserRoles(id string, roles []string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	rolesJSON, err := json.Marshal(roles)
	if err != nil {
		return err
	}
	res, err := s.db.Exec(`UPDATE users SET roles=?, updated_at=? WHERE id=? AND deleted=0`,
		string(rolesJSON), time.Now().UTC().Format(time.RFC3339), id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (s *SQLiteStore) SetUserPassword(id, hash string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// Bumping session_version revokes every existing session cookie for the user.
	if _, err := tx.Exec(
		`UPDATE users SET password_hash=?, must_change_password=0, session_version=session_version+1, updated_at=? WHERE id=?`,
		hash, time.Now().UTC().Format(time.RFC3339), id,
	); err != nil {
		return err
	}
	// Any password change ends a pending invite.
	if _, err := tx.Exec(`DELETE FROM password_invites WHERE user_id = ?`, id); err != nil {
		return err
	}
	return tx.Commit()
}

// ClearMustChangePassword drops the must-change flag only (Discord login proves who the user is).
func (s *SQLiteStore) ClearMustChangePassword(id string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	_, err := s.db.Exec(`UPDATE users SET must_change_password=0, updated_at=? WHERE id=?`, time.Now().UTC().Format(time.RFC3339), id)
	return err
}

// SetInitialPassword sets the first password of an account that has none. It doesn't revoke
// sessions: the user is signed in. ErrPasswordAlreadySet when a password exists.
func (s *SQLiteStore) SetInitialPassword(id, hash string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	res, err := tx.Exec(
		`UPDATE users SET password_hash=?, must_change_password=0, updated_at=? WHERE id=? AND password_hash=''`,
		hash, time.Now().UTC().Format(time.RFC3339), id,
	)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return ErrPasswordAlreadySet
	}
	if _, err := tx.Exec(`DELETE FROM password_invites WHERE user_id = ?`, id); err != nil {
		return err
	}
	return tx.Commit()
}

func parseTime(timeStr string) (time.Time, error) {
	// Try RFC3339 format first (includes timezone)
	if t, err := time.Parse(time.RFC3339, timeStr); err == nil {
		return t, nil
	}

	// Try RFC3339Nano format
	if t, err := time.Parse(time.RFC3339Nano, timeStr); err == nil {
		return t, nil
	}

	// Try basic format
	return time.Parse("2006-01-02T15:04:05Z07:00", timeStr)
}

func (s *SQLiteStore) GetSessionsByMonth(campaignID string, year int, month int) ([]models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	// Format month range: YYYY-MM-01 to YYYY-MM-31
	startDate := fmt.Sprintf("%04d-%02d-01", year, month)
	nextMonth := month + 1
	nextYear := year
	if nextMonth > 12 {
		nextMonth = 1
		nextYear++
	}
	endDate := fmt.Sprintf("%04d-%02d-01", nextYear, nextMonth)

	query := `
		SELECT id, campaign_id, date, time, duration, status, timezone, manual, guests, dm_absent, created_at, updated_at, poll_id
		FROM campaign_sessions
		WHERE campaign_id = ? AND manual = 0 AND date >= ? AND date < ?
		ORDER BY date ASC, time ASC
	`

	rows, err := s.db.Query(query, campaignID, startDate, endDate)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []models.CampaignSession
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}

	return sessions, rows.Err()
}

func (s *SQLiteStore) SaveSession(session models.CampaignSession) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if session.ID == "" {
		return fmt.Errorf("session id cannot be empty")
	}
	if session.CampaignID == "" {
		return fmt.Errorf("campaign id cannot be empty")
	}

	now := time.Now().UTC().Format(time.RFC3339)
	if session.CreatedAt == "" {
		session.CreatedAt = now
	}
	session.UpdatedAt = now
	if session.Status == models.SessionSuggested && !session.Manual && session.PollID == "" {
		session.PollID = session.ID // a lone suggestion is a one-date poll
	}

	_, err := s.db.Exec(upsertSessionSQL, sessionArgs(session)...)
	return err
}

const upsertSessionSQL = `
	INSERT INTO campaign_sessions (id, campaign_id, date, time, duration, status, timezone, manual, guests, dm_absent, created_at, updated_at, poll_id)
	VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(id) DO UPDATE SET
		date = excluded.date,
		time = excluded.time,
		duration = excluded.duration,
		status = excluded.status,
		timezone = excluded.timezone,
		manual = excluded.manual,
		guests = excluded.guests,
		dm_absent = excluded.dm_absent,
		updated_at = excluded.updated_at,
		poll_id = excluded.poll_id
`

func sessionArgs(session models.CampaignSession) []interface{} {
	guests := session.Guests
	if guests == nil {
		guests = []string{}
	}
	guestsJSON, _ := json.Marshal(guests)
	return []interface{}{session.ID, session.CampaignID, session.Date, session.Time, session.Duration, session.Status,
		session.Timezone, session.Manual, string(guestsJSON), session.DMAbsent, session.CreatedAt, session.UpdatedAt, session.PollID}
}

// scanSession reads one campaign_sessions row selected in the standard column order.
func scanSession(row interface {
	Scan(dest ...interface{}) error
}) (models.CampaignSession, error) {
	var session models.CampaignSession
	var manual, dmAbsent int
	var guests string
	if err := row.Scan(&session.ID, &session.CampaignID, &session.Date, &session.Time, &session.Duration,
		&session.Status, &session.Timezone, &manual, &guests, &dmAbsent, &session.CreatedAt, &session.UpdatedAt, &session.PollID); err != nil {
		return session, err
	}
	session.Manual, session.DMAbsent = manual != 0, dmAbsent != 0
	if guests != "" && guests != "[]" {
		_ = json.Unmarshal([]byte(guests), &session.Guests)
	}
	return session, nil
}

// SaveManualSession writes a by-hand session and replaces its Accepted response rows in one transaction.
func (s *SQLiteStore) SaveManualSession(session models.CampaignSession, attendeeIDs []string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if session.ID == "" || session.CampaignID == "" {
		return fmt.Errorf("session id and campaign id cannot be empty")
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if session.CreatedAt == "" {
		session.CreatedAt = now
	}
	session.UpdatedAt = now

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(upsertSessionSQL, sessionArgs(session)...); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM session_responses WHERE session_id = ?`, session.ID); err != nil {
		return err
	}
	for _, userID := range attendeeIDs {
		if _, err := tx.Exec(`INSERT INTO session_responses (id, session_id, user_id, participation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
			GenerateUUID(), session.ID, userID, models.Accepted, now, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// SaveSessionAttendance sets who was at a played calendar session in one transaction: the guests and
// the DM's presence on the session, Accepted for each attendee and Declined for any other Accepted
// reply. Other replies are left alone. It sends no notifications.
func (s *SQLiteStore) SaveSessionAttendance(sessionID string, guests []string, dmAbsent bool, attendeeIDs []string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if guests == nil {
		guests = []string{}
	}
	guestsJSON, _ := json.Marshal(guests)
	now := time.Now().UTC().Format(time.RFC3339)
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`UPDATE campaign_sessions SET guests = ?, dm_absent = ?, updated_at = ? WHERE id = ?`,
		string(guestsJSON), dmAbsent, now, sessionID); err != nil {
		return err
	}
	there := map[string]bool{}
	for _, userID := range attendeeIDs {
		there[userID] = true
		res, err := tx.Exec(`UPDATE session_responses SET participation = ?, updated_at = ? WHERE session_id = ? AND user_id = ?`,
			models.Accepted, now, sessionID, userID)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			if _, err := tx.Exec(`INSERT INTO session_responses (id, session_id, user_id, participation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
				GenerateUUID(), sessionID, userID, models.Accepted, now, now); err != nil {
				return err
			}
		}
	}
	rows, err := tx.Query(`SELECT user_id FROM session_responses WHERE session_id = ? AND participation = ?`, sessionID, models.Accepted)
	if err != nil {
		return err
	}
	var absent []string
	for rows.Next() {
		var userID string
		if err := rows.Scan(&userID); err != nil {
			rows.Close()
			return err
		}
		if !there[userID] {
			absent = append(absent, userID)
		}
	}
	rows.Close()
	for _, userID := range absent {
		if _, err := tx.Exec(`UPDATE session_responses SET participation = ?, updated_at = ? WHERE session_id = ? AND user_id = ?`,
			models.Declined, now, sessionID, userID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// DeleteManualSession removes a by-hand session and its responses. Foreign keys are off, so nothing cascades.
func (s *SQLiteStore) DeleteManualSession(sessionID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM session_responses WHERE session_id = ? AND EXISTS (SELECT 1 FROM campaign_sessions WHERE id = ? AND manual = 1)`, sessionID, sessionID); err != nil {
		return err
	}
	// The session's journal page stays in its codex as an ordinary page; only the link goes. An
	// entry still waiting in the legacy tables (the game has no codex) has nowhere to go, so it goes.
	if _, err := tx.Exec(`UPDATE pages SET session_id = '' WHERE session_id IN (SELECT id FROM campaign_sessions WHERE id = ? AND manual = 1)`, sessionID); err != nil {
		return err
	}
	if err := deleteJournalForSessions(tx, `SELECT id FROM campaign_sessions WHERE id = ? AND manual = 1`, sessionID); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM campaign_sessions WHERE id = ? AND manual = 1`, sessionID); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *SQLiteStore) GetSessionsByCampaignIDs(campaignIDs []string, fromDate string) ([]models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	args := make([]interface{}, 0, len(campaignIDs)+1)
	for _, id := range campaignIDs {
		if id != "" {
			args = append(args, id)
		}
	}
	if len(args) == 0 {
		return nil, nil
	}
	args = append(args, fromDate)

	placeholders := strings.TrimSuffix(strings.Repeat("?,", len(args)-1), ",")
	query := fmt.Sprintf(`
		SELECT id, campaign_id, date, time, duration, status, timezone, manual, guests, dm_absent, created_at, updated_at, poll_id
		FROM campaign_sessions
		WHERE campaign_id IN (%s) AND date >= ?
		ORDER BY date ASC, time ASC, id ASC
	`, placeholders)

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []models.CampaignSession
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}

	return sessions, rows.Err()
}

// GetUnannouncedConfirmedSessions returns confirmed, non-manual sessions dated within the range
// that have no session_started notification yet: the notifications table is the dedupe.
func (s *SQLiteStore) GetUnannouncedConfirmedSessions(fromDate, toDate string) ([]models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`
		SELECT id, campaign_id, date, time, duration, status, timezone, manual, guests, dm_absent, created_at, updated_at, poll_id
		FROM campaign_sessions
		WHERE status = ? AND manual = 0 AND date >= ? AND date <= ?
		  AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.type = 'session_started' AND n.session_id = campaign_sessions.id)
		ORDER BY date ASC, time ASC, id ASC
	`, models.SessionConfirmed, fromDate, toDate)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []models.CampaignSession
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}
	return sessions, rows.Err()
}

// GetAcceptedConfirmedSessions returns confirmed sessions the user responded Accepted to.
func (s *SQLiteStore) GetAcceptedConfirmedSessions(userID string) ([]models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`
		SELECT s.id, s.campaign_id, s.date, s.time, s.duration, s.status, s.timezone, s.manual, s.guests, s.dm_absent, s.created_at, s.updated_at, s.poll_id
		FROM campaign_sessions s JOIN session_responses r ON r.session_id = s.id
		WHERE r.user_id = ? AND r.participation = ? AND s.status = ?
	`, userID, models.Accepted, models.SessionConfirmed)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []models.CampaignSession
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}
	return sessions, rows.Err()
}

func (s *SQLiteStore) GetCalendarToken(userID string) (string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	var token string
	err := s.db.QueryRow(`SELECT token FROM calendar_tokens WHERE user_id = ?`, userID).Scan(&token)
	if err == sql.ErrNoRows {
		return "", nil
	}
	return token, err
}

func (s *SQLiteStore) SetCalendarToken(userID, token string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if userID == "" || token == "" {
		return fmt.Errorf("user id and token cannot be empty")
	}
	_, err := s.db.Exec(`
		INSERT INTO calendar_tokens (user_id, token, created_at)
		VALUES (?, ?, ?)
		ON CONFLICT(user_id) DO UPDATE SET token = excluded.token, created_at = excluded.created_at, last_read_at = ''
	`, userID, token, time.Now().UTC().Format(time.RFC3339))
	return err
}

func (s *SQLiteStore) GetUserIDByCalendarToken(token string) (string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if token == "" {
		return "", nil
	}
	var userID string
	err := s.db.QueryRow(`SELECT user_id FROM calendar_tokens WHERE token = ?`, token).Scan(&userID)
	if err == sql.ErrNoRows {
		return "", nil
	}
	return userID, err
}

// TouchCalendarToken records that a calendar app read the feed, at most once an hour.
func (s *SQLiteStore) TouchCalendarToken(token string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	now := time.Now().UTC()
	_, err := s.db.Exec(`UPDATE calendar_tokens SET last_read_at = ? WHERE token = ? AND last_read_at < ?`,
		now.Format(time.RFC3339), token, now.Add(-time.Hour).Format(time.RFC3339))
	return err
}

// GetCalendarLinks returns every user's calendar link by user id, without the token.
func (s *SQLiteStore) GetCalendarLinks() (map[string]models.CalendarLink, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`SELECT user_id, created_at, last_read_at FROM calendar_tokens`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]models.CalendarLink{}
	for rows.Next() {
		var userID string
		var l models.CalendarLink
		if err := rows.Scan(&userID, &l.CreatedAt, &l.LastReadAt); err != nil {
			return nil, err
		}
		out[userID] = l
	}
	return out, rows.Err()
}

func (s *SQLiteStore) GetSessionByID(sessionID string) (*models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if sessionID == "" {
		return nil, nil
	}

	query := `
		SELECT id, campaign_id, date, time, duration, status, timezone, manual, guests, dm_absent, created_at, updated_at, poll_id
		FROM campaign_sessions
		WHERE id = ?
	`

	session, err := scanSession(s.db.QueryRow(query, sessionID))
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	return &session, nil
}

func (s *SQLiteStore) UpsertSessionResponse(response models.SessionResponse) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if response.ID == "" {
		return fmt.Errorf("response id cannot be empty")
	}
	if response.SessionID == "" {
		return fmt.Errorf("session id cannot be empty")
	}
	if response.UserID == "" {
		return fmt.Errorf("user id cannot be empty")
	}

	now := time.Now().UTC().Format(time.RFC3339)
	if response.CreatedAt == "" {
		response.CreatedAt = now
	}
	response.UpdatedAt = now

	query := `
		INSERT INTO session_responses (id, session_id, user_id, participation, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(session_id, user_id) DO UPDATE SET
			participation = excluded.participation,
			updated_at = excluded.updated_at
	`

	_, err := s.db.Exec(query, response.ID, response.SessionID, response.UserID, response.Participation, response.CreatedAt, response.UpdatedAt)
	return err
}

func (s *SQLiteStore) GetSessionResponses(sessionID string) ([]models.SessionResponse, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	query := `
		SELECT id, session_id, user_id, participation, created_at, updated_at
		FROM session_responses
		WHERE session_id = ?
		ORDER BY created_at ASC
	`

	rows, err := s.db.Query(query, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var responses []models.SessionResponse
	for rows.Next() {
		var response models.SessionResponse
		if err := rows.Scan(
			&response.ID,
			&response.SessionID,
			&response.UserID,
			&response.Participation,
			&response.CreatedAt,
			&response.UpdatedAt,
		); err != nil {
			return nil, err
		}
		responses = append(responses, response)
	}

	return responses, rows.Err()
}

func (s *SQLiteStore) GetSessionResponsesBySessionIDs(sessionIDs []string) (map[string][]models.SessionResponse, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	responsesBySession := make(map[string][]models.SessionResponse, len(sessionIDs))
	if len(sessionIDs) == 0 {
		return responsesBySession, nil
	}

	args := make([]interface{}, 0, len(sessionIDs))
	for _, sessionID := range sessionIDs {
		if sessionID == "" {
			continue
		}
		responsesBySession[sessionID] = []models.SessionResponse{}
		args = append(args, sessionID)
	}
	if len(args) == 0 {
		return responsesBySession, nil
	}

	placeholders := strings.TrimSuffix(strings.Repeat("?,", len(args)), ",")
	query := fmt.Sprintf(`
		SELECT id, session_id, user_id, participation, created_at, updated_at
		FROM session_responses
		WHERE session_id IN (%s)
		ORDER BY created_at ASC
	`, placeholders)

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var response models.SessionResponse
		if err := rows.Scan(
			&response.ID,
			&response.SessionID,
			&response.UserID,
			&response.Participation,
			&response.CreatedAt,
			&response.UpdatedAt,
		); err != nil {
			return nil, err
		}
		responsesBySession[response.SessionID] = append(responsesBySession[response.SessionID], response)
	}

	return responsesBySession, rows.Err()
}

func (s *SQLiteStore) DeleteSession(sessionID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if sessionID == "" {
		return fmt.Errorf("session id cannot be empty")
	}

	// Check if session exists and is in Suggested status
	var status string
	query := `SELECT status FROM campaign_sessions WHERE id = ?`
	err := s.db.QueryRow(query, sessionID).Scan(&status)
	if err != nil {
		if err == sql.ErrNoRows {
			return fmt.Errorf("session not found")
		}
		return err
	}

	if status != string(models.SessionSuggested) {
		return fmt.Errorf("only suggested sessions can be deleted")
	}

	// Foreign keys are off, so the replies go by hand.
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM session_responses WHERE session_id = ?`, sessionID); err != nil {
		return err
	}
	result, err := tx.Exec(`DELETE FROM campaign_sessions WHERE id = ?`, sessionID)
	if err != nil {
		return err
	}
	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if rowsAffected == 0 {
		return fmt.Errorf("session not found")
	}
	return tx.Commit()
}

// DayTakenError means a poll date falls on a day that already holds a planned session.
type DayTakenError struct{ Date string }

func (e *DayTakenError) Error() string { return "day already has a session: " + e.Date }

// ErrSessionNotSuggested means a session to confirm is no longer a suggestion.
var ErrSessionNotSuggested = errors.New("session is not suggested")

// CreatePollSessions inserts the dates of a poll in one transaction, refusing the whole poll
// with a *DayTakenError if any date falls on a day that already has a session.
func (s *SQLiteStore) CreatePollSessions(sessions []models.CampaignSession) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	now := time.Now().UTC().Format(time.RFC3339)
	for _, session := range sessions {
		var n int
		if err := tx.QueryRow(`SELECT COUNT(*) FROM campaign_sessions WHERE campaign_id = ? AND date = ? AND manual = 0 AND status != ?`,
			session.CampaignID, session.Date, models.SessionCancelled).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			return &DayTakenError{Date: session.Date}
		}
		session.CreatedAt, session.UpdatedAt = now, now
		if _, err := tx.Exec(upsertSessionSQL, sessionArgs(session)...); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// GetPollSessions returns every Suggested date of a poll, past ones included.
func (s *SQLiteStore) GetPollSessions(campaignID, pollID string) ([]models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`
		SELECT id, campaign_id, date, time, duration, status, timezone, manual, guests, dm_absent, created_at, updated_at, poll_id
		FROM campaign_sessions
		WHERE campaign_id = ? AND poll_id = ? AND status = ? AND manual = 0
		ORDER BY date ASC, time ASC, id ASC
	`, campaignID, pollID, models.SessionSuggested)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []models.CampaignSession
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}
	return sessions, rows.Err()
}

// deletePollDates removes the Suggested dates of a poll (except exceptID, if set) with their replies.
func deletePollDates(tx *sql.Tx, campaignID, pollID, exceptID string) (int, error) {
	const where = `campaign_id = ? AND poll_id = ? AND id != ? AND status = 'Suggested' AND manual = 0`
	if _, err := tx.Exec(`DELETE FROM session_responses WHERE session_id IN (SELECT id FROM campaign_sessions WHERE `+where+`)`,
		campaignID, pollID, exceptID); err != nil {
		return 0, err
	}
	res, err := tx.Exec(`DELETE FROM campaign_sessions WHERE `+where, campaignID, pollID, exceptID)
	if err != nil {
		return 0, err
	}
	n, err := res.RowsAffected()
	return int(n), err
}

// DeletePoll removes every Suggested date of a poll with its replies and returns how many dates went.
func (s *SQLiteStore) DeletePoll(campaignID, pollID string) (int, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	n, err := deletePollDates(tx, campaignID, pollID, "")
	if err != nil {
		return 0, err
	}
	return n, tx.Commit()
}

// ConfirmSession confirms a Suggested date and, in the same transaction, deletes the other
// Suggested dates of its poll (past ones too) with their replies.
func (s *SQLiteStore) ConfirmSession(sessionID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.Exec(`UPDATE campaign_sessions SET status = ?, updated_at = ? WHERE id = ? AND status = ?`,
		models.SessionConfirmed, time.Now().UTC().Format(time.RFC3339), sessionID, models.SessionSuggested)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return ErrSessionNotSuggested
	}
	var campaignID, pollID string
	if err := tx.QueryRow(`SELECT campaign_id, poll_id FROM campaign_sessions WHERE id = ?`, sessionID).Scan(&campaignID, &pollID); err != nil {
		return err
	}
	if pollID != "" {
		if _, err := deletePollDates(tx, campaignID, pollID, sessionID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

var (
	ErrSignupNotFound       = errors.New("sign-up not found")
	ErrCampaignFull         = errors.New("game is full")
	ErrCampaignNotFound     = errors.New("game not found")
	ErrSystemNotFound       = errors.New("system not found")
	ErrUserNotFound         = errors.New("user not found")
	ErrNotificationNotFound = errors.New("notification not found")
	ErrJournalSessionGone   = errors.New("session not found")
	ErrCharacterNotFound    = errors.New("character not found")
	ErrCharacterAssigned    = errors.New("character has an active assignment")
	ErrCharacterPagesFull   = errors.New("character has too many codex pages")
	ErrCharacterMismatch    = errors.New("character is not the user's or is in another system")
	ErrNotPlayer            = errors.New("user is not a player of this game")
	ErrDiscordAccountTaken  = errors.New("discord account is linked to another user")

	ErrAccessRequestNotFound   = errors.New("access request not found")
	ErrAccessRequestPending    = errors.New("access request is pending")
	ErrAccessRequestNotPending = errors.New("access request is not pending")
	ErrUsernameTaken           = errors.New("username is taken")
	ErrPasswordAlreadySet      = errors.New("password already set")
)

func (s *SQLiteStore) CreateCampaignSignup(signup models.CampaignSignup) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if signup.CreatedAt == "" {
		signup.CreatedAt = now
	}
	signup.UpdatedAt = now

	_, err := s.db.Exec(
		`INSERT INTO campaign_signups (id, campaign_id, user_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
		signup.ID, signup.CampaignID, signup.UserID, signup.Status, signup.CreatedAt, signup.UpdatedAt,
	)
	return err
}

func (s *SQLiteStore) GetCampaignSignup(campaignID, userID string) (*models.CampaignSignup, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	var signup models.CampaignSignup
	err := s.db.QueryRow(
		`SELECT id, campaign_id, user_id, status, created_at, updated_at FROM campaign_signups WHERE campaign_id = ? AND user_id = ?`,
		campaignID, userID,
	).Scan(&signup.ID, &signup.CampaignID, &signup.UserID, &signup.Status, &signup.CreatedAt, &signup.UpdatedAt)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	return &signup, nil
}

func (s *SQLiteStore) GetCampaignSignups(campaignID string) ([]models.CampaignSignup, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(
		`SELECT id, campaign_id, user_id, status, created_at, updated_at FROM campaign_signups WHERE campaign_id = ? ORDER BY created_at ASC`,
		campaignID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	signups := []models.CampaignSignup{}
	for rows.Next() {
		var signup models.CampaignSignup
		if err := rows.Scan(&signup.ID, &signup.CampaignID, &signup.UserID, &signup.Status, &signup.CreatedAt, &signup.UpdatedAt); err != nil {
			return nil, err
		}
		signups = append(signups, signup)
	}
	return signups, rows.Err()
}

func (s *SQLiteStore) FollowCampaign(campaignID, userID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	_, err := s.db.Exec(
		`INSERT OR IGNORE INTO campaign_follows (campaign_id, user_id, created_at) VALUES (?, ?, ?)`,
		campaignID, userID, time.Now().UTC().Format(time.RFC3339),
	)
	return err
}

func (s *SQLiteStore) UnfollowCampaign(campaignID, userID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	_, err := s.db.Exec(`DELETE FROM campaign_follows WHERE campaign_id = ? AND user_id = ?`, campaignID, userID)
	return err
}

func (s *SQLiteStore) GetCampaignFollowerIDs(campaignID string) ([]string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`SELECT user_id FROM campaign_follows WHERE campaign_id = ?`, campaignID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func (s *SQLiteStore) GetFollowedCampaignIDs(userID string) (map[string]bool, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`SELECT campaign_id FROM campaign_follows WHERE user_id = ?`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	followed := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		followed[id] = true
	}
	return followed, rows.Err()
}

func (s *SQLiteStore) GetCampaignSignupsByUser(userID string) (map[string]models.CampaignSignup, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(
		`SELECT id, campaign_id, user_id, status, created_at, updated_at FROM campaign_signups WHERE user_id = ?`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	signups := map[string]models.CampaignSignup{}
	for rows.Next() {
		var signup models.CampaignSignup
		if err := rows.Scan(&signup.ID, &signup.CampaignID, &signup.UserID, &signup.Status, &signup.CreatedAt, &signup.UpdatedAt); err != nil {
			return nil, err
		}
		signups[signup.CampaignID] = signup
	}
	return signups, rows.Err()
}

// CountPendingSignupsForDM returns pending sign-up counts per campaign run by the given DM.
func (s *SQLiteStore) CountPendingSignupsForDM(dmID string) (map[string]int, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(
		`SELECT campaign_id, COUNT(*) FROM campaign_signups
		WHERE status = ? AND campaign_id IN (SELECT id FROM campaigns WHERE dm = ?)
		GROUP BY campaign_id`,
		models.SignupPending, dmID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	counts := map[string]int{}
	for rows.Next() {
		var campaignID string
		var n int
		if err := rows.Scan(&campaignID, &n); err != nil {
			return nil, err
		}
		counts[campaignID] = n
	}
	return counts, rows.Err()
}

// GetUnansweredSessions returns the Suggested dates dated fromDate or later that the user has not
// replied to. Callers filter by start time and group by poll.
func (s *SQLiteStore) GetUnansweredSessions(userID, fromDate string) ([]models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`
		SELECT s.id, s.campaign_id, s.date, s.time, s.duration, s.status, s.timezone, s.manual, s.guests, s.dm_absent, s.created_at, s.updated_at, s.poll_id
		FROM campaign_sessions s
		WHERE s.status = ? AND s.manual = 0 AND s.date >= ?
		AND NOT EXISTS (SELECT 1 FROM session_responses r WHERE r.session_id = s.id AND r.user_id = ?)
		ORDER BY s.date ASC, s.time ASC, s.id ASC`,
		models.SessionSuggested, fromDate, userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []models.CampaignSession
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}
	return sessions, rows.Err()
}

// SetCampaignSignUpsOpen manually opens or closes a campaign's sign-ups.
func (s *SQLiteStore) SetCampaignSignUpsOpen(campaignID string, open bool) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	res, err := s.db.Exec(`UPDATE campaigns SET sign_ups_open = ? WHERE id = ?`, open, campaignID)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrCampaignNotFound
	}
	return nil
}

// UpdateCampaignDetails updates a campaign's editable fields: text, type, system and desired player count.
func (s *SQLiteStore) UpdateCampaignDetails(id, title, summary, description string, campaignType models.CampaignType, system, desiredPlayerCount string, systemIDChanges bool) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	// A resolved-system change is refused (ErrCharacterAssigned) while any player has an active
	// character; the check and the write are one statement.
	res, err := s.db.Exec(`UPDATE campaigns SET title = ?, summary = ?, description = ?, type = ?, system = ?, desired_player_count = ? WHERE id = ?
		AND (? = 0 OR NOT EXISTS (SELECT 1 FROM character_assignments WHERE campaign_id = ? AND ended_at = ''))`,
		title, summary, description, campaignType, system, desiredPlayerCount, id, systemIDChanges, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		var exists int
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM campaigns WHERE id = ?`, id).Scan(&exists); err != nil {
			return err
		}
		if exists == 0 {
			return ErrCampaignNotFound
		}
		return ErrCharacterAssigned
	}
	return nil
}

// SetCampaignStatus changes a campaign's status.
func (s *SQLiteStore) SetCampaignStatus(id string, status models.CampaignStatus) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	res, err := s.db.Exec(`UPDATE campaigns SET status = ? WHERE id = ?`, status, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrCampaignNotFound
	}
	return nil
}

// DeleteCampaign removes a campaign with its sessions, session responses, sign-ups, character assignments, notifications and queued Discord posts.
// The foreign_keys pragma is not enabled, so ON DELETE CASCADE does not fire and the
// cascade is done by hand.
func (s *SQLiteStore) DeleteCampaign(id string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(`DELETE FROM session_responses WHERE session_id IN (SELECT id FROM campaign_sessions WHERE campaign_id = ?)`, id); err != nil {
		return err
	}
	// Journal pages stay in their codex as ordinary pages; legacy entries (no codex) are deleted.
	if _, err := tx.Exec(`UPDATE pages SET session_id = '' WHERE session_id IN (SELECT id FROM campaign_sessions WHERE campaign_id = ?)`, id); err != nil {
		return err
	}
	if err := deleteJournalForSessions(tx, `SELECT id FROM campaign_sessions WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM campaign_sessions WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM campaign_signups WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM campaign_follows WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM character_assignments WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM campaign_content WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM notifications WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM poll_schedules WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM discord_outbox WHERE campaign_id = ? AND status = 'queued'`, id); err != nil {
		return err
	}
	// The handler queues the Discord deletions of these events after this commit.
	if _, err := tx.Exec(`DELETE FROM discord_events WHERE campaign_id = ?`, id); err != nil {
		return err
	}
	res, err := tx.Exec(`DELETE FROM campaigns WHERE id = ?`, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrCampaignNotFound
	}
	return tx.Commit()
}

// SetCampaignSignupStatus changes a sign-up's status and keeps campaigns.players
// (and sign_ups_open when the campaign fills up) consistent in one transaction.
func (s *SQLiteStore) SetCampaignSignupStatus(campaignID, userID string, status models.SignupStatus) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var playersJSON string
	var desired sql.NullString
	var signUpsOpenInt int
	err = tx.QueryRow(`SELECT players, desired_player_count, sign_ups_open FROM campaigns WHERE id = ?`, campaignID).
		Scan(&playersJSON, &desired, &signUpsOpenInt)
	if err != nil {
		if err == sql.ErrNoRows {
			return ErrCampaignNotFound
		}
		return err
	}

	var players []string
	if err := json.Unmarshal([]byte(playersJSON), &players); err != nil {
		players = []string{}
	}

	var existingID string
	hasRow := true
	err = tx.QueryRow(`SELECT id FROM campaign_signups WHERE campaign_id = ? AND user_id = ?`, campaignID, userID).Scan(&existingID)
	if err != nil {
		if err != sql.ErrNoRows {
			return err
		}
		hasRow = false
	}

	max, _ := strconv.Atoi(strings.TrimSpace(desired.String))
	isPlayer := false
	for _, p := range players {
		if p == userID {
			isPlayer = true
			break
		}
	}

	signUpsOpen := signUpsOpenInt != 0
	switch status {
	case models.SignupAccepted:
		if !hasRow && !isPlayer {
			return ErrSignupNotFound
		}
		if !isPlayer {
			if max > 0 && len(players) >= max {
				return ErrCampaignFull
			}
			players = append(players, userID)
		}
		if max > 0 && len(players) >= max {
			signUpsOpen = false
		}
	case models.SignupDeclined, models.SignupKicked:
		if !hasRow && !isPlayer {
			return ErrSignupNotFound
		}
		remaining := make([]string, 0, len(players))
		for _, p := range players {
			if p != userID {
				remaining = append(remaining, p)
			}
		}
		players = remaining
		if err := endUserAssignments(tx, campaignID, userID, time.Now().UTC().Format(time.RFC3339)); err != nil {
			return err
		}
	default:
		return fmt.Errorf("invalid sign-up status: %s", status)
	}

	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := tx.Exec(
		`INSERT INTO campaign_signups (id, campaign_id, user_id, status, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(campaign_id, user_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
		GenerateUUID(), campaignID, userID, status, now, now,
	); err != nil {
		return err
	}

	newPlayersJSON, err := json.Marshal(players)
	if err != nil {
		return err
	}
	open := 0
	if signUpsOpen {
		open = 1
	}
	if _, err := tx.Exec(`UPDATE campaigns SET players = ?, sign_ups_open = ? WHERE id = ?`, string(newPlayersJSON), open, campaignID); err != nil {
		return err
	}

	return tx.Commit()
}

// WithdrawCampaignSignup deletes the user's pending sign-up, or removes a player
// from the campaign (and deletes their sign-up row). Declined/Kicked rows are kept.
func (s *SQLiteStore) WithdrawCampaignSignup(campaignID, userID string) (bool, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return false, err
	}
	defer tx.Rollback()

	var playersJSON string
	err = tx.QueryRow(`SELECT players FROM campaigns WHERE id = ?`, campaignID).Scan(&playersJSON)
	if err != nil {
		if err == sql.ErrNoRows {
			return false, ErrCampaignNotFound
		}
		return false, err
	}

	var players []string
	if err := json.Unmarshal([]byte(playersJSON), &players); err != nil {
		players = []string{}
	}
	isPlayer := false
	remaining := make([]string, 0, len(players))
	for _, p := range players {
		if p == userID {
			isPlayer = true
		} else {
			remaining = append(remaining, p)
		}
	}

	if !isPlayer {
		var status string
		err = tx.QueryRow(`SELECT status FROM campaign_signups WHERE campaign_id = ? AND user_id = ?`, campaignID, userID).Scan(&status)
		if err != nil {
			if err == sql.ErrNoRows {
				return false, ErrSignupNotFound
			}
			return false, err
		}
		if models.SignupStatus(status) != models.SignupPending {
			return false, ErrSignupNotFound
		}
	} else {
		newPlayersJSON, err := json.Marshal(remaining)
		if err != nil {
			return false, err
		}
		if _, err := tx.Exec(`UPDATE campaigns SET players = ? WHERE id = ?`, string(newPlayersJSON), campaignID); err != nil {
			return false, err
		}
		if err := endUserAssignments(tx, campaignID, userID, time.Now().UTC().Format(time.RFC3339)); err != nil {
			return false, err
		}
	}

	if _, err := tx.Exec(`DELETE FROM campaign_signups WHERE campaign_id = ? AND user_id = ?`, campaignID, userID); err != nil {
		return false, err
	}
	if err := tx.Commit(); err != nil {
		return false, err
	}
	return isPlayer, nil
}

// GetAllSystems returns all known systems (without logo data), sorted by name.
func (s *SQLiteStore) GetAllSystems() ([]models.System, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`SELECT id, name, logo_type, logo_version FROM systems ORDER BY name COLLATE NOCASE`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	systems := []models.System{}
	for rows.Next() {
		var sys models.System
		if err := rows.Scan(&sys.ID, &sys.Name, &sys.LogoType, &sys.LogoVersion); err != nil {
			return nil, err
		}
		systems = append(systems, sys)
	}
	return systems, rows.Err()
}

func (s *SQLiteStore) CreateSystem(sys models.System) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	_, err := s.db.Exec(`INSERT INTO systems (id, name) VALUES (?, ?)`, sys.ID, sys.Name)
	return err
}

// RenameSystem renames a system and updates campaigns that use the old name.
func (s *SQLiteStore) RenameSystem(id, name string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var oldName string
	if err := tx.QueryRow(`SELECT name FROM systems WHERE id = ?`, id).Scan(&oldName); err != nil {
		if err == sql.ErrNoRows {
			return ErrSystemNotFound
		}
		return err
	}
	if _, err := tx.Exec(`UPDATE systems SET name = ? WHERE id = ?`, name, id); err != nil {
		return err
	}
	if _, err := tx.Exec(`UPDATE campaigns SET system = ? WHERE system = ? COLLATE NOCASE`, name, oldName); err != nil {
		return err
	}
	return tx.Commit()
}

// DeleteSystem removes the system row; campaigns keep their system text. The API refuses while
// a game or character still uses the system.
func (s *SQLiteStore) DeleteSystem(id string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	res, err := s.db.Exec(`DELETE FROM systems WHERE id = ?`, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrSystemNotFound
	}
	return nil
}

// SetSystemLogo stores a logo and bumps its version; empty data removes the logo.
func (s *SQLiteStore) SetSystemLogo(id string, data []byte, contentType string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	var logo interface{}
	if len(data) > 0 {
		logo = data
	} else {
		contentType = ""
	}
	res, err := s.db.Exec(`UPDATE systems SET logo = ?, logo_type = ?, logo_version = logo_version + 1 WHERE id = ?`, logo, contentType, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrSystemNotFound
	}
	return nil
}

// GetSystemLogo returns the logo bytes and content type; empty data means no logo.
func (s *SQLiteStore) GetSystemLogo(id string) ([]byte, string, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	var data []byte
	var contentType string
	err := s.db.QueryRow(`SELECT logo, logo_type FROM systems WHERE id = ?`, id).Scan(&data, &contentType)
	if err == sql.ErrNoRows {
		return nil, "", ErrSystemNotFound
	}
	return data, contentType, err
}

// notificationRetention is how long read notifications are kept.
const notificationRetention = 90 * 24 * time.Hour

// CreateNotifications inserts the notifications in one transaction and prunes old read ones.
func (s *SQLiteStore) CreateNotifications(notifications []models.Notification) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	stmt, err := tx.Prepare(`INSERT INTO notifications (id, user_id, type, campaign_id, session_id, actor_id, data, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, n := range notifications {
		data, err := json.Marshal(n.Data)
		if err != nil {
			return err
		}
		if _, err := stmt.Exec(n.ID, n.UserID, n.Type, n.CampaignID, n.SessionID, n.ActorID, string(data), n.CreatedAt, n.ReadAt); err != nil {
			return err
		}
	}

	cutoff := time.Now().UTC().Add(-notificationRetention).Format(time.RFC3339)
	if _, err := tx.Exec(`DELETE FROM notifications WHERE read_at != '' AND read_at < ?`, cutoff); err != nil {
		return err
	}
	return tx.Commit()
}

// GetNotifications returns a page of a user's notifications, newest first,
// optionally only the unread ones.
func (s *SQLiteStore) GetNotifications(userID string, unreadOnly bool, limit, offset int) ([]models.Notification, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	filter := ""
	if unreadOnly {
		filter = " AND read_at = ''"
	}
	rows, err := s.db.Query(`SELECT id, user_id, type, campaign_id, session_id, actor_id, data, created_at, read_at FROM notifications WHERE user_id = ?` + filter + ` ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`, userID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	notifications := []models.Notification{}
	for rows.Next() {
		var n models.Notification
		var data string
		if err := rows.Scan(&n.ID, &n.UserID, &n.Type, &n.CampaignID, &n.SessionID, &n.ActorID, &data, &n.CreatedAt, &n.ReadAt); err != nil {
			return nil, err
		}
		if err := json.Unmarshal([]byte(data), &n.Data); err != nil || n.Data == nil {
			n.Data = map[string]string{}
		}
		notifications = append(notifications, n)
	}
	return notifications, rows.Err()
}

// CountUnreadNotifications returns how many notifications a user has not read.
func (s *SQLiteStore) CountUnreadNotifications(userID string) (int, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	var count int
	err := s.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at = ''`, userID).Scan(&count)
	return count, err
}

// MarkNotificationRead marks one of the user's notifications read (idempotent).
func (s *SQLiteStore) MarkNotificationRead(userID, id string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	res, err := s.db.Exec(`UPDATE notifications SET read_at = CASE WHEN read_at = '' THEN ? ELSE read_at END WHERE id = ? AND user_id = ?`, now, id, userID)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotificationNotFound
	}
	return nil
}

// MarkAllNotificationsRead marks all of the user's unread notifications read.
func (s *SQLiteStore) MarkAllNotificationsRead(userID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	_, err := s.db.Exec(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at = ''`, now, userID)
	return err
}

// IssuePasswordInvite clears the user's password (so the old one stops working
// at once) and upserts their single live invite.
func (s *SQLiteStore) IssuePasswordInvite(userID, tokenHash string, expiresAt time.Time) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if userID == "" || tokenHash == "" {
		return fmt.Errorf("user id and token hash cannot be empty")
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	now := time.Now().UTC().Format(time.RFC3339)
	res, err := tx.Exec(
		`UPDATE users SET password_hash='', must_change_password=1, session_version=session_version+1, updated_at=? WHERE id=?`,
		now, userID,
	)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return ErrUserNotFound
	}
	if _, err := tx.Exec(`
		INSERT INTO password_invites (user_id, token_hash, created_at, expires_at)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at, expires_at = excluded.expires_at
	`, userID, tokenHash, now, expiresAt.UTC().Format(time.RFC3339)); err != nil {
		return err
	}
	return tx.Commit()
}

// GetPasswordInvite resolves an invite by token hash; userID is empty when unknown.
func (s *SQLiteStore) GetPasswordInvite(tokenHash string) (string, time.Time, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if tokenHash == "" {
		return "", time.Time{}, nil
	}
	var userID, expires string
	err := s.db.QueryRow(`SELECT user_id, expires_at FROM password_invites WHERE token_hash = ?`, tokenHash).Scan(&userID, &expires)
	if err == sql.ErrNoRows {
		return "", time.Time{}, nil
	}
	if err != nil {
		return "", time.Time{}, err
	}
	expiresAt, err := time.Parse(time.RFC3339, expires)
	if err != nil {
		return "", time.Time{}, err
	}
	return userID, expiresAt, nil
}

// DeletePasswordInvite removes the user's pending invite, if any.
func (s *SQLiteStore) DeletePasswordInvite(userID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	_, err := s.db.Exec(`DELETE FROM password_invites WHERE user_id = ?`, userID)
	return err
}

// RedeemPasswordInvite sets the password and deletes the invite in one transaction.
func (s *SQLiteStore) RedeemPasswordInvite(tokenHash, passwordHash string) (string, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if tokenHash == "" {
		return "", nil
	}
	tx, err := s.db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()

	var userID, expires string
	var deleted, blocked int
	err = tx.QueryRow(`
		SELECT i.user_id, i.expires_at, u.deleted, u.blocked
		FROM password_invites i JOIN users u ON u.id = i.user_id
		WHERE i.token_hash = ?`, tokenHash).Scan(&userID, &expires, &deleted, &blocked)
	if err == sql.ErrNoRows {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	expiresAt, err := time.Parse(time.RFC3339, expires)
	if err != nil {
		return "", err
	}
	if !expiresAt.After(time.Now()) || deleted != 0 || blocked != 0 {
		return "", nil
	}
	if _, err := tx.Exec(
		`UPDATE users SET password_hash=?, must_change_password=0, session_version=session_version+1, updated_at=? WHERE id=?`,
		passwordHash, time.Now().UTC().Format(time.RFC3339), userID,
	); err != nil {
		return "", err
	}
	if _, err := tx.Exec(`DELETE FROM password_invites WHERE user_id = ?`, userID); err != nil {
		return "", err
	}
	if err := tx.Commit(); err != nil {
		return "", err
	}
	return userID, nil
}

// deleteJournalForSessions removes the journal entries (with revisions and contributors) of the
// sessions the query selects. Foreign keys are off, so nothing cascades.
func deleteJournalForSessions(tx *sql.Tx, sessionIDsQuery string, args ...interface{}) error {
	entries := `SELECT id FROM journal_entries WHERE session_id IN (` + sessionIDsQuery + `)`
	for _, table := range []string{"journal_contributors", "journal_revisions"} {
		if _, err := tx.Exec(`DELETE FROM `+table+` WHERE entry_id IN (`+entries+`)`, args...); err != nil {
			return err
		}
	}
	_, err := tx.Exec(`DELETE FROM journal_entries WHERE session_id IN (`+sessionIDsQuery+`)`, args...)
	return err
}

const journalRevisionColumns = `number, author_id, name, body, note, restored_from, merged_with, created_at`

type rowScanner interface {
	Scan(dest ...interface{}) error
}

func scanJournalRevision(row rowScanner) (models.JournalRevision, error) {
	var r models.JournalRevision
	err := row.Scan(&r.Number, &r.AuthorID, &r.Name, &r.Body, &r.Note, &r.RestoredFrom, &r.MergedWith, &r.CreatedAt)
	return r, err
}

// SaveJournalRevision adds a revision to a session's entry in one transaction, creating the
// entry when entryID and baseRevision are both empty. A save made against anything but the
// latest revision is refused so the caller can merge. Revisions older than the newest
// keepRevisions are pruned; credit is kept in journal_contributors.
func (s *SQLiteStore) SaveJournalRevision(campaignID, sessionID, entryID string, baseRevision int, rev models.JournalRevision, keepRevisions int) (models.JournalSaveResult, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return models.JournalSaveResult{}, err
	}
	defer tx.Rollback()

	var one int
	err = tx.QueryRow(`SELECT 1 FROM campaign_sessions WHERE id = ? AND campaign_id = ?`, sessionID, campaignID).Scan(&one)
	if err == sql.ErrNoRows {
		return models.JournalSaveResult{}, ErrJournalSessionGone
	}
	if err != nil {
		return models.JournalSaveResult{}, err
	}

	var current string
	var latest *models.JournalRevision
	err = tx.QueryRow(`SELECT id FROM journal_entries WHERE session_id = ?`, sessionID).Scan(&current)
	if err != nil && err != sql.ErrNoRows {
		return models.JournalSaveResult{}, err
	}
	if err == nil {
		l, err := scanJournalRevision(tx.QueryRow(
			`SELECT `+journalRevisionColumns+` FROM journal_revisions WHERE entry_id = ? ORDER BY number DESC LIMIT 1`, current))
		if err != nil {
			return models.JournalSaveResult{}, err
		}
		latest = &l
	}

	now := time.Now().UTC().Format(time.RFC3339)
	switch {
	case latest == nil && (entryID != "" || baseRevision != 0):
		return models.JournalSaveResult{Outcome: models.JournalDeleted}, nil
	case latest == nil:
		current = GenerateUUID()
		if _, err := tx.Exec(`INSERT INTO journal_entries (id, campaign_id, session_id, author_id, created_at) VALUES (?, ?, ?, ?, ?)`,
			current, campaignID, sessionID, rev.AuthorID, now); err != nil {
			return models.JournalSaveResult{}, err
		}
	case entryID != "" && entryID != current:
		return models.JournalSaveResult{Outcome: models.JournalReplaced, EntryID: current, Latest: latest}, nil
	case baseRevision != latest.Number: // also a first draft written against an entry that now exists
		return models.JournalSaveResult{Outcome: models.JournalStale, EntryID: current, Latest: latest}, nil
	case latest.Name == rev.Name && latest.Body == rev.Body:
		return models.JournalSaveResult{Outcome: models.JournalUnchanged, EntryID: current, Revision: *latest}, nil
	}

	outcome := models.JournalCreated
	rev.Number = 1
	if latest != nil {
		outcome, rev.Number = models.JournalSaved, latest.Number+1
	}
	rev.CreatedAt = now
	if _, err := tx.Exec(`INSERT INTO journal_revisions (entry_id, number, author_id, name, body, note, restored_from, merged_with, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		current, rev.Number, rev.AuthorID, rev.Name, rev.Body, rev.Note, rev.RestoredFrom, rev.MergedWith, rev.CreatedAt); err != nil {
		return models.JournalSaveResult{}, err
	}
	if _, err := tx.Exec(`INSERT INTO journal_contributors (entry_id, user_id, revisions, first_revision) VALUES (?, ?, 1, ?)
		ON CONFLICT(entry_id, user_id) DO UPDATE SET revisions = revisions + 1`, current, rev.AuthorID, rev.Number); err != nil {
		return models.JournalSaveResult{}, err
	}
	if _, err := tx.Exec(`DELETE FROM journal_revisions WHERE entry_id = ? AND number <= ?`, current, rev.Number-keepRevisions); err != nil {
		return models.JournalSaveResult{}, err
	}
	if err := tx.Commit(); err != nil {
		return models.JournalSaveResult{}, err
	}
	return models.JournalSaveResult{Outcome: outcome, EntryID: current, Revision: rev}, nil
}

// GetPollReminderCandidates returns every Suggested date of the polls that have a date between
// fromDate and toDate (inclusive, YYYY-MM-DD), so a poll's whole history is visible to the caller.
func (s *SQLiteStore) GetPollReminderCandidates(fromDate, toDate string) ([]models.CampaignSession, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`
		SELECT id, campaign_id, date, time, duration, status, timezone, manual, guests, dm_absent, created_at, updated_at, poll_id
		FROM campaign_sessions
		WHERE status = 'Suggested' AND manual = 0 AND poll_id != '' AND poll_id IN (
			SELECT poll_id FROM campaign_sessions
			WHERE status = 'Suggested' AND manual = 0 AND poll_id != '' AND date BETWEEN ? AND ?)
		ORDER BY date ASC, time ASC, id ASC
	`, fromDate, toDate)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []models.CampaignSession
	for rows.Next() {
		session, err := scanSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, session)
	}
	return sessions, rows.Err()
}

// GetPollReminderUserIDs returns, per poll id, the users who already got a poll_reminder for it.
func (s *SQLiteStore) GetPollReminderUserIDs(pollIDs []string) (map[string]map[string]bool, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	result := map[string]map[string]bool{}
	if len(pollIDs) == 0 {
		return result, nil
	}
	args := make([]interface{}, 0, len(pollIDs)+1)
	args = append(args, models.NotificationPollReminder)
	for _, id := range pollIDs {
		args = append(args, id)
	}
	placeholders := strings.TrimSuffix(strings.Repeat("?,", len(pollIDs)), ",")
	rows, err := s.db.Query(`
		SELECT json_extract(data, '$.poll_id'), user_id FROM notifications
		WHERE type = ? AND json_extract(data, '$.poll_id') IN (`+placeholders+`)
	`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var pollID, userID string
		if err := rows.Scan(&pollID, &userID); err != nil {
			return nil, err
		}
		if result[pollID] == nil {
			result[pollID] = map[string]bool{}
		}
		result[pollID][userID] = true
	}
	return result, rows.Err()
}

const pollScheduleColumns = `campaign_id, every_weeks, lead_days, timezone, slots, next_cycle, paused, created_at, updated_at`

func scanPollSchedule(row interface{ Scan(...interface{}) error }) (*models.PollSchedule, error) {
	var sc models.PollSchedule
	var slots string
	var paused int
	if err := row.Scan(&sc.CampaignID, &sc.EveryWeeks, &sc.LeadDays, &sc.Timezone, &slots, &sc.NextCycle, &paused, &sc.CreatedAt, &sc.UpdatedAt); err != nil {
		return nil, err
	}
	sc.Paused = paused == 1
	if err := json.Unmarshal([]byte(slots), &sc.Slots); err != nil {
		return nil, err
	}
	return &sc, nil
}

// GetPollSchedule returns a game's repeating-poll schedule, or nil if it has none.
func (s *SQLiteStore) GetPollSchedule(campaignID string) (*models.PollSchedule, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	sc, err := scanPollSchedule(s.db.QueryRow(`SELECT `+pollScheduleColumns+` FROM poll_schedules WHERE campaign_id = ?`, campaignID))
	if err == sql.ErrNoRows {
		return nil, nil
	}
	return sc, err
}

func (s *SQLiteStore) GetPollSchedules() ([]models.PollSchedule, error) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	rows, err := s.db.Query(`SELECT ` + pollScheduleColumns + ` FROM poll_schedules ORDER BY campaign_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []models.PollSchedule
	for rows.Next() {
		sc, err := scanPollSchedule(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *sc)
	}
	return out, rows.Err()
}

// SavePollSchedule inserts or replaces a game's schedule, keeping its original created_at.
func (s *SQLiteStore) SavePollSchedule(sc models.PollSchedule) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	slots, err := json.Marshal(sc.Slots)
	if err != nil {
		return err
	}
	paused := 0
	if sc.Paused {
		paused = 1
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, err = s.db.Exec(`
		INSERT INTO poll_schedules (`+pollScheduleColumns+`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(campaign_id) DO UPDATE SET every_weeks = excluded.every_weeks, lead_days = excluded.lead_days,
			timezone = excluded.timezone, slots = excluded.slots, next_cycle = excluded.next_cycle,
			paused = excluded.paused, updated_at = excluded.updated_at
	`, sc.CampaignID, sc.EveryWeeks, sc.LeadDays, sc.Timezone, string(slots), sc.NextCycle, paused, now, now)
	return err
}

func (s *SQLiteStore) DeletePollSchedule(campaignID string) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	_, err := s.db.Exec(`DELETE FROM poll_schedules WHERE campaign_id = ?`, campaignID)
	return err
}
