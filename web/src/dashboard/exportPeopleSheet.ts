import type { StudentPaceRow } from "../domain";
import { getCohortProgress, progressStudentProjects } from "../data/students";
import type { ProgressBoard, StaffMember } from "../data/students";
import type { PulseAccount } from "../identity";
import { findLinkedStudentAccount } from "../studentAccountLink.js";
import type { Intervention } from "./config";
import { dashboardProjectSet } from "./projectCatalog";

type PeopleSheetInput = {
  students: StudentPaceRow[];
  accounts: PulseAccount[];
  staff: { managers: StaffMember[]; mentors: StaffMember[] } | null;
  interventions: Intervention[];
  cohortName: string;
  snapshotDate?: string;
  live: boolean;
};

type ProgressStudent = ProgressBoard["students"][number];

function xml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cell(value: string | number | null | undefined, header = false) {
  const style = header ? ` ss:StyleID="Header"` : "";
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<Cell${style}><Data ss:Type="Number">${value}</Data></Cell>`;
  }
  const text = value === null || value === undefined ? "" : String(value);
  return `<Cell${style}><Data ss:Type="String">${xml(text)}</Data></Cell>`;
}

function sheet(name: string, rows: (string | number | null | undefined)[][]) {
  const body = rows
    .map(
      (row, index) =>
        `<Row>${row.map((value) => cell(value, index === 0)).join("")}</Row>`,
    )
    .join("");
  return `<Worksheet ss:Name="${xml(name)}"><Table>${body}</Table></Worksheet>`;
}

function blank(value: string | number | null | undefined) {
  return value === null || value === undefined || value === "" ? "" : value;
}

function demoBoard(students: StudentPaceRow[]): ProgressBoard {
  const projects = dashboardProjectSet.map((project) => ({
    id: 0,
    name: project.name.en,
    path: project.id,
  }));
  return {
    source: "demo",
    projects,
    students: students.map((student) => {
      const completed =
        Math.abs(student.studentId * 3 + student.actualLevel * 2) %
        (projects.length + 1);
      return {
        studentId: student.studentId,
        login: student.login,
        displayName: student.displayName || student.login,
        mentorName: student.mentorName || "",
        done: projects.map((_, index) => index < completed),
        completed,
        total: projects.length,
      };
    }),
  };
}

function latestFollowUp(items: Intervention[]) {
  return [...items].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  )[0];
}

function studentRows(
  input: PeopleSheetInput,
  progress: Map<number, ProgressStudent>,
) {
  const header = [
    "Cohort",
    "Snapshot date",
    "Student ID",
    "Login",
    "Display name",
    "Academy email",
    "Account email",
    "Age",
    "Phone",
    "Enrolled at",
    "Active academic days",
    "Curriculum month",
    "Curriculum round",
    "Current level",
    "Minimum level",
    "Expected level",
    "Checkpoint target",
    "Gap to minimum",
    "Gap to expected",
    "Pace status",
    "01Edu status",
    "Health reasons",
    "Mentor ID",
    "Mentor name",
    "Projects completed",
    "Projects total",
    "Completion percent",
    "Follow-up count",
    "Latest follow-up at",
    "Latest follow-up author",
    "Latest follow-up note",
  ];
  const rows = input.students.map((student) => {
    const account = findLinkedStudentAccount(student, input.accounts);
    const board = progress.get(student.studentId);
    const notes = input.interventions.filter(
      (item) => item.studentId === student.studentId,
    );
    const latest = latestFollowUp(notes);
    const percent =
      board && board.total
        ? Math.round((board.completed / board.total) * 100)
        : "";
    return [
      input.cohortName,
      input.snapshotDate ?? "",
      student.studentId,
      student.login,
      student.displayName || "",
      blank(student.email),
      account?.email || "",
      blank(student.age),
      blank(student.phone),
      student.enrolledAt,
      student.activeAcademicDays,
      student.curriculumMonth,
      blank(student.curriculumRound),
      student.actualLevel,
      blank(student.minimumLevel),
      blank(student.expectedLevel),
      blank(student.checkpointTarget),
      blank(student.gapToMinimum),
      blank(student.gapToExpected),
      student.paceStatus,
      student.sourceStatus,
      student.healthReasonCodes.join("; "),
      blank(student.mentorId),
      student.mentorName || "",
      board ? board.completed : "",
      board ? board.total : "",
      percent,
      notes.length,
      latest?.createdAt ?? "",
      latest?.authorName ?? "",
      latest?.note ?? "",
    ];
  });
  return [header, ...rows];
}

function projectRows(
  students: StudentPaceRow[],
  board: ProgressBoard | null,
) {
  const header = [
    "Student ID",
    "Login",
    "Display name",
    "Project",
    "Path",
    "Done",
  ];
  if (!board) return [header];
  const names = new Map(
    students.map((student) => [student.studentId, student]),
  );
  const rows = board.students.flatMap((student) =>
    progressStudentProjects(board, student).map((project, index) => {
      const pace = names.get(student.studentId);
      return [
        student.studentId,
        pace?.login || student.login,
        pace?.displayName || student.displayName,
        project.name,
        project.path,
        student.done[index] ? "Yes" : "No",
      ];
    }),
  );
  return [header, ...rows];
}

function followUpRows(students: StudentPaceRow[], interventions: Intervention[]) {
  const names = new Map(
    students.map((student) => [student.studentId, student]),
  );
  const header = [
    "Student ID",
    "Login",
    "Display name",
    "Created at",
    "Author",
    "Author role",
    "Note",
  ];
  const rows = [...interventions]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((item) => {
      const student = names.get(item.studentId);
      return [
        item.studentId,
        student?.login ?? "",
        student?.displayName || student?.login || "",
        item.createdAt,
        item.authorName ?? "",
        item.authorRole ?? "",
        item.note,
      ];
    });
  return [header, ...rows];
}

function userRows(input: PeopleSheetInput) {
  const header = [
    "Person ID",
    "Login",
    "Display name",
    "Email",
    "Source role",
    "Pulse role",
  ];
  const staff = [
    ...(input.staff?.managers ?? []),
    ...(input.staff?.mentors ?? []),
  ];
  if (staff.length > 0) {
    return [
      header,
      ...staff.map((member) => [
        member.studentId,
        member.login,
        member.displayName,
        member.email,
        member.sourceRole,
        member.pulseRole,
      ]),
    ];
  }
  return [
    header,
    ...input.accounts
      .filter((account) => account.role !== "student")
      .map((account) => [
        account.id,
        account.studentLogin ?? "",
        account.name,
        account.email,
        "",
        account.role,
      ]),
  ];
}

function workbook(sheets: string) {
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#E7F2EE" ss:Pattern="Solid"/></Style></Styles>
${sheets}
</Workbook>`;
}

/** Downloads an Excel workbook of the people and progress already available from the API. */
export async function downloadPeopleSheet(input: PeopleSheetInput) {
  let board: ProgressBoard | null = null;
  if (input.live) {
    try {
      board = await getCohortProgress();
    } catch {
      board = null;
    }
  } else {
    board = demoBoard(input.students);
  }
  const progress = new Map(
    (board?.students ?? []).map((student) => [student.studentId, student]),
  );
  const xmlBody = workbook(
    [
      sheet("Students", studentRows(input, progress)),
      sheet("Project progress", projectRows(input.students, board)),
      sheet("Follow-ups", followUpRows(input.students, input.interventions)),
      sheet("Users", userRows(input)),
    ].join(""),
  );
  const stamp = (input.snapshotDate || new Date().toISOString()).slice(0, 10);
  const blob = new Blob([xmlBody], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pulse-people-${stamp}.xls`;
  link.click();
  URL.revokeObjectURL(url);
}
