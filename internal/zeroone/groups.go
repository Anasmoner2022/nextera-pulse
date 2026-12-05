package zeroone

import (
	"context"
	"errors"
	"strings"
	"time"
)

// LiveGroup is a 01Edu project group in a curriculum event.
type LiveGroup struct {
	ID        int64  `json:"id"`
	Path      string `json:"path"`
	Status    string `json:"status"`
	EventID   int    `json:"eventId"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
	Captains  []struct {
		User *struct {
			Login string `json:"login"`
		} `json:"user"`
	} `json:"captains"`
	GroupUsers []LiveGroupUser `json:"group_users"`
}

// LiveGroupUser is a membership row on a 01Edu group.
type LiveGroupUser struct {
	UserID    int64  `json:"userId"`
	UserLogin string `json:"userLogin"`
}

// LiveAudit is a 01Edu audit of a project group.
type LiveAudit struct {
	ID        int64   `json:"id"`
	GroupID   int64   `json:"groupId"`
	Grade     float64 `json:"grade"`
	CreatedAt string  `json:"createdAt"`
	Auditor   *struct {
		Login string `json:"login"`
	} `json:"auditor"`
	Group *struct {
		Path string `json:"path"`
	} `json:"group"`
	Auditee *struct {
		Login string `json:"login"`
	} `json:"auditee"`
}

// EventGroups pages every group in the curriculum event, including captains
// and members. An empty event id is refused.
func (c *Client) EventGroups(ctx context.Context, eventID int) ([]LiveGroup, error) {
	if eventID <= 0 {
		return nil, errors.New("no 01Edu event to read groups from")
	}
	const query = `query PulseEventGroups($eventId: Int!, $limit: Int!, $offset: Int!) {
 group(where: {eventId: {_eq: $eventId}}, order_by: {id: asc}, limit: $limit, offset: $offset) {
  id path status eventId createdAt updatedAt
  captains { user { login } }
  group_users { userId userLogin }
 }
}`
	var all []LiveGroup
	for offset := 0; offset < 100000; offset += rosterPageSize {
		var result struct {
			Group []LiveGroup `json:"group"`
		}
		vars := map[string]any{"eventId": eventID, "limit": rosterPageSize, "offset": offset}
		if err := c.Query(ctx, query, vars, &result); err != nil {
			return nil, err
		}
		all = append(all, result.Group...)
		if len(result.Group) < rosterPageSize {
			break
		}
	}
	return all, nil
}

// EventAudits pages audits of groups in the curriculum event created at or
// after since. An empty event id is refused.
func (c *Client) EventAudits(ctx context.Context, eventID int, since time.Time) ([]LiveAudit, error) {
	if eventID <= 0 {
		return nil, errors.New("no 01Edu event to read audits from")
	}
	if since.IsZero() {
		since = time.Now().UTC().AddDate(-2, 0, 0)
	}
	const query = `query PulseEventAudits($eventId: Int!, $since: timestamptz!, $limit: Int!, $offset: Int!) {
 audit(where: {group: {eventId: {_eq: $eventId}}, createdAt: {_gte: $since}}, order_by: {id: asc}, limit: $limit, offset: $offset) {
  id groupId grade createdAt
  auditor { login }
  group { path }
  auditee { login }
 }
}`
	var all []LiveAudit
	for offset := 0; offset < 100000; offset += rosterPageSize {
		var result struct {
			Audit []LiveAudit `json:"audit"`
		}
		vars := map[string]any{
			"eventId": eventID,
			"since":   since.UTC().Format(time.RFC3339Nano),
			"limit":   rosterPageSize,
			"offset":  offset,
		}
		if err := c.Query(ctx, query, vars, &result); err != nil {
			return nil, err
		}
		all = append(all, result.Audit...)
		if len(result.Audit) < rosterPageSize {
			break
		}
	}
	return all, nil
}

// CaptainLogins lists the captain logins on a group, skipping blanks.
func (g LiveGroup) CaptainLogins() []string {
	var logins []string
	seen := map[string]bool{}
	for _, captain := range g.Captains {
		if captain.User == nil {
			continue
		}
		login := strings.TrimSpace(captain.User.Login)
		if login == "" || seen[login] {
			continue
		}
		seen[login] = true
		logins = append(logins, login)
	}
	return logins
}
