package api

import (
	"log"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"waystone-web/db"
	"waystone-web/models"
)

// homeMember is a live game the viewer plays in or runs.
type homeMember struct {
	campaign models.Campaign
	role     string
}

const (
	homeMaxOpen       = 3
	homeMaxPrevious   = 8
	homeMaxPending    = 3
	homeExcerptChars  = 300
	homeUnknownAuthor = "Deleted user"
)

var homeKeyLineRe = regexp.MustCompile(`^\*\*[^*]+:\*\*`)

// homeSteps builds the Getting started box: nil once the viewer hid it or finished every step
// that applies (finishing sets the flag, so unticking one later never brings the box back).
func homeSteps(v *campaignViewer, gameCount int, pending []map[string]interface{}) map[string]interface{} {
	me := v.users[v.userID]
	if me == nil || me.HomeStepsHidden {
		return nil
	}
	discordAvailable := discordCanLink()
	discordDone := false
	if discordAvailable {
		if link, err := db.GetDiscordLink(v.userID); err == nil && link != nil {
			discordDone = true
		}
	}
	characterDone := false
	if mine, err := db.GetCharactersByOwner(v.userID); err == nil && len(mine) > 0 {
		characterDone = true
	}
	gameDone := gameCount > 0
	if (!discordAvailable || discordDone) && gameDone && characterDone {
		if err := db.HideHomeSteps(v.userID); err != nil {
			log.Printf("agenda: hide home steps: %v", err)
		}
		return nil
	}
	if len(pending) > homeMaxPending {
		pending = pending[:homeMaxPending]
	}
	return map[string]interface{}{
		"discord":   map[string]bool{"available": discordAvailable, "done": discordDone},
		"game":      map[string]interface{}{"done": gameDone, "pending": pending},
		"character": map[string]bool{"done": characterDone},
	}
}

// openToJoinCard is one game in Home's Open to join list.
func (v *campaignViewer) openToJoinCard(c models.Campaign) map[string]interface{} {
	card := map[string]interface{}{
		"id":         c.ID,
		"title":      c.Title,
		"system":     c.System,
		"type":       c.Type,
		"status":     c.Status,
		"dm_name":    v.userName(c.DM),
		"seats_left": nil,
	}
	if n, err := strconv.Atoi(strings.TrimSpace(c.DesiredPlayerCount)); err == nil && n > 0 {
		left := n - len(c.Players)
		if left < 0 {
			left = 0
		}
		card["seats_left"] = left
	}
	return card
}

func (v *campaignViewer) userName(id string) string {
	if u, ok := v.users[id]; ok && u != nil {
		return u.DisplayName()
	}
	return ""
}

// sortOpenToJoin orders cards like the Games page's Open to join and keeps the first three.
func sortOpenToJoin(cards []map[string]interface{}) []map[string]interface{} {
	sort.SliceStable(cards, func(a, b int) bool {
		return agendaStatusRank(cards[a]["status"]) < agendaStatusRank(cards[b]["status"])
	})
	if len(cards) > homeMaxOpen {
		cards = cards[:homeMaxOpen]
	}
	return cards
}

// homeCharacters lists the viewer's characters that are active in a live game they play in.
func homeCharacters(v *campaignViewer, members []homeMember) []map[string]interface{} {
	list := []map[string]interface{}{}
	for _, m := range members {
		if m.role != "player" {
			continue
		}
		a, ok := v.characters[m.campaign.ID]
		if !ok || a.CharacterName == "" {
			continue
		}
		list = append(list, map[string]interface{}{
			"id":              a.CharacterID,
			"name":            a.CharacterName,
			"system":          m.campaign.System,
			"status":          a.CharacterStatus,
			"campaign_id":     m.campaign.ID,
			"campaign_title":  m.campaign.Title,
			"campaign_status": m.campaign.Status,
		})
	}
	sort.SliceStable(list, func(a, b int) bool {
		return strings.ToLower(list[a]["name"].(string)) < strings.ToLower(list[b]["name"].(string))
	})
	return list
}

// homePreviously builds Home's Previously: the latest played session of each live game the viewer
// plays in or runs, with its journal page. Games whose codex (or page) the viewer can't see are
// left out entirely. leadIDs are the games that come first (in progress, then next).
func homePreviously(v *campaignViewer, members []homeMember, leadIDs []string) ([]map[string]interface{}, error) {
	type latest struct {
		campaign models.Campaign
		session  models.CampaignSession
		number   int
	}
	var cands []latest
	sessionIDs := []string{}
	for _, m := range members {
		c := m.campaign
		played := v.sessions[c.ID].played
		if c.CodexID == "" || len(played) == 0 || !v.codexRights.canSee(c.CodexID) {
			continue
		}
		last := played[len(played)-1]
		cands = append(cands, latest{c, last, len(played)})
		sessionIDs = append(sessionIDs, last.ID)
	}
	if len(cands) == 0 {
		return []map[string]interface{}{}, nil
	}
	pages, err := db.GetJournalPagesBySessionIDs(sessionIDs)
	if err != nil {
		return nil, err
	}
	responses, err := db.GetSessionResponsesBySessionIDs(sessionIDs)
	if err != nil {
		return nil, err
	}
	type entry struct {
		item    map[string]interface{}
		id      string
		instant time.Time
	}
	entries := []entry{}
	for _, l := range cands {
		c, s := l.campaign, l.session
		var page interface{}
		var canWrite bool
		if j, ok := pages[s.ID]; ok {
			if !v.codexRights.canSee(j.CodexID) {
				continue
			}
			author := homeUnknownAuthor
			if o := journalUser(v.users, j.AuthorID); o["display_name"] != nil {
				author, _ = o["display_name"].(string)
			}
			page = map[string]interface{}{"id": j.PageID, "title": j.Title, "excerpt": homeExcerpt(j.ExcerptSource), "author": author}
		} else {
			canWrite = v.codexRights.canEdit(c.CodexID)
		}
		names := []string{}
		for _, a := range playedAttendees(&c, v.users, s, responses[s.ID], nil) {
			if n, _ := a["display_name"].(string); n != "" {
				names = append(names, n)
			}
		}
		entries = append(entries, entry{map[string]interface{}{
			"campaign_id": c.ID,
			"title":       c.Title,
			"session_id":  s.ID,
			"number":      l.number,
			"date":        s.Date,
			"time":        s.Time,
			"timezone":    s.Timezone,
			"start_at":    s.StartAt,
			"page":        page,
			"attendees":   names,
			"can_write":   canWrite,
		}, c.ID, sessionSortInstant(s)})
	}
	rank := func(id string) int {
		for i, lead := range leadIDs {
			if lead == id {
				return i
			}
		}
		return len(leadIDs)
	}
	sort.SliceStable(entries, func(a, b int) bool {
		ra, rb := rank(entries[a].id), rank(entries[b].id)
		if ra != rb {
			return ra < rb
		}
		return entries[a].instant.After(entries[b].instant)
	})
	if len(entries) > homeMaxPrevious {
		entries = entries[:homeMaxPrevious]
	}
	list := make([]map[string]interface{}, 0, len(entries))
	for _, e := range entries {
		list = append(list, e.item)
	}
	return list, nil
}

// homeExcerpt is a page's opening as plain text for Home: the leading "**Key:** value" header lines
// (the Session template's) are dropped first, like the game page's journal excerpt.
func homeExcerpt(body string) string {
	lines := strings.Split(strings.ReplaceAll(body, "\r\n", "\n"), "\n")
	start := 0
	for start < len(lines) {
		l := strings.TrimSpace(lines[start])
		if l != "" && !homeKeyLineRe.MatchString(l) && !graphHeadingRe.MatchString(l) {
			break
		}
		start++
	}
	return plainExcerpt(strings.Join(lines[start:], "\n"), homeExcerptChars)
}
