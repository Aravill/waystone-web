package db

import (
	"fmt"
	"waystone-web/config"
)

// seedConsent gives the demo users consent forms and one demo game a content list (a fresh demo
// database only). Topic names in config are looked up in the seeded catalog.
func seedConsent() error {
	_, topics, err := store.GetConsentCatalog()
	if err != nil {
		return fmt.Errorf("failed to read consent topics: %w", err)
	}
	ids := map[string]string{}
	for _, t := range topics {
		ids[t.Name] = t.ID
	}
	complete := map[string]bool{}
	for _, id := range config.InitialConsentComplete {
		complete[id] = true
	}
	for userID, named := range config.InitialConsentAnswers {
		n := 0
		for _, t := range topics {
			v, ok := named[t.Name]
			if !ok {
				if !complete[userID] {
					continue
				}
				v = 3 + n%2
				n++
			}
			if _, _, err := store.SetConsentAnswer(userID, t.ID, v); err != nil {
				return fmt.Errorf("failed to seed consent answers: %w", err)
			}
		}
	}
	for userID, text := range config.InitialConsentOther {
		if _, err := store.SetConsentOther(userID, text); err != nil {
			return fmt.Errorf("failed to seed consent text: %w", err)
		}
	}
	for campaignID, names := range config.InitialContentTopics {
		var picked []string
		for _, name := range names {
			if id, ok := ids[name]; ok {
				picked = append(picked, id)
			}
		}
		if _, err := store.SetCampaignContent(campaignID, picked); err != nil {
			return fmt.Errorf("failed to seed the content list: %w", err)
		}
	}
	return nil
}
