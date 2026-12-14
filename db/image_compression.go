package db

import (
	"database/sql"
	"errors"
	"os"
	"path/filepath"
)

// ---- The one-off compression of stored images (docs/design/image-compression.md). ----

// ImageFileUse is a stored image file and whether a map row uses it (maps have a larger cap).
type ImageFileUse struct {
	File  string
	IsMap bool
}

// ImageFilesInUse lists every distinct image file the database points at: page pictures (removed
// ones too), map images (old ones too) and Discord event covers.
func (s *SQLiteStore) ImageFilesInUse() ([]ImageFileUse, error) {
	rows, err := s.db.Query(`SELECT file, MAX(is_map) FROM (
		SELECT file, 0 AS is_map FROM page_images
		UNION ALL SELECT file, 1 FROM map_images
		UNION ALL SELECT discord_event_cover, 0 FROM campaigns
	) WHERE file != '' GROUP BY file ORDER BY file`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ImageFileUse
	for rows.Next() {
		var u ImageFileUse
		var isMap int
		if err := rows.Scan(&u.File, &isMap); err != nil {
			return nil, err
		}
		u.IsMap = isMap == 1
		out = append(out, u)
	}
	return out, rows.Err()
}

// ReplaceImageFile points every row that uses oldFile at newFile, with the new size, in one
// transaction, and reports how many rows it changed.
func (s *SQLiteStore) ReplaceImageFile(oldFile, newFile string, width, height int) (int64, error) {
	tx, err := s.db.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var total int64
	for _, q := range []string{
		`UPDATE page_images SET file = ?2, width = ?3, height = ?4 WHERE file = ?1`,
		`UPDATE map_images SET file = ?2, width = ?3, height = ?4 WHERE file = ?1`,
		`UPDATE campaigns SET discord_event_cover = ?2 WHERE discord_event_cover = ?1`,
	} {
		res, err := tx.Exec(q, oldFile, newFile, width, height)
		if err != nil {
			return 0, err
		}
		n, _ := res.RowsAffected()
		total += n
	}
	return total, tx.Commit()
}

// GetAppSetting reads one app_settings value, "" when it isn't set.
func (s *SQLiteStore) GetAppSetting(key string) (string, error) {
	var v string
	err := s.db.QueryRow(`SELECT value FROM app_settings WHERE key = ?`, key).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return v, err
}

func (s *SQLiteStore) SetAppSetting(key, value string) error {
	_, err := s.db.Exec(`INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, value)
	return err
}

func ImageFilesInUse() ([]ImageFileUse, error) { return GetStore().ImageFilesInUse() }

func ReplaceImageFile(oldFile, newFile string, width, height int) (int64, error) {
	return GetStore().ReplaceImageFile(oldFile, newFile, width, height)
}

func GetAppSetting(key string) (string, error) { return GetStore().GetAppSetting(key) }

func SetAppSetting(key, value string) error { return GetStore().SetAppSetting(key, value) }

// MirrorUploadsNow runs a mirror pass of the upload directory to BACKUP_DIR/uploads now and returns
// the mirror directory, or "" when BACKUP_DIR is unset.
func MirrorUploadsNow() string {
	dir := os.Getenv("BACKUP_DIR")
	if dir == "" {
		return ""
	}
	mirror := filepath.Join(dir, "uploads")
	mirrorUploads(mirror)
	return mirror
}
