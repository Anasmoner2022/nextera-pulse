package httpapi

import (
	"testing"
	"time"

	"nextera-pulse/internal/model"
	pulsesync "nextera-pulse/internal/sync"
)

func TestResolveCohortUsesTheConfiguredProgram(t *testing.T) {
	def := pulsesync.DefaultProgram()
	cohort, event, ok := def.ResolveCohort(pulsesync.DefaultEventID)
	if !ok || cohort != def.DefaultCohortID() || event != pulsesync.DefaultEventID {
		t.Fatalf("default event should select the pilot cohort, got cohort=%d event=%d ok=%v", cohort, event, ok)
	}
	if _, _, ok := def.ResolveCohort(99); ok {
		t.Fatal("unknown id should not resolve")
	}
	custom := pulsesync.LiveCycleConfig{EventID: 120, Cohorts: []pulsesync.CohortLabel{{ID: 7, Label: "Cohort Seven"}, {ID: 8, Label: "Cohort Eight"}}}
	for path, want := range map[int]int{120: 7, 7: 7, 8: 8} {
		cohort, event, ok := custom.ResolveCohort(path)
		if !ok || cohort != want || event != 120 {
			t.Errorf("custom %d -> cohort=%d event=%d ok=%v, want %d/120", path, cohort, event, ok, want)
		}
	}
	if _, _, ok := custom.ResolveCohort(pulsesync.DefaultEventID); ok {
		t.Error("the default event must not resolve when another event is configured")
	}
}

func TestMentorStudentsResponseMapsPaceContract(t *testing.T) {
	enrolled := time.Date(2026, 6, 1, 8, 0, 0, 0, time.UTC)
	payload := mentorStudentsResponse(120, 7, "Cohort Seven", []model.StudentPaceView{{
		ID:        12,
		Login:     "nour.ahmed",
		FirstName: "Nour",
		LastName:  "Ahmed",
		Pace: model.PaceMetrics{
			EnrolledAt:        enrolled,
			ActiveProgramDays: 40,
			CurriculumMonth:   2,
			ActualLevel:       4,
			Status:            "ONBOARDING",
			Reasons:           []string{"ONBOARDING", "PACE_BELOW_MINIMUM"},
		},
	}}, time.Date(2026, 11, 9, 0, 0, 0, 0, time.UTC), Principal{Role: roleManager, StudentID: 1}, studentScope{all: true})

	if payload.EventID != 120 || payload.CohortID != 7 || payload.CohortName != "Cohort Seven" {
		t.Fatalf("unexpected envelope: %+v", payload)
	}
	if len(payload.Students) != 1 {
		t.Fatalf("expected one student, got %d", len(payload.Students))
	}
	row := payload.Students[0]
	if row.StudentID != 12 || row.DisplayName != "Nour Ahmed" || row.EnrolledAt != "2026-06-01" {
		t.Fatalf("identity mapping failed: %+v", row)
	}
	if row.PaceStatus != "NOT_MEASURABLE" || row.SourceStatus != "active" {
		t.Fatalf("status mapping failed: %+v", row)
	}
	if len(row.HealthReasonCodes) != 2 || row.HealthReasonCodes[0] != "NO_TIMELINE" || row.HealthReasonCodes[1] != "BELOW_MINIMUM_LEVEL" {
		t.Fatalf("reason mapping failed: %+v", row.HealthReasonCodes)
	}
	if !row.CanFollowUp {
		t.Fatal("manager should be able to follow up")
	}
}

func TestMentorStudentsResponseRedactsClassmatesForStudents(t *testing.T) {
	dob := time.Date(2004, 6, 15, 0, 0, 0, 0, time.UTC)
	payload := mentorStudentsResponse(97, 4, "Pilot", []model.StudentPaceView{
		{ID: 4, Login: "me", Phone: "+201004", DateOfBirth: &dob, SourceStatus: "active", Pace: model.PaceMetrics{Reasons: []string{"PACE_BELOW_MINIMUM"}}},
		{ID: 5, Login: "peer", Phone: "+201005", DateOfBirth: &dob, SourceStatus: "active", Pace: model.PaceMetrics{Reasons: []string{"PACE_BELOW_MINIMUM"}}},
	}, time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC), Principal{Role: roleStudent, StudentID: 4}, studentScope{ids: map[int64]bool{4: true}})
	if len(payload.Students) != 2 {
		t.Fatalf("want whole cohort, got %d", len(payload.Students))
	}
	self, peer := payload.Students[0], payload.Students[1]
	if self.Age == nil || *self.Age != 22 || self.CanFollowUp || self.Phone != "+201004" {
		t.Fatalf("self %+v", self)
	}
	if peer.Age != nil || peer.SourceStatus != "" || len(peer.HealthReasonCodes) != 0 || peer.CanFollowUp {
		t.Fatalf("peer should be redacted: %+v", peer)
	}
	if peer.Phone != "+201005" {
		t.Fatalf("peer phone must stay %q", peer.Phone)
	}
}
