package models

// PushSubscription is one browser (device) that can receive push notifications for a user.
type PushSubscription struct {
	ID        string
	UserID    string
	Endpoint  string
	P256dh    string
	Auth      string
	Label     string
	CreatedAt string
	LastOKAt  string
}

// PushToggles are the per-person push preferences, one set for all devices.
type PushToggles struct {
	Sessions   bool `json:"sessions"`
	Signups    bool `json:"signups"`
	Characters bool `json:"characters"`
	Consent    bool `json:"consent"`
}

// PushTarget is a recipient's toggles and device ids.
type PushTarget struct {
	Toggles         PushToggles
	SubscriptionIDs []string
}

// PushOutboxRow is one queued push for one device; Endpoint, P256dh and Auth are joined from the subscription.
type PushOutboxRow struct {
	ID             int64
	SubscriptionID string
	Payload        string
	Attempts       int
	NextAttemptAt  string
	CreatedAt      string
	Endpoint       string
	P256dh         string
	Auth           string
}
