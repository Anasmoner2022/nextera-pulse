import type { ReactNode, SVGProps } from "react";

type PulseIconProps = {
  size?: number;
  className?: string;
};

function PulseIcon({
  size = 18,
  className,
  children,
  ...props
}: PulseIconProps & { children: ReactNode } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      className={className ? `pulse-icon ${className}` : "pulse-icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Home / Overview: a workspace mark with the Pulse heartbeat line. */
export function HomeIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M4.6 10.4 12 4.6l7.4 5.8" />
      <path d="M6.5 10V19h11V10" />
      <path d="M8.2 14.7h1.6l1.1-2.5 1.8 4.3 1.1-1.8h1.9" />
    </PulseIcon>
  );
}

/** Peers / Students: two classmates with a shared pulse. */
export function PeersIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="9" cy="8.2" r="2.4" />
      <path d="M4.6 18.2c.4-2.6 2.2-4 4.4-4s4 1.4 4.4 4" />
      <circle cx="16.2" cy="8.8" r="2" />
      <path d="M14.4 14.4c1.5.3 2.7 1.4 3.2 3.8" />
    </PulseIcon>
  );
}

/** Project: a board with a live pulse column. */
export function ProjectIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <rect x="4.2" y="5.2" width="15.6" height="13.6" rx="2.4" />
      <path d="M8 9.2v6.6" />
      <path d="M12 9.2v6.6" />
      <path d="M16 9.2v6.6" />
      <path d="M10.6 12.4h.8l.6-1.6 1 2.8.6-1.2h.8" />
    </PulseIcon>
  );
}

/** Path: a route with curriculum checkpoints. */
export function PathIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M6.2 18.4c2.4-1.2 2.2-4.2 4.6-5.4 2.2-1.1 3.4.6 5.2-.4 1.6-.9 1.8-3.2 2.4-5.2" />
      <circle cx="6.2" cy="18.4" r="1.35" />
      <circle cx="12.2" cy="12.6" r="1.35" />
      <circle cx="18.4" cy="7.4" r="1.35" />
    </PulseIcon>
  );
}

/** Notes / follow-ups: a note card with a pulse line. */
export function NotesIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M6.2 4.8h8.4L18.8 9v10.2H6.2z" />
      <path d="M14.4 4.8V9h4.4" />
      <path d="M8.4 13.2h1.5l1-2.2 1.6 3.8 1-1.6H15.6" />
    </PulseIcon>
  );
}

/** Cohort: stacked groups with a pulse on the top layer. */
export function CohortIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M5.2 15.8 12 18.6l6.8-2.8" />
      <path d="M5.2 12.2 12 15l6.8-2.8" />
      <path d="M5.2 8.6 12 11.4l6.8-2.8L12 5.8z" />
    </PulseIcon>
  );
}

/** Who needs you: a watch mark with a pulse spike. */
export function AlertIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="12" cy="12" r="7.4" />
      <path d="M7.6 12.4h1.7l1.1-2.8 1.9 4.8 1.1-2h2.9" />
    </PulseIcon>
  );
}

/** Manage: a person with an assignment plus. */
export function ManageIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="9.2" cy="8.2" r="2.5" />
      <path d="M4.6 18.4c.5-2.8 2.4-4.3 4.6-4.3 1.4 0 2.6.6 3.4 1.6" />
      <path d="M16.6 13.4v5.2" />
      <path d="M14 16h5.2" />
    </PulseIcon>
  );
}

/** Settings: three Pulse sliders instead of a generic gear. */
export function SettingsIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M5 7.2h14" />
      <path d="M5 12h14" />
      <path d="M5 16.8h14" />
      <circle cx="9.2" cy="7.2" r="1.55" />
      <circle cx="15.2" cy="12" r="1.55" />
      <circle cx="11.2" cy="16.8" r="1.55" />
    </PulseIcon>
  );
}

/** Mentors: a person with a mentor ring. */
export function MentorsIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="10" cy="8.4" r="2.5" />
      <path d="M5.2 18.4c.5-2.8 2.5-4.3 4.8-4.3 2.3 0 4.3 1.5 4.8 4.3" />
      <path d="M16.6 7.4c1.3.4 2.2 1.6 2.2 3 0 1.8-1.4 3.2-3.2 3.2" />
    </PulseIcon>
  );
}

/** Pace rules: monthly steps with a pulse marker. */
export function PaceRulesIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M5 18.4h3.2V14H5z" />
      <path d="M10.4 18.4h3.2V10.6h-3.2z" />
      <path d="M15.8 18.4H19V7.2h-3.2z" />
      <path d="M6.2 8.6h1.4l.8-1.8 1.3 3.2.8-1.4h1.5" />
    </PulseIcon>
  );
}

export function SignOutIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M10.2 5.2H6.6A1.8 1.8 0 0 0 4.8 7v10a1.8 1.8 0 0 0 1.8 1.8h3.6" />
      <path d="M10.4 12h8.2" />
      <path d="M16.2 8.8 19.4 12l-3.2 3.2" />
    </PulseIcon>
  );
}

export function SidebarCloseIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <rect x="4.4" y="5" width="15.2" height="14" rx="2.2" />
      <path d="M10 5v14" />
      <path d="M14.6 10.2 12.6 12l2 1.8" />
    </PulseIcon>
  );
}

export function SidebarOpenIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <rect x="4.4" y="5" width="15.2" height="14" rx="2.2" />
      <path d="M10 5v14" />
      <path d="M12.8 10.2 14.8 12l-2 1.8" />
    </PulseIcon>
  );
}

export function MoonIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M16.8 14.6A6.6 6.6 0 0 1 9.4 7.2 6.8 6.8 0 1 0 16.8 14.6z" />
    </PulseIcon>
  );
}

export function SunIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="12" cy="12" r="3.4" />
      <path d="M12 4.6v1.6" />
      <path d="M12 17.8v1.6" />
      <path d="M4.6 12h1.6" />
      <path d="M17.8 12h1.6" />
      <path d="M6.8 6.8l1.1 1.1" />
      <path d="M16.1 16.1l1.1 1.1" />
      <path d="M17.2 6.8l-1.1 1.1" />
      <path d="M7.9 16.1l-1.1 1.1" />
    </PulseIcon>
  );
}

export function BellIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M6.6 16.4h10.8" />
      <path d="M7.4 16.2V11a4.6 4.6 0 0 1 9.2 0v5.2" />
      <path d="M10.4 18.2a1.6 1.6 0 0 0 3.2 0" />
      <path d="M12 4.8v1.2" />
    </PulseIcon>
  );
}

export function TrendIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M4.8 16.8 9 12.4l2.6 2.2 6.8-7.2" />
      <path d="M14.6 7.4h3.8v3.8" />
    </PulseIcon>
  );
}

export function PauseIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <rect x="7" y="6.2" width="3.2" height="11.6" rx="1.1" />
      <rect x="13.8" y="6.2" width="3.2" height="11.6" rx="1.1" />
    </PulseIcon>
  );
}

export function DownloadIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M12 5.2v9.2" />
      <path d="M8.4 11.2 12 14.8l3.6-3.6" />
      <path d="M5.4 18.4h13.2" />
    </PulseIcon>
  );
}

export function SearchIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="11" cy="11" r="5.4" />
      <path d="M15.2 15.2 19 19" />
    </PulseIcon>
  );
}

export function TargetIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="12" cy="12" r="7.4" />
      <circle cx="12" cy="12" r="3.4" />
      <path d="M12 10.8v2.4" />
    </PulseIcon>
  );
}

export function UserPlusIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <circle cx="9.4" cy="8.4" r="2.5" />
      <path d="M4.8 18.4c.5-2.8 2.4-4.3 4.6-4.3 1.3 0 2.4.5 3.2 1.4" />
      <path d="M16.8 13.2v5.2" />
      <path d="M14.2 15.8h5.2" />
    </PulseIcon>
  );
}

export function ArrowRightIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M5.2 12h13.2" />
      <path d="M13.6 7.4 18.6 12l-5 4.6" />
    </PulseIcon>
  );
}

export function EyeIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M3.8 12s3.2-5.6 8.2-5.6S20.2 12 20.2 12s-3.2 5.6-8.2 5.6S3.8 12 3.8 12z" />
      <circle cx="12" cy="12" r="2.2" />
    </PulseIcon>
  );
}

export function EyeOffIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M4.2 4.4 19.8 19.6" />
      <path d="M9.2 9.4A2.2 2.2 0 0 0 12 14.2" />
      <path d="M6.4 7.6C4.8 9 3.8 12 3.8 12s3.2 5.6 8.2 5.6c1.4 0 2.7-.4 3.8-1" />
      <path d="M10.4 6.6c.5-.1 1-.2 1.6-.2 5 0 8.2 5.6 8.2 5.6a12 12 0 0 1-2.2 2.8" />
    </PulseIcon>
  );
}

export function ShieldIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M12 4.6 18.6 7v5.2c0 3.6-2.6 6.2-6.6 7.4-4-1.2-6.6-3.8-6.6-7.4V7z" />
      <path d="M9.2 12.2 11.2 14.2 15 10.2" />
    </PulseIcon>
  );
}

export function GraduationIcon({ size = 18, className }: PulseIconProps) {
  return (
    <PulseIcon size={size} className={className}>
      <path d="M3.8 10.2 12 6.4l8.2 3.8L12 14z" />
      <path d="M7.2 12v3.4c0 1.4 2.2 2.6 4.8 2.6s4.8-1.2 4.8-2.6V12" />
      <path d="M20.2 10.2v4.4" />
    </PulseIcon>
  );
}
