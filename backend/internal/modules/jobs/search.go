package jobs

import (
	"regexp"
	"strings"
)

// The applications search. Every word of the query has to appear somewhere in
// the application (company, title, domain, email subject, URL, sender or
// source), as part of a word or not, so "payloc engineer" finds Paylocity's
// Software Engineer. A pasted link also matches the stored URL loosely: with or
// without https:// and www., a trailing slash or a #fragment, and either one
// containing the other (a link copied with extra tracking parameters still finds
// the application, and so does a piece of a link).

// searchText is what the words are matched against, one string per application.
const searchText = `concat_ws(' ', a.company, a.title, a.domain, a.subject, a.url, a.from_addr, a.source)`

// urlKey is the stored URL in the same form as normalizeURL's result.
const urlKey = `rtrim(split_part(regexp_replace(lower(a.url), '^[a-z][a-z0-9+.-]*://(www\.)?', ''), '#', 1), '/')`

// searchCond matches $3 (the word patterns) or $8 (the normalized link).
const searchCond = `(cardinality($3::text[]) = 0
	OR ` + searchText + ` ILIKE ALL ($3::text[])
	OR ($8 <> '' AND a.url <> '' AND (
		strpos(` + urlKey + `, $8) > 0
		-- the stored link inside the pasted one (the pasted one has extra parameters)
		OR (length(` + urlKey + `) >= 8 AND strpos($8, ` + urlKey + `) > 0)
		-- same page, different parameters: the stored path (when it carries a job id) inside the pasted link
		OR (rtrim(split_part(` + urlKey + `, '?', 1), '/') ~ '[0-9]{4,}' AND strpos($8, rtrim(split_part(` + urlKey + `, '?', 1), '/')) > 0))))`

var (
	schemeRe = regexp.MustCompile(`^[a-z][a-z0-9+.-]*://`)
	likeEsc  = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
)

// searchQuery splits the query into ILIKE patterns, one per word, and, when
// the query looks like a link, returns it normalized for the URL match.
func searchQuery(q string) (patterns []string, link string) {
	words := strings.Fields(q)
	patterns = make([]string, 0, len(words))
	for _, w := range words {
		patterns = append(patterns, "%"+likeEsc.Replace(w)+"%")
	}
	if len(words) == 1 && looksLikeURL(words[0]) {
		link = normalizeURL(words[0])
	}
	return patterns, link
}

func looksLikeURL(s string) bool {
	s = strings.ToLower(s)
	return schemeRe.MatchString(s) || strings.HasPrefix(s, "www.") || (strings.Contains(s, "/") && strings.Contains(s, "."))
}

// normalizeURL: lower case, no scheme, no www., no #fragment, no trailing slash.
func normalizeURL(s string) string {
	s = schemeRe.ReplaceAllString(strings.ToLower(s), "")
	s = strings.TrimPrefix(s, "www.")
	if i := strings.IndexByte(s, '#'); i >= 0 {
		s = s[:i]
	}
	return strings.TrimRight(s, "/")
}
