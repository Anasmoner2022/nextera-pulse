import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import {
  AlertIcon,
  BellIcon,
  CohortIcon,
  DownloadIcon,
  HomeIcon,
  ManageIcon,
  MentorsIcon,
  MoonIcon,
  NotesIcon,
  PathIcon,
  PauseIcon,
  PeersIcon,
  ProjectIcon,
  SearchIcon,
  SettingsIcon,
  SidebarCloseIcon,
  SidebarOpenIcon,
  SignOutIcon,
  SunIcon,
  TrendIcon,
  PaceRulesIcon,
} from "../icons";
import {
  assignMentor,
  createFollowUp,
  deleteFollowUp,
  getFollowUps,
  getStaff,
  getStudents,
  unassignMentor,
  usesLiveApi,
} from "../data/students";
import type { StaffMember } from "../data/students";
import { useSyncStatus } from "../data/syncStatus";
import { isInActiveKpiPopulation } from "../domain";
import type { PaceStatus, StudentPaceRow, StudentsResponse } from "../domain";
import {
  AccountManager,
  ProfileAvatar,
  ProfilePage,
  readAccounts,
  writeAccounts,
} from "../identity";
import type { AccessKey, PulseAccount, PulseSession } from "../identity";
import { defaultPermissions } from "../identity/defaults";
import { persistProfileAccount } from "../accountPersistence.js";
import {
  assignStudentToMentor,
  visibleStudentsForRole,
} from "../studentAccess.mjs";
import {
  createDemoStudentRecord,
  syncStudentIdentity,
} from "../studentRecordSync.mjs";
import {
  ManagerOverview,
  ManageStudents,
  MentorAnalytics,
  MentorWorkspaceView,
  NavItem,
  NoAccess,
  OverviewPanel,
  OverviewSectionTabs,
  PulseSkeleton,
  ProjectProgress,
  SettingRow,
  Stat,
  StudentAvatar,
  StudentContactDetails,
  StudentForm,
  StudentHome,
  PersonPanel,
  MentorHome,
  WhoNeedsYou,
  PaceRulesPage,
  CohortShapePage,
  StudentProfileInsights,
  StudentRow,
  TeamManagement,
} from "./components";
import {
  dateText,
  normalizeLogin,
  statusNames,
  statuses,
  text,
} from "./config";
import type { Intervention, Language, Section } from "./config";
import { downloadPeopleSheet } from "./exportPeopleSheet";
import { useOnTrackKpis } from "./onTrack";
import { withThemeWipe, withViewTransition } from "../viewTransition";
import "./student-profile-insights.css";

function followUpRoleName(role: string | undefined, ar: boolean) {
  if (role === "manager") return ar ? "مدير البرنامج" : "Program Manager";
  if (role === "mentor") return ar ? "منتور" : "Mentor";
  return ar ? "عضو الفريق" : "Team member";
}

function isFollowUpAuthor(item: Intervention, sessionId: string, sessionName: string) {
  if (item.authorId) return item.authorId === sessionId;
  return Boolean(item.authorName && item.authorName === sessionName);
}

export function Dashboard({
  session: signedInSession,
  onSignOut,
  onSessionUpdate,
}: {
  session: PulseSession;
  onSignOut: () => void;
  onSessionUpdate: (session: PulseSession) => void;
}) {
  // Dashboard coordinates shared workspace state; feature-specific UI stays in
  // the components folder so each section can evolve independently.
  // Keep presentation preferences and transient navigation state near the shell.
  const lang = "en" as Language;
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    localStorage.getItem("pulse-theme") === "dark" ? "dark" : "light",
  );
  const [sidebarHidden, setSidebarHidden] = useState(
    () => localStorage.getItem("pulse-sidebar-hidden") === "true",
  );
  const usingLiveApi = usesLiveApi();
  const apiReadOnly = usingLiveApi;
  const [today, setToday] = useState(() => new Date());
  const [section, setSection] = useState<Section>("overview");
  const [memberProfileReturnSection, setMemberProfileReturnSection] =
    useState<Section>("students");
  const [overviewTab, setOverviewTab] = useState(
    signedInSession.role === "student" ? "home" : "summary",
  );
  const [mineOnly, setMineOnly] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [accounts, setAccounts] = useState<PulseAccount[]>(readAccounts);
  const [profileAccountId, setProfileAccountId] = useState(signedInSession.id);
  const [viewedMentorId, setViewedMentorId] = useState<string | null>(null);
  const [actingAsMentor, setActingAsMentor] = useState<PulseSession | null>(
    null,
  );
  const [data, setData] = useState<StudentsResponse | null>(null);
  const [staff, setStaff] = useState<{
    managers: StaffMember[];
    mentors: StaffMember[];
  } | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [month, setMonth] = useState("ALL");
  const [sourceStatus, setSourceStatus] = useState("ALL");
  const [cohortFilter, setCohortFilter] = useState("ALL");
  const [sortKey, setSortKey] = useState<"none" | "month" | "level" | "xp">("none");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [pageSize, setPageSize] = useState(25);
  const [studentPage, setStudentPage] = useState(1);
  const [exportingSheet, setExportingSheet] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selectedStudent, setSelectedStudent] = useState<StudentPaceRow | null>(
    null,
  );
  const [profileStudent, setProfileStudent] = useState<StudentPaceRow | null>(
    null,
  );
  const [readOnlyProfile, setReadOnlyProfile] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationWrap = useRef<HTMLDivElement>(null);
  const mainArea = useRef<HTMLElement>(null);
  const [completedNotifications, setCompletedNotifications] = useState<
    string[]
  >(() => {
    try {
      return JSON.parse(
        localStorage.getItem(
          `pulse-completed-notifications:${signedInSession.id}`,
        ) || "[]",
      ) as string[];
    } catch {
      return [];
    }
  });
  const [message, setMessage] = useState("");
  const [showInterventionForm, setShowInterventionForm] = useState(false);
  const [interventionStudent, setInterventionStudent] = useState("");
  const [interventionNote, setInterventionNote] = useState("");
  const [interventions, setInterventions] = useState<Intervention[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem("pulse-interventions") || "[]",
      ) as Intervention[];
    } catch {
      return [];
    }
  });
  const interventionTextarea = useRef<HTMLTextAreaElement>(null);
  const [managedStudents, setManagedStudents] = useState<StudentPaceRow[]>(
    () => {
      try {
        return JSON.parse(
          localStorage.getItem("pulse-managed-students") || "[]",
        ) as StudentPaceRow[];
      } catch {
        return [];
      }
    },
  );
  const [deletedStudentIds, setDeletedStudentIds] = useState<number[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem("pulse-deleted-students") || "[]",
      ) as number[];
    } catch {
      return [];
    }
  });
  const [editingStudent, setEditingStudent] = useState<StudentPaceRow | null>(
    null,
  );
  const [studentFormOpen, setStudentFormOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const { status: syncStatus } = useSyncStatus();
  const t = text[lang],
    rtl = lang === "ar";
  const session = actingAsMentor ?? signedInSession;
  const updateActiveSession = (nextSession: PulseSession) => {
    if (actingAsMentor) setActingAsMentor(nextSession);
    else onSessionUpdate(nextSession);
  };

  // Persist browser preferences and demo records independently from API data.
  useEffect(() => {
    localStorage.removeItem("pulse-language");
    document.documentElement.lang = "en";
    document.documentElement.dir = "ltr";
  }, []);
  useEffect(() => {
    setOverviewTab(session.role === "student" ? "home" : "summary");
  }, [session.id, session.role]);
  useEffect(() => {
    const resetScroll = () => {
      mainArea.current?.scrollTo({ top: 0, left: 0 });
      window.scrollTo({ top: 0, left: 0 });
    };
    resetScroll();
    const frame = window.requestAnimationFrame(resetScroll);
    return () => window.cancelAnimationFrame(frame);
  }, [section, viewedMentorId, overviewTab]);
  useEffect(() => {
    localStorage.setItem("pulse-sidebar-hidden", String(sidebarHidden));
  }, [sidebarHidden]);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    localStorage.setItem(
      `pulse-completed-notifications:${session.id}`,
      JSON.stringify(completedNotifications),
    );
  }, [completedNotifications, session.id]);
  useEffect(() => {
    if (!notificationsOpen) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (!notificationWrap.current?.contains(event.target as Node))
        setNotificationsOpen(false);
    };
    document.addEventListener("pointerdown", handleOutsidePointer);
    return () =>
      document.removeEventListener("pointerdown", handleOutsidePointer);
  }, [notificationsOpen]);
  useEffect(() => {
    localStorage.setItem("pulse-theme", theme);
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="color-scheme"]')
      ?.setAttribute("content", theme);
  }, [theme]);
  useEffect(() => {
    if (!usingLiveApi)
      localStorage.setItem("pulse-interventions", JSON.stringify(interventions));
  }, [interventions, usingLiveApi]);
  useEffect(() => {
    localStorage.setItem(
      "pulse-managed-students",
      JSON.stringify(managedStudents),
    );
  }, [managedStudents]);
  useEffect(() => {
    localStorage.setItem(
      "pulse-deleted-students",
      JSON.stringify(deletedStudentIds),
    );
  }, [deletedStudentIds]);
  useEffect(() => {
    writeAccounts(accounts);
  }, [accounts]);
  // Ignore late responses after unmount so a retry cannot apply stale data.
  useEffect(() => {
    let live = true;
    setError("");
    getStudents()
      .then((r) => {
        if (live) setData(r);
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : "Unknown error");
      });
    if (usingLiveApi) {
      getFollowUps()
        .then((followUps) => {
          if (live) setInterventions(followUps);
        })
        .catch((e) => {
          if (live) setError(e instanceof Error ? e.message : "Unknown error");
        });
      getStaff()
        .then((next) => {
          if (live) setStaff(next);
        })
        .catch(() => {
          if (live) setStaff(null);
        });
    }
    return () => {
      live = false;
    };
  }, [retry, usingLiveApi]);
  useEffect(() => {
    const lastSuccess = syncStatus?.lastSuccessAt;
    if (!usingLiveApi || !lastSuccess || !data || data.syncedAt === lastSuccess)
      return;
    let active = true;
    getStudents()
      .then((next) => {
        if (active) setData(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [data, syncStatus?.lastSuccessAt, usingLiveApi]);
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSection("students");
        searchInput.current?.focus();
      }
      if (event.key === "Escape") {
        setSelectedStudent(null);
        setNotificationsOpen(false);
        setMessage("");
        if (window.matchMedia("(max-width: 760px)").matches)
          setSidebarHidden(true);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 5000);
    return () => window.clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (section === "interventions" && showInterventionForm)
      interventionTextarea.current?.focus();
  }, [section, showInterventionForm]);
  useEffect(() => {
    const field = interventionTextarea.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 360)}px`;
    field.style.overflowY = field.scrollHeight > 360 ? "auto" : "hidden";
  }, [interventionNote, showInterventionForm]);

  // Merge live cohort rows with browser-managed identity changes while keeping
  // API-owned pace metrics authoritative.
  const rows = useMemo(() => {
    const base = data?.students ?? [];
    if (usingLiveApi) return base;
    const saved = new Map(
      managedStudents.map((student) => [student.studentId, student]),
    );
    const studentAccounts = new Map(
      accounts
        .filter((account) => account.role === "student" && account.studentLogin)
        .map((account) => [normalizeLogin(account.studentLogin), account]),
    );
    const baseRows = base.map((student) => {
      const persisted = saved.get(student.studentId);
      const row = persisted
        ? {
            ...student,
            ...persisted,
            curriculumRound:
              persisted.curriculumRound ?? student.curriculumRound,
            sourceStatus: student.sourceStatus,
          }
        : student;
      const account = studentAccounts.get(normalizeLogin(row.login));
      return account
        ? {
            ...row,
            login: account.studentLogin ?? row.login,
            displayName: account.name,
          }
        : row;
    });
    const knownLogins = new Set(
      baseRows.map((student) => normalizeLogin(student.login)),
    );
    const extraRows = managedStudents.filter(
      (student) =>
        !base.some((row) => row.studentId === student.studentId) &&
        !knownLogins.has(normalizeLogin(student.login)),
    );
    return [...baseRows, ...extraRows].filter(
      (student) => !deletedStudentIds.includes(student.studentId),
    );
  }, [data, managedStudents, deletedStudentIds, accounts, usingLiveApi]);
  // Derive role-aware cohort, roster, account, and intervention scopes once.
  const isManager = session.role === "manager";
  const savedDemoMentor = accounts.find(
    (account) => account.id === "demo-mentor",
  );
  const demoMentor: PulseAccount = {
    id: "demo-mentor",
    name: "Mentor demo",
    email: "mentor@nextera.io",
    role: "mentor",
    permissions: [
      "viewProgress",
      "viewCohort",
      "manageStudents",
      "manageAccounts",
      "manageInterventions",
    ],
    ...savedDemoMentor,
    assignedStudentLogins:
      savedDemoMentor?.assignedStudentLogins ??
      rows.map((student) => student.login),
    capacityLimit: savedDemoMentor?.capacityLimit ?? Math.max(20, rows.length),
  };
  const localMentorAccounts = [
    demoMentor,
    ...accounts.filter(
      (account) => account.role === "mentor" && account.id !== "demo-mentor",
    ),
  ].map((mentor) => ({
    ...mentor,
    assignedStudentLogins: [
      ...new Set([
        ...(mentor.assignedStudentLogins ?? []),
        ...(session.role === "mentor" && session.id === mentor.id
          ? (session.assignedStudentLogins ?? [])
          : []),
        ...accounts
          .filter(
            (account) =>
              account.role === "student" &&
              account.mentorId === mentor.id &&
              account.studentLogin,
          )
          .map((account) => account.studentLogin!),
      ]),
    ],
  }));
  const toStaffAccount = (member: StaffMember): PulseAccount => {
    const assignedStudentLogins = rows
      .filter((student) => student.mentorId === member.studentId)
      .map((student) => student.login);
    const id = `01edu-${member.pulseRole}-${member.studentId}`;
    const assigned = assignedStudentLogins.length;
    const savedCapacity = accounts.find((account) => account.id === id)
      ?.capacityLimit;
    return {
      id,
      name: member.displayName || member.login,
      email: member.email,
      role: member.pulseRole,
      permissions: defaultPermissions[member.pulseRole],
      studentLogin: member.login,
      assignedStudentLogins,
      capacityLimit: Math.max(
        assigned,
        savedCapacity ?? Math.max(20, assigned),
      ),
    };
  };
  const liveManagers = (staff?.managers ?? []).map(toStaffAccount);
  const liveMentors = (staff?.mentors ?? []).map(toStaffAccount);
  const useLiveStaff =
    usingLiveApi && (liveManagers.length > 0 || liveMentors.length > 0);
  const mentorAccounts = useLiveStaff ? liveMentors : localMentorAccounts;
  const programManagerAccount: PulseAccount =
    (useLiveStaff ? liveManagers[0] : undefined) ??
    accounts.find((account) => account.role === "manager") ??
    (session.role === "manager"
      ? session
      : {
          id: "demo-manager",
          name: "Program Manager",
          email: "manager@nextera.io",
          role: "manager",
          permissions: [],
        });
  const myAssignedLogins = new Set(
    session.role === "mentor"
      ? [
          ...(useLiveStaff
            ? (mentorAccounts.find((mentor) => mentor.id === session.id)
                ?.assignedStudentLogins ?? [])
            : session.assignedStudentLogins ??
            (session.id === "demo-mentor"
              ? rows.map((student) => student.login)
              : [])),
          ...accounts
            .filter(
              (account) =>
                account.role === "student" && account.mentorId === session.id,
            )
            .map((account) => account.studentLogin ?? ""),
        ].map(normalizeLogin)
      : [],
  );
  const assignedRows = rows.filter((student) =>
    myAssignedLogins.has(normalizeLogin(student.login)),
  );
  const studentLogin =
    session.role === "student"
      ? normalizeLogin(session.studentLogin || session.email.split("@")[0])
      : "";
  // Keep roster access separate from read-only cohort analytics. Mentor roster
  // access stays limited to assigned students even when broader views are open.
  const staffLogins = new Set(
    [...(staff?.mentors ?? []), ...(staff?.managers ?? [])].map((member) =>
      normalizeLogin(member.login),
    ),
  );
  const learnerRows = useLiveStaff
    ? rows.filter((student) => !staffLogins.has(normalizeLogin(student.login)))
    : rows;
  const onTrackKpis = useOnTrackKpis({
    live: usingLiveApi,
    rows: learnerRows,
    mentors: mentorAccounts,
    refreshKey: `${retry}|${data?.syncedAt ?? ""}|${learnerRows
      .map((row) => `${row.studentId}:${row.mentorId ?? 0}`)
      .join(",")}`,
  });
  const visibleRows = visibleStudentsForRole(
    session.role,
    learnerRows,
    session.role === "mentor"
      ? mineOnly
        ? [...myAssignedLogins]
        : learnerRows.map((student) => student.login)
      : [],
    studentLogin,
  );
  const visibleInterventionRows =
    isManager
      ? learnerRows
      : session.role === "mentor"
        ? assignedRows
        : [];
  const selectedInterventionStudent = visibleInterventionRows.find(
    (student) => String(student.studentId) === interventionStudent,
  );
  const visibleInterventions = interventions.filter((item) =>
    visibleInterventionRows.some(
      (student) => student.studentId === item.studentId,
    ),
  );
  // Follow-ups page: program manager sees every note; mentors see notes for
  // their assigned students, including notes a program manager sent.
  const followUpFeed = isManager
    ? interventions
    : session.role === "mentor"
      ? interventions.filter(
          (item) =>
            visibleInterventionRows.some(
              (student) => student.studentId === item.studentId,
            ) || isFollowUpAuthor(item, session.id, session.name),
        )
      : [];
  const canDeleteFollowUp = (item: Intervention) =>
    usingLiveApi
      ? item.canDelete === true
      : isManager || item.authorId === session.id;
  const removeFollowUp = async (item: Intervention) => {
    if (usingLiveApi) {
      try {
        await deleteFollowUp(item.id);
        setInterventions((current) =>
          current.filter((entry) => entry.id !== item.id),
        );
        setMessage(t.removed);
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Could not delete the follow-up.",
        );
      }
      return;
    }
    setInterventions((current) =>
      current.filter((entry) => entry.id !== item.id),
    );
    setMessage(t.removed);
  };
  const accountRows = isManager
    ? [
        ...mentorAccounts,
        ...accounts.filter((account) => account.role === "student"),
      ]
    : [
        ...mentorAccounts,
        ...accounts.filter(
          (account) =>
            account.role === "student" &&
            (account.mentorId === session.id ||
              myAssignedLogins.has(normalizeLogin(account.studentLogin))),
        ),
      ];
  const linkedStudentLogins = new Set(
    accountRows
      .filter((account) => account.role === "student" && account.studentLogin)
      .map((account) => normalizeLogin(account.studentLogin!)),
  );
  const accountScopeRows = isManager ? learnerRows : assignedRows;
  const unlinkedStudentRecords = accountScopeRows.filter(
    (student) => !linkedStudentLogins.has(normalizeLogin(student.login)),
  );
  const cohortOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const student of visibleRows) {
      if (student.cohortId == null) continue;
      options.set(String(student.cohortId), student.cohortName || `Cohort ${student.cohortId}`);
    }
    return [...options.entries()];
  }, [visibleRows]);
  const filtered = useMemo(() => {
    const rows = visibleRows.filter(
      (s) =>
        (!search.trim() ||
          `${s.displayName ?? ""} ${s.login}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())) &&
        (status === "ALL" || s.paceStatus === status) &&
        (month === "ALL" || String(s.curriculumMonth) === month) &&
        (sourceStatus === "ALL" || String(s.sourceStatus) === sourceStatus) &&
        (cohortFilter === "ALL" || String(s.cohortId ?? "") === cohortFilter),
    );
    if (sortKey === "none") return rows;
    const direction = sortDir === "asc" ? 1 : -1;
    const value = (student: StudentPaceRow) =>
      sortKey === "month"
        ? student.curriculumMonth
        : sortKey === "level"
          ? student.actualLevel
          : (student.xp ?? 0);
    return [...rows].sort((a, b) => (value(a) - value(b)) * direction);
  }, [visibleRows, search, status, month, sourceStatus, cohortFilter, sortKey, sortDir]);
  const studentPageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((studentPage - 1) * pageSize, studentPage * pageSize);
  useEffect(() => { setStudentPage(1); }, [search, status, month, sourceStatus, cohortFilter, sortKey, sortDir, pageSize]);
  const activeKpiRows = visibleRows.filter(isInActiveKpiPopulation);
  const overviewStatRows =
    session.role === "mentor" && section === "overview"
      ? assignedRows
      : session.role === "mentor" && section === "cohort"
        ? learnerRows
        : visibleRows;
  const overviewStatKpis = overviewStatRows.filter(isInActiveKpiPopulation);
  const count = (keys: PaceStatus[]) =>
    overviewStatKpis.filter((s) => keys.includes(s.paceStatus)).length;
  const needsAttention = activeKpiRows.filter(
    (s) => s.paceStatus === "YELLOW" || s.paceStatus === "RED",
  );
  const ownStudent =
    session.role === "student"
      ? rows.find((row) => normalizeLogin(row.login) === studentLogin)
      : undefined;
  // Notifications reuse the underlying follow-up and pace records.
  const standardNotificationItems =
    session.role === "student"
      ? interventions
          .filter((item) => item.studentId === ownStudent?.studentId)
          .map((item) => ({
            id: `follow-up:${item.id}`,
            title: item.authorName || "Your mentor",
            detail: item.note,
            meta: "New follow-up",
          }))
      : needsAttention.map((student) => ({
          id: `pace:${student.studentId}:${student.paceStatus}`,
          title: student.displayName || student.login,
          detail: `${statusNames[lang][student.paceStatus]} · ${student.login}`,
          meta: "Student check-in",
        }));
  const notificationItems = standardNotificationItems;
  const unreadNotificationCount = notificationItems.filter(
    (item) => !completedNotifications.includes(item.id),
  ).length;
  const todayLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(today);
  const toggleNotification = (id: string) =>
    setCompletedNotifications((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  const markAllNotificationsRead = () =>
    setCompletedNotifications((current) => [
      ...new Set([...current, ...notificationItems.map((item) => item.id)]),
    ]);
  const openNotification = (id: string) => {
    setNotificationsOpen(false);
    if (session.role === "student") {
      setSection("overview");
      const interventionId = id.slice("follow-up:".length);
      window.setTimeout(
        () =>
          document
            .querySelector(`[data-intervention-id="${interventionId}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" }),
        80,
      );
      return;
    }
    const student = notificationItems.find((item) => item.id === id);
    const studentId = student ? Number(id.split(":")[1]) : NaN;
    const row = rows.find((item) => item.studentId === studentId);
    if (row) {
      setStudentFormOpen(false);
      setEditingStudent(null);
      openStudentIntervention(row);
    }
  };
  const nav = (next: Section, tab?: string) => {
    withViewTransition(() => {
      if (tab !== undefined) setOverviewTab(tab);
      setSection(next);
      if (next !== "team") setViewedMentorId(null);
      setNotificationsOpen(false);
      setAccountSheetOpen(false);
    });
  };
  const openMentorWorkspace = (mentor: PulseAccount) => {
    withViewTransition(() => {
      setViewedMentorId(mentor.id);
      setSection("team");
      setNotificationsOpen(false);
    });
  };
  const beginActingAsMentor = (mentor: PulseAccount) => {
    const { passwordHash: _passwordHash, ...mentorSession } = mentor;
    setActingAsMentor(mentorSession);
    setViewedMentorId(null);
    setProfileAccountId(mentor.id);
    setSelectedStudent(null);
    setProfileStudent(null);
    setNotificationsOpen(false);
    setSection("overview");
    setMessage(
      rtl
        ? `أنت تعمل الآن بصلاحيات ${mentor.name}.`
        : `You are now acting with ${mentor.name}'s permissions.`,
    );
  };
  const stopActingAsMentor = () => {
    setActingAsMentor(null);
    setViewedMentorId(null);
    setSelectedStudent(null);
    setSection("overview");
  };
  const openAccountProfile = (account: PulseAccount) => {
    setMemberProfileReturnSection(section === "member-profile" ? "students" : section);
    setProfileStudent(null);
    setReadOnlyProfile(false);
    setProfileAccountId(account.id);
    setSection("member-profile");
    setNotificationsOpen(false);
  };
  const openStudentIntervention = (student: StudentPaceRow) => {
    setInterventionStudent(String(student.studentId));
    setInterventionNote("");
    setShowInterventionForm(true);
    setSelectedStudent(null);
    nav("interventions");
  };
  const openInterventionAuthor = (account: PulseAccount) => {
    openAccountProfile(account);
    setSelectedStudent(null);
  };
  const explainReadOnlyApi = () =>
    setMessage(
      "No change was made: the configured backend currently supports read-only student data.",
    );
  const saveIntervention = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (usingLiveApi) {
      if (!interventionStudent || !interventionNote.trim()) return;
      try {
        const saved = await createFollowUp({
          studentId: Number(interventionStudent),
          note: interventionNote.trim(),
        });
        setInterventions((current) => [saved, ...current]);
        setInterventionNote("");
        setInterventionStudent("");
        setShowInterventionForm(false);
        setMessage(rtl ? "تم حفظ المتابعة في الـAPI." : "Follow-up saved to the API.");
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Could not save follow-up.",
        );
      }
      return;
    }
    if (apiReadOnly) {
      explainReadOnlyApi();
      return;
    }
    if (!interventionStudent || !interventionNote.trim()) return;
    const entry: Intervention = {
      id: Date.now(),
      studentId: Number(interventionStudent),
      note: interventionNote.trim(),
      createdAt: new Date().toISOString(),
      authorId: session.id,
      authorName: session.name,
      authorRole: session.role,
      ...(actingAsMentor
        ? {
            performedById: signedInSession.id,
            performedByName: signedInSession.name,
          }
        : {}),
    };
    const { passwordHash: _passwordHash, ...authorProfile } =
      session as PulseAccount;
    setAccounts((current) => [
      ...current.filter((account) => account.id !== session.id),
      {
        ...(current.find((account) => account.id === session.id) ??
          authorProfile),
        ...authorProfile,
      },
    ]);
    setInterventions((current) => [entry, ...current]);
    setInterventionNote("");
    setInterventionStudent("");
    setShowInterventionForm(false);
    setMessage(t.saved);
  };
  const saveStudent = (student: StudentPaceRow) => {
    if (apiReadOnly) {
      explainReadOnlyApi();
      return;
    }
    const previous = rows.find((row) => row.studentId === student.studentId);
    const isNew = !previous;
    if (
      session.role === "mentor" &&
      isNew &&
      session.capacityLimit !== undefined &&
      assignedRows.length >= session.capacityLimit
    ) {
      setMessage(
        rtl
          ? "وصلت لسعتك. اطلب من المدير زيادة الحد."
          : "You reached your capacity. Ask the Program Manager to increase it.",
      );
      return;
    }
    const nextStudent = {
      ...student,
      displayName: student.displayName || student.login,
    };
    setManagedStudents((current) => [
      ...current.filter((row) => row.studentId !== student.studentId),
      nextStudent,
    ]);
    const linked =
      previous &&
      accounts.find(
        (account) =>
          account.role === "student" &&
          normalizeLogin(account.studentLogin) ===
            normalizeLogin(previous.login),
      );
    if (linked) {
      const updatedAccount = {
        ...linked,
        name: nextStudent.displayName,
        studentLogin: nextStudent.login,
      };
      setAccounts((current) => {
        let next = current.map((account) =>
          account.id === linked.id ? updatedAccount : account,
        );
        if (
          normalizeLogin(previous.login) !==
            normalizeLogin(nextStudent.login) &&
          linked.mentorId
        ) {
          const mentors = [
            demoMentor,
            ...next.filter(
              (account) =>
                account.role === "mentor" && account.id !== "demo-mentor",
            ),
          ];
          let synced = assignStudentToMentor(
            mentors,
            linked.mentorId,
            previous.login,
            false,
          );
          synced = assignStudentToMentor(
            synced,
            linked.mentorId,
            nextStudent.login,
            true,
          );
          next = [
            ...next.filter(
              (account) => !synced.some((mentor) => mentor.id === account.id),
            ),
            ...synced,
          ];
        }
        return next;
      });
    }
    if (session.role === "mentor" && isNew) {
      const nextSession = {
        ...session,
        assignedStudentLogins: [
          ...new Set([
            ...(session.assignedStudentLogins ?? []),
            nextStudent.login,
          ]),
        ],
      };
      setAccounts((current) => [
        ...current.filter((account) => account.id !== session.id),
        {
          ...(current.find((account) => account.id === session.id) ?? session),
          ...nextSession,
        },
      ]);
      updateActiveSession(nextSession);
    }
    setStudentFormOpen(false);
    setEditingStudent(null);
    setMessage(
      rtl
        ? "تم حفظ بيانات الطالب وربطها بالحساب."
        : "Student record and linked account saved.",
    );
  };
  const linkedProfileAccount =
    profileStudent &&
    accounts.find(
      (item) =>
        item.role === "student" &&
        normalizeLogin(item.studentLogin ?? "") ===
          normalizeLogin(profileStudent.login),
    );
  const viewedProfile = profileStudent
    ? (linkedProfileAccount ?? {
        id: `student-record-${profileStudent.studentId}`,
        name: profileStudent.displayName || profileStudent.login,
        email: "",
        role: "student" as const,
        permissions: [],
        studentLogin: profileStudent.login,
      })
    : profileAccountId === session.id
      ? session
      : (accounts.find((account) => account.id === profileAccountId) ??
        (profileAccountId === programManagerAccount.id
          ? programManagerAccount
          : session));
  const viewedStudentRecord =
    viewedProfile.role === "student"
      ? (profileStudent ??
        rows.find(
          (row) =>
            normalizeLogin(row.login) ===
            normalizeLogin(
              viewedProfile.studentLogin ?? viewedProfile.email.split("@")[0],
            ),
        ))
      : undefined;
  const syntheticStudentProfile = Boolean(
    profileStudent && !linkedProfileAccount,
  );
  const updateAccount = (account: PulseAccount, password?: string): boolean => {
    if (apiReadOnly) {
      explainReadOnlyApi();
      return false;
    }
    const previous = accounts.find((item) => item.id === account.id);
    const updated = { ...account };
    if (password === undefined && !updated.passwordHash)
      updated.passwordHash = previous?.passwordHash;
    if (updated.role === "student") {
      updated.studentLogin = updated.studentLogin?.trim();
      if (session.role === "mentor") updated.mentorId = session.id;
      const oldLogin = previous?.studentLogin;
      const oldRow = oldLogin
        ? rows.find(
            (row) => normalizeLogin(row.login) === normalizeLogin(oldLogin),
          )
        : undefined;
      const newRow = updated.studentLogin
        ? rows.find(
            (row) =>
              normalizeLogin(row.login) ===
              normalizeLogin(updated.studentLogin),
          )
        : undefined;
      if (
        oldLogin &&
        normalizeLogin(oldLogin) !== normalizeLogin(updated.studentLogin) &&
        newRow &&
        newRow.studentId !== oldRow?.studentId
      ) {
        setMessage(
          rtl
            ? "اسم الدخول مستخدم في سجل طالب آخر."
            : "That academy login already belongs to another student record.",
        );
        return false;
      }
      if (updated.studentLogin) {
        const linkedRow = oldRow ?? newRow;
        if (linkedRow) {
          const synced = syncStudentIdentity(linkedRow, {
            login: updated.studentLogin,
            displayName: updated.name,
          });
          setManagedStudents((current) => [
            ...current.filter((row) => row.studentId !== synced.studentId),
            synced,
          ]);
        } else {
          const studentId = Math.max(
            Date.now(),
            ...rows.map((row) => row.studentId + 1),
          );
          const newRecord = createDemoStudentRecord({
            studentId,
            login: updated.studentLogin,
            displayName: updated.name,
          });
          setManagedStudents((current) => [
            ...current.filter((row) => row.studentId !== studentId),
            newRecord,
          ]);
        }
      }
    }
    if (updated.role === "mentor") {
      updated.capacityLimit =
        updated.capacityLimit ?? Math.max(20, rows.length);
      updated.assignedStudentLogins = updated.assignedStudentLogins ?? [];
    }
    let nextSession: PulseSession | undefined;
    if (account.id === session.id) {
      const { passwordHash: _passwordHash, ...selfSession } = updated;
      nextSession = {
        ...selfSession,
        permissions: selfSession.permissions.filter(
          (permission) => String(permission) !== "community",
        ),
      };
    }
    setAccounts((current) => {
      let next = [...current.filter((item) => item.id !== updated.id), updated];
      if (
        updated.role === "student" &&
        updated.studentLogin &&
        updated.mentorId
      ) {
        const mentors = [
          demoMentor,
          ...next.filter(
            (item) => item.role === "mentor" && item.id !== "demo-mentor",
          ),
        ];
        let synced = mentors;
        if (previous?.mentorId && previous.mentorId !== updated.mentorId)
          synced = assignStudentToMentor(
            synced,
            previous.mentorId,
            previous.studentLogin ?? updated.studentLogin!,
            false,
          );
        if (
          previous?.studentLogin &&
          normalizeLogin(previous.studentLogin) !==
            normalizeLogin(updated.studentLogin)
        )
          synced = assignStudentToMentor(
            synced,
            updated.mentorId,
            previous.studentLogin,
            false,
          );
        synced = assignStudentToMentor(
          synced,
          updated.mentorId,
          updated.studentLogin!,
          true,
        );
        next = [
          ...next.filter(
            (item) => !synced.some((mentor) => mentor.id === item.id),
          ),
          ...synced,
        ];
      }
      return next;
    });
    if (nextSession) updateActiveSession(nextSession);
    return true;
  };
  const updateMentor = (mentor: PulseAccount) => {
    setAccounts((current) => {
      const existing = current.find((item) => item.id === mentor.id);
      const next: PulseAccount = {
        ...(existing ?? mentor),
        capacityLimit: mentor.capacityLimit,
      };
      return [...current.filter((item) => item.id !== mentor.id), next];
    });
  };
  const assignStudent = async (
    mentorId: string,
    login: string,
    assigned: boolean,
  ) => {
    if (usingLiveApi) {
      const student = rows.find(
        (row) => normalizeLogin(row.login) === normalizeLogin(login),
      );
      const liveMentorId = Number(mentorId.match(/-(\d+)$/)?.[1]);
      if (!student || !Number.isInteger(liveMentorId)) return;
      try {
        if (assigned) await assignMentor(student.studentId, liveMentorId);
        else await unassignMentor(student.studentId);
        const refreshed = await getStudents();
        setData(refreshed);
        setMessage(rtl ? "تم تحديث توزيع المنتور." : "Mentor assignment updated.");
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Could not update the mentor assignment.",
        );
      }
      return;
    }
    if (apiReadOnly) {
      explainReadOnlyApi();
      return;
    }
    setAccounts((current) => {
      const mentors = [
        demoMentor,
        ...current.filter(
          (item) => item.role === "mentor" && item.id !== "demo-mentor",
        ),
      ];
      const updatedMentors = assignStudentToMentor(
        mentors,
        mentorId,
        login,
        assigned,
      );
      let next = [
        ...current.filter(
          (item) => !updatedMentors.some((mentor) => mentor.id === item.id),
        ),
        ...updatedMentors,
      ];
      const studentAccount = next.find(
        (item) =>
          item.role === "student" &&
          normalizeLogin(item.studentLogin) === normalizeLogin(login),
      );
      if (studentAccount)
        next = next.map((item) =>
          item.id === studentAccount.id
            ? {
                ...item,
                mentorId: assigned
                  ? mentorId
                  : item.mentorId === mentorId
                    ? undefined
                    : item.mentorId,
              }
            : item,
        );
      return next;
    });
  };
  const removeStudentRecord = (student: StudentPaceRow) => {
    if (apiReadOnly) {
      explainReadOnlyApi();
      return;
    }
    setDeletedStudentIds((current) => [
      ...new Set([...current, student.studentId]),
    ]);
    setManagedStudents((current) =>
      current.filter((item) => item.studentId !== student.studentId),
    );
    const linked = accounts.find(
      (account) =>
        account.role === "student" &&
        normalizeLogin(account.studentLogin) === normalizeLogin(student.login),
    );
    setAccounts((current) => {
      let next = linked
        ? current.filter((item) => item.id !== linked.id)
        : current;
      const mentors = [
        demoMentor,
        ...next.filter(
          (item) => item.role === "mentor" && item.id !== "demo-mentor",
        ),
      ];
      const assigned = mentors.filter((mentor) =>
        (mentor.assignedStudentLogins ?? []).some(
          (login) => normalizeLogin(login) === normalizeLogin(student.login),
        ),
      );
      let synced = mentors;
      for (const mentor of assigned)
        synced = assignStudentToMentor(synced, mentor.id, student.login, false);
      return [
        ...next.filter(
          (item) => !synced.some((mentor) => mentor.id === item.id),
        ),
        ...synced,
      ];
    });
  };
  const removeAccount = (account: PulseAccount) => {
    if (apiReadOnly) {
      explainReadOnlyApi();
      return;
    }
    if (account.role === "mentor") {
      const assigned = accounts.some(
        (item) =>
          item.role === "student" &&
          (item.mentorId === account.id ||
            (item.studentLogin &&
              account.assignedStudentLogins?.some(
                (login) =>
                  normalizeLogin(login) === normalizeLogin(item.studentLogin),
              ))),
      );
      if (assigned || (account.assignedStudentLogins?.length ?? 0) > 0) {
        setMessage(
          rtl
            ? "أعد إسناد طلاب المنتور قبل حذف حسابه."
            : "Reassign this mentor’s students before deleting the account.",
        );
        return;
      }
    }
    if (account.role === "student" && account.studentLogin) {
      const row = rows.find(
        (item) =>
          normalizeLogin(item.login) === normalizeLogin(account.studentLogin),
      );
      if (row) {
        setDeletedStudentIds((current) => [
          ...new Set([...current, row.studentId]),
        ]);
        setManagedStudents((current) =>
          current.filter((item) => item.studentId !== row.studentId),
        );
      }
    }
    setAccounts((current) => {
      let next = current.filter((item) => item.id !== account.id);
      if (account.role === "student" && account.studentLogin) {
        const mentors = [
          demoMentor,
          ...next.filter(
            (item) => item.role === "mentor" && item.id !== "demo-mentor",
          ),
        ];
        let synced = mentors;
        for (const mentor of mentors)
          if (
            (mentor.assignedStudentLogins ?? []).some(
              (login) =>
                normalizeLogin(login) === normalizeLogin(account.studentLogin),
            )
          )
            synced = assignStudentToMentor(
              synced,
              mentor.id,
              account.studentLogin,
              false,
            );
        next = [
          ...next.filter(
            (item) => !synced.some((mentor) => mentor.id === item.id),
          ),
          ...synced,
        ];
      }
      return next;
    });
  };
  const saveProfile = (account: PulseAccount): boolean => {
    if (apiReadOnly) {
      explainReadOnlyApi();
      return false;
    }
    try {
      const next = persistProfileAccount(localStorage, account);
      setAccounts(next);
      if (account.role === "student" && account.studentLogin) {
        const row = rows.find(
          (item) =>
            normalizeLogin(item.login) === normalizeLogin(account.studentLogin),
        );
        if (row) {
          const synced = syncStudentIdentity(row, {
            login: account.studentLogin,
            displayName: account.name,
          });
          setManagedStudents((current) => [
            ...current.filter((item) => item.studentId !== synced.studentId),
            synced,
          ]);
        }
      }
      if (account.id === session.id) {
        const { passwordHash: _passwordHash, ...nextSession } =
          account as PulseAccount;
        updateActiveSession(nextSession);
      }
      return true;
    } catch {
      setMessage(
        rtl
          ? "تعذر حفظ الملف الشخصي. مساحة التخزين قد تكون ممتلئة."
          : "Could not save the profile. Browser storage may be full.",
      );
      return false;
    }
  };
  const studentOverview = session.role === "student" && section === "overview";
  const viewedMentor = viewedMentorId
    ? mentorAccounts.find((account) => account.id === viewedMentorId)
    : undefined;
  const studentPageTitles: Record<string, string> = rtl
    ? { home: "الرئيسية", peers: "الزملاء", projects: "المشروع", path: "المسار", followups: "الملاحظات" }
    : { home: "Home", peers: "Peers", projects: "Project", path: "Path", followups: "Notes" };
  const pageTitle = studentOverview
    ? studentPageTitles[overviewTab] ?? studentPageTitles.home
    : section === "settings"
      ? t.settingsTitle
      : section === "overview"
        ? t.overviewTitle
        : section === "who-needs"
          ? rtl
            ? "من يحتاجك"
            : "Who needs you"
          : section === "pace-rules"
            ? rtl
              ? "قواعد التقدم"
              : "Pace rules"
            : section === "cohort-shape"
              ? rtl
                ? "شكل المجموعة"
                : "Cohort shape"
          : section === "cohort"
            ? rtl
              ? "صورة أوضح عن تقدم المجموعة"
              : "A closer look at the full cohort"
          : section === "team" && viewedMentor
          ? viewedMentor.name
          : section === "member-profile"
            ? viewedProfile.name
            : section === "accounts"
              ? t.accounts
              : t[section as Exclude<Section, "who-needs" | "pace-rules" | "cohort-shape" | "cohort" | "member-profile">];
  const pageSubtitle = studentOverview
    ? rtl
      ? "تابع مستواك ونشاطك ومتابعات فريقك من مكان واحد."
      : "Track your level, activity, and team follow-ups in one place."
    : section === "member-profile"
        ? rtl
          ? "عرض تفاصيل الملف الشخصي."
        : `${viewedProfile.role === "manager" ? "Program manager" : viewedProfile.role === "mentor" ? "Mentor" : "Student"} profile.`
        : section === "team" && viewedMentor
          ? rtl
            ? "راجع مساحة المنتور وابدأ العمل بصلاحياته."
            : "Review this mentor’s workspace or start acting with their permissions."
          : section === "settings"
            ? t.settingsSubtitle
            : t.subtitle;
  const pageEyebrow =
    section === "member-profile"
      ? viewedProfile.role === "manager"
        ? rtl
          ? "مدير البرنامج"
          : "PROGRAM MANAGER PROFILE"
        : viewedProfile.role === "mentor"
          ? rtl
            ? "ملف المنتور"
            : "MENTOR PROFILE"
          : rtl
            ? "ملف الطالب"
            : "STUDENT PROFILE"
      : section === "overview"
        ? isManager
          ? rtl
            ? "مدير البرنامج"
            : "PROGRAM MANAGER"
          : session.role === "student"
            ? rtl
              ? "مساحة الطالب"
              : "STUDENT WORKSPACE"
            : t.welcome
        : isManager
          ? rtl
            ? "إدارة البرنامج"
            : "PROGRAM MANAGER"
          : session.role === "mentor"
            ? t.mentor
            : rtl
              ? "مساحة الطالب"
              : "STUDENT WORKSPACE";
  const can = (key: AccessKey) =>
    isManager || session.permissions.includes(key);
  const overviewSidebarItems =
    session.role === "student"
      ? [
          { id: "home", icon: <HomeIcon size={16} />, label: rtl ? "الرئيسية" : "Home" },
          { id: "peers", icon: <PeersIcon size={16} />, label: rtl ? "الزملاء" : "Peers" },
          { id: "projects", icon: <ProjectIcon size={16} />, label: rtl ? "المشروع" : "Project" },
          { id: "path", icon: <PathIcon size={16} />, label: rtl ? "المسار" : "Path" },
          { id: "followups", icon: <NotesIcon size={16} />, label: rtl ? "الملاحظات" : "Notes" },
        ]
      : isManager || can("viewCohort")
        ? [
            {
              id: "summary",
              icon: <HomeIcon size={16} />,
              label: rtl ? "ملخص الكوهورت" : "Cohort snapshot",
            },
            {
              id: "learning",
              icon: <PeersIcon size={16} />,
              label: rtl ? "تحليلات الطلاب" : "Student analytics",
            },
            { id: "projects", icon: <NotesIcon size={16} />, label: rtl ? "المشاريع" : "Projects" },
          ]
        : [];

  const mobilePages =
    session.role === "student"
      ? overviewSidebarItems.map((item) => ({
          id: item.id,
          label: item.label,
          icon: item.icon,
          active: section === "overview" && overviewTab === item.id,
          action: () => nav("overview", item.id),
        }))
      : session.role === "mentor"
      ? [
          { id: "overview", label: t.overview, icon: <HomeIcon size={18} />, active: section === "overview", action: () => nav("overview") },
          { id: "cohort", label: rtl ? "المجموعة" : "Cohort", icon: <CohortIcon size={18} />, active: section === "cohort", action: () => nav("cohort") },
          { id: "who-needs", label: rtl ? "من يحتاجك" : "Who needs you", icon: <AlertIcon size={18} />, active: section === "who-needs", action: () => nav("who-needs") },
          { id: "students", label: t.students, icon: <PeersIcon size={18} />, active: section === "students", action: () => nav("students") },
          { id: "interventions", label: t.interventions, icon: <NotesIcon size={18} />, active: section === "interventions", action: () => nav("interventions") },
          { id: "manage", label: t.manage, icon: <ManageIcon size={18} />, active: section === "manage", action: () => nav("manage") },
          { id: "settings", label: t.settings, icon: <SettingsIcon size={18} />, active: section === "settings", action: () => nav("settings") },
        ]
      : [
          { id: "overview", label: t.overview, icon: <HomeIcon size={18} />, active: section === "overview", action: () => nav("overview") },
          { id: "students", label: t.students, icon: <PeersIcon size={18} />, active: section === "students", action: () => nav("students") },
          { id: "team", label: rtl ? "المنتورز" : "Mentors", icon: <MentorsIcon size={18} />, active: section === "team", action: () => nav("team") },
          { id: "interventions", label: t.interventions, icon: <NotesIcon size={18} />, active: section === "interventions", action: () => nav("interventions") },
          { id: "pace-rules", label: rtl ? "قواعد التقدم" : "Pace rules", icon: <PaceRulesIcon size={18} />, active: section === "pace-rules", action: () => nav("pace-rules") },
          { id: "cohort-shape", label: rtl ? "شكل المجموعة" : "Cohort shape", icon: <HomeIcon size={18} />, active: section === "cohort-shape", action: () => nav("cohort-shape") },
        ];
  const bottomPages = mobilePages.slice(0, 3);
  const roleLabel =
    session.role === "manager"
      ? rtl
        ? "مدير البرنامج"
        : "Program Manager"
      : session.role === "mentor"
        ? t.mentor
        : rtl
          ? "طالب"
          : "Student";

  // Render the shared navigation shell, role-specific workspace, and overlays.
  return (
    <div
      className={`app-shell${sidebarHidden ? " sidebar-hidden" : ""}`}
      dir={rtl ? "rtl" : "ltr"}
    >
      <aside className="sidebar">
        <div className="sidebar-head">
          <button
            className="brand brand-button"
            onClick={() => nav("overview", session.role === "student" ? "home" : undefined)}
            aria-label="Nextera Pulse home"
          >
            <img
              className="brand-logo"
              src={
                theme === "dark"
                  ? "/brand/nextera-wordmark-light.png"
                  : "/brand/nextera-wordmark-dark.png"
              }
              alt="Nextera"
            />
            <span className="brand-copy">
              <b>PULSE</b>
              <small>STUDENT SUCCESS</small>
            </span>
          </button>
        </div>
        <div className="workspace-label">
          {isManager
            ? rtl
              ? "مدير البرنامج"
              : "PROGRAM MANAGER"
            : session.role === "mentor"
              ? t.mentor
              : rtl
                ? "مساحة الطالب"
                : "STUDENT WORKSPACE"}
        </div>
        <div className="cohort-card">
          <span className="cohort-icon" aria-hidden="true">
            <CohortIcon size={18} aria-hidden="true" />
          </span>
          <span>
            <small>{t.cohort}</small>
          </span>
        </div>
        <nav className="nav-list" aria-label="Main navigation">
          {session.role === "student"
            ? overviewSidebarItems.map((item) => (
                <NavItem
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  active={section === "overview" && overviewTab === item.id}
                  onClick={() => nav("overview", item.id)}
                />
              ))
            : session.role === "mentor"
              ? (
                <>
                  <NavItem icon={<HomeIcon size={18} />} label={t.overview} active={section === "overview"} onClick={() => nav("overview")} />
                  <NavItem icon={<CohortIcon size={18} />} label={rtl ? "المجموعة" : "Cohort"} active={section === "cohort"} onClick={() => nav("cohort")} />
                  <NavItem icon={<AlertIcon size={18} />} label={rtl ? "من يحتاجك" : "Who needs you"} active={section === "who-needs"} onClick={() => nav("who-needs")} />
                  <NavItem icon={<PeersIcon size={18} />} label={t.students} active={section === "students"} onClick={() => nav("students")} />
                  <NavItem icon={<NotesIcon size={18} />} label={t.interventions} active={section === "interventions"} onClick={() => nav("interventions")} />
                  <NavItem icon={<ManageIcon size={18} />} label={t.manage} active={section === "manage"} onClick={() => nav("manage")} />
                  <NavItem icon={<SettingsIcon size={18} />} label={t.settings} active={section === "settings"} onClick={() => nav("settings")} />
                </>
              )
              : (
                <>
                  <NavItem icon={<HomeIcon size={18} />} label={t.overview} active={section === "overview"} onClick={() => nav("overview")} />
                  <NavItem icon={<PeersIcon size={18} />} label={t.students} active={section === "students"} onClick={() => nav("students")} />
                  <NavItem icon={<MentorsIcon size={18} />} label={rtl ? "المنتورز" : "Mentors"} active={section === "team"} onClick={() => nav("team")} />
                  <NavItem icon={<NotesIcon size={18} />} label={t.interventions} active={section === "interventions"} onClick={() => nav("interventions")} />
                  <NavItem icon={<PaceRulesIcon size={18} />} label={rtl ? "قواعد التقدم" : "Pace rules"} active={section === "pace-rules"} onClick={() => nav("pace-rules")} />
                  <NavItem icon={<HomeIcon size={18} />} label={rtl ? "شكل المجموعة" : "Cohort shape"} active={section === "cohort-shape"} onClick={() => nav("cohort-shape")} />
                </>
              )}
        </nav>
        <div className="sidebar-bottom">
          <div className="user-card">
            <ProfileAvatar account={session} size="small" />
            <div>
              <b>{session.name}</b>
              <small>
                {session.role === "manager"
                  ? "Program Manager"
                  : session.role === "mentor"
                    ? "Mentor"
                    : "Student"}
              </small>
            </div>
            <button
              className="signout"
              type="button"
              onClick={onSignOut}
              aria-label={rtl ? "تسجيل الخروج" : "Sign out"}
              title={rtl ? "تسجيل الخروج" : "Sign out"}
            >
              <SignOutIcon size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area" ref={mainArea}>
        <header className="topbar">
          <button
            className="icon-button sidebar-toggle"
            type="button"
            onClick={() => setSidebarHidden((hidden) => !hidden)}
            aria-label={sidebarHidden ? "Show navigation" : "Hide navigation"}
            title={sidebarHidden ? "Show navigation" : "Hide navigation"}
          >
            {sidebarHidden ? <SidebarOpenIcon size={20} /> : <SidebarCloseIcon size={20} />}
          </button>
          <div className="breadcrumb">
            <span className="breadcrumb-role">
              {isManager
                ? rtl
                  ? "مدير البرنامج"
                  : "PROGRAM MANAGER"
                : session.role === "mentor"
                  ? t.mentor
                  : rtl
                    ? "مساحة الطالب"
                    : "STUDENT WORKSPACE"}
            </span>
            <span>/</span>
            <b>{pageTitle}</b>
          </div>
          <div className="top-actions">
            <button
              className="icon-button mobile-account"
              type="button"
              aria-label={rtl ? "الحساب" : "Account"}
              aria-expanded={accountSheetOpen}
              onClick={() => setAccountSheetOpen((open) => !open)}
            >
              <ProfileAvatar account={session} size="small" />
            </button>
            <button
              className="icon-button theme-toggle"
              onClick={(event) => {
                const next = theme === "light" ? "dark" : "light";
                withThemeWipe(event, next, () => setTheme(next));
              }}
              aria-label={
                theme === "light"
                  ? "Switch to dark mode"
                  : "Switch to light mode"
              }
            >
              {theme === "light" ? <MoonIcon size={18} /> : <SunIcon size={18} />}
            </button>
            <div className="notification-wrap" ref={notificationWrap}>
              <button
                className={`icon-button notification${unreadNotificationCount > 0 ? " has-unread" : ""}`}
                aria-label={
                  unreadNotificationCount
                    ? `${t.notifications}, ${unreadNotificationCount} unread`
                    : t.notifications
                }
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <BellIcon size={19} aria-hidden="true" />
                {unreadNotificationCount > 0 && (
                  <span className="notification-count" aria-hidden="true">
                    {unreadNotificationCount > 99
                      ? "99+"
                      : unreadNotificationCount}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <section
                  className="notification-popover"
                  aria-label={t.notifications}
                >
                  <header>
                    <b>{t.notifications}</b>
                    <div className="notification-header-actions">
                      <small>{unreadNotificationCount} unread</small>
                      {unreadNotificationCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                  </header>
                  {notificationItems.length > 0 ? (
                    <div className="notification-list">
                      {notificationItems.map((item) => {
                        const complete = completedNotifications.includes(
                          item.id,
                        );
                        return (
                          <div
                            className={`notification-item${complete ? " is-complete" : ""}`}
                            key={item.id}
                          >
                            <input
                              type="checkbox"
                              checked={complete}
                              aria-label={`${complete ? "Mark unread" : "Mark read"}: ${item.title}`}
                              onChange={() => toggleNotification(item.id)}
                            />
                            <button
                              className="notification-item-copy"
                              type="button"
                              onClick={() => openNotification(item.id)}
                            >
                              <b>{item.title}</b>
                              <small>{item.detail}</small>
                              <i>{item.meta}</i>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="notification-empty">{t.noNotifications}</p>
                  )}
                </section>
              )}
            </div>
          </div>
        </header>

        <section className="content">
          {actingAsMentor && (
            <div className="acting-as-banner" role="status">
              <span>
                <b>
                  {rtl
                    ? `تعمل الآن كـ ${actingAsMentor.name}`
                    : `Acting as ${actingAsMentor.name}`}
                </b>
                <small>
                  {rtl
                    ? `الحساب الفعلي: ${signedInSession.name}. ستُسجل المتابعات باسم المنتور مع حفظ اسمك كمنفذ.`
                    : `Signed in as ${signedInSession.name}. Actions use the mentor identity and record you as the operator.`}
                </small>
              </span>
              <button type="button" onClick={stopActingAsMentor}>
                {rtl ? "العودة لحسابي" : "Return to my account"}
              </button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <div className="eyebrow">{pageEyebrow}</div>
              <h1>
                {pageTitle}
                <span className="title-dot">.</span>
              </h1>
              <p>{pageSubtitle}</p>
            </div>
          </div>

          {data &&
            (!isManager || section !== "overview") &&
            (isManager || (session.role === "mentor" && can("viewCohort"))) &&
            (section === "overview" || section === "students" || section === "cohort") && (
              <div className="stats-grid">
                <Stat
                  icon={<PeersIcon size={18} />}
                  label={rtl ? "طلاب ضمن مؤشرات النشاط" : "Active KPI students"}
                  value={overviewStatKpis.length}
                  foot={
                    rtl
                      ? `من ${overviewStatRows.length} سجلًا ظاهرًا`
                      : `of ${overviewStatRows.length} visible records`
                  }
                  color="mint"
                />
                <Stat
                  icon={<TrendIcon size={18} />}
                  label={t.on}
                  value={count(["GREEN"])}
                  foot={
                    rtl
                      ? "من الطلاب النشطين حسب قواعد الأكاديمية"
                      : "Active population only"
                  }
                  color="green"
                />
                <Stat
                  icon={<AlertIcon size={18} />}
                  label={t.attention}
                  value={count(["YELLOW", "RED"])}
                  foot={
                    rtl
                      ? "من الطلاب النشطين حسب قواعد الأكاديمية"
                      : "Active population only"
                  }
                  color="amber"
                />
                <Stat
                  icon={<PauseIcon size={18} />}
                  label={t.paused}
                  value={
                    overviewStatRows.filter((s) => s.paceStatus === "PAUSED").length
                  }
                  foot={
                    rtl
                      ? "مستبعدون من مؤشرات النشاط"
                      : "Excluded from active KPIs"
                  }
                  color="slate"
                />
              </div>
            )}

          {!data && !error && section !== "students" && section !== "settings" && (
            <PulseSkeleton label={t.loading} variant="page" />
          )}

          {(data || error || section === "students" || section === "settings") && (
          <>
          {section === "overview" && isManager && (
            <div className="manager-dashboard-sections">
              <OverviewSectionTabs
                label={rtl ? "أقسام النظرة العامة" : "Overview sections"}
                active={overviewTab}
                onChange={(id) => withViewTransition(() => setOverviewTab(id))}
                items={overviewSidebarItems}
              />
              {overviewTab === "summary" && (
                <>
                  <ManagerOverview
                    mentors={mentorAccounts}
                    rows={rows}
                    interventions={interventions}
                    lang={lang}
                    kpis={onTrackKpis}
                    onOpenTeam={() => nav("team")}
                    onOpenMentor={openMentorWorkspace}
                  />
                  <OverviewPanel
                    rows={activeKpiRows}
                    accounts={accounts}
                    lang={lang}
                    onSelect={setSelectedStudent}
                    onViewAll={() => nav("students")}
                    labels={t}
                  />
                </>
              )}
              {overviewTab === "learning" && (
                <MentorAnalytics
                  rows={visibleRows}
                  interventions={visibleInterventions}
                  lang={lang}
                  onSelect={setSelectedStudent}
                  scope="program"
                  accounts={accounts}
                  mentors={mentorAccounts}
                  includeProjects={false}
                />
              )}
              {overviewTab === "projects" && (
                <ProjectProgress
                  rows={learnerRows}
                  accounts={accounts}
                  mentors={mentorAccounts}
                  lang={lang}
                  view="cohort"
                  onSelectStudent={setSelectedStudent}
                />
              )}
            </div>
          )}
          {section === "overview" &&
            session.role === "student" &&
            (can("viewProgress") ? (
              <StudentHome
                student={
                  rows.find(
                    (row) => normalizeLogin(row.login) === studentLogin,
                  ) ?? null
                }
                lang={lang}
                cohortRows={rows}
                interventions={interventions.filter((item) =>
                  rows.find(
                    (row) =>
                      row.studentId === item.studentId &&
                      normalizeLogin(row.login) === studentLogin,
                  ),
                )}
                accounts={accounts}
                mentors={mentorAccounts}
                viewer={session}
                onOpenProfile={openInterventionAuthor}
                activeTab={overviewTab}
                onActiveTabChange={(id) => withViewTransition(() => setOverviewTab(id))}
                onSelectStudent={setSelectedStudent}
              />
            ) : (
              <NoAccess lang={lang} />
            ))}
          {section === "overview" &&
            session.role === "mentor" &&
            (can("viewProgress") ? (
              <div className="mentor-dashboard-sections">
                <MentorAnalytics
                  rows={assignedRows}
                  interventions={visibleInterventions}
                  lang={lang}
                  onSelect={setSelectedStudent}
                  scope="assigned"
                  accounts={accounts}
                  mentors={mentorAccounts}
                  includeProjects={false}
                />
                <MentorHome
                  rows={learnerRows}
                  assignedLogins={myAssignedLogins}
                  lang={lang}
                  onSelect={setSelectedStudent}
                  onViewAll={() => nav("who-needs")}
                  showPulseStats={false}
                  panel="conversation"
                />
                <ProjectProgress
                  rows={assignedRows}
                  accounts={accounts}
                  mentors={mentorAccounts}
                  lang={lang}
                  view="cohort"
                  onSelectStudent={setSelectedStudent}
                />
                <MentorHome
                  rows={learnerRows}
                  assignedLogins={myAssignedLogins}
                  lang={lang}
                  onSelect={setSelectedStudent}
                  onViewAll={() => nav("who-needs")}
                  mentors={mentorAccounts}
                  onOpenMentor={openMentorWorkspace}
                  showPulseStats={false}
                  panel="workspaces"
                />
              </div>
            ) : (
              <NoAccess lang={lang} />
            ))}
          {section === "cohort" &&
            session.role === "mentor" &&
            (can("viewProgress") ? (
              <div className="mentor-dashboard-sections">
                <MentorAnalytics
                  rows={learnerRows}
                  interventions={interventions}
                  lang={lang}
                  onSelect={setSelectedStudent}
                  scope="program"
                  accounts={accounts}
                  mentors={mentorAccounts}
                  includeProjects={false}
                  includeFollowUps={false}
                />
                <ProjectProgress
                  rows={learnerRows}
                  accounts={accounts}
                  mentors={mentorAccounts}
                  lang={lang}
                  view="cohort"
                  onSelectStudent={setSelectedStudent}
                />
              </div>
            ) : (
              <NoAccess lang={lang} />
            ))}
          {section === "who-needs" && session.role === "mentor" && (
            <WhoNeedsYou
              rows={assignedRows.length ? assignedRows : learnerRows}
              lang={lang}
              onSelect={setSelectedStudent}
            />
          )}
          {section === "pace-rules" && isManager && (
            <PaceRulesPage rule={data?.paceRule} lang={lang} />
          )}
          {section === "cohort-shape" && isManager && (
            <CohortShapePage
              rows={learnerRows}
              accounts={accounts}
              mentors={mentorAccounts}
              lang={lang}
            />
          )}
          {(isManager || (session.role === "mentor" && can("viewCohort"))) &&
            section === "students" && (
              <section className="table-panel">
                <div className="table-heading">
                  <div>
                    <h2>{t.students}</h2>
                    <p>
                      {rtl
                        ? "تابع نشاط الطلاب ومستوى تقدمهم."
                        : "Pace, gaps, and 01Edu status come from the server. This screen does not recalculate them."}
                    </p>
                  </div>
                  <div className="table-heading-actions">
                    <button
                      type="button"
                      className="primary-button"
                      disabled={!data || exportingSheet}
                      onClick={() => {
                        if (!data) return;
                        setExportingSheet(true);
                        downloadPeopleSheet({
                          students: visibleRows,
                          accounts,
                          staff,
                          interventions: visibleInterventions,
                          cohortName: data.cohortName,
                          snapshotDate: data.snapshotDate,
                          live: usingLiveApi,
                        })
                          .then(() =>
                            setMessage(
                              "People sheet downloaded. It includes students, project progress, follow-ups, and staff.",
                            ),
                          )
                          .catch((error) =>
                            setMessage(
                              error instanceof Error
                                ? error.message
                                : "Could not build the people sheet.",
                            ),
                          )
                          .finally(() => setExportingSheet(false));
                      }}
                    >
                      <DownloadIcon size={15} aria-hidden="true" />
                      {exportingSheet ? "Preparing sheet…" : "Download sheet"}
                    </button>
                    <span className="cohort-pill">
                      <span />
                      {data?.cohortName ?? "01 Coding · Cohort 2"}
                    </span>
                  </div>
                </div>
                <div className="filter-bar">
                  {session.role === "mentor" && (
                    <div className="scope-filter" role="group" aria-label={rtl ? "تصفية الطلاب" : "Filter students"}>
                      <button type="button" aria-pressed={!mineOnly} onClick={() => setMineOnly(false)}>
                        {rtl ? "كل المجموعة" : "Whole cohort"}
                      </button>
                      <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly(true)}>
                        {rtl ? "طلابي" : "My students"}
                      </button>
                    </div>
                  )}
                  <label className="search-box">
                    <SearchIcon size={16} aria-hidden="true" />
                    <input
                      ref={searchInput}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t.search}
                    />
                    <kbd>Ctrl K</kbd>
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    aria-label={t.status}
                  >
                    <option value="ALL">{t.all}</option>
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {statusNames[lang][s]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    aria-label={t.month}
                  >
                    <option value="ALL">
                      {t.month}: {rtl ? "الكل" : "All"}
                    </option>
                    {[
                      ...new Set(
                        visibleRows
                          .map((s) => s.curriculumMonth)
                          .filter((m) => m > 0),
                      ),
                    ]
                      .sort((a, b) => a - b)
                      .map((m) => (
                        <option key={m} value={m}>
                          {rtl ? `الشهر ${m}` : `Month ${m}`}
                        </option>
                      ))}
                  </select>
                  <select
                    value={sourceStatus}
                    onChange={(e) => setSourceStatus(e.target.value)}
                    aria-label="01Edu status"
                  >
                    <option value="ALL">01Edu status: All</option>
                    {[...new Set(visibleRows.map((student) => String(student.sourceStatus)))].sort().map((value) => (
                      <option key={value} value={value}>{value}</option>
                    ))}
                  </select>
                  <select
                    value={cohortFilter}
                    onChange={(e) => setCohortFilter(e.target.value)}
                    aria-label="Cohort"
                  >
                    <option value="ALL">{rtl ? "كل الدفعات" : "All cohorts"}</option>
                    {cohortOptions.map(([id, name]) => (
                      <option key={id} value={id}>{name}</option>
                    ))}
                  </select>
                  <select
                    className={`sort-toggle${sortKey === "none" ? "" : " active"}`}
                    value={sortKey === "none" ? "none" : `${sortKey}-${sortDir}`}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === "none") {
                        setSortKey("none");
                        setSortDir("desc");
                        return;
                      }
                      const [key, dir] = next.split("-") as ["month" | "level" | "xp", "asc" | "desc"];
                      setSortKey(key);
                      setSortDir(dir);
                    }}
                    aria-label={rtl ? "ترتيب حسب" : "Sort by"}
                  >
                    <option value="none">{rtl ? "ترتيب حسب" : "Sort by"}</option>
                    <option value="month-asc">{`${t.month} ↑`}</option>
                    <option value="month-desc">{`${t.month} ↓`}</option>
                    <option value="level-asc">{`${t.level} ↑`}</option>
                    <option value="level-desc">{`${t.level} ↓`}</option>
                    <option value="xp-asc">XP ↑</option>
                    <option value="xp-desc">XP ↓</option>
                  </select>
                  {(search || status !== "ALL" || month !== "ALL" || sourceStatus !== "ALL" || cohortFilter !== "ALL" || sortKey !== "none") && (
                    <button
                      className="clear-filters"
                      onClick={() => {
                        setSearch("");
                        setStatus("ALL");
                        setMonth("ALL");
                        setSourceStatus("ALL");
                        setCohortFilter("ALL");
                        setSortKey("none");
                        setSortDir("desc");
                      }}
                    >
                      {t.clear}
                    </button>
                  )}
                </div>
                {error ? (
                  <div className="state-card error-state">
                    <div className="state-icon">!</div>
                    <h3>
                      {rtl ? "تعذر تحميل الطلاب" : "Could not load students"}
                    </h3>
                    <p>{error}</p>
                    <button
                      className="primary-button"
                      onClick={() => setRetry((x) => x + 1)}
                    >
                      {t.retry}
                    </button>
                  </div>
                ) : !data ? (
                  <PulseSkeleton label={t.loading} variant="table" />
                ) : (
                  <div className="table-scroll" tabIndex={0} role="region" aria-label={t.students}>
                    <table>
                      <thead>
                        <tr>
                          <th>{t.student}</th>
                          <th aria-sort={sortKey === "month" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                            <button
                              type="button"
                              className={`table-sort${sortKey === "month" ? " active" : ""}`}
                              onClick={() => {
                                if (sortKey !== "month") {
                                  setSortKey("month");
                                  setSortDir("asc");
                                } else if (sortDir === "asc") {
                                  setSortDir("desc");
                                } else {
                                  setSortKey("none");
                                }
                              }}
                            >
                              {t.month}
                              {sortKey === "month" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                            </button>
                          </th>
                          <th aria-sort={sortKey === "level" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                            <button
                              type="button"
                              className={`table-sort${sortKey === "level" ? " active" : ""}`}
                              onClick={() => {
                                if (sortKey !== "level") {
                                  setSortKey("level");
                                  setSortDir("asc");
                                } else if (sortDir === "asc") {
                                  setSortDir("desc");
                                } else {
                                  setSortKey("none");
                                }
                              }}
                            >
                              {t.level}
                              {sortKey === "level" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                            </button>
                          </th>
                          <th>{t.target}</th>
                          <th>{t.gap}</th>
                          <th>{t.status}</th>
                          <th>01Edu status</th>
                          <th>{rtl ? "الدفعة" : "Cohort"}</th>
                          <th aria-sort={sortKey === "xp" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                            <button
                              type="button"
                              className={`table-sort${sortKey === "xp" ? " active" : ""}`}
                              onClick={() => {
                                if (sortKey !== "xp") {
                                  setSortKey("xp");
                                  setSortDir("desc");
                                } else if (sortDir === "desc") {
                                  setSortDir("asc");
                                } else {
                                  setSortKey("none");
                                }
                              }}
                            >
                              XP
                              {sortKey === "xp" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                            </button>
                          </th>
                          <th />
                        </tr>
                      </thead>
                    <tbody>
                        {pageRows.map((s) => (
                          <StudentRow
                            key={s.studentId}
                            s={s}
                            accounts={accounts}
                            lang={lang}
                            onSelect={setSelectedStudent}
                          />
                        ))}
                        {filtered.length === 0 && (
                          <tr>
                            <td colSpan={10}>
                              <div className="empty-state">
                                <span><SearchIcon size={18} /></span>
                                <b>{t.empty}</b>
                                {(search ||
                                  status !== "ALL" ||
                                  month !== "ALL" ||
                                  sourceStatus !== "ALL" ||
                                  cohortFilter !== "ALL") && (
                                  <button
                                    onClick={() => {
                                      setSearch("");
                                      setStatus("ALL");
                                      setMonth("ALL");
                                      setSourceStatus("ALL");
                                      setCohortFilter("ALL");
                                      setSortKey("none");
                                      setSortDir("desc");
                                    }}
                                  >
                                    {t.clear}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                {data && (
                  <div className="student-mobile-list" aria-label={t.students}>
                    {pageRows.map((student) => (
                      <button className="student-mobile-card" key={student.studentId} type="button" onClick={() => setSelectedStudent(student)}>
                        <span><b>{student.displayName || student.login}</b><small>@{student.login}</small></span>
                        <span className={`status-badge ${student.paceStatus.toLowerCase()}`}><i />{statusNames[lang][student.paceStatus]}</span>
                        <span>{t.month} <b>{student.curriculumMonth || "—"}</b></span>
                        <span>{t.level} <b>{student.actualLevel}</b></span>
                        <span>{t.target} <b>{student.minimumLevel ?? "—"} / {student.expectedLevel ?? "—"}</b></span>
                        <span>Gap to min <b>{student.gapToMinimum ?? "—"}</b></span>
                        <span>01Edu status <b>{student.sourceStatus || "—"}</b></span>
                        <span>{rtl ? "الدفعة" : "Cohort"} <b>{student.cohortName || "—"}</b></span>
                        <span>XP <b>{student.xp ?? 0}</b></span>
                      </button>
                    ))}
                  </div>
                )}
                {data && filtered.length > 0 && (
                  <nav className="table-pagination" aria-label="Student pages">
                    <span>{(studentPage - 1) * pageSize + 1}–{Math.min(studentPage * pageSize, filtered.length)} of {filtered.length}</span>
                    <div>
                      <label>
                        {rtl ? "في الصفحة" : "Per page"}
                        <select
                          value={pageSize}
                          aria-label="Students per page"
                          onChange={(event) => setPageSize(Number(event.target.value))}
                        >
                          {[10, 25, 50, 100].map((size) => (
                            <option key={size} value={size}>{size}</option>
                          ))}
                        </select>
                      </label>
                      <button type="button" disabled={studentPage <= 1} onClick={() => setStudentPage((page) => Math.max(1, page - 1))}>Previous</button>
                      <b>{studentPage} / {studentPageCount}</b>
                      <button type="button" disabled={studentPage >= studentPageCount} onClick={() => setStudentPage((page) => Math.min(studentPageCount, page + 1))}>Next</button>
                    </div>
                  </nav>
                )}
                <footer className="table-footer">
                  <span>
                    {data
                      ? `${rtl ? "عرض" : "Showing"} ${pageRows.length} ${rtl ? "من" : "of"} ${filtered.length} ${rtl ? "طلاب" : "students"}`
                      : " "}
                  </span>
                  <span>
                    {t.updated}: {todayLabel}
                  </span>
                </footer>
              </section>
            )}

          {(isManager ||
            (session.role === "mentor" && can("manageInterventions"))) &&
            section === "interventions" && (
              <section className="table-panel feature-panel">
                <div className="table-heading">
                  <div>
                    <h2>{t.interventions}</h2>
                    <p>
                      {rtl
                        ? "سجّل ملاحظات المتابعة محليًا في هذه النسخة التجريبية."
                        : "Keep simple follow-up notes in this local demo."}
                    </p>
                  </div>
                  <button
                    className="primary-button"
                    onClick={() => setShowInterventionForm((open) => !open)}
                  >
                    {showInterventionForm
                      ? t.cancel
                      : `＋ ${t.addIntervention}`}
                  </button>
                </div>
                {showInterventionForm && (
                  <form
                    className="intervention-form"
                    onSubmit={saveIntervention}
                  >
                    <label>
                      {t.student}
                      <select
                        value={interventionStudent}
                        onChange={(e) => setInterventionStudent(e.target.value)}
                        required
                      >
                        <option value="">{t.chooseStudent}</option>
                        {visibleInterventionRows.map((student) => (
                          <option
                            key={student.studentId}
                            value={student.studentId}
                          >
                            {student.displayName || student.login}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t.note}
                      <textarea
                        ref={interventionTextarea}
                        value={interventionNote}
                        onChange={(e) => setInterventionNote(e.target.value)}
                        placeholder={t.enterNote}
                        rows={3}
                        required
                      />
                    </label>
                    <button className="primary-button" type="submit">
                      {t.save}
                    </button>
                  </form>
                )}
                {showInterventionForm && selectedInterventionStudent && (
                  <StudentContactDetails
                    student={selectedInterventionStudent}
                    accounts={accounts}
                    lang={lang}
                  />
                )}
                {followUpFeed.length ? (
                  <div className="intervention-list">
                    {followUpFeed.map((item) => {
                      const student = learnerRows.find(
                        (s) => s.studentId === item.studentId,
                      );
                      const author =
                        accounts.find(
                          (account) => account.id === item.authorId,
                        ) ??
                        accounts.find(
                          (account) =>
                            Boolean(item.authorName) &&
                            account.name === item.authorName,
                        );
                      const authorName =
                        item.authorName ||
                        author?.name ||
                        (rtl ? "عضو الفريق" : "Team member");
                      const authorRoleLabel = followUpRoleName(
                        item.authorRole || author?.role,
                        rtl,
                      );
                      return (
                        <article className="intervention-item" key={item.id}>
                          {student ? (
                            <StudentAvatar
                              student={student}
                              accounts={accounts}
                            />
                          ) : (
                            <span className="avatar student-avatar avatar-2">
                              ?
                            </span>
                          )}
                          <div>
                            <b>
                              {student?.displayName ||
                                (rtl ? "طالب غير معروف" : "Unknown student")}
                            </b>
                            <p>{item.note}</p>
                            <small className="follow-up-meta">
                              <b>{authorName}</b>
                              <span
                                className={
                                  authorName.trim().toLowerCase() ===
                                  authorRoleLabel.toLowerCase()
                                    ? "follow-up-role-redundant"
                                    : "follow-up-role"
                                }
                              >
                                {authorRoleLabel}
                              </span>
                              <time dateTime={item.createdAt}>
                                {dateText(item.createdAt.slice(0, 10), lang)}
                              </time>
                              {item.performedByName && (
                                <span className="intervention-operator">
                                  {rtl
                                    ? `نفّذها ${item.performedByName}`
                                    : `Performed by ${item.performedByName}`}
                                </span>
                              )}
                            </small>
                          </div>
                          {canDeleteFollowUp(item) && (
                            <button
                              className="row-more"
                              aria-label="Remove follow-up"
                              onClick={() => void removeFollowUp(item)}
                            >
                              ×
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="empty-state">
                    <b>{t.noInterventions}</b>
                  </div>
                )}
              </section>
            )}

          {(isManager ||
            (session.role === "mentor" && can("manageStudents"))) &&
            section === "manage" && (
              <ManageStudents
                rows={isManager ? rows : assignedRows}
                accounts={accounts}
                lang={lang}
                readOnly={apiReadOnly}
                onEdit={(student) => {
                  setEditingStudent(student);
                  setStudentFormOpen(true);
                }}
                onDelete={(student) => {
                  if (
                    window.confirm(
                      rtl
                        ? `حذف ${student.displayName || student.login} من العرض التجريبي مع حسابه المرتبط؟`
                        : `Remove ${student.displayName || student.login} and the linked account from this demo?`,
                    )
                  )
                    removeStudentRecord(student);
                }}
              />
            )}
          {!usingLiveApi && (isManager ||
            (session.role === "mentor" && can("manageAccounts"))) &&
            section === "accounts" && (
              <AccountManager
                accounts={accountRows}
                studentRecords={unlinkedStudentRecords}
                mode={isManager ? "manager" : "mentor"}
                lang={lang}
                capacityLimit={
                  session.role === "mentor"
                    ? (session.capacityLimit ?? demoMentor.capacityLimit)
                    : undefined
                }
                capacityUsed={assignedRows.length}
                onSave={updateAccount}
                onDelete={(account) => {
                  if (account.id === session.id) {
                    setMessage(
                      rtl
                        ? "لا يمكن حذف الحساب المستخدم حاليًا."
                        : "You cannot remove the account you are using.",
                    );
                    return;
                  }
                  if (
                    window.confirm(
                      rtl
                        ? `حذف حساب ${account.name}؟ سيتم حذف سجل الطالب المرتبط أيضًا.`
                        : `Delete ${account.name}’s account and linked student record?`,
                    )
                  )
                    removeAccount(account);
                }}
                onOpenProfile={openAccountProfile}
                onOpenWorkspace={openMentorWorkspace}
              />
            )}
          {section === "team" &&
            isManager &&
            (viewedMentor ? (
              <MentorWorkspaceView
                mentor={viewedMentor}
                students={learnerRows}
                accounts={accounts}
                mentors={mentorAccounts}
                interventions={interventions}
                lang={lang}
                kpis={onTrackKpis}
                onSelectStudent={setSelectedStudent}
                onBack={() => setViewedMentorId(null)}
                onActAs={() => beginActingAsMentor(viewedMentor)}
              />
            ) : (
              <>
                {apiReadOnly && (
                  <p className="api-readonly-note" role="status">
                    Mentor assignments save to the API. Capacity is stored in
                    this browser until a backend endpoint exists.
                  </p>
                )}
                <TeamManagement
                  mentors={mentorAccounts}
                  rows={rows}
                  lang={lang}
                  onUpdate={updateMentor}
                  onAssign={assignStudent}
                />
              </>
            ))}
          {section === "team" &&
            session.role === "mentor" &&
            (viewedMentor ? (
              <MentorWorkspaceView
                mentor={viewedMentor}
                students={learnerRows}
                accounts={accounts}
                mentors={mentorAccounts}
                interventions={interventions}
                lang={lang}
                kpis={onTrackKpis}
                onSelectStudent={setSelectedStudent}
                onBack={() => {
                  setViewedMentorId(null);
                  setSection("overview");
                }}
                onActAs={() => beginActingAsMentor(viewedMentor)}
              />
            ) : (
              <ManagerOverview
                mentors={mentorAccounts}
                rows={rows}
                interventions={interventions}
                lang={lang}
                kpis={onTrackKpis}
                onOpenMentor={openMentorWorkspace}
              />
            ))}
          {section === "member-profile" && (
            <div className="member-profile-back">
              <button
                type="button"
                onClick={() =>
                  nav(
                    memberProfileReturnSection,
                  )
                }
              >
                <span aria-hidden="true">←</span>
                {rtl ? "العودة للطلاب" : "Students"}
              </button>
            </div>
          )}
          {section === "member-profile" && (
            <ProfilePage
              key={viewedProfile.id}
              account={viewedProfile}
              viewer={session}
              lang={lang}
              onSave={saveProfile}
              readOnly={syntheticStudentProfile || readOnlyProfile}
              studentDetails={viewedStudentRecord}
            >
              {viewedProfile.role === "student" &&
                viewedStudentRecord &&
                (session.role === "mentor" || session.role === "manager") && (
                  <StudentProfileInsights
                    student={viewedStudentRecord}
                    cohortRows={rows}
                    accounts={accounts}
                    mentors={mentorAccounts}
                    interventions={interventions}
                    lang={lang}
                  />
                )}
            </ProfilePage>
          )}
          {session.role !== "student" && section === "settings" && (
            <section className="table-panel settings-panel">
              <SettingRow
                title={t.appearance}
                description={
                  theme === "light"
                    ? rtl
                      ? "الوضع الفاتح"
                      : "Light theme"
                    : rtl
                      ? "الوضع الداكن"
                      : "Dark theme"
                }
                action={
                  <button
                    className="setting-action"
                    onClick={(event) => {
                      const next = theme === "light" ? "dark" : "light";
                      withThemeWipe(event, next, () => setTheme(next));
                    }}
                  >
                    {theme === "light" ? <MoonIcon size={16} /> : <SunIcon size={16} />} {rtl ? "تغيير" : "Change"}
                  </button>
                }
              />
              <SettingRow
                title={t.dataSource}
                description={
                  apiReadOnly
                    ? "Live student records from the backend. Write endpoints are not available yet."
                    : t.demoDescription
                }
                action={
                  <span className="demo-tag">
                    <span />
                    {apiReadOnly ? "API data · read-only" : t.demo}
                  </span>
                }
              />
              <div className="settings-note">
                {rtl
                  ? "ربط الحساب والصلاحيات والبيانات الحقيقية سيتم من خلال خدمات الخلفية عند تجهيز الـAPI."
                  : "Student records are read from the API. Write endpoints for accounts, follow-ups, and assignments are not available yet."}
              </div>
            </section>
          )}
          </>
          )}

          <div className="page-footer">
            <span>© 2026 Nextera Pulse</span>
            <span>
              {rtl
                ? "ذكاء التعلّم للمنتورز"
                : "Learning intelligence for mentors"}
            </span>
          </div>
        </section>
      </main>
      <nav
        className="mobile-bottom-nav"
        aria-label="Mobile navigation"
        style={
          {
            "--nav-count": bottomPages.length + 1,
            "--nav-index": accountSheetOpen
              ? bottomPages.length
              : Math.max(
                  0,
                  bottomPages.findIndex((item) => item.active),
                ),
          } as CSSProperties
        }
        data-has-indicator={
          accountSheetOpen || bottomPages.some((item) => item.active)
            ? "true"
            : "false"
        }
      >
        <i className="mobile-nav-indicator" aria-hidden="true" />
        {bottomPages.map((item) => (
          <button
            type="button"
            key={item.id}
            className={item.active ? "active" : ""}
            onClick={item.action}
          >
            <span aria-hidden="true">{item.icon}</span>
            <b>{item.label}</b>
          </button>
        ))}
        <button
          type="button"
          className={accountSheetOpen ? "active" : ""}
          aria-expanded={accountSheetOpen}
          onClick={() => setAccountSheetOpen((open) => !open)}
        >
          <span aria-hidden="true"><SettingsIcon size={18} /></span>
          <b>{rtl ? "القائمة" : "Menu"}</b>
        </button>
      </nav>
      {accountSheetOpen && (
        <>
          <button
            className="account-sheet-backdrop"
            type="button"
            aria-label={rtl ? "إغلاق القائمة" : "Close menu"}
            onClick={() => setAccountSheetOpen(false)}
          />
          <section className="account-sheet" aria-label={rtl ? "القائمة" : "Menu"}>
            <header className="account-sheet-user">
              <ProfileAvatar account={session} size="small" />
              <div>
                <b>{session.name}</b>
                <small>{roleLabel}</small>
              </div>
            </header>
            <div className="account-sheet-links">
              {mobilePages.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.active ? "active" : ""}
                  onClick={item.action}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <button className="account-sheet-logout" type="button" onClick={onSignOut}>
              <SignOutIcon size={18} aria-hidden="true" />
              <span>{rtl ? "تسجيل الخروج" : "Log out"}</span>
            </button>
          </section>
        </>
      )}
      {selectedStudent && (
        <PersonPanel
          student={selectedStudent}
          accounts={accounts}
          lang={lang}
          canTakeAction={
            Boolean(
              session.role !== "student" &&
                !viewedMentor &&
                (session.role === "manager" ||
                  (session.role === "mentor" &&
                    myAssignedLogins.has(normalizeLogin(selectedStudent.login)))) &&
                can("manageInterventions"),
            )
          }
          onTakeAction={openStudentIntervention}
          onClose={() => setSelectedStudent(null)}
        />
      )}
      {studentFormOpen && editingStudent && session.role !== "student" && (
        <StudentForm
          student={editingStudent}
          lang={lang}
          onSave={saveStudent}
          onClose={() => {
            setStudentFormOpen(false);
            setEditingStudent(null);
          }}
        />
      )}
      {message && (
        <div className="toast-message" role="status">
          {message}
        </div>
      )}
    </div>
  );
}
