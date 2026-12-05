package httpapi

import (
	"net/http"
	"testing"
)

func TestCohortStudentsExposePhoneAgeAndFollowUp(t *testing.T) {
	api := newTestAPI(t)
	if err := api.db.SeedCurriculumTimeline(t.Context(), 97); err != nil {
		t.Fatal(err)
	}

	manager := decode[struct {
		Students []struct {
			Login       string `json:"login"`
			Phone       string `json:"phone"`
			Age         *int   `json:"age"`
			CanFollowUp bool   `json:"canFollowUp"`
		} `json:"students"`
	}](t, api.do("GET", "/api/v1/cohorts/97/students", "", api.cookieFor(managerID)))
	if len(manager.Students) != 3 {
		t.Fatalf("manager students %d", len(manager.Students))
	}
	byLogin := map[string]struct {
		Phone       string
		Age         *int
		CanFollowUp bool
	}{}
	for _, row := range manager.Students {
		byLogin[row.Login] = struct {
			Phone       string
			Age         *int
			CanFollowUp bool
		}{row.Phone, row.Age, row.CanFollowUp}
		if !row.CanFollowUp {
			t.Errorf("manager cannot follow up %s", row.Login)
		}
	}
	if byLogin["learner.a"].Phone != "+201004" || byLogin["learner.a"].Age == nil || *byLogin["learner.a"].Age != 22 {
		t.Fatalf("learner.a contact %+v", byLogin["learner.a"])
	}

	mentor := decode[struct {
		Students []struct {
			Login       string `json:"login"`
			CanFollowUp bool   `json:"canFollowUp"`
		} `json:"students"`
	}](t, api.do("GET", "/api/v1/cohorts/97/students", "", api.cookieFor(mentorAID)))
	follow := map[string]bool{}
	for _, row := range mentor.Students {
		follow[row.Login] = row.CanFollowUp
	}
	if !follow["learner.a"] || follow["learner.b"] || follow["learner.c"] {
		t.Fatalf("mentor follow-up %v", follow)
	}

	classmate := decode[struct {
		Students []struct {
			Login             string   `json:"login"`
			Phone             string   `json:"phone"`
			Age               *int     `json:"age"`
			SourceStatus      string   `json:"sourceStatus"`
			HealthReasonCodes []string `json:"healthReasonCodes"`
			CanFollowUp       bool     `json:"canFollowUp"`
		} `json:"students"`
	}](t, api.do("GET", "/api/v1/cohorts/97/students", "", api.cookieFor(learnerCID)))
	for _, row := range classmate.Students {
		if row.CanFollowUp {
			t.Errorf("student follow-up on %s", row.Login)
		}
		if row.Login == "learner.c" {
			continue
		}
		if row.Age != nil || row.SourceStatus != "" || len(row.HealthReasonCodes) != 0 {
			t.Errorf("classmate %s not redacted: %+v", row.Login, row)
		}
		if row.Login == "learner.a" && row.Phone != "+201004" {
			t.Errorf("classmate phone dropped")
		}
	}
}

func TestCohortTeamsHistoryAuditsAndTimeline(t *testing.T) {
	api := newTestAPI(t)
	ctx := t.Context()
	if err := api.db.SeedCurriculumTimeline(ctx, 97); err != nil {
		t.Fatal(err)
	}
	if _, err := api.db.ExecContext(ctx, `INSERT INTO learning_groups (source_group_id, event_id, path, status, captain_login, captain_logins)
		VALUES (9, 97, '/cairo/module/ascii-art', 'finished', 'learner.a', '{learner.a}')`); err != nil {
		t.Fatal(err)
	}
	if _, err := api.db.ExecContext(ctx, `INSERT INTO learning_group_members (group_id, source_user_id, student_id, login) VALUES
		(9, 104, 4, 'learner.a'), (9, 105, 5, 'learner.b')`); err != nil {
		t.Fatal(err)
	}
	if _, err := api.db.ExecContext(ctx, `INSERT INTO learning_audits (source_audit_id, group_id, auditor_login, auditee_login, group_path, grade, created_at)
		VALUES (21, 9, 'learner.a', 'learner.b', '/cairo/module/ascii-art', 1.1, '2026-02-01T00:00:00Z')`); err != nil {
		t.Fatal(err)
	}
	if _, err := api.db.ExecContext(ctx, `INSERT INTO student_source_records (source_record_id, student_id, type_name, start_at, message)
		VALUES (77, 5, 'blocked-long', '2026-01-10T00:00:00Z', 'paused')`); err != nil {
		t.Fatal(err)
	}

	student := api.cookieFor(learnerCID)
	teams := decode[struct {
		Teams []struct {
			Status  string `json:"status"`
			Path    string `json:"path"`
			Members []struct {
				Login     string `json:"login"`
				StudentID int64  `json:"studentId"`
			} `json:"members"`
		} `json:"teams"`
	}](t, api.do("GET", "/api/v1/cohorts/97/teams", "", student))
	if len(teams.Teams) != 1 || teams.Teams[0].Status != "Succeeded" || teams.Teams[0].Path != "/cairo/module/ascii-art" {
		t.Fatalf("teams %+v", teams.Teams)
	}
	if len(teams.Teams[0].Members) != 2 {
		t.Fatalf("members %+v", teams.Teams[0].Members)
	}

	history := decode[struct {
		Records []struct {
			TypeName string `json:"typeName"`
			Message  string `json:"message"`
		} `json:"records"`
	}](t, api.do("GET", "/api/v1/students/5/history", "", student))
	if len(history.Records) != 1 || history.Records[0].TypeName != "blocked-long" {
		t.Fatalf("history %+v", history.Records)
	}

	audits := decode[struct {
		Audits []struct {
			AuditeeLogin string  `json:"auditeeLogin"`
			Grade        float64 `json:"grade"`
		} `json:"audits"`
	}](t, api.do("GET", "/api/v1/students/5/audits", "", student))
	if len(audits.Audits) != 1 || audits.Audits[0].AuditeeLogin != "learner.b" || audits.Audits[0].Grade != 1.1 {
		t.Fatalf("audits %+v", audits.Audits)
	}

	timeline := decode[struct {
		EventID int `json:"eventId"`
		Months  []struct {
			Month int `json:"month"`
		} `json:"months"`
	}](t, api.do("GET", "/api/v1/program/timeline", "", student))
	if timeline.EventID != 97 || len(timeline.Months) == 0 {
		t.Fatalf("timeline %+v", timeline)
	}

	if rec := api.do("GET", "/api/v1/students/999/history", "", student); rec.Code != http.StatusNotFound {
		t.Errorf("unknown history = %d", rec.Code)
	}
	if rec := api.do("GET", "/api/v1/students/999/audits", "", student); rec.Code != http.StatusNotFound {
		t.Errorf("unknown audits = %d", rec.Code)
	}
}
