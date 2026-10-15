package jobs

import (
	"net/mail"
	"regexp"
	"strings"
)

// Recognising job-application emails: confirmations, interview invitations,
// rejections and offers, in English and Chinese, plus the company and the
// job board / applicant-tracking system they came through.

// searchWords narrow the mailbox search to likely subjects; classify decides.
var searchWords = []string{"application", "applying", "applied", "candidacy", "interview", "offer", "申请", "投递", "面试", "录用"}

type stage string

const (
	stageApplied   stage = "applied"
	stageInterview stage = "interview"
	stageRejected  stage = "rejected"
	stageOffer     stage = "offer"
)

var stages = []stage{stageApplied, stageInterview, stageRejected, stageOffer}

func validStage(s string) bool {
	for _, x := range stages {
		if string(x) == s {
			return true
		}
	}
	return false
}

var (
	offerRe     = regexp.MustCompile(`(?i)offer letter|pleased to offer|job offer|extend(?:ing)? (?:you )?an offer|offer of employment|录用通知|录取通知|offer通知|发放offer`)
	rejectRe    = regexp.MustCompile(`(?i)unfortunately|not (?:to )?(?:be )?mov(?:e|ing) forward|decided to (?:move forward|proceed|pursue) with other|other candidates|regret to inform|will not be (?:moving|proceeding)|position has been filled|not been selected|not selected|no longer under consideration|很遗憾|未能通过|不合适|暂不匹配|未通过`)
	interviewRe = regexp.MustCompile(`(?i)interview|phone screen|schedule a (?:call|chat|meeting)|availability for a|面试|邀请您参加`)
	appliedRe   = regexp.MustCompile(`(?i)thank(?:s| you) for (?:applying|your application|submitting your application)|application (?:has been |was )?(?:received|submitted|sent)|received your application|your application (?:to|for|at|with)|applied (?:to|for)|applying (?:to|for|at)|candidacy|申请已收到|投递成功|已投递|感谢您的申请|简历已投递|已成功申请`)
)

// classify decides whether an email is about a job application and which
// stage it shows. The subject counts most; the preview text may only
// confirm an application, a rejection or an offer (an "interview" mention
// in the body is often "we may invite you to an interview").
func classify(subject, snippet string) (stage, bool) {
	st, ok := stage(""), false
	for _, c := range []struct {
		re *regexp.Regexp
		st stage
	}{{offerRe, stageOffer}, {rejectRe, stageRejected}, {interviewRe, stageInterview}, {appliedRe, stageApplied}} {
		if c.re.MatchString(subject) {
			st, ok = c.st, true
			break
		}
	}
	// "Your application to X" is used for confirmations and rejections alike:
	// an offer or rejection in the text wins over an "applied" subject
	if !ok || st == stageApplied {
		switch {
		case offerRe.MatchString(snippet):
			return stageOffer, true
		case rejectRe.MatchString(snippet):
			return stageRejected, true
		case !ok && appliedRe.MatchString(snippet):
			return stageApplied, true
		}
	}
	return st, ok
}

// boards maps sender domains to job boards and applicant-tracking systems.
var boards = []struct{ match, name string }{
	{"linkedin", "LinkedIn"}, {"indeed", "Indeed"}, {"glassdoor", "Glassdoor"}, {"ziprecruiter", "ZipRecruiter"},
	{"greenhouse", "Greenhouse"}, {"lever.co", "Lever"}, {"workday", "Workday"}, {"myworkday", "Workday"},
	{"smartrecruiters", "SmartRecruiters"}, {"ashbyhq", "Ashby"}, {"icims", "iCIMS"}, {"jobvite", "Jobvite"},
	{"bamboohr", "BambooHR"}, {"workable", "Workable"}, {"recruitee", "Recruitee"}, {"teamtailor", "Teamtailor"},
	{"wellfound", "Wellfound"}, {"angel.co", "Wellfound"}, {"dice.com", "Dice"}, {"monster", "Monster"},
	{"zhipin", "BOSS直聘"}, {"zhaopin", "智联招聘"}, {"51job", "前程无忧"}, {"liepin", "猎聘"}, {"lagou", "拉勾"},
}

func parseFrom(from string) (name, domain string) {
	if a, err := mail.ParseAddress(from); err == nil {
		name = a.Name
		if i := strings.LastIndex(a.Address, "@"); i >= 0 {
			domain = strings.ToLower(a.Address[i+1:])
		}
		return
	}
	if i := strings.LastIndex(from, "@"); i >= 0 {
		domain = strings.ToLower(strings.Trim(from[i+1:], "> "))
	}
	return strings.TrimSpace(strings.Split(from, "<")[0]), domain
}

// sourceOf names the job board / ATS from the sender, or "Email".
func sourceOf(from string) string {
	_, domain := parseFrom(from)
	for _, b := range boards {
		if strings.Contains(domain, b.match) {
			return b.name
		}
	}
	return "Email"
}

var companyPatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)your application (?:was|has been) sent to (.+)`),
	regexp.MustCompile(`(?i)thank(?:s| you) for (?:applying|your application|your interest)(?: in a role)? (?:to|at|with|in) (.+?)(?:\s+for\s+|\s+[-–|]\s+|[!.]|$)`),
	regexp.MustCompile(`(?i)your application (?:to|at|with) (.+?)(?:\s+for\s+|\s+[-–|]\s+|[!.]|$)`),
	regexp.MustCompile(`(?i)(?:interview|offer) (?:with|from|at) (.+?)(?:\s+for\s+|\s+[-–|]\s+|[!.]|$)`),
	regexp.MustCompile(`(?i)^(.+?)\s+[-–|:]\s+(?:application|thank|your application|interview)`),
	regexp.MustCompile(`感谢您(?:申请|投递)(.+?)(?:的|[!！。]|$)`),
}

var senderNoise = regexp.MustCompile(`(?i)\b(?:careers?|recruit(?:ing|ment|er)?|talent(?: acquisition)?|hiring|jobs?|hr|people|team|no-?reply|notifications?|via linkedin|applications?)\b`)

// companyOf guesses the company from the subject, then from the sender.
func companyOf(subject, from string) string {
	for _, re := range companyPatterns {
		if m := re.FindStringSubmatch(subject); m != nil {
			if c := tidyCompany(m[1]); c != "" {
				return c
			}
		}
	}
	name, domain := parseFrom(from)
	if n := tidyCompany(senderNoise.ReplaceAllString(name, "")); n != "" && !isBoardName(n) {
		return n
	}
	for _, b := range boards { // the board's own domain says nothing about the employer
		if strings.Contains(domain, b.match) {
			return ""
		}
	}
	parts := strings.Split(domain, ".")
	if len(parts) >= 2 {
		d := parts[len(parts)-2]
		if d != "gmail" && d != "outlook" && d != "hotmail" && d != "qq" && d != "163" {
			return strings.ToUpper(d[:1]) + d[1:]
		}
	}
	return ""
}

// isBoardName reports whether a sender name is the job board itself.
func isBoardName(n string) bool {
	for _, b := range boards {
		if strings.EqualFold(n, b.name) || strings.Contains(strings.ToLower(n), strings.ToLower(b.name)) {
			return true
		}
	}
	return false
}

func tidyCompany(s string) string {
	s = strings.TrimSpace(strings.Trim(strings.TrimSpace(s), "!.,:;\"'“”·-–|"))
	s = strings.Join(strings.Fields(s), " ")
	if len(s) < 2 || len(s) > 80 {
		return ""
	}
	return s
}
