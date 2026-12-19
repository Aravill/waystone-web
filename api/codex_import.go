package api

import (
	"errors"
	"log"
	"net/http"
	"unicode/utf8"
	"waystone-web/db"
	"waystone-web/models"
)

const maxImportPages = 50

type importRequest struct {
	FolderID string `json:"folder_id"`
	Pages    []struct {
		File    string   `json:"file"`
		Title   string   `json:"title"`
		Body    string   `json:"body"`
		Tags    []string `json:"tags"`
		Aliases []string `json:"aliases"`
		Action  string   `json:"action"`
		PageID  string   `json:"page_id"`
	} `json:"pages"`
}

// handleCodexImport serves POST /api/codices/c/{id}/import: the Markdown files the browser read
// and converted become pages (or new revisions of existing ones), all in one transaction.
func handleCodexImport(w http.ResponseWriter, r *http.Request, codexID string) {
	userID, rt, ok := codexRightsFor(w, r)
	if !ok || !rt.checkCodex(w, codexID, true) {
		return
	}
	var req importRequest
	if !codexDecode(w, r, 24<<20, &req) {
		return
	}
	if len(req.Pages) < 1 || len(req.Pages) > maxImportPages {
		writeJSONError(w, http.StatusBadRequest, "import 1 to 50 files at a time")
		return
	}
	items := make([]models.ImportPage, 0, len(req.Pages))
	for _, p := range req.Pages {
		title, valid := codexName(p.Title)
		if !valid {
			writeJSONError(w, http.StatusBadRequest, "title must be 1 to 120 characters and can't contain [ ] # or |")
			return
		}
		switch p.Action {
		case "create", "copy":
		case "overwrite":
			if p.PageID == "" {
				writeJSONError(w, http.StatusBadRequest, "overwrite needs a page")
				return
			}
		default:
			writeJSONError(w, http.StatusBadRequest, "unknown import action")
			return
		}
		body, ok := linkUserMentions(w, p.Body)
		if !ok {
			return
		}
		if utf8.RuneCountInString(body) > maxPageBodyRunes {
			writeJSONError(w, http.StatusBadRequest, "body is too long")
			return
		}
		it := models.ImportPage{File: p.File, Title: title, Body: body, Action: p.Action, PageID: p.PageID, Tags: []string{}, Aliases: []string{}}
		if utf8.RuneCountInString(it.File) > 200 {
			it.File = string([]rune(it.File)[:200])
		}
		seen := map[string]bool{}
		for _, t := range p.Tags {
			if t, valid := codexTagName(t); valid && !seen[db.NormName(t)] && len(it.Tags) < maxPageTags {
				seen[db.NormName(t)] = true
				it.Tags = append(it.Tags, t)
			}
		}
		for _, a := range p.Aliases {
			if a, valid := codexName(a); valid && len(it.Aliases) < maxAliases {
				it.Aliases = append(it.Aliases, a)
			}
		}
		items = append(items, it)
	}
	res, err := db.ImportPages(codexID, req.FolderID, userID, items)
	if errors.Is(err, db.ErrImportChanged) {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "A page to overwrite changed. Check the list again.", "code": "import_changed"})
		return
	}
	if err != nil {
		if !errors.Is(err, db.ErrCodexNotFound) && !errors.Is(err, db.ErrFolderNotFound) {
			var taken *db.NameTakenError
			if !errors.As(err, &taken) {
				log.Printf("codex import: %v", err)
			}
		}
		codexStoreError(w, err, "import pages")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]interface{}{"pages": res})
}
