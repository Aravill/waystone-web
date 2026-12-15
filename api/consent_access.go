package api

import (
	"waystone-web/db"
	"waystone-web/models"
)

// This file is the one place for who may read someone's consent form (docs/design/consent-form.md).

// consentTable is a game's table: its DM and its players.
func consentTable(c models.Campaign) []string {
	return append([]string{c.DM}, c.Players...)
}

func atTable(c models.Campaign, userID string) bool {
	if c.DM == userID {
		return true
	}
	for _, p := range c.Players {
		if p == userID {
			return true
		}
	}
	return false
}

// canReadConsent reports whether viewer may read subject's form: the subject themself, an admin, a
// fellow member of a game's table (DM and players, any status), or the DM of a game where the
// subject has a Pending sign-up. Callers answer 404, never 403, when it is false.
func canReadConsent(viewerID, subjectID string) (bool, error) {
	if viewerID == "" || subjectID == "" {
		return false, nil
	}
	if viewerID == subjectID {
		return true, nil
	}
	viewer, err := db.GetUserByID(viewerID)
	if err != nil {
		return false, err
	}
	if viewer == nil {
		return false, nil
	}
	if viewer.IsAdmin() {
		return true, nil
	}
	campaigns, err := db.GetAllCampaigns()
	if err != nil {
		return false, err
	}
	var signups map[string]models.CampaignSignup
	for _, c := range campaigns {
		if atTable(c, viewerID) && atTable(c, subjectID) {
			return true, nil
		}
		if c.DM != viewerID {
			continue
		}
		if signups == nil {
			if signups, err = db.GetCampaignSignupsByUser(subjectID); err != nil {
				return false, err
			}
		}
		if s, ok := signups[c.ID]; ok && s.Status == models.SignupPending {
			return true, nil
		}
	}
	return false, nil
}

// canSeeGameConsent reports whether the viewer may see a game's table grid: its DM, its players and admins.
func canSeeGameConsent(userID string, isAdmin bool, c *models.Campaign) bool {
	return isAdmin || atTable(*c, userID)
}
