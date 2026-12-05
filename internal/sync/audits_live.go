package sync

import (
	"context"
	"database/sql"
	"strings"

	"nextera-pulse/internal/store"
	"nextera-pulse/internal/zeroone"
)

func applyAudits(ctx context.Context, db *store.DB, audits []zeroone.LiveAudit) (applied, students int, err error) {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{})
	if err != nil {
		return 0, 0, err
	}
	defer tx.Rollback()

	byLogin, err := personByLogin(ctx, tx)
	if err != nil {
		return 0, 0, err
	}

	upsert := db.Rebind(`INSERT INTO learning_audits (source_audit_id, group_id, auditor_login, auditee_login, group_path, grade, closure_type, audited_at, created_at)
		VALUES (?, ?, ?, ?, ?, ?, '', ?, ?)
		ON CONFLICT (source_audit_id) DO UPDATE SET
			group_id = EXCLUDED.group_id,
			auditor_login = EXCLUDED.auditor_login,
			auditee_login = EXCLUDED.auditee_login,
			group_path = EXCLUDED.group_path,
			grade = EXCLUDED.grade,
			audited_at = EXCLUDED.audited_at,
			created_at = EXCLUDED.created_at`)

	seen := map[int64]bool{}
	for _, audit := range audits {
		if audit.ID <= 0 {
			continue
		}
		auditor := loginOf(audit.Auditor)
		auditee := loginOf(audit.Auditee)
		path := ""
		if audit.Group != nil {
			path = strings.TrimSpace(audit.Group.Path)
		}
		created := store.ParseFlexibleTime(audit.CreatedAt)
		var groupID any
		if audit.GroupID > 0 {
			groupID = audit.GroupID
		}
		if _, err := tx.ExecContext(ctx, upsert, audit.ID, groupID, auditor, auditee, path, audit.Grade,
			store.NullableTime(created), store.NullableTime(created)); err != nil {
			return 0, 0, err
		}
		applied++
		if id, ok := byLogin[strings.ToLower(auditor)]; ok {
			seen[id] = true
		}
		if id, ok := byLogin[strings.ToLower(auditee)]; ok {
			seen[id] = true
		}
	}
	return applied, len(seen), tx.Commit()
}

func personByLogin(ctx context.Context, tx *sql.Tx) (map[string]int64, error) {
	rows, err := tx.QueryContext(ctx, `SELECT id, lower(login) FROM students WHERE TRIM(login) <> ''`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int64{}
	for rows.Next() {
		var id int64
		var login string
		if err := rows.Scan(&id, &login); err != nil {
			return nil, err
		}
		out[login] = id
	}
	return out, rows.Err()
}

func loginOf(user *struct {
	Login string `json:"login"`
}) string {
	if user == nil {
		return ""
	}
	return strings.TrimSpace(user.Login)
}
