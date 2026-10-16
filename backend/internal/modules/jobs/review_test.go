package jobs

import (
	"encoding/json"
	"testing"
)

func TestStepAt(t *testing.T) {
	cases := map[stage]string{
		stageApplied:   stepApplication,
		stageInterview: stepIntro,
		stageTech:      stepTech,
		stageFinal:     stepFinal,
		stageOffer:     stepFinal,
	}
	for s, want := range cases {
		if got := stepAt(s); got != want {
			t.Errorf("stepAt(%s) = %s, want %s", s, got, want)
		}
	}
	if !validStep("tech") || validStep("offer") || validStep("") {
		t.Error("validStep accepts the wrong values")
	}
	if !validIndustry("") || !validIndustry("fintech") || validIndustry("banking") {
		t.Error("validIndustry accepts the wrong values")
	}
}

// A PATCH body tells a left-out field (keep it) from null (clear it).
func TestOptionalFields(t *testing.T) {
	var left, cleared, set appBody
	if err := json.Unmarshal([]byte(`{"stage":"interview"}`), &left); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(`{"ats_score":null,"rejected_step":null}`), &cleared); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(`{"ats_score":82,"rejected_step":"tech"}`), &set); err != nil {
		t.Fatal(err)
	}
	if left.ATSScore.Set || left.RejectedStep.Set {
		t.Error("left-out fields should not be set")
	}
	if !cleared.ATSScore.Set || cleared.ATSScore.V != nil || !cleared.RejectedStep.Set || cleared.RejectedStep.V != nil {
		t.Error("null should be set and empty")
	}
	if !set.ATSScore.Set || set.ATSScore.V == nil || *set.ATSScore.V != 82 || set.RejectedStep.V == nil || *set.RejectedStep.V != "tech" {
		t.Error("values should be read")
	}
}
