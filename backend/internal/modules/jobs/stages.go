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
