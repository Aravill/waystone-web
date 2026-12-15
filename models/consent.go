package models

const (
	ConsentGroupMax = 40
	ConsentTopicMax = 60
	ConsentHintMax  = 120
	ConsentOtherMax = 2000
)

// ConsentGroup is a heading on the consent form. Retired groups are kept, never deleted.
type ConsentGroup struct {
	ID        string
	Name      string
	Position  int
	CreatedAt string
	RetiredAt string
}

// ConsentTopic is one question on the consent form.
type ConsentTopic struct {
	ID        string
	GroupID   string
	Name      string
	Hint      string
	Position  int
	CreatedAt string
	RetiredAt string
}

// ConsentForm is the per-user row: the free text and the dates. A row made only by "Not now"
// keeps StartedAt empty (started == StartedAt != "").
type ConsentForm struct {
	UserID        string
	OtherText     string
	StartedAt     string
	UpdatedAt     string
	NudgeHiddenAt string
}

// ConsentAnswer is one user's answer (1-4) to one topic; ChangedAt is set only when it changed later.
type ConsentAnswer struct {
	UserID     string
	TopicID    string
	Value      int
	AnsweredAt string
	ChangedAt  string
}

// ConsentDraftGroup and ConsentDraftTopic are the admin editor's draft; array order is position and
// a topic's group is the group it is listed under. An empty ID means new.
type ConsentDraftGroup struct {
	ID      string              `json:"id"`
	Name    string              `json:"name"`
	Retired bool                `json:"retired"`
	Topics  []ConsentDraftTopic `json:"topics"`
}

type ConsentDraftTopic struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Hint    string `json:"hint"`
	Retired bool   `json:"retired"`
}
