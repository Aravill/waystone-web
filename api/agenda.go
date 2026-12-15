package api

import (
	"net/http"
	"sort"
	"time"
	"waystone-web/db"
	"waystone-web/discord"
	"waystone-web/models"
)

// agendaItem is one session on the Home page: the session with its replies (as in a game's
// upcoming sessions), the game it belongs to and what the viewer is to that game.
type agendaItem struct {
	upcomingSession
	Campaign map[string]interface{} `json:"campaign"`
	Role     string                 `json:"role"`     // dm, player or follower
	StartAt  string                 `json:"start_at"` // RFC3339 instant
	EndAt    string                 `json:"end_at"`
	EndTime  string                 `json:"end_time"` // HH:MM in the session's own timezone
	Number   int                    `json:"number,omitempty"` // the session's number in its game, counting the played ones
}

// agendaPoll is one open poll the viewer is a player in: its upcoming dates, each with the viewer's
// reply, under the game they belong to. A poll without an id (never expected) stands on its own.
type agendaPoll struct {
	PollID   string                 `json:"poll_id"`
	Campaign map[string]interface{} `json:"campaign"`
	Role     string                 `json:"role"`
	StartAt  string                 `json:"start_at"` // RFC3339 instant of the poll's first date
	Sessions []agendaItem           `json:"sessions"`
}

// HandleAgenda returns what Home shows: sessions in progress, sessions awaiting the viewer's
// reply, the road ahead, the viewer's games, how many games are open to join and the player-first
// extras (getting started steps, the last session of each game, characters, games to join).
// GET /api/agenda.
func HandleAgenda(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	campaigns, err := db.GetAllCampaigns()
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to retrieve games")
		return
	}
	v, msg := loadCampaignViewer(r, campaigns)
	if msg != "" {
		writeJSONError(w, http.StatusInternalServerError, msg)
		return
	}

	now := time.Now()
	inProgress, ahead := []agendaItem{}, []agendaItem{}
	polls := map[string]*agendaPoll{}
	pollOrder := []string{}
	games := []map[string]interface{}{}
	openToJoin := 0
	openGames, pendingGames := []map[string]interface{}{}, []map[string]interface{}{}
	members := []homeMember{}
	if discordEnabled() {
		if settings, err := db.GetDiscordSettings(); err == nil {
			v.discordGuild = settings.GuildID
		}
	}

	for _, campaign := range campaigns {
		campaign := campaign
		role := ""
		switch {
		case v.userID != "" && campaign.DM == v.userID:
			role = "dm"
		case containsString(campaign.Players, v.userID):
			role = "player"
		}
		isMember := role != ""
		live := campaign.Status != models.Finished && campaign.Status != models.Cancelled

		if isMember {
			obj := v.enrich(campaign)
			obj["role"] = role
			games = append(games, obj)
		} else if pending := v.signups[campaign.ID].Status == models.SignupPending; live && (campaign.SignUpsOpen || pending) {
			openToJoin++ // the same games the Games page lists under Open to join
			if pending {
				pendingGames = append(pendingGames, map[string]interface{}{"campaign_id": campaign.ID, "title": campaign.Title, "dm_name": v.userName(campaign.DM)})
			} else {
				openGames = append(openGames, v.openToJoinCard(campaign))
			}
		}

		if !live {
			continue
		}
		if !isMember {
			if !v.followed[campaign.ID] {
				continue
			}
			role = "follower"
		} else {
			members = append(members, homeMember{campaign, role})
		}
		campaignObj := agendaCampaign(v, campaign, role)
		confirmed := 0

		sessions, err := upcomingSessions(&campaign, v)
		if err != nil {
			writeJSONError(w, http.StatusInternalServerError, "failed to retrieve sessions")
			return
		}
		for _, session := range sessions {
			// Suggestions are availability requests: only the players and the DM see them.
			if session.Manual || session.Status == models.SessionCancelled || (!isMember && session.Status != models.SessionConfirmed) {
				continue
			}
			start, ok := sessionStart(session.CampaignSession)
			if !ok {
				continue
			}
			end := start.Add(time.Duration(session.Duration) * time.Minute)
			if !end.After(now) {
				continue
			}
			item := agendaItem{
				upcomingSession: session,
				Campaign:        campaignObj,
				Role:            role,
				StartAt:         start.UTC().Format(time.RFC3339),
				EndAt:           end.UTC().Format(time.RFC3339),
				EndTime:         end.In(start.Location()).Format("15:04"),
			}
			if session.Status == models.SessionConfirmed {
				confirmed++
				item.Number = v.sessions[campaign.ID].playedCount + confirmed
			}
			switch {
			case session.Status == models.SessionConfirmed && !start.After(now):
				inProgress = append(inProgress, item)
			case session.Status == models.SessionSuggested && role == "player":
				pollID := session.PollID
				if pollID == "" {
					pollID = session.ID
				}
				key := campaign.ID + "/" + pollID
				poll := polls[key]
				if poll == nil {
					poll = &agendaPoll{PollID: pollID, Campaign: item.Campaign, Role: role, StartAt: item.StartAt}
					polls[key] = poll
					pollOrder = append(pollOrder, key)
				}
				poll.Sessions = append(poll.Sessions, item)
				if item.StartAt < poll.StartAt {
					poll.StartAt = item.StartAt
				}
			case session.Status == models.SessionConfirmed:
				// Other suggestions (already answered, or the viewer's own as DM) need nothing here.
				ahead = append(ahead, item)
			}
		}
	}

	byStart := func(items []agendaItem) {
		sort.SliceStable(items, func(a, b int) bool { return items[a].StartAt < items[b].StartAt })
	}
	byStart(inProgress)
	// A poll stays until the viewer has answered every one of its upcoming dates.
	awaiting := []agendaPoll{}
	for _, key := range pollOrder {
		poll := polls[key]
		byStart(poll.Sessions)
		for _, item := range poll.Sessions {
			if item.CurrentUserParticipation == "" {
				awaiting = append(awaiting, *poll)
				break
			}
		}
	}
	sort.SliceStable(awaiting, func(a, b int) bool { return awaiting[a].StartAt < awaiting[b].StartAt })
	byStart(ahead)
	// The games Previously shows first: the one in progress, then the one with the next session.
	leadIDs, nextCampaignID := []string{}, ""
	for _, item := range inProgress {
		if item.Role == "dm" || item.Role == "player" {
			leadIDs = append(leadIDs, item.CampaignID)
		}
	}
	for _, item := range ahead {
		if item.Role == "dm" || item.Role == "player" {
			nextCampaignID = item.CampaignID
			break
		}
	}
	if nextCampaignID != "" {
		leadIDs = append(leadIDs, nextCampaignID)
	}
	if len(ahead) > 12 {
		ahead = ahead[:12]
	}
	sort.SliceStable(games, func(a, b int) bool {
		return agendaStatusRank(games[a]["status"]) < agendaStatusRank(games[b]["status"])
	})

	previously, err := homePreviously(v, members, leadIDs)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to retrieve journal entries")
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"steps":              homeSteps(v, len(games), pendingGames),
		"previously":         previously,
		"characters":         homeCharacters(v, members),
		"consent":            homeConsent(v.userID),
		"open_to_join":       sortOpenToJoin(openGames),
		"in_progress":        inProgress,
		"awaiting":           awaiting,
		"ahead":              ahead,
		"games":              games,
		"open_to_join_count": openToJoin,
	})
}

// agendaCampaign is the slice of a game an agenda row needs.
// For a player it carries the viewer's own character, and for a game with a Discord channel its name
// and link.
func agendaCampaign(v *campaignViewer, campaign models.Campaign, role string) map[string]interface{} {
	obj := map[string]interface{}{
		"id":                   campaign.ID,
		"title":                campaign.Title,
		"status":               campaign.Status,
		"type":                 campaign.Type,
		"dm":                   campaign.DM,
		"accepts_characters":   campaignSystemID(v.systems, &campaign) != "",
		"discord_channel_name": "",
		"discord_channel_url":  "",
	}
	if discordEnabled() && v.discordGuild != "" && campaign.DiscordChannelID != "" {
		obj["discord_channel_name"] = campaign.DiscordChannelName
		obj["discord_channel_url"] = discord.ChannelURL(v.discordGuild, campaign.DiscordChannelID)
	}
	if mine, ok := v.characters[campaign.ID]; ok && role == "player" && mine.CharacterName != "" {
		obj["character"] = map[string]interface{}{"id": mine.CharacterID, "name": mine.CharacterName}
	}
	if dm, ok := v.users[campaign.DM]; ok && dm != nil {
		obj["dm_user"] = userDisplayObject(dm)
	}
	return obj
}

func agendaStatusRank(status interface{}) int {
	switch status {
	case models.Pitch:
		return 0
	case models.Ongoing:
		return 1
	case models.OnHiatus:
		return 2
	case models.Finished:
		return 3
	case models.Cancelled:
		return 4
	}
	return 5
}

func containsString(list []string, s string) bool {
	if s == "" {
		return false
	}
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}
