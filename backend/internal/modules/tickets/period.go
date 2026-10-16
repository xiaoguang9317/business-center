package tickets

import "time"

// Periods a ticket can be planned for.
const (
	Day   = "day"
	Week  = "week"
	Month = "month"
	Year  = "year"
)

var periods = []string{Day, Week, Month, Year}

func validPeriod(p string) bool {
	for _, x := range periods {
		if x == p {
			return true
		}
	}
	return false
}

// startOf is the first day of the period that d falls in: the day itself, its
// Monday, the 1st of the month or January 1 (dates only, in UTC).
func startOf(period string, d time.Time) time.Time {
	d = time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, time.UTC)
	switch period {
	case Week:
		return d.AddDate(0, 0, -((int(d.Weekday()) + 6) % 7))
	case Month:
		return time.Date(d.Year(), d.Month(), 1, 0, 0, 0, 0, time.UTC)
	case Year:
		return time.Date(d.Year(), 1, 1, 0, 0, 0, 0, time.UTC)
	}
	return d
}

// shift moves a period start by n periods.
func shift(period string, start time.Time, n int) time.Time {
	switch period {
	case Week:
		return start.AddDate(0, 0, 7*n)
	case Month:
		return start.AddDate(0, n, 0)
	case Year:
		return start.AddDate(n, 0, 0)
	}
	return start.AddDate(0, 0, n)
}
