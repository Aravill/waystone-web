package api

import (
	"net/http"
	"sort"
	"time"

	"waystone-web/db"
	"waystone-web/models"
)

// calendarEntry is one session in the user calendar: the session as the game calendar sends it,
// plus the instant it starts and ends and, for a poll date, its place among the poll's upcoming dates.
type calendarEntry struct {
	models.CampaignSession
	StartAt   string `json:"start_at"` // RFC3339 UTC
	EndAt     string `json:"end_at"`
	PollIndex int    `json:"poll_index"` // 1-based among the poll's upcoming dates; 0 when not a poll date
	PollCount int    `json:"poll_count"`
}

// calendarGame is a game the viewer has a role in (DM, player, or follower of a live game).
type calendarGame struct {
	ID          string                `json:"id"`
	Title       string                `json:"title"`
	Status      models.CampaignStatus `json:"status"`
	Role        string                `json:"role"`
	CreatedAt   string                `json:"created_at"`
	PlayerCount int                   `json:"player_count,omitempty"` // DM only
}

// HandleUserCalendar returns the viewer's sessions around one month: every game they run, play or
// follow, with the sessions that fall in the month's grid (Monday-first weeks, plus a day either
// side for time zones). GET /api/calendar?month=YYYY-MM[&exclude=<game id>].
func HandleUserCalendar(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	userID, ok := r.Context().Value("user_id").(string)
	if !ok || userID == "" {
		writeJSONError(w, http.StatusUnauthorized, "not authenticated")
		return
	}
	monthStart, err := time.Parse("2006-01", r.URL.Query().Get("month"))
	if err != nil {
		writeJSONError(w, http.StatusBadRequest, "month must be YYYY-MM")
		return
	}
	exclude := r.URL.Query().Get("exclude")

	gridStart := monthStart
	for gridStart.Weekday() != time.Monday {
		gridStart = gridStart.AddDate(0, 0, -1)
	}
	gridEnd := monthStart.AddDate(0, 1, -1)
	for gridEnd.Weekday() != time.Sunday {
		gridEnd = gridEnd.AddDate(0, 0, 1)
	}
	from := gridStart.AddDate(0, 0, -1).Format("2006-01-02")
	to := gridEnd.AddDate(0, 0, 1).Format("2006-01-02")

	campaigns, err := db.GetAllCampaigns()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to retrieve games")
		return
	}
	followed, err := db.GetFollowedCampaignIDs(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to retrieve followed games")
		return
	}

	games := []calendarGame{}
	roles := map[string]string{}
	byID := map[string]*models.Campaign{}
	ids := []string{}
	for i := range campaigns {
		c := &campaigns[i]
		role := ""
		live := c.Status != models.Finished && c.Status != models.Cancelled
		switch {
		case c.DM == userID:
			role = "dm"
		case containsString(c.Players, userID):
			role = "player"
		case followed[c.ID] && live:
			role = "follower"
		default:
			continue
		}
		g := calendarGame{ID: c.ID, Title: c.Title, Status: c.Status, Role: role, CreatedAt: c.CreatedAt}
		if role == "dm" {
			g.PlayerCount = len(c.Players)
		}
		games = append(games, g)
		roles[c.ID] = role
		byID[c.ID] = c
		if c.ID != exclude {
			ids = append(ids, c.ID)
		}
	}

	entries := []calendarEntry{}
	if len(ids) > 0 {
		now := time.Now()
		fromDate := from
		if yesterday := now.AddDate(0, 0, -1).Format("2006-01-02"); yesterday < fromDate {
			fromDate = yesterday
		}
		sessions, err := db.GetSessionsByCampaignIDs(ids, fromDate)
		if err != nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to retrieve sessions")
			return
		}

		// Upcoming dates of each open poll, in order, so a date knows "date 2 of 3".
		type pollDate struct {
			id    string
			start time.Time
		}
		polls := map[string][]pollDate{}
		for _, s := range sessions {
			role := roles[s.CampaignID]
			if s.Manual || s.Status != models.SessionSuggested || (role != "dm" && role != "player") {
				continue
			}
			start, ok := sessionStart(s)
			if !ok || !start.After(now) {
				continue
			}
			key := s.CampaignID + "/" + s.PollID
			polls[key] = append(polls[key], pollDate{s.ID, start})
		}
		pollPos := map[string][2]int{}
		for _, dates := range polls {
			sort.Slice(dates, func(a, b int) bool {
				if !dates[a].start.Equal(dates[b].start) {
					return dates[a].start.Before(dates[b].start)
				}
				return dates[a].id < dates[b].id
			})
			for i, d := range dates {
				pollPos[d.id] = [2]int{i + 1, len(dates)}
			}
		}

		kept := []models.CampaignSession{}
		keptIDs := []string{}
		for _, s := range sessions {
			if s.Manual || s.Date < from || s.Date > to {
				continue
			}
			role := roles[s.CampaignID]
			if role == "follower" && s.Status != models.SessionConfirmed {
				continue
			}
			c := byID[s.CampaignID]
			if s.Status == models.SessionSuggested && (c.Status == models.Finished || c.Status == models.Cancelled) {
				continue
			}
			if _, ok := sessionStart(s); !ok {
				continue
			}
			kept = append(kept, s)
			if role != "follower" {
				keptIDs = append(keptIDs, s.ID)
			}
		}

		var responses map[string][]models.SessionResponse
		if len(keptIDs) > 0 {
			responses, err = db.GetSessionResponsesBySessionIDs(keptIDs)
			if err != nil {
				writeJSONError(w, http.StatusInternalServerError, "failed to retrieve replies")
				return
			}
		}

		for _, s := range kept {
			role := roles[s.CampaignID]
			if role != "follower" {
				applySessionCounts(&s, byID[s.CampaignID], responses[s.ID], userID)
				if role != "dm" {
					s.AcceptedCount, s.DeclinedCount, s.TentativeCount, s.PendingCount = 0, 0, 0, 0
				}
			}
			start, _ := sessionStart(s)
			e := calendarEntry{
				CampaignSession: s,
				StartAt:         start.UTC().Format(time.RFC3339),
				EndAt:           start.Add(time.Duration(s.Duration) * time.Minute).UTC().Format(time.RFC3339),
			}
			if s.Status == models.SessionSuggested {
				if pos, ok := pollPos[s.ID]; ok {
					e.PollIndex, e.PollCount = pos[0], pos[1]
				}
			}
			entries = append(entries, e)
		}
		sort.SliceStable(entries, func(a, b int) bool {
			if entries[a].StartAt != entries[b].StartAt {
				return entries[a].StartAt < entries[b].StartAt
			}
			return entries[a].ID < entries[b].ID
		})
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"month":    monthStart.Format("2006-01"),
		"games":    games,
		"sessions": entries,
	})
}
