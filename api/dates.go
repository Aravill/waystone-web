package api

import "time"

// Dates as the whole site writes them: DD.MM.YYYY and the 24-hour clock, like the fmt helpers in static/theme.js.
const (
	dateLayout    = "02.01.2006"
	dayLayout     = "Mon " + dateLayout
	dayTimeLayout = dayLayout + ", 15:04"
)

// dayDate is "Fri 11.12.2026" from YYYY-MM-DD; text that is no date comes back as it is.
func dayDate(ymd string) string {
	t, err := time.Parse("2006-01-02", ymd)
	if err != nil {
		return ymd
	}
	return t.Format(dayLayout)
}
