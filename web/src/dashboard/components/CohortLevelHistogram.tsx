import { useEffect, useMemo, useRef, useState } from "react";
import type { StudentPaceRow } from "../../domain";
import type { PulseAccount } from "../../identity";
import { findAssignedMentor } from "../../studentAccountLink.js";
import { statusNames } from "../config";
import type { Language } from "../config";

// Group students into level buckets; names remain in the accessible roster below.
export function CohortLevelHistogram({
  rows,
  accounts,
  mentors,
  lang,
  highlightedStudentId,
  compact = false,
  onSelectStudent,
}: {
  rows: StudentPaceRow[];
  accounts: PulseAccount[];
  mentors: PulseAccount[];
  lang: Language;
  highlightedStudentId?: number;
  compact?: boolean;
  onSelectStudent?: (student: StudentPaceRow) => void;
}) {
  const ar = lang === "ar";
  const buckets = useMemo(() => {
    const levels = [...new Set(rows.map((row) => row.actualLevel))].sort((a, b) => a - b);
    const min = levels[0] ?? 0;
    const max = levels.at(-1) ?? min;
    const step = levels.length > 16 ? Math.max(1, Math.ceil((max - min + 1) / 16)) : 1;
    const grouped = new Map<string, { label: string; rows: StudentPaceRow[] }>();
    for (const row of rows) {
      const start = Math.floor((row.actualLevel - min) / step) * step + min;
      const end = start + step - 1;
      const key = `${start}:${end}`;
      const bucket = grouped.get(key) ?? { label: step === 1 ? String(start) : `${start}–${end}`, rows: [] };
      bucket.rows.push(row);
      grouped.set(key, bucket);
    }
    return [...grouped.entries()]
      .map(([key, bucket]) => ({ key, ...bucket }))
      .sort((a, b) => Number(a.key.split(":")[0]) - Number(b.key.split(":")[0]));
  }, [rows]);
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);
  const rosterRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (highlightedStudentId == null) return;
    const yours = buckets.find((item) =>
      item.rows.some((row) => row.studentId === highlightedStudentId),
    );
    if (yours) {
      setSelectedBucket(yours.key);
    }
  }, [buckets, highlightedStudentId]);
  const currentBucket = buckets.find((bucket) => bucket.key === selectedBucket) ?? buckets[0];
  const visibleRows = currentBucket?.rows ?? rows;
  useEffect(() => {
    const node = rosterRef.current;
    if (node) node.scrollTop = 0;
  }, [selectedBucket, visibleRows]);
  const maxCount = Math.max(
    1,
    ...buckets.map((bucket) => bucket.rows.length),
  );

  return (
    <section
      className={`cohort-histogram${compact ? " compact" : ""}`}
      aria-label={ar ? "توزيع مستويات الطلاب" : "Student level distribution"}
    >
      <header>
        <div>
          <span className="eyebrow">
            {ar ? "مقارنة الكوهورت" : "COHORT COMPARISON"}
          </span>
          <h2>
            {ar ? "توزيع الطلاب حسب المستوى" : "Students by current level"}
          </h2>
          {!compact && (
            <p>
              {ar
                ? "اختر عمودًا لعرض أسماء الطلاب والمنتور وحالة التقدم."
                : "Select a bar to see the students, their mentor, and pace status."}
            </p>
          )}
        </div>
        <span className="cohort-histogram-total">
          {rows.length}{" "}
          {ar ? "طالب" : rows.length === 1 ? "student" : "students"}
        </span>
      </header>
      {buckets.length ? (
        <>
          <div
            className="cohort-histogram-chart"
            role="group"
            aria-label={
              ar ? "أعمدة توزيع المستويات" : "Level distribution bars"
            }
          >
            {buckets.map((bucket) => {
              const count = bucket.rows.length;
              const selected = currentBucket?.key === bucket.key;
              return (
                <button
                  type="button"
                  className={`cohort-level-bar${selected ? " selected" : ""}`}
                  key={bucket.key}
                  aria-pressed={selected}
                  aria-label={`${ar ? "المستوى" : "Level"} ${bucket.label}: ${count} ${ar ? "طالب" : count === 1 ? "student" : "students"}`}
                  onClick={() => setSelectedBucket(bucket.key)}
                >
                  <span className="cohort-level-count">{count}</span>
                  <span className="cohort-level-bar-track">
                    <i
                      style={{
                        height: `${Math.max(8, (count / maxCount) * 100)}%`,
                      }}
                    />
                  </span>
                  <b>{bucket.label}</b>
                </button>
              );
            })}
          </div>
          {compact && currentBucket ? (
            <div className="cohort-level-compact-roster" aria-live="polite">
              <div className="cohort-level-roster-heading">
                <b>
                  {ar ? "المستوى" : "Level"} {currentBucket.label}
                </b>
                <span>
                  {visibleRows.length}{" "}
                  {ar
                    ? "طالب"
                    : visibleRows.length === 1
                      ? "student"
                      : "students"}
                </span>
              </div>
              <div className="cohort-level-compact-chips">
                {visibleRows.map((student) => {
                  const isYou = student.studentId === highlightedStudentId;
                  const label = (
                    <>
                      <span>{student.displayName || student.login}</span>
                      {isYou ? <em>{ar ? "أنت" : "you"}</em> : null}
                    </>
                  );
                  return onSelectStudent ? (
                    <button
                      type="button"
                      key={student.studentId}
                      className={`cohort-level-chip${isYou ? " is-you" : ""}`}
                      onClick={() => onSelectStudent(student)}
                    >
                      {label}
                    </button>
                  ) : (
                    <span
                      key={student.studentId}
                      className={`cohort-level-chip${isYou ? " is-you" : ""}`}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}
          {!compact && <div className="cohort-level-roster" aria-live="polite">
            <div className="cohort-level-roster-heading">
              <b>
                {currentBucket ? `${ar ? "المستوى" : "Level"} ${currentBucket.label}` : ar ? "كل الطلاب" : "All students"}
              </b>
              <span>
                {visibleRows.length}{" "}
                {ar
                  ? "طالب"
                  : visibleRows.length === 1
                    ? "student"
                    : "students"}
              </span>
            </div>
            <div
              className="cohort-level-roster-grid"
              ref={rosterRef}
              tabIndex={visibleRows.length > 3 ? 0 : undefined}
              aria-label={ar ? "طلاب هذا المستوى" : "Students at this level"}
            >
              {visibleRows.map((student) => {
                const mentor = findAssignedMentor(student, accounts, mentors);
                const content = (
                  <>
                    <span className="cohort-level-student-name">
                      <b>{student.displayName || student.login}</b>
                      <small>@{student.login}</small>
                      <em className="cohort-level-mentor">
                        {mentor?.name ?? (ar ? "غير مسند" : "Unassigned")}
                      </em>
                    </span>
                    <span
                      className={`status-badge ${student.paceStatus.toLowerCase()}`}
                    >
                      <i />
                      {statusNames[lang][student.paceStatus]}
                    </span>
                  </>
                );
                return onSelectStudent ? (
                  <button
                    type="button"
                    className={`cohort-level-student${student.studentId === highlightedStudentId ? " highlighted" : ""}`}
                    key={student.studentId}
                    onClick={() => onSelectStudent(student)}
                  >
                    {content}
                  </button>
                ) : (
                  <article
                    className={`cohort-level-student${student.studentId === highlightedStudentId ? " highlighted" : ""}`}
                    key={student.studentId}
                  >
                    {content}
                  </article>
                );
              })}
            </div>
          </div>}
        </>
      ) : (
        <p className="analysis-empty">
          {ar
            ? "لا توجد بيانات مستويات متاحة."
            : "No level data is available yet."}
        </p>
      )}
    </section>
  );
}
