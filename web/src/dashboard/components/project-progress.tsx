import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Search } from "lucide-react";
import type { StudentPaceRow } from "../../domain";
import { getCohortProgress, getStudentProgress, usesLiveApi } from "../../data/students";
import type { ProgressBoard } from "../../data/students";
import { useSyncStatus } from "../../data/syncStatus";
import type { PulseAccount } from "../../identity";
import { findAssignedMentor } from "../../studentAccountLink.js";
import type { Language } from "../config";
import {
  dashboardProjectSet,
  requiredProjectCount,
  requiredProjectProgress,
} from "../projectCatalog";

const mentorPalette = [
  "#168f79",
  "#795cb1",
  "#ba7934",
  "#3979a8",
  "#b95778",
  "#65843b",
];

// Keep display-only demo progress separate from future workflow features.
function dashboardCompletedCount(student: StudentPaceRow) {
  return (
    Math.abs(student.studentId * 3 + student.actualLevel * 2) %
    (dashboardProjectSet.length + 1)
  );
}

function ProjectBoardFilters({
  search,
  onSearch,
  projectId,
  onProjectId,
  projects,
  lang,
}: {
  search: string;
  onSearch: (value: string) => void;
  projectId: string;
  onProjectId: (value: string) => void;
  projects: { id: string | number; name: string }[];
  lang: Language;
}) {
  const ar = lang === "ar";
  return (
    <div className="filter-bar project-progress-filters">
      <label className="search-box">
        <Search size={16} aria-hidden="true" />
        <input
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={ar ? "ابحث بالطالب أو المنتور" : "Search by student or mentor"}
        />
      </label>
      <select
        value={projectId}
        onChange={(event) => onProjectId(event.target.value)}
        aria-label={ar ? "تصفية حسب المشروع" : "Filter by project"}
      >
        <option value="ALL">{ar ? "كل المشاريع" : "All projects"}</option>
        {projects.map((project) => (
          <option key={project.id} value={String(project.id)}>
            {project.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function studentMatchesQuery(
  query: string,
  student: { displayName?: string; login: string; mentorName?: string },
) {
  if (!query) return true;
  return `${student.displayName ?? ""} ${student.login} ${student.mentorName ?? ""}`
    .toLowerCase()
    .includes(query);
}

function studentInitials(student: { displayName?: string | null; login: string }) {
  return (student.displayName || student.login)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

// Keep cohort cards compact: extra completed projects stay inside a fixed-height scroller.
function CompletedProjectDetails({
  studentId,
  projects,
  lang,
  action,
}: {
  studentId: number;
  projects: { id: string | number; name: string }[];
  lang: Language;
  action?: ReactNode;
}) {
  const ar = lang === "ar";
  const latest = projects[projects.length - 1];
  const listId = `completed-projects-${studentId}`;
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [projects]);

  return (
    <div className="project-completion-details">
      {projects.length === 0 ? (
        <p className="project-no-completions">
          {ar ? "لم يُكمل هذا الطالب مشروعًا بعد." : "No completed projects yet."}
        </p>
      ) : (
        <ul
          className="project-completed-list"
          id={listId}
          ref={listRef}
          tabIndex={projects.length > 3 ? 0 : undefined}
          aria-label={ar ? "المشاريع المكتملة" : "Completed projects"}
        >
          {projects.map((project) => (
            <li key={project.id}>
              <span className="project-completion-check" aria-hidden="true">
                ✓
              </span>
              <span>
                {project.id === latest?.id ? (
                  <small>
                    {ar ? "آخر مشروع مكتمل" : "Latest completed project"}
                  </small>
                ) : (
                  <small>{ar ? "مشروع مكتمل" : "Completed project"}</small>
                )}
                <b>{project.name}</b>
              </span>
            </li>
          ))}
        </ul>
      )}
      {action && <div className="project-card-actions">{action}</div>}
    </div>
  );
}

// Render the project matrix for one student or a cohort, with mentor-aware filtering.
export function ProjectProgress({
  rows,
  accounts,
  mentors,
  lang,
  view,
  onSelectStudent,
}: {
  rows: StudentPaceRow[];
  accounts: PulseAccount[];
  mentors: PulseAccount[];
  lang: Language;
  view: "cohort" | "student";
  onSelectStudent?: (student: StudentPaceRow) => void;
}) {
  if (usesLiveApi()) {
    return (
      <LiveProjectProgress
        rows={rows}
        accounts={accounts}
        mentors={mentors}
        lang={lang}
        view={view}
        onSelectStudent={onSelectStudent}
      />
    );
  }
  const ar = lang === "ar";
  const isCohort = view === "cohort";
  const [selection, setSelection] = useState<
    { type: "project"; index: number } | { type: "mentor"; id: string } | null
  >(null);
  const projects = dashboardProjectSet;
  const completedTotal = rows.reduce(
    (total, student) => total + dashboardCompletedCount(student),
    0,
  );
  const totalCells = rows.length * projects.length;
  const completionRate = totalCells
    ? Math.round((completedTotal / totalCells) * 100)
    : 0;
  const mentorColors = new Map<string, string>();
  rows.forEach((student) => {
    const mentor = findAssignedMentor(student, accounts, mentors);
    const id = mentor?.id ?? "unassigned";
    if (!mentorColors.has(id))
      mentorColors.set(
        id,
        mentorPalette[mentorColors.size % mentorPalette.length],
      );
  });
  const cohortMentors = [
    ...new Map(
      rows
        .map((student) => findAssignedMentor(student, accounts, mentors))
        .filter((mentor): mentor is PulseAccount => Boolean(mentor))
        .map((mentor) => [mentor.id, mentor]),
    ).values(),
  ];
  const projectRates = projects.map((project, index) => ({
    project,
    index,
    count: rows.filter((student) => dashboardCompletedCount(student) > index)
      .length,
  }));
  const mentorStats = [
    ...new Map(
      rows.map((student) => {
        const mentor = findAssignedMentor(student, accounts, mentors);
        return [
          mentor?.id ?? "unassigned",
          { mentor, rows: [] as StudentPaceRow[] },
        ] as const;
      }),
    ).values(),
  ]
    .map((group) => ({
      ...group,
      rows: rows.filter(
        (student) =>
          (findAssignedMentor(student, accounts, mentors)?.id ??
            "unassigned") === (group.mentor?.id ?? "unassigned"),
      ),
    }))
    .map((group) => ({
      ...group,
      done: group.rows.reduce(
        (sum, student) => sum + dashboardCompletedCount(student),
        0,
      ),
      average: group.rows.length
        ? Math.round(
            (group.rows.reduce(
              (sum, student) => sum + dashboardCompletedCount(student),
              0,
            ) /
              group.rows.length /
              projects.length) *
              100,
          )
        : 0,
    }));
  const selectedStudents =
    selection?.type === "project"
      ? rows.filter(
          (student) => dashboardCompletedCount(student) <= selection.index,
        )
      : selection?.type === "mentor"
        ? rows.filter(
            (student) =>
              (findAssignedMentor(student, accounts, mentors)?.id ??
                "unassigned") === selection.id,
          )
        : [];
  const attentionRows = rows
    .map((student) => ({
      student,
      done: dashboardCompletedCount(student),
      remaining: projects.length - dashboardCompletedCount(student),
    }))
    .filter((entry) => entry.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining || a.done - b.done)
    .slice(0, 5);

  return (
    <section
      className={`table-panel project-progress ${isCohort ? "project-progress-cohort" : "project-progress-student"}`}
    >
      <header className="project-progress-heading">
        <div>
          <span className="eyebrow">
            {ar ? "تقدم المشاريع" : "PROJECT PROGRESS"}
          </span>
          <h2>
            {isCohort
              ? ar
                ? "إنجاز مشاريع الكوهورت"
                : "Cohort project progress"
              : ar
                ? "مشاريعك"
                : "Your projects"}
          </h2>
          <p>
            {isCohort
              ? ar
                ? "groupie-tracker · خمس نقاط تحقق. كل مربع يمثل مشروعًا؛ الملوّن مكتمل والفارغ لم يكتمل."
                : "groupie-tracker · five named checkpoints. Filled squares are complete; empty squares are still in progress."
              : ar
                ? "groupie-tracker · خمس نقاط تحقق. المربع الملوّن مكتمل والفارغ ما زال قيد العمل."
                : "groupie-tracker · five named checkpoints. Filled squares are complete; empty squares are still in progress."}
          </p>
        </div>
        <span className="project-demo-tag">
          <i />
          {ar ? "بيانات تجريبية" : "Demo data"}
        </span>
      </header>
      {isCohort ? (
        <>
          <div className="project-overall-progress">
            <div>
              <b>{completionRate}%</b>
              <span>
                {ar
                  ? `متوسط إنجاز ${rows.length} طالب عبر ${projects.length} مشروعًا`
                  : `Average completion across ${rows.length} students and ${projects.length} projects`}
              </span>
            </div>
            <div className="project-overall-track">
              <i style={{ width: `${completionRate}%` }} />
            </div>
          </div>
          <details className="project-key">
            <summary>
              {ar
                ? `أسماء المشاريع (${projects.length})`
                : `Project names (${projects.length})`}
            </summary>
            <div>
              {projects.map((project, index) => (
                <span key={project.id}>
                  <b>{`0${index + 1}`}</b>
                  {project.name[lang]}
                </span>
              ))}
            </div>
          </details>
          <div
            className="project-student-board"
            aria-label={
              ar ? "إنجاز المشاريع حسب الطالب" : "Project completion by student"
            }
          >
            {rows.map((student) => {
              const mentor = findAssignedMentor(student, accounts, mentors);
              const mentorId = mentor?.id ?? "unassigned";
              const done = dashboardCompletedCount(student);
              const requiredTotal = requiredProjectCount(
                student.curriculumMonth,
                projects.length,
              );
              const requiredDone = Math.min(done, requiredTotal);
              return (
                <article
                  className="project-student-card"
                  key={student.studentId}
                >
                  <header>
                    <span className="project-student-avatar">
                      {studentInitials(student)}
                    </span>
                    <span className="project-card-identity">
                      <b>{student.displayName || student.login}</b>
                      <small>
                        <i style={{ background: mentorColors.get(mentorId) }} />
                        {mentor?.name ?? (ar ? "غير مسند" : "Unassigned")}
                      </small>
                    </span>
                    <span className="project-card-count">
                      <b>
                        {requiredDone}
                        <small>/{requiredTotal}</small>
                      </b>
                      <span>{ar ? "مشاريع مكتملة" : "projects done"}</span>
                    </span>
                  </header>
                  <div className="project-student-meter">
                    <i
                      style={{
                        width: `${requiredTotal ? Math.round((requiredDone / requiredTotal) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  {isCohort ? (
                    <CompletedProjectDetails
                      studentId={student.studentId}
                      projects={projects.slice(0, done).map((project) => ({
                        id: project.id,
                        name: project.name[lang],
                      }))}
                      lang={lang}
                    />
                  ) : (
                    <div className="project-card-steps">
                      {projects.map((project, index) => {
                        const complete = index < done;
                        return (
                          <div
                            className="project-step"
                            key={project.id}
                            title={`${project.name[lang]}: ${complete ? (ar ? "مكتمل" : "Completed") : ar ? "لم يكتمل" : "Not completed"}`}
                          >
                            <span
                              className={`project-square ${complete ? "complete" : ""}`}
                            >
                              {complete ? "✓" : ""}
                            </span>
                            <small>{`0${index + 1} ${project.name[lang]}`}</small>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
            {rows.length === 0 && (
              <p className="project-empty">
                {ar
                  ? "لا يوجد طلاب لعرض تقدمهم."
                  : "No students are available."}
              </p>
            )}
          </div>
          <div className="project-mentor-legend">
            {cohortMentors.map((mentor) => (
              <span key={mentor.id}>
                <i style={{ background: mentorColors.get(mentor.id) }} />
                {mentor.name}
              </span>
            ))}
            {mentorColors.has("unassigned") && (
              <span>
                <i style={{ background: mentorColors.get("unassigned") }} />
                {ar ? "غير مسند" : "Unassigned"}
              </span>
            )}
          </div>
          <div className="project-insights-grid">
            <article className="project-insight-card">
              <header>
                <span>
                  <b>{ar ? "إكمال كل مشروع" : "Completion by project"}</b>
                  <small>
                    {ar
                      ? "اضغط على مشروع لمعرفة من لم يكمله"
                      : "Select a project to see who has not completed it"}
                  </small>
                </span>
                <span className="project-insight-mark">↗</span>
              </header>
              <div className="project-analysis-bars">
                {projectRates.map(({ project, index, count }) => {
                  const rate = rows.length
                    ? Math.round((count / rows.length) * 100)
                    : 0;
                  const selected =
                    selection?.type === "project" && selection.index === index;
                  return (
                    <button
                      type="button"
                      key={project.id}
                      className={selected ? "selected" : ""}
                      aria-pressed={selected}
                      onClick={() =>
                        setSelection(
                          selected ? null : { type: "project", index },
                        )
                      }
                    >
                      <span>
                        <b>{project.name[lang]}</b>
                        <small>
                          {count}/{rows.length}
                        </small>
                      </span>
                      <span className="project-analysis-track">
                        <i style={{ width: `${rate}%` }} />
                      </span>
                      <strong>{rate}%</strong>
                    </button>
                  );
                })}
              </div>
            </article>
            <article className="project-insight-card">
              <header>
                <span>
                  <b>
                    {ar ? "مسار إكمال المشاريع" : "Project completion funnel"}
                  </b>
                  <small>
                    {ar
                      ? "عدد الطلاب الذين وصلوا لكل مشروع"
                      : "Students who completed each step in sequence"}
                  </small>
                </span>
                <span className="project-insight-mark">⌁</span>
              </header>
              <div className="project-funnel">
                {projectRates.map(({ project, index, count }) => {
                  const selected =
                    selection?.type === "project" && selection.index === index;
                  const rate = rows.length
                    ? Math.round((count / rows.length) * 100)
                    : 0;
                  return (
                    <button
                      type="button"
                      key={project.id}
                      aria-pressed={selected}
                      className={selected ? "selected" : ""}
                      onClick={() =>
                        setSelection(
                          selected ? null : { type: "project", index },
                        )
                      }
                    >
                      <span>{`0${index + 1}`}</span>
                      <i>
                        <b style={{ width: `${rate}%` }} />
                      </i>
                      <strong>{count}</strong>
                    </button>
                  );
                })}
              </div>
            </article>
            <article className="project-insight-card">
              <header>
                <span>
                  <b>
                    {ar ? "إنجاز الطلاب حسب المنتور" : "Progress by mentor"}
                  </b>
                  <small>
                    {ar
                      ? "متوسط نسبة المشاريع المكتملة"
                      : "Average share of projects completed"}
                  </small>
                </span>
                <span className="project-insight-mark">♙</span>
              </header>
              <div className="project-mentor-analysis">
                {mentorStats.map(({ mentor, rows: mentorRows, average }) => {
                  const id = mentor?.id ?? "unassigned";
                  const selected =
                    selection?.type === "mentor" && selection.id === id;
                  return (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={selected}
                      className={selected ? "selected" : ""}
                      onClick={() =>
                        setSelection(selected ? null : { type: "mentor", id })
                      }
                    >
                      <span>
                        <i style={{ background: mentorColors.get(id) }} />
                        <b>
                          {mentor?.name ?? (ar ? "غير مسند" : "Unassigned")}
                        </b>
                        <small>
                          {mentorRows.length} {ar ? "طالب" : "students"}
                        </small>
                      </span>
                      <strong>{average}%</strong>
                      <span className="project-analysis-track">
                        <i style={{ width: `${average}%` }} />
                      </span>
                    </button>
                  );
                })}
                {mentorStats.length === 0 && (
                  <p className="project-empty">
                    {ar ? "لا توجد بيانات." : "No data available."}
                  </p>
                )}
              </div>
            </article>
            <article className="project-insight-card">
              <header>
                <span>
                  <b>
                    {ar ? "طلاب يحتاجون متابعة" : "Students to check in with"}
                  </b>
                  <small>
                    {ar
                      ? "الأكثر في المشاريع غير المكتملة"
                      : "Students with the most unfinished projects"}
                  </small>
                </span>
                <span className="project-insight-mark">!</span>
              </header>
              <div className="project-attention-list">
                {attentionRows.map(({ student, done, remaining }) => {
                  const mentor = findAssignedMentor(student, accounts, mentors);
                  return (
                    <button
                      type="button"
                      key={student.studentId}
                      onClick={() => onSelectStudent?.(student)}
                      disabled={!onSelectStudent}
                    >
                      <span className="project-attention-avatar">
                        {studentInitials(student)}
                      </span>
                      <span>
                        <b>{student.displayName || student.login}</b>
                        <small>
                          {mentor?.name ?? (ar ? "غير مسند" : "Unassigned")}
                        </small>
                      </span>
                      <strong>
                        {remaining}
                        <small>{ar ? "متبقي" : "left"}</small>
                      </strong>
                      <i>
                        {done}/{projects.length}
                      </i>
                    </button>
                  );
                })}
                {attentionRows.length === 0 && (
                  <p className="project-empty">
                    {ar
                      ? "كل الطلاب أكملوا المشاريع."
                      : "All students completed the projects."}
                  </p>
                )}
              </div>
            </article>
          </div>
          {selection && (
            <article className="project-insight-drilldown">
              <header>
                <div>
                  <b>
                    {selection.type === "project"
                      ? ar
                        ? `لم يكملوا ${projects[selection.index].name[lang]}`
                        : `Not completed: ${projects[selection.index].name[lang]}`
                      : ar
                        ? `طلاب ${mentorStats.find((group) => (group.mentor?.id ?? "unassigned") === selection.id)?.mentor?.name ?? "غير مسند"}`
                        : `Students assigned to ${mentorStats.find((group) => (group.mentor?.id ?? "unassigned") === selection.id)?.mentor?.name ?? "Unassigned"}`}
                  </b>
                  <small>
                    {selectedStudents.length} {ar ? "طالب" : "students"}
                  </small>
                </div>
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  aria-label={ar ? "إغلاق" : "Close"}
                >
                  ×
                </button>
              </header>
              <div>
                {selectedStudents.map((student) => {
                  const mentor = findAssignedMentor(student, accounts, mentors);
                  return (
                    <button
                      type="button"
                      key={student.studentId}
                      onClick={() => onSelectStudent?.(student)}
                      disabled={!onSelectStudent}
                    >
                      <span>
                        <b>{student.displayName || student.login}</b>
                        <small>
                          {mentor?.name ?? (ar ? "غير مسند" : "Unassigned")}
                        </small>
                      </span>
                      <strong>
                        {dashboardCompletedCount(student)}/{projects.length}
                      </strong>
                    </button>
                  );
                })}
                {selectedStudents.length === 0 && (
                  <p>
                    {ar
                      ? "لا يوجد طلاب ضمن هذا الاختيار."
                      : "No students match this selection."}
                  </p>
                )}
              </div>
            </article>
          )}
        </>
      ) : (
        <>
          <div className="project-overall-progress">
            <div>
              <b>
                {rows[0] ? dashboardCompletedCount(rows[0]) : 0}/
                {projects.length}
              </b>
              <span>
                {ar
                  ? `${projects.length - (rows[0] ? dashboardCompletedCount(rows[0]) : 0)} مشروع متبقي`
                  : `${projects.length - (rows[0] ? dashboardCompletedCount(rows[0]) : 0)} projects remaining`}
              </span>
            </div>
            <div className="project-overall-track">
              <i style={{ width: `${completionRate}%` }} />
            </div>
            <strong>{completionRate}%</strong>
          </div>
          <div className="project-student-journey">
            {projects.map((project, index) => {
              const done = rows[0]
                ? index < dashboardCompletedCount(rows[0])
                : false;
              return (
                <article
                  className={`project-journey-step ${done ? "complete" : ""}`}
                  key={project.id}
                >
                  <span className={`project-square ${done ? "complete" : ""}`}>
                    {done ? "✓" : ""}
                  </span>
                  <small>{`0${index + 1}`}</small>
                  <b>{project.name[lang]}</b>
                  <span className="project-journey-status">
                    {done
                      ? ar
                        ? "مكتمل"
                        : "Completed"
                      : ar
                        ? "لم يكتمل"
                        : "To do"}
                  </span>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

// Load project completion from the backend in live mode; keep demo rendering as a fallback.
function LiveProjectProgress({
  rows,
  lang,
  view,
  onSelectStudent,
}: {
  rows: StudentPaceRow[];
  accounts: PulseAccount[];
  mentors: PulseAccount[];
  lang: Language;
  view: "cohort" | "student";
  onSelectStudent?: (student: StudentPaceRow) => void;
}) {
  const ar = lang === "ar";
  const studentId = view === "student" ? rows[0]?.studentId : undefined;
  const [board, setBoard] = useState<ProgressBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState("ALL");
  const syncKey = useSyncStatus().status?.lastSuccessAt ?? "";

  useEffect(() => {
    let active = true;
    setFailed(false);
    const request = studentId
      ? getStudentProgress(studentId)
      : getCohortProgress();
    request
      .then((next) => {
        if (active) setBoard(next);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [studentId, syncKey]);

  useEffect(() => setBoard(null), [studentId]);

  const students = board?.students ?? [];
  const projects = board?.projects ?? [];
  const liveProgress = (student: (typeof students)[number]) => {
    const pace = rows.find((row) => row.studentId === student.studentId);
    return requiredProjectProgress(student.done, pace?.curriculumMonth);
  };
  const doneCells = students.reduce(
    (sum, student) => sum + liveProgress(student).completed,
    0,
  );
  const totalCells = students.reduce(
    (sum, student) => sum + liveProgress(student).total,
    0,
  );
  const completionRate = totalCells
    ? Math.round((doneCells / totalCells) * 100)
    : 0;
  const query = search.trim().toLowerCase();
  const projectIndex = projects.findIndex((project) => String(project.id) === projectId);
  const visible = useMemo(() => {
    const scoped =
      view === "student"
        ? students.filter((student) => student.studentId === studentId)
        : students;
    if (view !== "cohort") return scoped;
    return scoped.filter((student) => {
      if (!studentMatchesQuery(query, student)) return false;
      if (projectIndex >= 0 && !student.done[projectIndex]) return false;
      return true;
    });
  }, [students, studentId, view, query, projectIndex]);

  return (
    <section
      className={`table-panel project-progress ${view === "cohort" ? "project-progress-cohort" : "project-progress-student"}`}
    >
      <header className="project-progress-heading">
        <div>
          <span className="eyebrow">{ar ? "تقدم المشاريع" : "PROJECT PROGRESS"}</span>
          <h2>
            {view === "cohort"
              ? ar
                ? "إنجاز مشاريع الكوهورت"
                : "Cohort project progress"
              : ar
                ? "مشاريعك"
                : "Your projects"}
          </h2>
          <p>
            {board?.syncedAt
              ? ar
                ? "المربع يُملأ من سجل 01Edu المباشر."
                : "A square is filled from the live 01Edu record."
              : ar
                ? "المربع يُملأ من آخر مزامنة مع 01Edu."
                : "Squares reflect the most recent 01Edu sync."}
          </p>
        </div>
        <span className="project-demo-tag">
          <i />
          {board?.syncedAt ? (ar ? "01Edu مباشر" : "Live 01Edu") : "01Edu"}
        </span>
      </header>
      {failed && (
        <p className="project-empty">
          {ar ? "تعذر تحميل تقدم المشاريع." : "Project progress could not be loaded."}
        </p>
      )}
      {!failed && !board && (
        <p className="project-empty">
          {ar ? "جارٍ التحميل من 01Edu…" : "Loading project records from 01Edu…"}
        </p>
      )}
      {board && projects.length === 0 && (
        <p className="project-empty">
          {ar
            ? "لا توجد مشاريع من النوع project من 01Edu لهذا الكوهورت بعد."
            : "No 01Edu project records have been synced for this cohort yet."}
        </p>
      )}
      {board && projects.length > 0 && (
        <>
          <div className="project-overall-progress">
            <div>
              <b>{completionRate}%</b>
              <span>
                {ar
                  ? `${doneCells} من ${totalCells} خلية منتهية`
                  : `${doneCells} of ${totalCells} project cells are done`}
              </span>
            </div>
            <div className="project-overall-track">
              <i style={{ width: `${completionRate}%` }} />
            </div>
          </div>
          <details className="project-key">
            <summary>
              {ar ? `أسماء المشاريع (${projects.length})` : `Project names (${projects.length})`}
            </summary>
            <div>
              {projects.map((project, index) => (
                <span key={project.id}>
                  <b>{`P${index + 1}`}</b>
                  {project.name}
                </span>
              ))}
            </div>
          </details>
          {view === "cohort" && (
            <ProjectBoardFilters
              search={search}
              onSearch={setSearch}
              projectId={projectId}
              onProjectId={setProjectId}
              projects={projects}
              lang={lang}
            />
          )}
          <div
            className="project-student-board"
            aria-label={ar ? "إنجاز المشاريع حسب الطالب" : "Project completion by student"}
          >
            {visible.length === 0 && (
              <p className="project-empty">
                {ar ? "لا يوجد طلاب مطابقون لهذه التصفية." : "No students match these filters."}
              </p>
            )}
            {visible.map((student) => {
              const pace = rows.find((row) => row.studentId === student.studentId);
              const { completed, total } = liveProgress(student);
              const percent = total ? Math.round((completed / total) * 100) : 0;
              const assignedMentor = (student.mentorName ?? "").trim();
              const mentorName = assignedMentor &&
                !students.some(
                  (row) =>
                    row.studentId !== student.studentId &&
                    (row.displayName || row.login).trim().toLowerCase() ===
                      assignedMentor.toLowerCase(),
                )
                ? assignedMentor
                : "";
              return (
                <article className="project-student-card" key={student.studentId}>
                  <header>
                    <span className="project-student-avatar">
                      {studentInitials(student)}
                    </span>
                    <span className="project-card-identity">
                      <b>{student.displayName || student.login}</b>
                      <small>
                        {mentorName
                          ? ar
                            ? `المنتور · ${mentorName}`
                            : `Mentor · ${mentorName}`
                          : ar
                            ? "بدون منتور"
                            : "No mentor"}
                      </small>
                    </span>
                    <span className="project-card-count">
                      <b>
                        {completed}<small>/{total}</small>
                      </b>
                      <span>{ar ? "مشاريع مكتملة" : "projects done"}</span>
                    </span>
                  </header>
                  <div className="project-student-meter">
                    <i style={{ width: `${percent}%` }} />
                  </div>
                  {view === "cohort" ? (
                    <CompletedProjectDetails
                      studentId={student.studentId}
                      projects={projects
                        .filter((_, index) => student.done[index])
                        .map((project) => ({ id: project.id, name: project.name }))}
                      lang={lang}
                      action={
                        pace && onSelectStudent ? (
                          <button
                            type="button"
                            className="setting-action"
                            onClick={() => onSelectStudent(pace)}
                          >
                            {ar ? "فتح السجل" : "Open record"}
                          </button>
                        ) : null
                      }
                    />
                  ) : (
                    <div className="project-card-steps">
                      {projects.map((project, index) => {
                        const complete = student.done[index];
                        return (
                          <div
                            className="project-step"
                            key={project.id}
                            title={`${project.name}: ${complete ? (ar ? "مكتمل" : "Done") : (ar ? "غير مكتمل" : "Not done")}`}
                          >
                            <span className={`project-square ${complete ? "complete" : ""}`}>
                              {complete ? "✓" : ""}
                            </span>
                            <small>{`P${index + 1}`}</small>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
