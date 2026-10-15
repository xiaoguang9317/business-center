package jobs

import (
	"fmt"
	"regexp"
	"strings"
	"time"
)

// regions a profile can be located in
var regions = []string{"US", "EU", "ASIA", "LATAM"}

func validRegion(r string) bool {
	for _, x := range regions {
		if x == r {
			return true
		}
	}
	return false
}

var fixedOffset = regexp.MustCompile(`^UTC([+-])(\d{2}):(\d{2})$`)

// zoneOf resolves an application's time zone: an IANA name such as
// "America/Chicago", or a fixed offset "UTC-05:00". Unknown → UTC.
func zoneOf(tz string) *time.Location {
	if tz == "" {
		return time.UTC
	}
	if m := fixedOffset.FindStringSubmatch(tz); m != nil {
		var h, mm int
		fmt.Sscan(m[2], &h)
		fmt.Sscan(m[3], &mm)
		sec := h*3600 + mm*60
		if m[1] == "-" {
			sec = -sec
		}
		return time.FixedZone(tz, sec)
	}
	if loc, err := time.LoadLocation(tz); err == nil {
		return loc
	}
	return time.UTC
}

// cleanZone accepts an IANA zone or "UTC±HH:MM"; otherwise it derives the
// fixed offset of t (e.g. from "2026-10-15T14:32:05-05:00").
func cleanZone(tz string, t time.Time) string {
	tz = strings.TrimSpace(tz)
	if tz != "" && len(tz) <= 64 {
		if fixedOffset.MatchString(tz) {
			return tz
		}
		if _, err := time.LoadLocation(tz); err == nil && tz != "Local" {
			return tz
		}
	}
	return offsetName(t)
}

func offsetName(t time.Time) string {
	_, off := t.Zone()
	sign := "+"
	if off < 0 {
		sign, off = "-", -off
	}
	return fmt.Sprintf("UTC%s%02d:%02d", sign, off/3600, off%3600/60)
}

// localTime formats t in its zone as "2006-01-02 15:04:05" plus the UTC offset.
func localTime(t time.Time, tz string) (local, offset string) {
	lt := t.In(zoneOf(tz))
	return lt.Format("2006-01-02 15:04:05"), lt.Format("-07:00")
}
