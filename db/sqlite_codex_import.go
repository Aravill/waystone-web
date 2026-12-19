package db

import (
	"errors"
	"fmt"
	"waystone-web/models"
)

const importMaxAliases = 20

// ErrImportChanged: an overwrite target is gone, is no article or no longer has the title the import saw.
var ErrImportChanged = errors.New("a page to overwrite changed")

// ImportPages writes a batch of imported Markdown files into a codex in one transaction: new
// articles (create, or copy with the first free "Title (n)") and new revisions of existing
// articles (overwrite, which also adds tags and aliases). Anything refused writes nothing.
func (s *SQLiteStore) ImportPages(codexID, folderID, userID string, items []models.ImportPage) ([]models.ImportResult, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if err := codexExists(tx, codexID); err != nil {
		return nil, err
	}
	if err := folderInCodex(tx, folderID, codexID); err != nil {
		return nil, err
	}
	out := make([]models.ImportResult, 0, len(items))
	for _, it := range items {
		note := "Imported from " + it.File
		if it.Action == "overwrite" {
			codex, title, err := pageCodex(tx, it.PageID)
			var kind string
			if err == nil {
				err = tx.QueryRow(`SELECT kind FROM pages WHERE id = ?`, it.PageID).Scan(&kind)
			}
			if err != nil || codex != codexID || kind != models.PageLore || NormName(title) != NormName(it.Title) {
				return nil, ErrImportChanged
			}
			var latest string
			if err := tx.QueryRow(`SELECT body FROM page_revisions WHERE page_id = ? ORDER BY number DESC LIMIT 1`, it.PageID).Scan(&latest); err != nil {
				return nil, err
			}
			if latest != it.Body {
				rev, err := insertPageRevision(tx, it.PageID, models.PageRevision{AuthorID: userID, Title: title, Body: it.Body, Note: note}, PageKeepRevisions)
				if err != nil {
					return nil, err
				}
				if _, err := tx.Exec(`UPDATE pages SET updated_at = ? WHERE id = ?`, rev.CreatedAt, it.PageID); err != nil {
					return nil, err
				}
				idx, err := loadCodexIndex(tx, codexID)
				if err != nil {
					return nil, err
				}
				if err := rebuildPageLinks(tx, idx, it.PageID, codexID, it.Body); err != nil {
					return nil, err
				}
			}
			if err := addPageTags(tx, it.PageID, codexID, it.Tags, userID); err != nil {
				return nil, err
			}
			existing, err := aliasesOf(tx, it.PageID)
			if err != nil {
				return nil, err
			}
			free, err := freeAliases(tx, codexID, it.PageID, title, it.Aliases, existing)
			if err != nil {
				return nil, err
			}
			for _, a := range free {
				if len(existing) >= importMaxAliases {
					break
				}
				existing = append(existing, a)
				if _, err := tx.Exec(`INSERT OR IGNORE INTO page_aliases (page_id, alias) VALUES (?, ?)`, it.PageID, a); err != nil {
					return nil, err
				}
			}
			out = append(out, models.ImportResult{ID: it.PageID, Title: title, Action: "overwrite"})
			continue
		}
		title := it.Title
		switch it.Action {
		case "create":
			if c, err := nameConflicts(tx, codexID, "", []string{title}); err != nil {
				return nil, err
			} else if len(c) > 0 {
				return nil, &NameTakenError{c}
			}
		case "copy":
			for n := 2; ; n++ {
				title = fmt.Sprintf("%s (%d)", it.Title, n)
				c, err := nameConflicts(tx, codexID, "", []string{title})
				if err != nil {
					return nil, err
				}
				if len(c) == 0 {
					break
				}
			}
		default:
			return nil, fmt.Errorf("unknown import action %q", it.Action)
		}
		aliases, err := freeAliases(tx, codexID, "", title, it.Aliases, nil)
		if err != nil {
			return nil, err
		}
		if len(aliases) > importMaxAliases {
			aliases = aliases[:importMaxAliases]
		}
		p := models.Page{ID: GenerateUUID(), Kind: models.PageLore, CodexID: codexID, FolderID: folderID, Title: title, AuthorID: userID, Aliases: aliases}
		if err := createPageWithTx(tx, p, it.Body, models.NewPageExtras{Note: note, TagNames: it.Tags}); err != nil {
			return nil, err
		}
		out = append(out, models.ImportResult{ID: p.ID, Title: title, Action: it.Action})
	}
	if err := resolveCodexLinks(tx, codexID); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return out, nil
}

func aliasesOf(q querier, pageID string) ([]string, error) {
	rows, err := q.Query(`SELECT alias FROM page_aliases WHERE page_id = ?`, pageID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var a string
		if err := rows.Scan(&a); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// freeAliases keeps the candidate aliases that differ from the title and from each other and
// the page's current aliases, and that no other page in the codex uses.
func freeAliases(q querier, codexID, pageID, title string, candidates, current []string) ([]string, error) {
	seen := map[string]bool{NormName(title): true}
	for _, a := range current {
		seen[NormName(a)] = true
	}
	var out []string
	for _, a := range candidates {
		k := NormName(a)
		if k == "" || seen[k] {
			continue
		}
		seen[k] = true
		c, err := nameConflicts(q, codexID, pageID, []string{a})
		if err != nil {
			return nil, err
		}
		if len(c) == 0 {
			out = append(out, a)
		}
	}
	return out, nil
}
