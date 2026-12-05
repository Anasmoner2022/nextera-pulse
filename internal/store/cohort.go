package store

import (
	"context"
	"time"

	"github.com/lib/pq"
)

// CohortTeam is a 01Edu project group stored from the live sync.
type CohortTeam struct {
	SourceGroupID int64
	Path          string
	Status        string
	CaptainLogins []string
	CreatedAt     time.Time
	UpdatedAt     time.Time
	Members       []CohortTeamMember
}

// CohortTeamMember is a person on a project group.
type CohortTeamMember struct {
	StudentID    int64
	Login        string
	SourceUserID int64
}

// StudentAudit is a 01Edu audit involving a learner.
type StudentAudit struct {
	SourceAuditID int64
	GroupID       int64
	Grade         float64
	CreatedAt     time.Time
	AuditorLogin  string
	AuditeeLogin  string
	GroupPath     string
}

// ListCohortTeams returns project groups for a curriculum event, newest path first.
func (db *DB) ListCohortTeams(ctx context.Context, eventID, limit int) ([]CohortTeam, error) {
	if limit <= 0 {
		limit = 200
	}
	rows, err := db.QueryContext(ctx, db.Rebind(`SELECT source_group_id, COALESCE(path, ''), COALESCE(status, ''), COALESCE(captain_logins, '{}'), created_at, updated_at
		FROM learning_groups WHERE event_id = ? ORDER BY path, source_group_id LIMIT ?`), eventID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var teams []CohortTeam
	ids := make([]int64, 0)
	index := map[int64]int{}
	for rows.Next() {
		var team CohortTeam
		var captains pq.StringArray
		var created, updated FlexibleTime
		if err := rows.Scan(&team.SourceGroupID, &team.Path, &team.Status, &captains, &created, &updated); err != nil {
			return nil, err
		}
		team.CaptainLogins = []string(captains)
		if team.CaptainLogins == nil {
			team.CaptainLogins = []string{}
		}
		team.CreatedAt = created.Time
		team.UpdatedAt = updated.Time
		team.Members = []CohortTeamMember{}
		index[team.SourceGroupID] = len(teams)
		ids = append(ids, team.SourceGroupID)
		teams = append(teams, team)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(ids) == 0 {
		return []CohortTeam{}, nil
	}

	memberRows, err := db.QueryContext(ctx, `SELECT group_id, COALESCE(student_id, 0), COALESCE(login, ''), source_user_id
		FROM learning_group_members WHERE group_id = ANY($1) ORDER BY login`, pq.Array(ids))
	if err != nil {
		return nil, err
	}
	defer memberRows.Close()
	for memberRows.Next() {
		var member CohortTeamMember
		var groupID int64
		if err := memberRows.Scan(&groupID, &member.StudentID, &member.Login, &member.SourceUserID); err != nil {
			return nil, err
		}
		i, ok := index[groupID]
		if !ok {
			continue
		}
		teams[i].Members = append(teams[i].Members, member)
	}
	return teams, memberRows.Err()
}

// ListStudentAudits returns audits where the student is auditor, auditee, or a group member.
func (db *DB) ListStudentAudits(ctx context.Context, studentID int64, limit int) ([]StudentAudit, error) {
	if limit <= 0 {
		limit = 200
	}
	var login string
	if err := db.QueryRowContext(ctx, db.Rebind(`SELECT COALESCE(login, '') FROM students WHERE id = ?`), studentID).Scan(&login); err != nil {
		return nil, err
	}
	rows, err := db.QueryContext(ctx, db.Rebind(`SELECT source_audit_id, COALESCE(group_id, 0), COALESCE(grade, 0), COALESCE(auditor_login, ''), COALESCE(auditee_login, ''), COALESCE(group_path, ''), COALESCE(created_at, audited_at)
		FROM learning_audits
		WHERE lower(auditor_login) = lower(?)
		   OR lower(auditee_login) = lower(?)
		   OR group_id IN (SELECT group_id FROM learning_group_members WHERE student_id = ?)
		ORDER BY COALESCE(created_at, audited_at) DESC NULLS LAST, source_audit_id DESC
		LIMIT ?`), login, login, studentID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []StudentAudit{}
	for rows.Next() {
		var a StudentAudit
		var created FlexibleTime
		if err := rows.Scan(&a.SourceAuditID, &a.GroupID, &a.Grade, &a.AuditorLogin, &a.AuditeeLogin, &a.GroupPath, &created); err != nil {
			return nil, err
		}
		a.CreatedAt = created.Time
		out = append(out, a)
	}
	return out, rows.Err()
}
