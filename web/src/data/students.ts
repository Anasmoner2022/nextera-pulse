import type { OnTrackKpi, PaceRule, StudentsResponse } from '../domain';
import { mockStudents } from './mockStudents';

export type FollowUp = {
  id: number;
  studentId: number;
  note: string;
  createdAt: string;
  /** Pulse account id of the author, e.g. "01edu-mentor-12" (set by the server from the session). */
  authorId?: string;
  authorName?: string;
  authorRole?: string;
  /** True when the signed-in person may delete this note (its author or a manager). */
  canDelete?: boolean;
};

type InterventionPayload = {
  id: number;
  studentId: number;
  action: string;
  createdAt: string;
  authorId?: number;
  authorName?: string;
  authorRole?: string;
  canDelete?: boolean;
};

/** Set when a role button signs in as the local manager, mentor, or student preview. */
export const demoSessionKey = 'pulse-demo-session';

function demoPreviewActive(): boolean {
  try {
    return Boolean(localStorage.getItem(demoSessionKey));
  } catch {
    return false;
  }
}

export function apiConfigured(): boolean {
  return (import.meta.env.VITE_STUDENTS_SOURCE ?? 'api') === 'api';
}

export function usesLiveApi(): boolean {
  // A leftover demo session still uses the local roster. Role buttons that
  // sign in through the API do not set that session.
  if (demoPreviewActive()) return false;
  return apiConfigured();
}

// The session lives in an HttpOnly cookie set by the API, so every request
// sends credentials; the browser never stores identity or role itself.
function apiUrl(path: string): { url: string; credentials: RequestCredentials } {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
  return { url: `${baseUrl}${path}`, credentials: 'include' };
}

/** Fired when the API answers 401: the session ended, so the app shows the sign-in page. */
export const UNAUTHORIZED_EVENT = 'pulse:unauthorized';

async function readJSON<T>(response: Response): Promise<T> {
  if (response.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new Error('UNAUTHENTICATED');
  }
  if (response.status === 403) throw new Error('You do not have access to this.');
  if (!response.ok) throw new Error(`API returned ${response.status}. Please try again.`);
  return await response.json() as T;
}

const DEMO_LATENCY_MS = 320;

// Keep mock and live records behind one adapter so UI components do not need
// source-specific branches or transport details.
function waitForDemoNetwork(): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, DEMO_LATENCY_MS));
}

export type SyncStageReport = { ok: boolean; rows: number; applied: number; students: number; error?: string };

/** Secret-free state of the backend's scheduled 01Edu live sync. */
export type SyncStatus = {
  /** live: backend has a 01Edu credential; offline: it has none (last synced data); demo: synthetic data in the browser. */
  mode: 'live' | 'offline' | 'demo';
  credentialMode?: 'jwt' | 'app-token' | 'password';
  role?: string;
  canReadCohort?: boolean;
  intervalSeconds?: number;
  running?: boolean;
  lastSuccessAt?: string;
  lastAttemptAt?: string;
  nextRunAt?: string;
  lastError?: string;
  /** "skipped: another instance is syncing" when another server held the sync lock. */
  lastSkipped?: string;
  lastSkippedAt?: string;
  /** Daily pace snapshot job (runs without a 01Edu credential too). */
  snapshots?: { intervalSeconds: number; running: boolean; lastSuccessAt?: string; lastAttemptAt?: string; nextRunAt?: string; lastError?: string; lastSkipped?: string; students: number };
  lastReport?: { status: 'SUCCESS' | 'LIMITED' | 'FAILED'; cohortWide: boolean; roster?: SyncStageReport; levels: SyncStageReport; records: SyncStageReport; progress: SyncStageReport; snapshots: SyncStageReport };
};

export async function getSyncStatus(): Promise<SyncStatus> {
  if (!usesLiveApi()) return { mode: 'demo' };
  const request = apiUrl('/api/v1/sync/status');
  return readJSON<SyncStatus>(await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials }));
}

export async function getStudents(): Promise<StudentsResponse> {
  const source = import.meta.env.VITE_STUDENTS_SOURCE ?? 'api';

  if (source !== 'mock' && source !== 'api') {
    throw new Error(`Unknown VITE_STUDENTS_SOURCE "${source}". Use "mock" or "api".`);
  }

  if (!usesLiveApi()) {
    await waitForDemoNetwork();
    // Return an API-shaped copy, so screens cannot accidentally mutate fixtures.
    return { ...structuredClone(mockStudents), dataSource: 'demo' };
  }

  if (source === 'api') {
    const program = await getProgram();
    const cohorts = program.cohorts.length > 0
      ? program.cohorts
      : [{ id: program.defaultCohortId, name: '' }];
    const lists = await Promise.all(cohorts.map(async (cohort) => {
      const request = apiUrl(`/api/v1/cohorts/${cohort.id}/students`);
      const body = await readJSON<StudentsResponse>(await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials }));
      return {
        ...body,
        students: body.students.map((student) => ({
          ...student,
          cohortId: student.cohortId ?? cohort.id,
          cohortName: student.cohortName || cohort.name,
        })),
      };
    }));
    const seen = new Set<number>();
    const students = lists.flatMap((list) => list.students).filter((student) => {
      if (seen.has(student.studentId)) return false;
      seen.add(student.studentId);
      return true;
    });
    return {
      ...lists[0],
      cohortName: cohorts.map((cohort) => cohort.name).filter(Boolean).join(' · '),
      students,
    };
  }

  throw new Error('The student roster is unavailable.');
}

function asFollowUp(row: InterventionPayload): FollowUp {
  const authorId = row.authorId && row.authorRole ? `01edu-${row.authorRole}-${row.authorId}` : undefined;
  return { id: row.id, studentId: row.studentId, note: row.action, createdAt: row.createdAt, authorId, authorName: row.authorName || undefined, authorRole: row.authorRole || undefined, canDelete: row.canDelete === true };
}

export async function getFollowUps(): Promise<FollowUp[]> {
  const request = apiUrl('/api/v1/interventions');
  const body = await readJSON<{ data: InterventionPayload[] | null }>(await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials }));
  return (body.data ?? []).map(asFollowUp);
}

export type ProgressProject = { id: number; name: string; path: string };

export type ProgressStudent = {
  studentId: number;
  login: string;
  displayName: string;
  mentorName: string;
  done: boolean[];
  completed: number;
  total: number;
  projects?: ProgressProject[];
};

export type ProgressBoard = {
  source: string;
  syncedAt?: string;
  projects: ProgressProject[];
  students: ProgressStudent[];
};

export function progressStudentProjects(
  board: ProgressBoard,
  student: ProgressStudent,
): ProgressProject[] {
  return student.projects?.length ? student.projects : board.projects;
}

export function progressStudentDone(
  student: ProgressStudent,
  projectId: number,
  catalog: ProgressProject[],
): boolean {
  const index = catalog.findIndex((project) => project.id === projectId);
  return index >= 0 && Boolean(student.done[index]);
}

function mergeProgressBoards(boards: ProgressBoard[]): ProgressBoard {
  const projects: ProgressProject[] = [];
  const seenProjects = new Set<number>();
  for (const board of boards) {
    for (const project of board.projects) {
      if (seenProjects.has(project.id)) continue;
      seenProjects.add(project.id);
      projects.push(project);
    }
  }
  const students: ProgressStudent[] = [];
  const seenStudents = new Set<number>();
  for (const board of boards) {
    for (const student of board.students) {
      if (seenStudents.has(student.studentId)) continue;
      seenStudents.add(student.studentId);
      students.push({ ...student, projects: board.projects });
    }
  }
  students.sort((a, b) => a.login.localeCompare(b.login));
  const syncedAt = boards
    .map((board) => board.syncedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
  return {
    source: boards.find((board) => board.source)?.source ?? '01edu',
    syncedAt,
    projects,
    students,
  };
}

export type StaffMember = {
  studentId: number;
  sourceUserId: number;
  login: string;
  displayName: string;
  email: string;
  sourceRole: string;
  pulseRole: 'manager' | 'mentor';
};

export type AcademyIdentity = {
  studentId: number;
  sourceUserId: number;
  login: string;
  displayName: string;
  email: string;
  sourceRole: string;
  pulseRole: 'manager' | 'mentor' | 'student';
};

async function postSession(body: Record<string, string>): Promise<AcademyIdentity> {
  const request = apiUrl('/api/v1/session');
  const response = await fetch(request.url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: request.credentials,
    body: JSON.stringify(body),
  });
  if (response.status === 401) throw new Error('INVALID_CREDENTIALS');
  if (response.status === 403) throw new Error('ROLE_PREVIEW_DISABLED');
  if (response.status === 404) throw new Error('NOT_IN_COHORT');
  if (response.status === 429) throw new Error('TOO_MANY_ATTEMPTS');
  if (!response.ok) throw new Error('SIGNIN_UNAVAILABLE');
  return await response.json() as AcademyIdentity;
}

/** Signs in with the 01Edu login and password. The API verifies them with 01Edu and sets the session cookie. */
export async function signInWithAcademyLogin(login: string, password: string): Promise<AcademyIdentity> {
  return postSession({ login, password });
}

/** Signs in as one synced 01Edu person for this Pulse role. Local/dev only. */
export async function signInWithRole(role: 'manager' | 'mentor' | 'student'): Promise<AcademyIdentity> {
  return postSession({ role });
}

/** The person behind the current session cookie, or null when signed out. */
export async function getCurrentSession(): Promise<AcademyIdentity | null> {
  const request = apiUrl('/api/v1/session');
  const response = await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials, cache: 'no-store' });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('SESSION_UNAVAILABLE');
  return await response.json() as AcademyIdentity;
}

/** Ends the server session and clears the cookie. */
export async function signOutSession(): Promise<void> {
  const request = apiUrl('/api/v1/session');
  await fetch(request.url, { method: 'DELETE', credentials: request.credentials }).catch(() => undefined);
}

/** Reads the API's error message so the screen can show why a change failed. */
async function failure(response: Response, fallback: string, forbiddenText = 'You do not have permission to change mentor assignments.'): Promise<Error> {
  if (response.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    return new Error('UNAUTHENTICATED');
  }
  if (response.status === 403) return new Error(forbiddenText);
  try {
    const body = await response.json() as { error?: { message?: string } };
    if (body.error?.message) return new Error(body.error.message);
  } catch { /* not JSON */ }
  return new Error(`${fallback} (API returned ${response.status}).`);
}

/** Makes mentorId (the mentor's person id) the student's current mentor. The server keeps the previous one in the history. */
export async function assignMentor(studentId: number, mentorId: number): Promise<void> {
  const request = apiUrl('/api/v1/mentor-assignments');
  const response = await fetch(request.url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: request.credentials,
    body: JSON.stringify({ studentId, mentorId }),
  });
  if (!response.ok) throw await failure(response, 'The mentor could not be assigned');
}

/** Ends the student's current mentor assignment (it stays in the history). */
export async function unassignMentor(studentId: number): Promise<void> {
  const request = apiUrl(`/api/v1/mentor-assignments/${encodeURIComponent(String(studentId))}`);
  const response = await fetch(request.url, { method: 'DELETE', headers: { Accept: 'application/json' }, credentials: request.credentials });
  if (!response.ok) throw await failure(response, 'The mentor could not be removed');
}

export async function getStaff(): Promise<{ managers: StaffMember[]; mentors: StaffMember[] }> {
  const request = apiUrl('/api/v1/staff');
  const body = await readJSON<{ managers: StaffMember[] | null; mentors: StaffMember[] | null }>(await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials }));
  return { managers: body.managers ?? [], mentors: body.mentors ?? [] };
}

export async function getCohortProgress(): Promise<ProgressBoard> {
  const program = await getProgram();
  const cohorts = program.cohorts.length > 0
    ? program.cohorts
    : [{ id: program.defaultCohortId, name: '' }];
  const boards = await Promise.all(cohorts.map(async (cohort) => {
    const request = apiUrl(`/api/v1/cohorts/${cohort.id}/progress`);
    return readJSON<ProgressBoard>(await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials }));
  }));
  return mergeProgressBoards(boards);
}

export async function getStudentProgress(studentId: number): Promise<ProgressBoard> {
  const request = apiUrl(`/api/v1/students/${studentId}/progress`);
  return readJSON<ProgressBoard>(await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials }));
}

export async function createFollowUp(input: { studentId: number; note: string }): Promise<FollowUp> {
  const request = apiUrl('/api/v1/interventions');
  const body = await readJSON<{ data: InterventionPayload }>(await fetch(request.url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: request.credentials,
    body: JSON.stringify({ studentId: input.studentId, action: input.note, reasonCode: 'MENTOR_FOLLOW_UP', type: 'follow-up' }),
  }));
  return asFollowUp(body.data);
}

/** Deletes a follow-up (soft delete on the server). Only its author or a manager may. */
export async function deleteFollowUp(id: number): Promise<void> {
  const request = apiUrl(`/api/v1/interventions/${encodeURIComponent(String(id))}`);
  const response = await fetch(request.url, { method: 'DELETE', headers: { Accept: 'application/json' }, credentials: request.credentials });
  if (response.status === 404) throw new Error('This follow-up was already deleted.');
  if (!response.ok) throw await failure(response, 'The follow-up could not be deleted', 'Only the author or a program manager can delete this follow-up.');
}

/** The curriculum event and cohorts the backend is configured for (ZEROONE_EVENT_ID, PILOT_COHORTS). */
export type Program = {
  eventId: number;
  defaultCohortId: number;
  cohorts: { id: number; name: string }[];
  paceRule?: PaceRule | null;
};

let programRequest: Promise<Program> | null = null;

/** Reads GET /api/v1/program once per page load; the app never hard-codes the event or cohort. */
export function getProgram(): Promise<Program> {
  if (!programRequest) {
    const request = apiUrl('/api/v1/program');
    programRequest = fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials })
      .then(response => readJSON<Program>(response))
      .catch(error => { programRequest = null; throw error; });
  }
  return programRequest;
}

export type TimelineMonth = {
  month: number;
  min: number;
  expected: number;
  checkpoint: number;
};

export type ProgramTimeline = {
  eventId: number;
  version: { label: string; status: string; approved: boolean };
  months: TimelineMonth[];
};

type TimelineMonthPayload = {
  month?: number;
  minLevel?: number;
  expectedLevel?: number;
  checkpointLevel?: number;
};

type ProgramTimelinePayload = {
  eventId?: number;
  version?: { label?: string; status?: string; approved?: boolean };
  months?: TimelineMonthPayload[] | null;
};

/** Demo-only copy of the seeded draft-v0 placeholders. Live screens read GET /api/v1/program/timeline. */
const DEMO_TIMELINE_MONTHS: TimelineMonth[] = [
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

function asTimelineMonth(row: TimelineMonthPayload): TimelineMonth | null {
  if (!Number.isFinite(row.month) || !Number.isFinite(row.minLevel) || !Number.isFinite(row.expectedLevel)) {
    return null;
  }
  return {
    month: Number(row.month),
    min: Number(row.minLevel),
    expected: Number(row.expectedLevel),
    checkpoint: Number.isFinite(row.checkpointLevel) ? Number(row.checkpointLevel) : 0,
  };
}

let timelineRequest: Promise<ProgramTimeline> | null = null;

/** Reads GET /api/v1/program/timeline once per page load. Monthly min/expected come from the API. */
export function getProgramTimeline(): Promise<ProgramTimeline> {
  if (!usesLiveApi()) {
    return waitForDemoNetwork().then(() => ({
      eventId: 0,
      version: { label: 'demo', status: 'draft', approved: false },
      months: DEMO_TIMELINE_MONTHS.map((row) => ({ ...row })),
    }));
  }
  if (!timelineRequest) {
    const request = apiUrl('/api/v1/program/timeline');
    timelineRequest = fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials })
      .then(response => readJSON<ProgramTimelinePayload>(response))
      .then(body => ({
        eventId: body.eventId ?? 0,
        version: {
          label: body.version?.label ?? '',
          status: body.version?.status ?? '',
          approved: body.version?.approved === true,
        },
        months: (body.months ?? [])
          .map(asTimelineMonth)
          .filter((row): row is TimelineMonth => row !== null)
          .sort((a, b) => a.month - b.month),
      }))
      .catch(error => { timelineRequest = null; throw error; });
  }
  return timelineRequest;
}

/** GET /api/v1/kpi/on-track: program, cohort and mentor values for a manager; only their own value for a mentor. */
export type OnTrackReport = {
  eventId: number;
  definition: string;
  program: OnTrackKpi | null;
  cohorts: OnTrackKpi[];
  mentors: OnTrackKpi[];
};

export async function getOnTrackKpis(): Promise<OnTrackReport> {
  const request = apiUrl('/api/v1/kpi/on-track');
  const body = await readJSON<OnTrackReport>(await fetch(request.url, { headers: { Accept: 'application/json' }, credentials: request.credentials }));
  return { ...body, program: body.program ?? null, cohorts: body.cohorts ?? [], mentors: body.mentors ?? [] };
}
