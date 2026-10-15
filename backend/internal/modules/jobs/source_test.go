package jobs

import (
	"testing"
	"time"
)

func TestDetectSource(t *testing.T) {
	for _, c := range []struct {
		url, title                    string
		name, kind, tld, company, job string
	}{
		{"https://www.linkedin.com/jobs/view/4012345678/", "(3) Senior Go Engineer | Acme Corp | LinkedIn", "LinkedIn", "board", ".com", "Acme Corp", "Senior Go Engineer"},
		{"https://www.linkedin.com/jobs/view/4012345678/", "Globex hiring Backend Engineer in Berlin | LinkedIn", "LinkedIn", "board", ".com", "Globex", "Backend Engineer"},
		{"https://ca.indeed.com/viewjob?jk=abc", "Data Engineer - Initech - Toronto, ON | Indeed.com", "Indeed", "board", ".com", "Initech", "Data Engineer"},
		{"https://boards.greenhouse.io/stripe/jobs/5678", "Job Application for Software Engineer at Stripe", "Greenhouse", "ats", ".io", "Stripe", "Software Engineer"},
		{"https://job-boards.greenhouse.io/anthropic/jobs/123", "", "Greenhouse", "ats", ".io", "Anthropic", ""},
		{"https://jobs.lever.co/acme-labs/1234-abcd/apply", "Acme Labs - Platform Engineer", "Lever", "ats", ".co", "Acme Labs", "Platform Engineer"},
		{"https://jobs.ashbyhq.com/openai/abc", "", "Ashby", "ats", ".com", "Openai", ""},
		{"https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/123", "", "Workday", "ats", ".com", "Nvidia", ""},
		{"https://careers-acme.icims.com/jobs/1/job", "", "iCIMS", "ats", ".com", "Acme", ""},
		{"https://umbrella.bamboohr.com/careers/12", "", "BambooHR", "ats", ".com", "Umbrella", ""},
		{"https://www.zhipin.com/job_detail/abc.html", "「Go开发工程师招聘」_腾讯招聘-BOSS直聘", "BOSS直聘", "board", ".com", "腾讯", "Go开发工程师"},
		{"https://www.zhaopin.com/jobdetail/1.htm", "Java开发工程师-北京某公司-智联招聘", "智联招聘", "board", ".com", "北京某公司", "Java开发工程师"},
		{"https://careers.mistral.ai/jobs/42", "Research Engineer - Mistral AI", "Other", "other", ".ai", "Mistral", "Research Engineer"},
		{"https://jobs.example.xyz/apply?id=1", "", "Other", "other", ".xyz", "Example", ""},
		{"https://careers.bbc.co.uk/job/1", "", "Other", "other", ".co.uk", "Bbc", ""},
		{"https://www.acme.com/careers?gh_jid=123", "", "Greenhouse", "ats", ".com", "Acme", ""},
	} {
		s := detectSource(c.url, c.title)
		if s.Name != c.name || s.Kind != c.kind || s.TLD != c.tld || s.Company != c.company || s.Title != c.job {
			t.Errorf("%s\n got  %s|%s|%s|%q|%q\n want %s|%s|%s|%q|%q", c.url, s.Name, s.Kind, s.TLD, s.Company, s.Title, c.name, c.kind, c.tld, c.company, c.job)
		}
	}
}

func TestTimeZones(t *testing.T) {
	at := time.Date(2026, 10, 15, 19, 32, 5, 0, time.UTC)
	for tz, want := range map[string]string{
		"America/Chicago": "2026-10-15 14:32:05 -05:00",
		"Asia/Shanghai":   "2026-10-16 03:32:05 +08:00",
		"UTC+05:30":       "2026-10-16 01:02:05 +05:30",
		"":                "2026-10-15 19:32:05 +00:00",
	} {
		local, off := localTime(at, tz)
		if got := local + " " + off; got != want {
			t.Errorf("%q: %s, want %s", tz, got, want)
		}
	}
	chicago, _ := time.Parse(time.RFC3339, "2026-10-15T14:32:05-05:00")
	if z := cleanZone("Not/AZone", chicago); z != "UTC-05:00" {
		t.Errorf("unknown zone falls back to the offset: %s", z)
	}
	if z := cleanZone("Europe/Berlin", chicago); z != "Europe/Berlin" {
		t.Errorf("IANA zone kept: %s", z)
	}
	if !validRegion("ASIA") || validRegion("Shanghai") {
		t.Error("regions")
	}
}
