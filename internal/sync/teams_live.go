package sync

import (
	"context"
	"database/sql"
	"strings"
	"time"

	"nextera-pulse/internal/store"
	"nextera-pulse/internal/zeroone"

	"github.com/lib/pq"
)

func applyTeams(ctx context.Context, db *store.DB, eventID int, groups []zeroone.LiveGroup) (applied, students int, err error) {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{})
	if err != nil {
		return 0, 0, err
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(ctx, db.Rebind(`DELETE FROM learning_group_members WHERE group_id IN (SELECT source_group_id FROM learning_groups WHERE event_id = ?)`), eventID); err != nil {
		return 0, 0, err
	}
	if _, err := tx.ExecContext(ctx, db.Rebind(`DELETE FROM learning_groups WHERE event_id = ?`), eventID); err != nil {
		return 0, 0, err
	}

	byUser, err := personBySourceUser(ctx, tx)
	if err != nil {
		return 0, 0, err
	}

	insertGroup := db.Rebind(`INSERT INTO learning_groups (source_group_id, event_id, object_id, path, status, captain_login, captain_logins, created_at, updated_at, last_synced_at)
		VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`)
	insertMember := db.Rebind(`INSERT INTO learning_group_members (group_id, source_user_id, student_id, login)
		VALUES (?, ?, ?, ?)
		ON CONFLICT (group_id, source_user_id) DO UPDATE SET student_id = EXCLUDED.student_id, login = EXCLUDED.login`)

	now := time.Now().UTC()
	seen := map[int64]bool{}
	for _, group := range groups {
		if group.ID <= 0 {
			continue
		}
		captains := group.CaptainLogins()
		if captains == nil {
			captains = []string{}
		}
		first := ""
		if len(captains) > 0 {
			first = captains[0]
		}
		created := store.ParseFlexibleTime(group.CreatedAt)
		updated := store.ParseFlexibleTime(group.UpdatedAt)
		if _, err := tx.ExecContext(ctx, insertGroup, group.ID, eventID, strings.TrimSpace(group.Path), strings.TrimSpace(group.Status),
			first, pq.Array(captains), store.NullableTime(created), store.NullableTime(updated), now); err != nil {
			return 0, 0, err
		}
		applied++
		for _, member := range group.GroupUsers {
			if member.UserID <= 0 {
				continue
			}
			var studentID any
			if id, ok := byUser[member.UserID]; ok {
				studentID = id
				seen[id] = true
			}
			if _, err := tx.ExecContext(ctx, insertMember, group.ID, member.UserID, studentID, strings.TrimSpace(member.UserLogin)); err != nil {
				return 0, 0, err
			}
		}
	}
	return applied, len(seen), tx.Commit()
}

func personBySourceUser(ctx context.Context, tx *sql.Tx) (map[int64]int64, error) {
	rows, err := tx.QueryContext(ctx, `SELECT id, source_user_id FROM students WHERE source_user_id > 0`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[int64]int64{}
	for rows.Next() {
		var id, source int64
		if err := rows.Scan(&id, &source); err != nil {
			return nil, err
		}
		out[source] = id
	}
	return out, rows.Err()
}
