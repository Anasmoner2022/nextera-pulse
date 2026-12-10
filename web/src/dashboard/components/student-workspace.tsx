import { useEffect, useMemo, useState } from "react";
import type { StudentPaceRow } from "../../domain";
import { getCohortProgress, usesLiveApi } from "../../data/students";
import type { ProgressBoard } from "../../data/students";
import { ProfileAvatar } from "../../identity";
import type { PulseAccount, PulseSession } from "../../identity";
import {
  findAssignedMentor,
  findLinkedStudentAccount,
} from "../../studentAccountLink.js";
import { dateText, initials, statusNames } from "../config";
import type { Intervention, Language } from "../config";
import { ModalDialog } from "./common";
import { CohortLevelHistogram } from "./CohortLevelHistogram";

function RowAvatar({ student }: { student: StudentPaceRow }) {
  return (
    <span className={`avatar student-avatar avatar-${student.studentId % 4}`}>
      {initials(student)}
    </span>
  );
}

export type StudentTab =
  | "home"
  | "progress"
  | "peers"
  | "projects"
  | "path"
  | "followups";

export type PortalStatus = "Succeeded" | "Audit" | "In Progress" | "Setup";

const PATH_MONTHS = [
  { month: 2, min: 5, expected: 7, checkpoint: 0 },
  { month: 4, min: 9, expected: 13, checkpoint: 0 },
  { month: 5, min: 12, expected: 17, checkpoint: 10 },
  { month: 6, min: 15, expected: 18, checkpoint: 20 },
  { month: 7, min: 17, expected: 20, checkpoint: 20 },
  { month: 8, min: 20, expected: 23, checkpoint: 30 },
  { month: 10, min: 28, expected: 34, checkpoint: 30 },
  { month: 12, min: 34, expected: 38, checkpoint: 40 },
  { month: 18, min: 50, expected: 62, checkpoint: 50 },
];

function portalStatus(done: boolean, currentIndex: number, projectIndex: number): PortalStatus {
  if (done) return "Succeeded";
  if (projectIndex === currentIndex) return "In Progress";
  return "Setup";
}

function currentIndex(done: boolean[]) {
  const open = done.findIndex((item) => !item);
  return open === -1 ? done.length : open;
}

export type ProjectGroup = {
  id: string;
  name: string;
  status: PortalStatus;
  members: StudentPaceRow[];
};

function groupsFromBoard(
  board: ProgressBoard | null,
  rows: StudentPaceRow[],
): ProjectGroup[] {
  if (!board) return [];
  const byId = new Map(rows.map((row) => [row.studentId, row]));
  return board.projects.map((project, index) => {
    const members = board.students
      .filter((student) => currentIndex(student.done) === index)
      .map((student) => byId.get(student.studentId))
      .filter((row): row is StudentPaceRow => Boolean(row));
    const succeeded = board.students.filter((student) => student.done[index]).length;
    const status: PortalStatus =
      members.length > 0
        ? "In Progress"
        : succeeded > 0
          ? "Succeeded"
          : "Setup";
    return { id: String(project.id), name: project.name, status, members };
  });
}

function lastGroupFor(
  board: ProgressBoard | null,
  student: StudentPaceRow,
  groups: ProjectGroup[],
) {
  const record = board?.students.find((row) => row.studentId === student.studentId);
  if (!record || !board) return undefined;
  const current = currentIndex(record.done);
  const lastDone = [...record.done].lastIndexOf(true);
  const currentGroup = groups.find((_, index) => index === current);
  const pastGroup = lastDone >= 0 ? groups[lastDone] : undefined;
  const status = record.done[current]
    ? "Succeeded"
    : current < record.done.length
      ? portalStatus(false, current, current)
      : pastGroup
        ? "Succeeded"
        : "Setup";
  return {
    name: currentGroup?.name ?? pastGroup?.name,
    status: currentGroup ? status : pastGroup ? "Succeeded" : "Setup",
    mates: (currentGroup ?? pastGroup)?.members.filter(
      (member) => member.studentId !== student.studentId,
    ) ?? [],
  };
}

function paceLine(student: StudentPaceRow, ar: boolean) {
  const month = student.curriculumMonth || 0;
  const level = student.actualLevel;
  const expected = student.expectedLevel;
  if (expected === null) {
    return ar
      ? `شهر ${month || "—"}. المستوى ${level}. خط المنهج غير متصل بعد.`
      : `Month ${month || "—"}. Level ${level}. The month line is not connected yet.`;
  }
  if (level > expected) {
    return ar
      ? `شهر ${month} من المسار. المستوى ${level} أعلى من المتوقع ${expected}، فأنت على المسار.`
      : `Month ${month} of the core. Level ${level} is above the expected level of ${expected}, so you are on track.`;
  }
  if (level === expected) {
    return ar
      ? `شهر ${month} من المسار. المستوى ${level} يساوي المتوقع.`
      : `Month ${month} of the core. Level ${level} matches the expected level.`;
  }
  return ar
    ? `شهر ${month} من المسار. المستوى ${level} أقل من المتوقع ${expected}.`
    : `Month ${month} of the core. Level ${level} is below the expected level of ${expected}.`;
}

function SeeMore({
  label,
  onClick,
  when,
}: {
  label: string;
  onClick: () => void;
  when: boolean;
}) {
  if (!when) return null;
  return (
    <button type="button" className="pulse-see-more" onClick={onClick}>
      {label}
    </button>
  );
}

function StatusPill({ status }: { status: PortalStatus }) {
  const tone =
    status === "Succeeded"
      ? "on"
      : status === "Audit"
        ? "watch"
        : status === "In Progress"
          ? "progress"
          : "setup";
  return <span className={`pulse-status-pill ${tone}`}>{status}</span>;
}

function LevelTrack({ student, lang }: { student: StudentPaceRow; lang: Language }) {
  const ar = lang === "ar";
  const max = Math.max(
    1,
    student.checkpointTarget ?? 0,
    student.actualLevel,
    student.expectedLevel ?? 0,
    student.minimumLevel ?? 0,
  );
  const pct = (value: number | null) =>
    value === null ? 0 : Math.min(100, (value / max) * 100);
  return (
    <div className="pulse-track" role="img" aria-label={ar ? "موقعك على خط الشهر" : "Where you sit on the month line"}>
      <div className="pulse-track-bar">
        <span className="pulse-track-fill" style={{ width: `${pct(student.actualLevel)}%` }} />
        {student.minimumLevel !== null && (
          <i className="pulse-track-tick" style={{ left: `${pct(student.minimumLevel)}%` }} />
        )}
        {student.expectedLevel !== null && (
          <i className="pulse-track-tick expected" style={{ left: `${pct(student.expectedLevel)}%` }} />
        )}
        <b className="pulse-track-you" style={{ left: `${pct(student.actualLevel)}%` }} />
      </div>
      <div className="pulse-track-caption">
        <span className="pulse-track-zero">0</span>
        <span className="pulse-track-keys">
          {ar ? "حد أدنى" : "min"} {student.minimumLevel ?? "—"} · {ar ? "متوقع" : "exp"}{" "}
          {student.expectedLevel ?? "—"} · {ar ? "مستواك" : "level"} {student.actualLevel}
        </span>
        <span className="pulse-track-end">
          {ar ? "نقطة تحقق" : "cp"} {student.checkpointTarget ?? "—"}
        </span>
      </div>
    </div>
  );
}

function useProjectGroups(rows: StudentPaceRow[]) {
  const [board, setBoard] = useState<ProgressBoard | null>(null);
  useEffect(() => {
    if (!usesLiveApi()) {
      setBoard(null);
      return;
    }
    let active = true;
    getCohortProgress()
      .then((next) => {
        if (active) setBoard(next);
      })
      .catch(() => {
        if (active) setBoard(null);
      });
    return () => {
      active = false;
    };
  }, [rows.length]);
  return { board, groups: groupsFromBoard(board, rows) };
}

export function StudentHome({
  student,
  lang,
  cohortRows,
  interventions,
  accounts,
  mentors,
  viewer,
  onOpenProfile,
  activeTab,
  onActiveTabChange,
  onSelectStudent,
}: {
  student: StudentPaceRow | null;
  lang: Language;
  cohortRows: StudentPaceRow[];
  interventions: Intervention[];
  accounts: PulseAccount[];
  mentors: PulseAccount[];
  viewer: PulseSession;
  onOpenProfile: (account: PulseAccount) => void;
  activeTab: string;
  onActiveTabChange: (id: string) => void;
  onSelectStudent?: (student: StudentPaceRow) => void;
}) {
  const ar = lang === "ar";
  const { board, groups } = useProjectGroups(cohortRows);
  const tab = (
    activeTab === "progress" || !["home", "peers", "projects", "path", "followups"].includes(activeTab)
      ? "home"
      : activeTab
  ) as StudentTab;

  useEffect(() => {
    if (activeTab === "progress") onActiveTabChange("home");
  }, [activeTab, onActiveTabChange]);

  if (!student) {
    return (
      <section className="table-panel student-home">
        <h2>{ar ? "لم يتم العثور على بيانات الطالب" : "Student profile not found"}</h2>
        <p>
          {ar
            ? "اطلب من المنتور ربط حسابك ببيانات الأكاديمية."
            : "Ask your mentor to link your account to an academy record."}
        </p>
      </section>
    );
  }

  const notes = interventions
    .filter((item) => item.studentId === student.studentId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const mentor =
    findAssignedMentor(student, accounts, mentors) ??
    mentors.find((item) => item.id === viewer.mentorId);
  const last = lastGroupFor(board, student, groups);
  const go = (next: StudentTab) => onActiveTabChange(next);

  if (tab === "peers") {
    return (
      <StudentPeersPage
        student={student}
        cohortRows={cohortRows}
        lang={lang}
        accounts={accounts}
        mentors={mentors}
        board={board}
        groups={groups}
        onSelectStudent={onSelectStudent}
      />
    );
  }
  if (tab === "projects") {
    return (
      <StudentProjectPage
        student={student}
        groups={groups}
        lang={lang}
        onSelectStudent={onSelectStudent}
      />
    );
  }
  if (tab === "path") {
    return <StudentPathPage student={student} lang={lang} />;
  }
  if (tab === "followups") {
    return (
      <StudentNotesPage
        notes={notes}
        lang={lang}
        accounts={accounts}
        viewer={viewer}
        onOpenProfile={onOpenProfile}
      />
    );
  }

  const classmates = cohortRows
    .filter((row) => row.studentId !== student.studentId)
    .slice()
    .sort((a, b) => b.actualLevel - a.actualLevel);
  const peers = classmates.slice(0, 3);

  return (
    <div className="pulse-home">
      <div className="pulse-stats">
        <article className="pulse-stat pulse-stat-days">
          <small>{ar ? "أيام نشطة" : "Active days"}</small>
          <div
            className="pulse-stat-ring"
            style={{
              ["--p" as string]: `${Math.min(100, ((student.activeAcademicDays % 30) / 30) * 100)}%`,
            }}
          >
            <b>{student.activeAcademicDays}</b>
          </div>
          <span>{ar ? "الساعة تعمل · ٣٠ يومًا لكل شهر" : "Clock running · 30 days each month"}</span>
        </article>
        <article className="pulse-stat pulse-stat-month">
          <small>{ar ? "شهر المنهج" : "Curriculum month"}</small>
          <b>{student.curriculumMonth || "—"}</b>
          <ol className="pulse-stat-months" aria-hidden="true">
            {PATH_MONTHS.map((step) => (
              <li
                key={step.month}
                className={
                  student.curriculumMonth === step.month
                    ? "now"
                    : student.curriculumMonth > step.month
                      ? "done"
                      : undefined
                }
              />
            ))}
          </ol>
          <span>{ar ? "موقعك على خط الشهور" : "Where you sit on the month line"}</span>
        </article>
        <article className="pulse-stat pulse-stat-level">
          <small>{ar ? "المستوى" : "Level"}</small>
          <b>{student.actualLevel}</b>
          <span>{statusNames[lang][student.paceStatus]}</span>
        </article>
      </div>
      <div className="pulse-split">
        <article className="pulse-you-pace">
          <h3>
            {ar
              ? `أين تقف على خط الشهر ${student.curriculumMonth || "—"}`
              : `Where you sit on the month ${student.curriculumMonth || "—"} line`}
          </h3>
          <p>{paceLine(student, ar)}</p>
          <LevelTrack student={student} lang={lang} />
        </article>
        <aside className="pulse-you-side">
          <h3>{ar ? "المنتور" : "Your mentor"}</h3>
          {mentor ? (
            <div className="pulse-mentor-row">
              <ProfileAvatar account={mentor} size="medium" />
              <span>
                <b>{mentor.name}</b>
                <small>{ar ? "منسقك" : "Your mentor"}</small>
              </span>
            </div>
          ) : (
            <p className="pulse-muted">{ar ? "لم يُسند منتور بعد." : "No mentor assigned yet."}</p>
          )}
          <p className="pulse-muted">
            {ar ? "منذ" : "Since"} {dateText(student.enrolledAt, lang)}
          </p>
          {notes[0] ? (
            <blockquote>
              <p>{notes[0].note}</p>
              <SeeMore
                label={ar ? "كل الملاحظات" : "See more"}
                onClick={() => go("followups")}
                when={notes.length > 1}
              />
            </blockquote>
          ) : null}
        </aside>
      </div>
      <section className="pulse-cohort">
      <CohortLevelHistogram
        rows={cohortRows}
        accounts={accounts}
        mentors={mentors}
        lang={lang}
        highlightedStudentId={student.studentId}
        compact
        onSelectStudent={onSelectStudent}
      />
      <div className="pulse-split">
        <article className="pulse-card">
          <h3>{ar ? "زملاؤك" : "Classmates"}</h3>
          {peers.length ? (
            <ul className="pulse-person-list">
              {peers.map((peer) => {
                const group = lastGroupFor(board, peer, groups);
                return (
                  <li key={peer.studentId}>
                    <button type="button" onClick={() => onSelectStudent?.(peer)}>
                      <RowAvatar student={peer} />
                      <span>
                        <b>{peer.displayName || peer.login}</b>
                        <small>
                          {ar ? "المستوى" : "Level"} {peer.actualLevel}
                          {group?.name ? ` · ${group.name}` : ""}
                          {group?.status ? ` · ${group.status}` : ""}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="pulse-muted">{ar ? "لا زملاء في المجموعة بعد." : "No classmates in this cohort yet."}</p>
          )}
        </article>
        {last?.name ? (
          <article className="pulse-card">
            <h3>{ar ? "فريق المشروع الحالي" : "Current project teams"}</h3>
            <p>
              {last.name} <StatusPill status={last.status} />
            </p>
            <p className="pulse-muted">
              {(last.mates.length ? last.mates : [])
                .map((member) => member.displayName || member.login)
                .join(", ") || (ar ? "أنت فقط في هذا المشروع الآن" : "You are the only one on this project right now")}
            </p>
            <SeeMore
              label={ar ? "كل الفرق" : "See more"}
              onClick={() => go("projects")}
              when={groups.length > 1}
            />
          </article>
        ) : null}
      </div>
      </section>
    </div>
  );
}

function StudentPeersPage({
  student,
  cohortRows,
  lang,
  accounts,
  mentors,
  board,
  groups,
  onSelectStudent,
}: {
  student: StudentPaceRow;
  cohortRows: StudentPaceRow[];
  lang: Language;
  accounts: PulseAccount[];
  mentors: PulseAccount[];
  board: ProgressBoard | null;
  groups: ProjectGroup[];
  onSelectStudent?: (student: StudentPaceRow) => void;
}) {
  const ar = lang === "ar";
  const sorted = [...cohortRows].sort(
    (a, b) =>
      b.actualLevel - a.actualLevel ||
      (a.displayName || a.login).localeCompare(b.displayName || b.login),
  );
  return (
    <div className="pulse-page">
      <section className="pulse-cohort">
      <CohortLevelHistogram
        rows={cohortRows}
        accounts={accounts}
        mentors={mentors}
        lang={lang}
        highlightedStudentId={student.studentId}
      />
      <section className="pulse-card">
        <h3>{ar ? "أين يقف الجميع" : "Where everyone sits"}</h3>
        <ul className="pulse-person-list">
          {sorted.map((peer) => {
            const group = lastGroupFor(board, peer, groups);
            return (
              <li key={peer.studentId}>
                <button type="button" onClick={() => onSelectStudent?.(peer)}>
                  <RowAvatar student={peer} />
                  <span>
                    <b>
                      {peer.displayName || peer.login}
                      {peer.studentId === student.studentId ? (ar ? " (أنت)" : " (you)") : ""}
                    </b>
                    <small>
                      {ar ? "المستوى" : "Level"} {peer.actualLevel}
                      {group?.name ? ` · ${group.name}` : ""}
                      {group?.status ? ` · ${group.status}` : ""}
                      {group?.mates.length
                        ? ` · ${group.mates.map((member) => member.displayName || member.login).join(", ")}`
                        : ""}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      </section>
    </div>
  );
}

function StudentProjectPage({
  student,
  groups,
  lang,
  onSelectStudent,
}: {
  student: StudentPaceRow;
  groups: ProjectGroup[];
  lang: Language;
  onSelectStudent?: (student: StudentPaceRow) => void;
}) {
  const ar = lang === "ar";
  const [openId, setOpenId] = useState<string | null>(null);
  const open = groups.find((group) => group.id === openId);
  return (
    <div className="pulse-page">
      <section className="pulse-card">
        <h3>{ar ? "فرق المشروع الحالي" : "Teams in this project"}</h3>
        <p className="pulse-muted">
          {ar
            ? "الحالات من بوابة 01Edu: Succeeded و Audit و In Progress و Setup. أي فريق يُفتح."
            : "Statuses are the portal words: Succeeded, Audit, In Progress, Setup. Any team opens."}
        </p>
        {groups.length === 0 && (
          <p className="pulse-muted">
            {ar
              ? "لا توجد فرق في سجل التقدم بعد."
              : "No project groups are in the progress record yet."}
          </p>
        )}
        <ul className="pulse-team-list">
          {groups.map((group) => {
            const isOpen = openId === group.id;
            return (
              <li key={group.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  className={isOpen ? "active" : undefined}
                  onClick={() => setOpenId(isOpen ? null : group.id)}
                >
                  <span>
                    <b>{group.name}</b>
                    <small>
                      {group.members.length} {ar ? "أعضاء" : "members"}
                      {group.members.some((member) => member.studentId === student.studentId)
                        ? ar
                          ? " · فريقك"
                          : " · your group"
                        : ""}
                    </small>
                  </span>
                  <StatusPill status={group.status} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {open && (
        <section className="pulse-card">
          <h3>{open.name}</h3>
          <StatusPill status={open.status} />
          <ul className="pulse-person-list">
            {open.members.map((member) => (
              <li key={member.studentId}>
                <button type="button" onClick={() => onSelectStudent?.(member)}>
                  <span>
                    <b>{member.displayName || member.login}</b>
                    <small>
                      {ar ? "المستوى" : "Level"} {member.actualLevel}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StudentPathPage({ student, lang }: { student: StudentPaceRow; lang: Language }) {
  const ar = lang === "ar";
  const here = student.curriculumMonth || 0;
  const maxExpected = Math.max(1, ...PATH_MONTHS.map((step) => step.expected), student.actualLevel);
  return (
    <div className="pulse-page">
      <section className="pulse-card pulse-card-wide pulse-path-board">
        <header className="pulse-path-head">
          <div>
            <h3>{ar ? "مسار المنهج" : "Curriculum path"}</h3>
            <p className="pulse-muted">
              {here
                ? ar
                  ? `أنت في الشهر ${here}. المستوى ${student.actualLevel}.`
                  : `You are in month ${here}. Level ${student.actualLevel}.`
                : ar
                  ? "شهرك الحالي غير ظاهر على الخط بعد."
                  : "Your current month is not on this line yet."}
            </p>
          </div>
          <ul className="pulse-path-legend" aria-hidden="true">
            <li className="done">{ar ? "تم" : "Passed"}</li>
            <li className="now">{ar ? "الآن" : "Now"}</li>
            <li className="ahead">{ar ? "قادم" : "Ahead"}</li>
            <li className="gate">{ar ? "نقطة تحقق" : "Checkpoint"}</li>
          </ul>
        </header>
        <ol className="pulse-path-rail" aria-label={ar ? "خط الشهور" : "Month rail"}>
          {PATH_MONTHS.map((step) => {
            const state =
              here && step.month < here ? "done" : here && step.month === here ? "now" : "ahead";
            return (
              <li key={step.month} className={state} aria-current={state === "now" ? "step" : undefined}>
                <span className={`pulse-path-dot${step.checkpoint ? " gate" : ""}`} />
                <b>
                  {ar ? "ش" : "M"}
                  {step.month}
                </b>
                {state === "now" ? <small>{ar ? "أنت هنا" : "you"}</small> : null}
              </li>
            );
          })}
        </ol>
        <ol className="pulse-timeline">
          {PATH_MONTHS.map((step, index) => {
            const state =
              here && step.month < here ? "done" : here && step.month === here ? "now" : "ahead";
            const fill = Math.min(100, (student.actualLevel / maxExpected) * 100);
            const expectedMark = Math.min(100, (step.expected / maxExpected) * 100);
            const minMark = Math.min(100, (step.min / maxExpected) * 100);
            return (
              <li key={step.month} className={state} aria-current={state === "now" ? "step" : undefined}>
                <span className={`pulse-timeline-node${step.checkpoint ? " gate" : ""}`} aria-hidden="true">
                  {index + 1}
                </span>
                <article>
                  <header>
                    <b>
                      {ar ? "شهر" : "Month"} {step.month}
                    </b>
                    {state === "now" ? <em>{ar ? "موقعك" : "You are here"}</em> : null}
                    {state === "done" ? <em className="passed">{ar ? "اجتزت هذا الشهر" : "Passed"}</em> : null}
                    {step.checkpoint ? (
                      <span className="pulse-checkpoint-chip">
                        {ar ? "نقطة تحقق" : "Checkpoint"} {step.checkpoint}
                      </span>
                    ) : null}
                  </header>
                  <dl>
                    <div>
                      <dt>{ar ? "حد أدنى" : "Minimum"}</dt>
                      <dd>{step.min}</dd>
                    </div>
                    <div>
                      <dt>{ar ? "متوقع" : "Expected"}</dt>
                      <dd>{step.expected}</dd>
                    </div>
                    {state === "now" ? (
                      <div>
                        <dt>{ar ? "مستواك" : "Your level"}</dt>
                        <dd>{student.actualLevel}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {state === "now" ? (
                    <>
                      <div
                        className="pulse-timeline-meter"
                        role="img"
                        aria-label={ar ? "مستواك بين الحد الأدنى والمتوقع" : "Your level between minimum and expected"}
                      >
                        <i className="fill" style={{ width: `${fill}%` }} />
                        <i className="mark min" style={{ left: `${minMark}%` }} />
                        <i className="mark exp" style={{ left: `${expectedMark}%` }} />
                      </div>
                      <div className="pulse-track-caption">
                        <span>{ar ? "حد أدنى" : "min"} {step.min} · {ar ? "متوقع" : "exp"} {step.expected}</span>
                        <span>{ar ? "مستواك" : "your level"} {student.actualLevel}</span>
                      </div>
                    </>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function StudentNotesPage({
  notes,
  lang,
  accounts,
  viewer,
  onOpenProfile,
}: {
  notes: Intervention[];
  lang: Language;
  accounts: PulseAccount[];
  viewer: PulseSession;
  onOpenProfile: (account: PulseAccount) => void;
}) {
  const ar = lang === "ar";
  const timestamp = (value: string) => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? value
      : new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(parsed);
  };
  return (
    <div className="pulse-page">
      <section className="pulse-card">
        <h3>{ar ? "ملاحظات المنتور" : "Mentor notes"}</h3>
        {notes.length === 0 && (
          <p className="pulse-muted">{ar ? "لا توجد ملاحظات حتى الآن." : "No notes yet."}</p>
        )}
        <ul className="pulse-notes">
          {notes.map((item) => {
            const author = accounts.find((account) => account.id === item.authorId) ??
              (item.authorId === viewer.id ? viewer : undefined);
            return (
              <li key={item.id}>
                {author ? (
                  <button type="button" onClick={() => onOpenProfile(author)}>
                    <b>{author.name}</b>
                  </button>
                ) : (
                  <b>{item.authorName || (ar ? "المنتور" : "Your mentor")}</b>
                )}
                <time dateTime={item.createdAt}>{timestamp(item.createdAt)}</time>
                <p>{item.note}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export function PersonPanel({
  student,
  accounts,
  lang,
  onClose,
  onTakeAction,
  canTakeAction,
}: {
  student: StudentPaceRow;
  accounts: PulseAccount[];
  lang: Language;
  onClose: () => void;
  onTakeAction?: (student: StudentPaceRow) => void;
  canTakeAction: boolean;
}) {
  const ar = lang === "ar";
  const linked = findLinkedStudentAccount(student, accounts);
  const email = linked?.email || student.email || "";
  return (
    <ModalDialog
      open
      onClose={onClose}
      labelledBy="student-detail-title"
      className="detail-panel pulse-person-panel"
    >
      <header className="detail-header">
        <div>
          <RowAvatar student={student} />
          <div>
            <h1 id="student-detail-title">{student.displayName || student.login}</h1>
            <small>@{student.login}</small>
          </div>
        </div>
        <button type="button" className="detail-close" onClick={onClose} aria-label={ar ? "إغلاق" : "Close"}>
          ×
        </button>
      </header>
      <div className="pulse-person-grid">
        <section>
          <h2>{ar ? "بيانات شخصية" : "Personal"}</h2>
          <dl>
            <div>
              <dt>{ar ? "البريد" : "Email"}</dt>
              <dd>{email || "—"}</dd>
            </div>
            <div>
              <dt>{ar ? "العمر" : "Age"}</dt>
              <dd>{student.age ?? "—"}</dd>
            </div>
            <div>
              <dt>{ar ? "الهاتف" : "Phone"}</dt>
              <dd>{student.phone || "—"}</dd>
            </div>
            <div>
              <dt>{ar ? "المنتور" : "Mentor"}</dt>
              <dd>{student.mentorName || "—"}</dd>
            </div>
          </dl>
        </section>
        <section>
          <h2>{ar ? "التقدم" : "Pace"}</h2>
          <span className={`status-badge ${student.paceStatus.toLowerCase()}`}>
            <i />
            {statusNames[lang][student.paceStatus]}
          </span>
          <LevelTrack student={student} lang={lang} />
          <dl>
            <div>
              <dt>{ar ? "المستوى" : "Level"}</dt>
              <dd>{student.actualLevel}</dd>
            </div>
            <div>
              <dt>{ar ? "حد أدنى / متوقع" : "Minimum / expected"}</dt>
              <dd>
                {student.minimumLevel ?? "—"} / {student.expectedLevel ?? "—"}
              </dd>
            </div>
            <div>
              <dt>{ar ? "شهر المنهج" : "Curriculum month"}</dt>
              <dd>{student.curriculumMonth || "—"}</dd>
            </div>
            <div>
              <dt>{ar ? "أيام نشطة" : "Active days"}</dt>
              <dd>{student.activeAcademicDays}</dd>
            </div>
          </dl>
        </section>
      </div>
      {canTakeAction && onTakeAction && (
        <div className="student-detail-actions">
          <button
            className="primary-button student-action-button"
            type="button"
            onClick={() => onTakeAction(student)}
          >
            {ar ? "إضافة متابعة" : "Add follow-up"}
          </button>
        </div>
      )}
    </ModalDialog>
  );
}

export function MentorHome({
  rows,
  assignedLogins,
  lang,
  onSelect,
  onViewAll,
  mentors = [],
  onOpenMentor,
}: {
  rows: StudentPaceRow[];
  assignedLogins: Set<string>;
  lang: Language;
  onSelect: (student: StudentPaceRow) => void;
  onViewAll: () => void;
  mentors?: PulseAccount[];
  onOpenMentor?: (mentor: PulseAccount) => void;
}) {
  const ar = lang === "ar";
  const mine = rows.filter((row) =>
    assignedLogins.has((row.login ?? "").trim().replace(/^@/, "").toLowerCase()),
  );
  const pool = mine.length ? mine : rows;
  const onTrack = pool.filter((row) => row.paceStatus === "GREEN").length;
  const watch = pool.filter((row) => row.paceStatus === "YELLOW").length;
  const behind = pool.filter((row) => row.paceStatus === "RED").length;
  const paused = pool.filter((row) => row.paceStatus === "PAUSED").length;
  const needs = pool
    .filter(
      (row) =>
        row.paceStatus === "RED" ||
        row.paceStatus === "YELLOW" ||
        row.paceStatus === "PAUSED",
    )
    .slice(0, 4);
  return (
    <div className="pulse-home">
      <div className="pulse-stats">
        <article className="pulse-stat">
          <small>{ar ? "على المسار" : "On track"}</small>
          <b>{onTrack}</b>
        </article>
        <article className="pulse-stat">
          <small>{ar ? "متابعة" : "Watch"}</small>
          <b>{watch}</b>
        </article>
        <article className="pulse-stat">
          <small>{ar ? "متأخر" : "Behind"}</small>
          <b>{behind}</b>
        </article>
      </div>
      <div className="pulse-split">
        <article className="pulse-you-pace">
          <h3>{ar ? "يحتاج حديثًا" : "Needs a conversation"}</h3>
          {paused > 0 ? (
            <p className="pulse-muted">
              {paused} {ar ? "متوقف" : "paused"}
            </p>
          ) : null}
          {needs.length ? (
            <ul className="pulse-person-list">
              {needs.map((row) => (
                <li key={row.studentId}>
                  <button type="button" onClick={() => onSelect(row)}>
                    <span>
                      <b>{row.displayName || row.login}</b>
                      <small>
                        {ar ? "المستوى" : "Level"} {row.actualLevel}
                        {row.minimumLevel !== null ? ` · ${ar ? "حد أدنى" : "min"} ${row.minimumLevel}` : ""}
                      </small>
                    </span>
                    <span className={`status-badge ${row.paceStatus.toLowerCase()}`}>
                      <i />
                      {statusNames[lang][row.paceStatus]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pulse-muted">{ar ? "لا أحد يحتاج حديثًا الآن." : "Nobody needs a conversation right now."}</p>
          )}
          <SeeMore label={ar ? "عرض الكل" : "View all"} onClick={onViewAll} when={pool.length > 4} />
        </article>
        {mentors.length > 0 && onOpenMentor ? (
          <aside className="pulse-you-side">
            <h3>{ar ? "مساحات المنتورز" : "Mentor workspaces"}</h3>
            <p className="pulse-muted">
              {ar ? "عرض فقط. لا يمكن تغيير طلاب منتور آخر." : "View only. You cannot change another mentor’s students."}
            </p>
            <ul className="pulse-person-list">
              {mentors.slice(0, 3).map((mentor) => (
                <li key={mentor.id}>
                  <button type="button" onClick={() => onOpenMentor(mentor)}>
                    <span>
                      <b>{mentor.name}</b>
                      <small>{mentor.email}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

export function WhoNeedsYou({
  rows,
  lang,
  onSelect,
}: {
  rows: StudentPaceRow[];
  lang: Language;
  onSelect: (student: StudentPaceRow) => void;
}) {
  const ar = lang === "ar";
  const chart = rows
    .filter((row) => row.paceStatus !== "PAUSED" && row.gapToMinimum !== null)
    .slice()
    .sort((a, b) => (a.gapToMinimum ?? 0) - (b.gapToMinimum ?? 0));
  const max = Math.max(3, ...chart.map((row) => Math.abs(row.gapToMinimum ?? 0)));
  return (
    <section className="pulse-card pulse-card-wide">
      <h3>{ar ? "الفارق عن الحد الأدنى" : "Gap to the minimum"}</h3>
      <p className="pulse-muted">
        {ar
          ? "يسار الخط تحت الحد الأدنى. الطالب المتوقف خارج الرسم."
          : "Left of the line is below the minimum. A paused clock stays off this chart."}
      </p>
      <ul className="pulse-gap-list">
        {chart.map((row) => {
          const gap = row.gapToMinimum ?? 0;
          const width = `${(Math.abs(gap) / max) * 50}%`;
          return (
            <li key={row.studentId}>
              <button type="button" onClick={() => onSelect(row)}>
                <span>{row.displayName || row.login}</span>
                <span className="pulse-gap-bar">
                  <em
                    className={gap < 0 ? "behind" : "ahead"}
                    style={
                      gap < 0
                        ? { right: "50%", width }
                        : { left: "50%", width }
                    }
                  />
                </span>
                <b>
                  {gap > 0 ? "+" : ""}
                  {gap}
                </b>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PaceRulesPage({
  rule,
  lang,
}: {
  rule?: { version: string; status: string; approved: boolean } | null;
  lang: Language;
}) {
  const ar = lang === "ar";
  return (
    <section className="pulse-card pulse-card-wide pulse-rules-card">
      <header className="pulse-rules-head">
        <div>
          <span className="eyebrow">{ar ? "حوكمة التقدم" : "PACE GOVERNANCE"}</span>
          <h3>{ar ? "قواعد التقدم" : "Pace rules"}</h3>
          <p className="pulse-muted">
            {ar
              ? "إصدار القواعد المرجعي المستخدم لتقييم المسار والمستوى المتوقع."
              : "Active curriculum rule version used by the server to classify student pace."}
          </p>
        </div>
        {rule ? (
          <span className={`status-badge ${rule.approved ? "green" : "yellow"}`}>
            <i />
            {rule.approved ? (ar ? "معتمد" : "Approved") : (ar ? "قيد المراجعة" : "Unapproved")}
          </span>
        ) : null}
      </header>
      <dl className="pulse-meta-list pulse-rules-grid">
        <div>
          <dt>{ar ? "الإصدار" : "Version"}</dt>
          <dd>{rule?.version || "—"}</dd>
        </div>
        <div>
          <dt>{ar ? "الحالة" : "Status"}</dt>
          <dd>{rule?.status || "—"}</dd>
        </div>
        <div>
          <dt>{ar ? "معتمد" : "Approved"}</dt>
          <dd>{rule ? (rule.approved ? (ar ? "نعم" : "Yes") : ar ? "لا" : "No") : "—"}</dd>
        </div>
      </dl>
    </section>
  );
}

export function CohortShapePage({
  rows,
  accounts,
  mentors,
  lang,
}: {
  rows: StudentPaceRow[];
  accounts: PulseAccount[];
  mentors: PulseAccount[];
  lang: Language;
}) {
  const ar = lang === "ar";
  const months = useMemo(() => {
    const counts = new Map<number, number>();
    rows.forEach((row) =>
      counts.set(row.curriculumMonth, (counts.get(row.curriculumMonth) ?? 0) + 1),
    );
    return [...counts.entries()].sort(([a], [b]) => a - b);
  }, [rows]);
  const max = Math.max(1, ...months.map(([, count]) => count));
  return (
    <div className="pulse-page">
      <section className="pulse-cohort">
      <CohortLevelHistogram rows={rows} accounts={accounts} mentors={mentors} lang={lang} />
      <section className="pulse-card pulse-month-card">
        <header className="pulse-month-head">
          <div>
            <span className="eyebrow">{ar ? "توزيع المنهج" : "CURRICULUM SPREAD"}</span>
            <h3>{ar ? "الطلاب حسب شهر المنهج" : "Students by curriculum month"}</h3>
          </div>
          <span className="cohort-histogram-total">
            {months.length} {ar ? "مجموعات" : months.length === 1 ? "month" : "months"}
          </span>
        </header>
        <div className="pulse-month-bars">
          {months.map(([month, count]) => (
            <div key={month}>
              <b>{count}</b>
              <span style={{ height: `${Math.max(6, (count / max) * 120)}px` }} />
              <small>
                {month > 0 ? `M${month}` : "—"}
              </small>
            </div>
          ))}
        </div>
      </section>
      </section>
    </div>
  );
}
