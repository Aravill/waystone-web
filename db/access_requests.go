package db

import "waystone-web/models"

func GetAccessRequest(discordUserID string) (*models.AccessRequest, error) {
	return GetStore().GetAccessRequest(discordUserID)
}

func GetAccessRequests() ([]models.AccessRequest, error) { return GetStore().GetAccessRequests() }

// CreateAccessRequest reports whether a new row was made (false: one already exists).
func CreateAccessRequest(r models.AccessRequest) (bool, error) {
	return GetStore().CreateAccessRequest(r)
}

// ApproveAccessRequest creates the user and its Discord link and deletes the request, in one transaction.
func ApproveAccessRequest(discordUserID string, u models.User) (*models.AccessRequest, error) {
	return GetStore().ApproveAccessRequest(discordUserID, u)
}

func RefuseAccessRequest(discordUserID, adminID string) error {
	return GetStore().RefuseAccessRequest(discordUserID, adminID)
}

func DeleteAccessRequest(discordUserID string) error {
	return GetStore().DeleteAccessRequest(discordUserID)
}
