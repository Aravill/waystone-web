package models

import "time"

type SessionStatus string

const (
	SessionSuggested SessionStatus = "Suggested"
	SessionConfirmed SessionStatus = "Confirmed"
	SessionCancelled SessionStatus = "Cancelled"
)

// UnansweredSessions summarises the polls in one campaign with an upcoming date the user has not
// responded to: Count is the number of polls, FirstDate the earliest such date.
type UnansweredSessions struct {
	Count     int
	FirstDate string
}

type CampaignSession struct {
	ID                       string              `json:"id"`
	CampaignID               string              `json:"campaign_id"`
	Date                     string              `json:"date"`     // YYYY-MM-DD format
	Time                     string              `json:"time"`     // HH:MM format
	Duration                 int                 `json:"duration"` // minutes
	Status                   SessionStatus       `json:"status"`
	Timezone                 string              `json:"timezone"` // IANA name; empty for legacy sessions
	AcceptedCount            int                 `json:"accepted_count,omitempty"`
	DeclinedCount            int                 `json:"declined_count,omitempty"`
	TentativeCount           int                 `json:"tentative_count,omitempty"`
	PendingCount             int                 `json:"pending_count,omitempty"`
	PollID                   string              `json:"poll_id"`             // ties the suggested dates of one poll together
	Manual                   bool                `json:"manual,omitempty"`    // recorded by hand by the DM, chronicle only
	Guests                   []string            `json:"guests,omitempty"`    // names of non-members who attended a manual session
	DMAbsent                 bool                `json:"dm_absent,omitempty"` // the DM missed a manual session
	CurrentUserParticipation ParticipationStatus `json:"current_user_participation,omitempty"`
	StartAt                  string              `json:"start_at,omitempty"` // RFC3339 UTC instant of a zoned, non-manual session (FillInstants)
	EndAt                    string              `json:"end_at,omitempty"`
	CreatedAt                string              `json:"created_at"`
	UpdatedAt                string              `json:"updated_at"`
}

// StartTime returns when the session begins; legacy sessions without a timezone are read as UTC.
func (s CampaignSession) StartTime() (time.Time, bool) {
	loc := time.UTC
	if s.Timezone != "" {
		l, err := time.LoadLocation(s.Timezone)
		if err != nil {
			return time.Time{}, false
		}
		loc = l
	}
	start, err := time.ParseInLocation("2006-01-02 15:04", s.Date+" "+s.Time, loc)
	if err != nil {
		return time.Time{}, false
	}
	return start, true
}

// FillInstants sets StartAt and EndAt so the browser shows the session in the viewer's zone without converting
// wall-clock times itself. Manual and legacy (no timezone) sessions get none: they are shown as stored.
func (s *CampaignSession) FillInstants() {
	s.StartAt, s.EndAt = "", ""
	if s.Manual || s.Timezone == "" {
		return
	}
	if start, ok := s.StartTime(); ok {
		s.StartAt = start.UTC().Format(time.RFC3339)
		s.EndAt = start.Add(time.Duration(s.Duration) * time.Minute).UTC().Format(time.RFC3339)
	}
}
