package db

import "waystone-web/models"

func GetPushVAPIDKeys() (string, string, error) { return GetStore().GetPushVAPIDKeys() }

func InitPushVAPIDKeys(pub, priv string) (string, string, error) {
	return GetStore().InitPushVAPIDKeys(pub, priv)
}

func SavePushSubscription(sub models.PushSubscription) (models.PushSubscription, bool, error) {
	return GetStore().SavePushSubscription(sub)
}

func GetPushSubscriptionByEndpoint(endpoint string) (*models.PushSubscription, error) {
	return GetStore().GetPushSubscriptionByEndpoint(endpoint)
}

func GetPushSubscriptions(userID string) ([]models.PushSubscription, error) {
	return GetStore().GetPushSubscriptions(userID)
}

// DeletePushSubscription removes a device; userID "" matches any owner.
func DeletePushSubscription(id, userID string) (bool, error) {
	return GetStore().DeletePushSubscription(id, userID)
}

func CountPushSubscriptions() (map[string]int, error) { return GetStore().CountPushSubscriptions() }

func GetPushToggles(userID string) (models.PushToggles, error) {
	return GetStore().GetPushToggles(userID)
}

func SetPushToggles(userID string, t models.PushToggles) error {
	return GetStore().SetPushToggles(userID, t)
}

func GetPushTargets(userIDs []string) (map[string]models.PushTarget, error) {
	return GetStore().GetPushTargets(userIDs)
}

func EnqueuePush(rows []models.PushOutboxRow) error { return GetStore().EnqueuePush(rows) }

func NextPushOutbox(now string) (*models.PushOutboxRow, error) {
	return GetStore().NextPushOutbox(now)
}

func PushDelivered(outboxID int64, subscriptionID, at string) error {
	return GetStore().PushDelivered(outboxID, subscriptionID, at)
}

func RetryPushOutbox(id int64, attempts int, next string) error {
	return GetStore().RetryPushOutbox(id, attempts, next)
}

func DeletePushOutbox(id int64) error { return GetStore().DeletePushOutbox(id) }

func PrunePushOutbox(createdBefore string) error { return GetStore().PrunePushOutbox(createdBefore) }
