import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { SearchIcon } from '../../icons';
import type { StudentPaceRow } from '../../domain';
import { ProfileAvatar } from '../../identity';
import type { PulseAccount } from '../../identity';
import { usesLiveApi } from '../../data/students';
import { normalizeLogin } from '../config';
import type { Language } from '../config';

type TeamProps = {
  mentors: PulseAccount[];
  rows: StudentPaceRow[];
  lang: Language;
  onUpdate: (mentor: PulseAccount) => void;
  onAssign: (mentorId: string, login: string, assigned: boolean) => void;
};

function MentorPicker({
  mentors,
  rows,
  current,
  student,
  lang,
  assignedTo,
  onAssign,
}: {
  mentors: PulseAccount[];
  rows: StudentPaceRow[];
  current: string;
  student: StudentPaceRow;
  lang: Language;
  assignedTo: (login: string) => string;
  onAssign: TeamProps['onAssign'];
}) {
  const ar = lang === 'ar';
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = mentors.find(mentor => mentor.id === current);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return <div className={`mentor-picker${open ? ' is-open' : ''}`} ref={rootRef}>
    <button
      className={`mentor-picker-trigger${!selected ? ' is-empty' : ''}`}
      type="button"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-label={`${student.displayName || student.login} ${ar ? 'المنتور المسؤول' : 'assigned mentor'}`}
      onClick={() => setOpen(value => !value)}
    >
      {selected ? <>
        <ProfileAvatar account={selected} size="small" />
        <span className="mentor-picker-selected"><b>{selected.name}</b><small>{selected.email}</small></span>
      </> : <span className="mentor-picker-placeholder">{ar ? 'اختر منتور' : 'Choose a mentor'}</span>}
      <span className="mentor-picker-chevron" aria-hidden="true">
        <svg viewBox="0 0 20 20" focusable="false"><path d="m5.5 7.5 4.5 4.5 4.5-4.5" /></svg>
      </span>
    </button>
    {open && <div className="mentor-picker-menu" role="listbox" aria-label={ar ? 'المنتورز المتاحون' : 'Available mentors'}>
      {mentors.map(mentor => {
        const assigned = rows.filter(row => assignedTo(row.login) === mentor.id).length;
        const capacity = mentor.capacityLimit ?? Math.max(20, rows.length);
        const usedExcludingStudent = rows.filter(row => assignedTo(row.login) === mentor.id && normalizeLogin(row.login) !== normalizeLogin(student.login)).length;
        const full = usedExcludingStudent >= capacity;
        const isSelected = mentor.id === current;
        const percent = capacity > 0 ? Math.min(100, (assigned / capacity) * 100) : 0;
        return <button
          className="mentor-picker-option"
          type="button"
          role="option"
          aria-selected={isSelected}
          disabled={full && !isSelected}
          key={mentor.id}
          onClick={() => {
            onAssign(mentor.id, student.login, true);
            setOpen(false);
          }}
        >
          <ProfileAvatar account={mentor} size="small" />
          <span className="mentor-picker-option-info"><b>{mentor.name}</b><small>{mentor.email}</small><i><em style={{ width: `${percent}%` }} /></i></span>
          <span className={`mentor-picker-load${full && !isSelected ? ' is-full' : ''}`}>
            <b>{assigned}<small> / {capacity}</small></b>
            <small>{full && !isSelected ? (ar ? 'مكتمل' : 'Full') : (ar ? 'طالب' : 'students')}</small>
          </span>
          {isSelected && <span className="mentor-picker-check" aria-hidden="true">✓</span>}
        </button>;
      })}
      {current && <button
        className="mentor-picker-option mentor-picker-remove"
        type="button"
        role="option"
        aria-selected={false}
        onClick={() => {
          onAssign(current, student.login, false);
          setOpen(false);
        }}
      >
        <span className="mentor-picker-option-info"><b>{ar ? 'إلغاء إسناد المنتور' : 'Remove mentor'}</b><small>{ar ? 'يبقى في سجل الإسناد' : 'Stays in the assignment history'}</small></span>
      </button>}
      {!mentors.length && <p className="mentor-picker-empty">{ar ? 'لا يوجد منتورز متاحون' : 'No mentors available'}</p>}
    </div>}
  </div>;
}

export function TeamManagement({ mentors, rows, lang, onUpdate, onAssign }: TeamProps) {
  const ar = lang === 'ar';
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const filterTabsRef = useRef<HTMLDivElement>(null);
  const assignedTo = (login: string) => mentors.find(mentor => (mentor.assignedStudentLogins ?? []).some(item => normalizeLogin(item) === normalizeLogin(login)))?.id ?? '';
  const matchingRows = rows.filter(student => `${student.displayName ?? ''} ${student.login}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const visibleRows = matchingRows.filter(student => filter === 'all' || (filter === 'assigned' ? Boolean(assignedTo(student.login)) : !assignedTo(student.login)));
  const assignedCount = rows.filter(student => assignedTo(student.login)).length;
  const unassignedCount = rows.length - assignedCount;
  const filterOptions = [
    ['all', ar ? 'الكل' : 'All', rows.length],
    ['unassigned', ar ? 'بحاجة لمنتور' : 'Needs mentor', unassignedCount],
    ['assigned', ar ? 'تم إسنادهم' : 'Assigned', assignedCount],
  ] as const;
  const handleFilterTabKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const idx = filterOptions.findIndex(([key]) => key === filter);
    const rtl = filterTabsRef.current ? getComputedStyle(filterTabsRef.current).direction === 'rtl' : false;
    const prevKey = rtl ? 'ArrowRight' : 'ArrowLeft';
    const nextKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    let next = -1;
    if (event.key === nextKey) next = (idx + 1) % filterOptions.length;
    else if (event.key === prevKey) next = (idx - 1 + filterOptions.length) % filterOptions.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = filterOptions.length - 1;
    if (next < 0) return;
    event.preventDefault();
    setFilter(filterOptions[next][0]);
    filterTabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return <section className="table-panel team-management-panel">
    <header className="team-management-intro"><div><p>{ar ? 'نظّم سعة المنتورز وتابع إسناد كل طالب من مكان واحد.' : 'Set mentor capacity and manage student assignments in one place.'}</p></div></header>
    <div className="team-summary-strip">
      <article><small>{ar ? 'المنتورز' : 'Mentors'}</small><b>{mentors.length}</b></article>
      <article><small>{ar ? 'الطلاب' : 'Students'}</small><b>{rows.length}</b></article>
      <article><small>{ar ? 'بحاجة لإسناد' : 'Needs mentor'}</small><b>{unassignedCount}</b></article>
    </div>
    <section className="team-mentor-section"><header><div><span className="eyebrow">{ar ? 'الفريق' : 'YOUR TEAM'}</span><h3>{ar ? 'المنتورز والسعة' : 'Mentors and capacity'}</h3></div><small>{ar ? 'عدّل الحد الأقصى للطلاب لكل منتور' : 'Set the maximum number of students per mentor'}</small></header>
      <div className="team-mentor-grid">{mentors.map(mentor => { const assigned = rows.filter(student => assignedTo(student.login) === mentor.id).length; const capacity = mentor.capacityLimit ?? Math.max(20, rows.length); return <article className="team-mentor-card" key={mentor.id}><div className="team-mentor-card-head"><ProfileAvatar account={mentor} size="medium" /><div className="team-mentor-identity"><b>{mentor.name}</b><small>{mentor.email}</small></div><span className="role-pill mentor">{ar ? 'منتور' : 'Mentor'}</span></div><div className="team-capacity-summary"><span>{ar ? 'الطلاب المسندون' : 'Assigned students'}</span><b>{assigned} {ar ? 'من' : 'of'} {capacity}</b></div><div className="team-capacity-track" role="img" aria-label={`${assigned} of ${capacity} assigned`}><i style={{ width: `${capacity ? Math.min(100, (assigned / capacity) * 100) : 0}%` }} /></div><label className="capacity-editor">{ar ? 'الحد الأقصى للطلاب' : 'Capacity limit'}<input aria-label={`${mentor.name} capacity`} type="number" min={assigned} max="500" value={capacity} onChange={event => onUpdate({ ...mentor, capacityLimit: Math.max(assigned, Number(event.target.value) || 0) })} /></label></article>;})}{!mentors.length && <div className="empty-state"><b>{ar ? 'لا يوجد منتورز في الفريق بعد' : 'No mentors in the team yet'}</b></div>}</div>
    </section>
    <section className="team-assignment-section"><header className="team-roster-header"><div><span className="eyebrow">{ar ? 'توزيع الطلاب' : 'STUDENT ROSTER'}</span><h3>{ar ? 'إسناد الطلاب' : 'Student assignments'}</h3></div><div className="team-roster-tools"><small>{ar ? `عرض ${visibleRows.length} من ${rows.length} طالب` : `Showing ${visibleRows.length} of ${rows.length} students`}</small><label className="team-roster-search"><SearchIcon size={16} aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={ar ? 'ابحث باسم الطالب أو الـ login' : 'Search name or login'} aria-label={ar ? 'ابحث عن طالب' : 'Search students'} />{query && <button type="button" onClick={() => setQuery('')} aria-label={ar ? 'مسح البحث' : 'Clear search'}>×</button>}</label></div></header>
      <div ref={filterTabsRef} className="team-assignment-filters" role="tablist" aria-label={ar ? 'تصفية الطلاب' : 'Filter students'} onKeyDown={handleFilterTabKey}>
        {filterOptions.map(([key, label, count]) => <button type="button" role="tab" aria-selected={filter === key} tabIndex={filter === key ? 0 : -1} className={filter === key ? 'active' : ''} key={key} onClick={() => setFilter(key)}>{label}<b>{count}</b></button>)}
      </div>
      <div className="team-assignment-head"><b>{ar ? 'الطالب' : 'Student'}</b><b>{ar ? 'الحالة' : 'Status'}</b><b>{ar ? 'المنتور' : 'Mentor'}</b></div>
      <div className="team-assignment-list">{visibleRows.map(student => { const current = assignedTo(student.login); return <article className="team-assignment-row" key={student.studentId}><div className="team-assignment-student"><b>{student.displayName || student.login}</b><small>@{student.login}</small></div><span className={`team-assignment-status ${current ? 'assigned' : 'unassigned'}`}><i />{current ? (ar ? 'تم الإسناد' : 'Assigned') : (ar ? 'مطلوب إسناد' : 'Needs mentor')}</span><div className="team-assignment-control"><MentorPicker mentors={mentors} rows={rows} current={current} student={student} lang={lang} assignedTo={assignedTo} onAssign={onAssign} /></div></article>;})}{rows.length > 0 && visibleRows.length === 0 && <div className="team-roster-empty"><b>{ar ? 'ملقيناش طالب بالاسم ده' : 'No students match these filters'}</b><span>{ar ? 'غيّر الفلتر أو ابحث باسم آخر.' : 'Change the filter or try another name.'}</span></div>}{!rows.length && <div className="empty-state"><b>{ar ? 'لا توجد بيانات طلاب' : 'No student records yet'}</b></div>}</div>
    </section>
    <p className="settings-note">{usesLiveApi() ? (ar ? 'مدير البرنامج يسند كل طالب. يظهر هذا الإسناد لكل المنتورز.' : 'The program manager assigns each student. That assignment is shown to every mentor.') : (ar ? 'تغييرات السعة والتوزيع محفوظة في نسخة العرض على هذا الجهاز.' : 'Capacity and assignment changes are saved in this browser demo.')}</p>
  </section>;
}
