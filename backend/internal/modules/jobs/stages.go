package jobs

// stage is where an application stands. "applied" is set when it's captured;
// the rest are set by hand as answers come in.
type stage string

const (
	stageApplied   stage = "applied"
	stageInterview stage = "interview" // first / recruiter interview
	stageTech      stage = "tech"      // technical interview
	stageFinal     stage = "final"     // final round
	stageOffer     stage = "offer"
	stageRejected  stage = "rejected"
)

var stages = []stage{stageApplied, stageInterview, stageTech, stageFinal, stageOffer, stageRejected}

func validStage(s string) bool {
	for _, x := range stages {
		if string(x) == s {
			return true
		}
	}
	return false
}

// Steps a rejection can happen at (rejected_step).
const (
	stepApplication = "application" // application / resume review — no interview yet
	stepIntro       = "intro"       // first (recruiter) interview
	stepTech        = "tech"        // technical interview
	stepFinal       = "final"       // final round
)

var steps = []string{stepApplication, stepIntro, stepTech, stepFinal}

func validStep(s string) bool {
	for _, x := range steps {
		if x == s {
			return true
		}
	}
	return false
}

// stepAt is the rejection step that matches the stage an application was at.
func stepAt(s stage) string {
	switch s {
	case stageInterview:
		return stepIntro
	case stageTech:
		return stepTech
	case stageFinal, stageOffer:
		return stepFinal
	}
	return stepApplication
}

// Industries a resume can be matched to (industry; "" = not set).
var industries = []string{
	"software", "fintech", "ecommerce", "data_ai", "cloud", "cybersecurity", "healthcare", "gaming",
	"education", "media", "telecom", "consulting", "manufacturing", "logistics", "energy", "government", "other",
}

func validIndustry(s string) bool {
	if s == "" {
		return true
	}
	for _, x := range industries {
		if x == s {
			return true
		}
	}
	return false
}
