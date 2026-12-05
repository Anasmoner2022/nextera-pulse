package zeroone

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestLabelUsersPagesUntilAShortPage(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var body struct {
			Query     string         `json:"query"`
			Variables map[string]any `json:"variables"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if !strings.Contains(body.Query, "label_user") {
			t.Errorf("query %q", body.Query)
		}
		n := rosterPageSize
		if body.Variables["offset"].(float64) > 0 {
			n = 3
		}
		rows := make([]string, n)
		for i := range rows {
			rows[i] = fmt.Sprintf(`{"id":%d,"labelId":41,"userId":%d}`, i+1, i+100)
		}
		fmt.Fprintf(w, `{"data":{"label_user":[%s]}}`, strings.Join(rows, ","))
	}))
	defer srv.Close()
	c, err := NewClient(srv.URL, "secret", nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := c.LabelUsers(context.Background(), []int64{41})
	if err != nil || len(got) != rosterPageSize+3 || calls != 2 {
		t.Fatalf("rows %d calls %d err %v", len(got), calls, err)
	}
	if _, err := c.LabelUsers(context.Background(), nil); err == nil {
		t.Fatal("empty label list accepted")
	}
}

func TestUsersByIDReadsTelAndDateOfBirthFromAttrs(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Query string `json:"query"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if !strings.Contains(body.Query, "attrs") {
			t.Errorf("query missing attrs: %s", body.Query)
		}
		fmt.Fprint(w, `{"data":{"user":[{"id":10,"login":"alpha","firstName":"A","lastName":"One","email":"a@example.com","attrs":{"tel":"+20100","dateOfBirth":"2004-06-15"}}]}}`)
	}))
	defer srv.Close()
	c, err := NewClient(srv.URL, "secret", nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := c.UsersByID(context.Background(), []int64{10})
	if err != nil || len(got) != 1 {
		t.Fatalf("rows %d err %v", len(got), err)
	}
	if got[0].Phone != "+20100" {
		t.Fatalf("phone %q", got[0].Phone)
	}
	if got[0].DateOfBirth == nil || got[0].DateOfBirth.Format("2006-01-02") != "2004-06-15" {
		t.Fatalf("dob %+v", got[0].DateOfBirth)
	}
}

func TestUsersByIDLeavesMissingAttrsBlank(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `{"data":{"user":[{"id":11,"login":"beta","firstName":"B","lastName":"Two","email":"b@example.com","attrs":{}}]}}`)
	}))
	defer srv.Close()
	c, err := NewClient(srv.URL, "secret", nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := c.UsersByID(context.Background(), []int64{11})
	if err != nil || len(got) != 1 {
		t.Fatalf("rows %d err %v", len(got), err)
	}
	if got[0].Phone != "" || got[0].DateOfBirth != nil {
		t.Fatalf("invented contact data: %+v", got[0])
	}
}

func TestEventGroupsPagesUntilAShortPage(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var body struct {
			Query     string         `json:"query"`
			Variables map[string]any `json:"variables"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if !strings.Contains(body.Query, "group(") {
			t.Errorf("query %q", body.Query)
		}
		n := rosterPageSize
		if body.Variables["offset"].(float64) > 0 {
			n = 2
		}
		rows := make([]string, n)
		for i := range rows {
			rows[i] = fmt.Sprintf(`{"id":%d,"path":"/cairo/module/ascii-art","status":"finished","eventId":97,"captains":[{"user":{"login":"alpha"}}],"group_users":[{"userId":10,"userLogin":"alpha"}]}`, i+1)
		}
		fmt.Fprintf(w, `{"data":{"group":[%s]}}`, strings.Join(rows, ","))
	}))
	defer srv.Close()
	c, err := NewClient(srv.URL, "secret", nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := c.EventGroups(context.Background(), 97)
	if err != nil || len(got) != rosterPageSize+2 || calls != 2 {
		t.Fatalf("rows %d calls %d err %v", len(got), calls, err)
	}
	if logins := got[0].CaptainLogins(); len(logins) != 1 || logins[0] != "alpha" {
		t.Fatalf("captains %v", logins)
	}
	if _, err := c.EventGroups(context.Background(), 0); err == nil {
		t.Fatal("empty event accepted")
	}
}

func TestEventAuditsPagesAndRequiresEvent(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var body struct {
			Query     string         `json:"query"`
			Variables map[string]any `json:"variables"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if !strings.Contains(body.Query, "audit(") {
			t.Errorf("query %q", body.Query)
		}
		n := rosterPageSize
		if body.Variables["offset"].(float64) > 0 {
			n = 1
		}
		rows := make([]string, n)
		for i := range rows {
			rows[i] = fmt.Sprintf(`{"id":%d,"groupId":9,"grade":1.1,"createdAt":"2026-01-02T00:00:00Z","auditor":{"login":"alpha"},"group":{"path":"/cairo/module/ascii-art"},"auditee":{"login":"beta"}}`, i+1)
		}
		fmt.Fprintf(w, `{"data":{"audit":[%s]}}`, strings.Join(rows, ","))
	}))
	defer srv.Close()
	c, err := NewClient(srv.URL, "secret", nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := c.EventAudits(context.Background(), 97, time.Date(2024, 1, 1, 0, 0, 0, 0, time.UTC))
	if err != nil || len(got) != rosterPageSize+1 || calls != 2 {
		t.Fatalf("rows %d calls %d err %v", len(got), calls, err)
	}
	if got[0].Auditor == nil || got[0].Auditor.Login != "alpha" {
		t.Fatalf("auditor %+v", got[0].Auditor)
	}
	if _, err := c.EventAudits(context.Background(), 0, time.Time{}); err == nil {
		t.Fatal("empty event accepted")
	}
}
