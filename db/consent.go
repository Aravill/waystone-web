package db

import "waystone-web/models"

func GetConsentCatalog() ([]models.ConsentGroup, []models.ConsentTopic, error) {
	return GetStore().GetConsentCatalog()
}

func SaveConsentCatalog(draft []models.ConsentDraftGroup) ([]models.ConsentTopic, error) {
	return GetStore().SaveConsentCatalog(draft)
}

func GetConsentForms(userIDs []string) (map[string]models.ConsentForm, error) {
	return GetStore().GetConsentForms(userIDs)
}

func GetStartedConsentUserIDs() ([]string, error) { return GetStore().GetStartedConsentUserIDs() }

func GetConsentAnswers(userIDs []string) (map[string]map[string]models.ConsentAnswer, error) {
	return GetStore().GetConsentAnswers(userIDs)
}

func SetConsentAnswer(userID, topicID string, value int) (models.ConsentAnswer, models.ConsentForm, error) {
	return GetStore().SetConsentAnswer(userID, topicID, value)
}

func SetConsentOther(userID, text string) (models.ConsentForm, error) {
	return GetStore().SetConsentOther(userID, text)
}

func HideConsentNudge(userID string) error { return GetStore().HideConsentNudge(userID) }

func GetCampaignContent(campaignID string) ([]string, error) {
	return GetStore().GetCampaignContent(campaignID)
}

func SetCampaignContent(campaignID string, topicIDs []string) (string, error) {
	return GetStore().SetCampaignContent(campaignID, topicIDs)
}
