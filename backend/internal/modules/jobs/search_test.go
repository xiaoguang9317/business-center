package jobs

import (
	"slices"
	"testing"
)

func TestSearchQuery(t *testing.T) {
	cases := []struct {
		q        string
		patterns []string
		link     string
	}{
		{"", []string{}, ""},
		{"  paylocity  ", []string{"%paylocity%"}, ""},
		{"payloc engineer", []string{"%payloc%", "%engineer%"}, ""},
		{"50%_off", []string{`%50\%\_off%`}, ""},
		{"https://www.Greenhouse.io/acme/jobs/4012345?gh_src=x#apply", []string{"%https://www.Greenhouse.io/acme/jobs/4012345?gh\\_src=x#apply%"}, "greenhouse.io/acme/jobs/4012345?gh_src=x"},
		{"www.linkedin.com/jobs/view/3998877/", []string{"%www.linkedin.com/jobs/view/3998877/%"}, "linkedin.com/jobs/view/3998877"},
		{"jobs.lever.co/acme", []string{"%jobs.lever.co/acme%"}, "jobs.lever.co/acme"},
		{"lever.co", []string{"%lever.co%"}, ""}, // a bare domain is plain text: it already matches as a substring
	}
	for _, c := range cases {
		p, l := searchQuery(c.q)
		if !slices.Equal(p, c.patterns) || l != c.link {
			t.Errorf("searchQuery(%q) = %q, %q; want %q, %q", c.q, p, l, c.patterns, c.link)
		}
	}
}
