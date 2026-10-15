package jobs

import "testing"

func TestClassify(t *testing.T) {
	for _, c := range []struct {
		subject, snippet string
		want             stage
		ok               bool
	}{
		{"Your application was sent to Acme Corp", "", stageApplied, true},
		{"Thank you for applying to Globex!", "We will review your application", stageApplied, true},
		{"Application received – Senior Go Engineer", "", stageApplied, true},
		{"Update on your application", "Unfortunately, we have decided to move forward with other candidates.", stageRejected, true},
		{"Your application to Initech", "After careful consideration, we regret to inform you", stageRejected, true},
		{"Interview invitation – Backend Engineer", "", stageInterview, true},
		{"Thanks for applying to Hooli", "If selected, we'll invite you to an interview", stageApplied, true},
		{"Offer letter – Hooli", "", stageOffer, true},
		{"感谢您的申请", "", stageApplied, true},
		{"面试邀请：Java开发工程师", "", stageInterview, true},
		{"很遗憾，您的简历未能通过筛选", "", stageRejected, true},
		{"Special offer: 50% off", "Shop now", "", false},
		{"Your job application app has an update", "Install the new version", "", false},
	} {
		got, ok := classify(c.subject, c.snippet)
		if got != c.want || ok != c.ok {
			t.Errorf("%q: got %q %v, want %q %v", c.subject, got, ok, c.want, c.ok)
		}
	}
}

func TestCompanyAndSource(t *testing.T) {
	for _, c := range []struct{ subject, from, company, source string }{
		{"Your application was sent to Acme Corp", "LinkedIn <jobs-noreply@linkedin.com>", "Acme Corp", "LinkedIn"},
		{"Thank you for applying to Globex!", "Globex Careers <no-reply@greenhouse.io>", "Globex", "Greenhouse"},
		{"Your application to Initech for Senior Engineer", "noreply@myworkday.com", "Initech", "Workday"},
		{"Stripe - Application received", "Stripe <jobs@stripe.com>", "Stripe", "Email"},
		{"Application received", "Talent Team <talent@umbrella.io>", "Umbrella", "Email"},
		{"Interview with Hooli for Backend Engineer", "recruiter@hooli.com", "Hooli", "Email"},
		{"投递成功", "BOSS直聘 <noreply@zhipin.com>", "", "BOSS直聘"},
	} {
		if got := companyOf(c.subject, c.from); got != c.company {
			t.Errorf("company(%q, %q) = %q, want %q", c.subject, c.from, got, c.company)
		}
		if got := sourceOf(c.from); got != c.source {
			t.Errorf("source(%q) = %q, want %q", c.from, got, c.source)
		}
	}
}
