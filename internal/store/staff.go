package store

import (
	"context"
	"database/sql"
	"strings"
)

// StaffMember is a student whose 01Edu role maps to a Pulse workspace role.
type StaffMember struct {
	StudentID    int64  `json:"studentId"`
	SourceUserID int64  `json:"sourceUserId"`
	Login        string `json:"login"`
	DisplayName  string `json:"displayName"`
	Email        string `json:"email"`
	SourceRole   string `json:"sourceRole"`
	PulseRole    string `json:"pulseRole"`
}

// ListStaff returns 01Edu admins mapped onto Pulse roles.
// "admin campus" is a mentor. "admin" is a project manager.
// The export has no student-to-mentor link, so this does not invent assignments.
func (db *DB) ListStaff(ctx context.Context) ([]StaffMember, error) {
	rows, err := db.QueryContext(ctx, `SELECT id, source_user_id, login, COALESCE(first_name, ''), COALESCE(last_name, ''), COALESCE(email, ''), COALESCE(source_role, '')
		FROM students
		WHERE source_role IN ('admin', 'admin campus')
		ORDER BY source_role, login`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var staff []StaffMember
	for rows.Next() {
		var member StaffMember
		var firstName, lastName string
		if err := rows.Scan(&member.StudentID, &member.SourceUserID, &member.Login, &firstName, &lastName, &member.Email, &member.SourceRole); err != nil {
			return nil, err
		}
		member.DisplayName = strings.TrimSpace(firstName + " " + lastName)
		if member.DisplayName == "" {
			member.DisplayName = member.Login
		}
		member.PulseRole = PulseRoleFor(member.SourceRole)
		staff = append(staff, member)
	}
	return staff, rows.Err()
}

// PulseRoleFor maps a 01Edu user.role onto the dashboard role.
// "admin campus" is a mentor, "admin" is a project manager, and every other role is a student.
func PulseRoleFor(sourceRole string) string {
	switch strings.TrimSpace(sourceRole) {
	case "admin campus":
		return "mentor"
	case "admin":
		return "manager"
	default:
		return "student"
	}
}

// FindIdentityByLogin returns the 01Edu person for a login or email.
// The same person is the dashboard account. There is no separate password or permission record.
func (db *DB) FindIdentityByLogin(ctx context.Context, login string) (*StaffMember, error) {
	login = strings.TrimSpace(strings.TrimPrefix(login, "@"))
	if login == "" {
		return nil, nil
	}
	var member StaffMember
	var firstName, lastName string
	query := db.Rebind(`SELECT id, source_user_id, login, COALESCE(first_name, ''), COALESCE(last_name, ''), COALESCE(email, ''), COALESCE(source_role, '')
		FROM students
		WHERE lower(login) = lower(?) OR lower(COALESCE(email, '')) = lower(?)
		LIMIT 1`)
	err := db.QueryRowContext(ctx, query, login, login).Scan(&member.StudentID, &member.SourceUserID, &member.Login, &firstName, &lastName, &member.Email, &member.SourceRole)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	member.DisplayName = strings.TrimSpace(firstName + " " + lastName)
	if member.DisplayName == "" {
		member.DisplayName = member.Login
	}
	member.PulseRole = PulseRoleFor(member.SourceRole)
	return &member, nil
}

func finishIdentity(member *StaffMember, firstName, lastName string) *StaffMember {
	member.DisplayName = strings.TrimSpace(firstName + " " + lastName)
	if member.DisplayName == "" {
		member.DisplayName = member.Login
	}
	member.PulseRole = PulseRoleFor(member.SourceRole)
	return member
}

// FindIdentityByPulseRole returns one synced 01Edu person for that dashboard role.
func (db *DB) FindIdentityByPulseRole(ctx context.Context, pulseRole string) (*StaffMember, error) {
	var roleClause string
	switch strings.TrimSpace(strings.ToLower(pulseRole)) {
	case "manager":
		roleClause = `s.source_role = 'admin'`
	case "mentor":
		roleClause = `s.source_role = 'admin campus'`
	case "student":
		roleClause = `s.source_role NOT IN ('admin', 'admin campus')`
	default:
		return nil, nil
	}
	query := db.Rebind(`SELECT s.id, s.source_user_id, s.login, COALESCE(s.first_name, ''), COALESCE(s.last_name, ''), COALESCE(s.email, ''), COALESCE(s.source_role, '')
		FROM students s
		LEFT JOIN student_events se ON se.student_id = s.id
		WHERE ` + roleClause + `
		ORDER BY CASE WHEN se.student_id IS NULL THEN 1 ELSE 0 END, s.login
		LIMIT 1`)
	var member StaffMember
	var firstName, lastName string
	err := db.QueryRowContext(ctx, query).Scan(&member.StudentID, &member.SourceUserID, &member.Login, &firstName, &lastName, &member.Email, &member.SourceRole)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return finishIdentity(&member, firstName, lastName), nil
}
