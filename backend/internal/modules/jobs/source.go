package jobs

import (
	"net/url"
	"regexp"
	"strings"
)

// Recognising where an application was made from the job page URL: job
// boards, applicant-tracking systems (ATS) and, for anything else, "Other"
// grouped by the domain ending (.com, .ai, .io …). Many ATS put the
// company in the URL; boards like LinkedIn put it in the page title.

type source struct {
	Name    string // LinkedIn, Greenhouse, Other …
	Kind    string // board | ats | other
	Domain  string // host without "www."
	TLD     string // ".com", ".io", ".co.uk" …
	Company string
	Title   string
}

// company location in the URL
const (
	fromNone   = iota
	fromPath   // first path segment: boards.greenhouse.io/acme
	fromLabel  // first host label: acme.bamboohr.com
	fromDomain // the site's own domain: careers.acme.com
)

type site struct {
	suffix  string // host suffix to match
	name    string
	kind    string
	company int
}

var sites = []site{
	// job boards
	{"linkedin.com", "LinkedIn", "board", fromNone},
	{"indeed.com", "Indeed", "board", fromNone},
	{"glassdoor.com", "Glassdoor", "board", fromNone},
	{"ziprecruiter.com", "ZipRecruiter", "board", fromNone},
	{"dice.com", "Dice", "board", fromNone},
	{"monster.com", "Monster", "board", fromNone},
	{"wellfound.com", "Wellfound", "board", fromNone},
	{"angel.co", "Wellfound", "board", fromNone},
	{"builtin.com", "Built In", "board", fromNone},
	{"welcometothejungle.com", "Welcome to the Jungle", "board", fromNone},
	{"simplyhired.com", "SimplyHired", "board", fromNone},
	{"zhipin.com", "BOSS直聘", "board", fromNone},
	{"zhaopin.com", "智联招聘", "board", fromNone},
	{"51job.com", "前程无忧", "board", fromNone},
	{"liepin.com", "猎聘", "board", fromNone},
	{"lagou.com", "拉勾", "board", fromNone},
	{"58.com", "58同城", "board", fromNone},
	// applicant-tracking systems
	{"greenhouse.io", "Greenhouse", "ats", fromPath},
	{"lever.co", "Lever", "ats", fromPath},
	{"ashbyhq.com", "Ashby", "ats", fromPath},
	{"myworkdayjobs.com", "Workday", "ats", fromLabel},
	{"myworkdaysite.com", "Workday", "ats", fromLabel},
	{"smartrecruiters.com", "SmartRecruiters", "ats", fromPath},
	{"icims.com", "iCIMS", "ats", fromLabel},
	{"jobvite.com", "Jobvite", "ats", fromPath},
	{"bamboohr.com", "BambooHR", "ats", fromLabel},
	{"workable.com", "Workable", "ats", fromPath},
	{"recruitee.com", "Recruitee", "ats", fromLabel},
	{"teamtailor.com", "Teamtailor", "ats", fromLabel},
	{"breezy.hr", "Breezy HR", "ats", fromLabel},
	{"applytojob.com", "JazzHR", "ats", fromLabel},
	{"rippling.com", "Rippling", "ats", fromPath},
	{"personio.de", "Personio", "ats", fromLabel},
	{"personio.com", "Personio", "ats", fromLabel},
	{"taleo.net", "Taleo", "ats", fromLabel},
	{"oraclecloud.com", "Oracle Recruiting", "ats", fromNone},
	{"successfactors.com", "SAP SuccessFactors", "ats", fromNone},
	{"successfactors.eu", "SAP SuccessFactors", "ats", fromNone},
	{"dover.com", "Dover", "ats", fromPath},
	{"pinpointhq.com", "Pinpoint", "ats", fromLabel},
	{"mokahr.com", "Moka", "ats", fromPath},
}

// detectSource reads the source, company and job title from a job page.
func detectSource(rawURL, pageTitle string) source {
	s := source{Name: "Other", Kind: "other"}
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || u.Host == "" {
		s.Title = cleanTitle(pageTitle, "")
		return s
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	s.Domain, s.TLD = host, tldOf(host)
	segs := strings.FieldsFunc(u.Path, func(r rune) bool { return r == '/' })

	how := fromDomain
	for _, st := range sites {
		if host == st.suffix || strings.HasSuffix(host, "."+st.suffix) {
			s.Name, s.Kind, how = st.name, st.kind, st.company
			break
		}
	}
	// Greenhouse/Lever boards embedded on a company's own careers page
	if s.Kind == "other" {
		switch q := u.Query(); {
		case q.Has("gh_jid"):
			s.Name, s.Kind = "Greenhouse", "ats"
		case q.Has("lever-source") || q.Has("lever-origin"):
			s.Name, s.Kind = "Lever", "ats"
		}
	}

	switch how {
	case fromPath:
		for _, seg := range segs {
			if seg != "embed" && seg != "apply" && seg != "jobs" && seg != "job_app" && seg != "careers" && seg != "app" {
				s.Company = humanize(seg)
				break
			}
		}
	case fromLabel:
		label := strings.Split(host, ".")[0]
		for _, p := range []string{"careers-", "jobs-", "career-"} {
			label = strings.TrimPrefix(label, p)
		}
		if label != "apply" && label != "jobs" && label != "careers" && label != "app" {
			s.Company = humanize(label)
		}
	case fromDomain:
		s.Company = humanize(registrableLabel(host))
	}

	title, company := fromPageTitle(s.Name, pageTitle)
	s.Title = title
	if company != "" && (s.Company == "" || s.Kind == "board") {
		s.Company = company
	}
	return s
}

var cnBoards = map[string]bool{"BOSS直聘": true, "智联招聘": true, "前程无忧": true, "猎聘": true, "拉勾": true, "58同城": true}

var compoundSLD = map[string]bool{"co": true, "com": true, "net": true, "org": true, "gov": true, "edu": true, "ac": true}

// tldOf returns the domain ending, e.g. ".io", ".co.uk", ".com.cn".
func tldOf(host string) string {
	parts := strings.Split(host, ".")
	if len(parts) < 2 {
		return ""
	}
	last := parts[len(parts)-1]
	if len(parts) >= 3 && len(last) == 2 && compoundSLD[parts[len(parts)-2]] {
		return "." + parts[len(parts)-2] + "." + last
	}
	return "." + last
}

// registrableLabel is the name part of the site's domain: careers.acme.co.uk → acme.
func registrableLabel(host string) string {
	parts := strings.Split(host, ".")
	n := len(parts)
	switch {
	case n >= 3 && len(parts[n-1]) == 2 && compoundSLD[parts[n-2]]:
		return parts[n-3]
	case n >= 2:
		return parts[n-2]
	}
	return host
}

var nonWord = regexp.MustCompile(`[-_+]+`)

// humanize turns "acme-labs" into "Acme Labs" (keeps "OpenAI" as is).
func humanize(slug string) string {
	slug, _ = url.PathUnescape(slug)
	words := strings.Fields(nonWord.ReplaceAllString(slug, " "))
	for i, w := range words {
		if w == strings.ToLower(w) && len(w) > 0 {
			words[i] = strings.ToUpper(w[:1]) + w[1:]
		}
	}
	out := strings.Join(words, " ")
	if len(out) > 80 {
		out = out[:80]
	}
	return out
}

var (
	cnSplit        = regexp.MustCompile(`\s*[-_|]\s*`)
	jobAppTitle    = regexp.MustCompile(`(?i)^(?:job )?application for (.+?) at (.+?)$`)
	bossTitle      = regexp.MustCompile(`「(.+?)招聘」_(.+?)招聘`)
	siteSuffix     = regexp.MustCompile(`[-_](?:BOSS直聘|智联招聘|前程无忧|猎聘|拉勾|58同城)[^-_]*$`)
	linkedinHiring = regexp.MustCompile(`^(?:\(\d+\)\s*)?(.+?) hiring (.+?)(?: in .+)? \| LinkedIn$`)
	unreadPrefix   = regexp.MustCompile(`^\(\d+\)\s*`)
	titleSplit     = regexp.MustCompile(`\s+[|–—·]\s+|\s+-\s+`)
	siteWords      = regexp.MustCompile(`(?i)^(linkedin|indeed(\.com)?|glassdoor|careers?|jobs?( at .+)?|job application|apply|application|ziprecruiter|wellfound|boss直聘|智联招聘|前程无忧|猎聘|拉勾|\d+ new messages?)$`)
)

// fromPageTitle extracts the job title (and, for job boards, the company).
func fromPageTitle(siteName, title string) (job, company string) {
	title = strings.TrimSpace(unreadPrefix.ReplaceAllString(strings.TrimSpace(title), ""))
	if title == "" {
		return "", ""
	}
	if m := linkedinHiring.FindStringSubmatch(title); m != nil {
		return trimLen(m[2], 300), trimLen(m[1], 200)
	}
	if m := jobAppTitle.FindStringSubmatch(title); m != nil { // Greenhouse
		return trimLen(m[1], 300), trimLen(m[2], 200)
	}
	if m := bossTitle.FindStringSubmatch(title); m != nil {
		return trimLen(m[1], 300), trimLen(m[2], 200)
	}
	title = siteSuffix.ReplaceAllString(title, "")
	splitter := titleSplit
	if cnBoards[siteName] { // "Java开发工程师-北京某公司"
		splitter = cnSplit
	}
	var parts []string
	for _, p := range splitter.Split(title, -1) {
		if p = strings.TrimSpace(p); p != "" && !siteWords.MatchString(p) {
			parts = append(parts, p)
		}
	}
	if len(parts) == 0 {
		return trimLen(title, 300), ""
	}
	if siteName == "Lever" && len(parts) >= 2 { // "Acme Labs - Platform Engineer"
		return trimLen(parts[1], 300), trimLen(parts[0], 200)
	}
	job = trimLen(parts[0], 300)
	if (siteName == "LinkedIn" || siteName == "Indeed" || siteName == "Glassdoor" || siteName == "Other" || cnBoards[siteName]) && len(parts) >= 2 {
		company = trimLen(parts[1], 200)
	}
	return job, company
}

func cleanTitle(title, siteName string) string {
	job, _ := fromPageTitle(siteName, title)
	return job
}

func trimLen(s string, n int) string {
	s = strings.TrimSpace(s)
	if len(s) > n {
		return s[:n]
	}
	return s
}
