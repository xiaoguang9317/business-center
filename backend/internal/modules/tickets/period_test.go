package tickets

import (
	"testing"
	"time"
)

func day(s string) time.Time {
	d, err := time.Parse(time.DateOnly, s)
	if err != nil {
		panic(err)
	}
	return d
}

func TestStartOf(t *testing.T) {
	cases := []struct{ period, date, want string }{
		{Day, "2026-10-16", "2026-10-16"},
		{Week, "2026-10-16", "2026-10-12"}, // Friday → Monday
		{Week, "2026-10-12", "2026-10-12"}, // Monday stays
		{Week, "2026-10-18", "2026-10-12"}, // Sunday belongs to the week before
		{Week, "2026-01-01", "2025-12-29"}, // across the year
		{Month, "2026-10-16", "2026-10-01"},
		{Year, "2026-10-16", "2026-01-01"},
	}
	for _, c := range cases {
		if got := startOf(c.period, day(c.date)).Format(time.DateOnly); got != c.want {
			t.Errorf("startOf(%s, %s) = %s, want %s", c.period, c.date, got, c.want)
		}
	}
}

func TestShift(t *testing.T) {
	cases := []struct {
		period, start string
		n             int
		want          string
	}{
		{Day, "2026-03-01", -1, "2026-02-28"},
		{Week, "2026-10-12", -1, "2026-10-05"},
		{Month, "2026-01-01", -1, "2025-12-01"},
		{Month, "2026-03-01", 1, "2026-04-01"},
		{Year, "2026-01-01", -1, "2025-01-01"},
	}
	for _, c := range cases {
		if got := shift(c.period, day(c.start), c.n).Format(time.DateOnly); got != c.want {
			t.Errorf("shift(%s, %s, %d) = %s, want %s", c.period, c.start, c.n, got, c.want)
		}
	}
}
