package httpapi

import (
	"database/sql"
	"errors"
	"net/http"
	"sort"
	"strconv"
	"time"

	"nextera-pulse/internal/model"
)

func queryLimit(r *http.Request, def, max int) int {
	n, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if n <= 0 {
		return def
	}
	if n > max {
		return max
	}
	return n
}

func (s *Server) requireKnownStudent(w http.ResponseWriter, r *http.Request, studentID int64) bool {
	exists, err := s.db.StudentExists(r.Context(), studentID)
	if err != nil {
		internalError(w, "check student", err)
		return false
	}
	if !exists {
		writeError(w, http.StatusNotFound, "STUDENT_NOT_FOUND", "Student was not found")
		return false
	}
	return true
}

func (s *Server) handleGetCohortTeams(w http.ResponseWriter, r *http.Request) {
	pathID, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_COHORT_ID", "Cohort or event ID must be an integer")
		return
	}
	_, eventID, ok := s.program.ResolveCohort(pathID)
	if !ok {
		writeError(w, http.StatusNotFound, "UNKNOWN_COHORT", "Unknown cohort or event id")
		return
	}
	if _, _, ok := s.requestScope(w, r); !ok {
		return
	}
	teams, err := s.db.ListCohortTeams(r.Context(), eventID, queryLimit(r, 200, 500))
	if err != nil {
		internalError(w, "cohort teams", err)
		return
	}
	rows := make([]map[string]any, 0, len(teams))
	for _, team := range teams {
		members := make([]map[string]any, 0, len(team.Members))
		for _, member := range team.Members {
			row := map[string]any{"login": member.Login, "sourceUserId": member.SourceUserID}
			if member.StudentID > 0 {
				row["studentId"] = member.StudentID
			}
			members = append(members, row)
		}
		rows = append(rows, map[string]any{
			"sourceGroupId": team.SourceGroupID,
			"path":          team.Path,
			"status":        portalTeamStatus(team.Status),
			"captainLogins": team.CaptainLogins,
			"members":       members,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"eventId": eventID, "teams": rows})
}

func (s *Server) handleGetStudentHistory(w http.ResponseWriter, r *http.Request) {
	studentID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_STUDENT_ID", "Student ID must be an integer")
		return
	}
	if _, _, ok := s.requestScope(w, r); !ok {
		return
	}
	if !s.requireKnownStudent(w, r, studentID) {
		return
	}
	records, err := s.db.GetStudentRecords(r.Context(), studentID)
	if err != nil {
		internalError(w, "student history", err)
		return
	}
	limit := queryLimit(r, 200, 500)
	if len(records) > limit {
		records = records[:limit]
	}
	rows := make([]map[string]any, 0, len(records))
	for _, rec := range records {
		row := map[string]any{
			"typeName": rec.TypeName,
			"startAt":  rec.StartAt.UTC().Format(time.RFC3339),
			"message":  rec.Message,
		}
		if rec.EndAt != nil {
			row["endAt"] = rec.EndAt.UTC().Format(time.RFC3339)
		}
		rows = append(rows, row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"studentId": studentID, "records": rows})
}

func (s *Server) handleGetStudentAudits(w http.ResponseWriter, r *http.Request) {
	studentID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_STUDENT_ID", "Student ID must be an integer")
		return
	}
	if _, _, ok := s.requestScope(w, r); !ok {
		return
	}
	if !s.requireKnownStudent(w, r, studentID) {
		return
	}
	audits, err := s.db.ListStudentAudits(r.Context(), studentID, queryLimit(r, 200, 500))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "STUDENT_NOT_FOUND", "Student was not found")
			return
		}
		internalError(w, "student audits", err)
		return
	}
	rows := make([]map[string]any, 0, len(audits))
	for _, audit := range audits {
		row := map[string]any{
			"sourceAuditId": audit.SourceAuditID,
			"groupId":       audit.GroupID,
			"grade":         audit.Grade,
			"auditorLogin":  audit.AuditorLogin,
			"auditeeLogin":  audit.AuditeeLogin,
			"groupPath":     audit.GroupPath,
		}
		if !audit.CreatedAt.IsZero() {
			row["createdAt"] = audit.CreatedAt.UTC().Format(time.RFC3339)
		}
		rows = append(rows, row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"studentId": studentID, "audits": rows})
}

func (s *Server) handleGetProgramTimeline(w http.ResponseWriter, r *http.Request) {
	if _, _, ok := s.requestScope(w, r); !ok {
		return
	}
	version, milestones, err := s.db.ActiveTimeline(r.Context(), s.program.EventID)
	if err != nil {
		internalError(w, "program timeline", err)
		return
	}
	months := make([]model.CurriculumMilestone, 0, len(milestones))
	for _, m := range milestones {
		months = append(months, m)
	}
	sort.Slice(months, func(i, j int) bool { return months[i].Month < months[j].Month })
	writeJSON(w, http.StatusOK, map[string]any{
		"eventId": s.program.EventID,
		"version": map[string]any{
			"label":    version.Label,
			"status":   version.Status,
			"approved": version.Approved,
		},
		"months": months,
	})
}
