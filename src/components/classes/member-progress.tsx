import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, BookOpen, CalendarCheck, ClipboardList, Clock, Repeat, Sheet, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/misc";
import { Avatar } from "@/components/ui/primitives";
import { cn, formatMinutes } from "@/lib/utils";
import type { SectionType } from "@/lib/constants";

/** Plain data shape (mirrors MemberProgressRow) so client components can use it too. */
export interface MemberProgress {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastActiveAt: string | null;
  enrollmentStatus: string | null;
  overallPercent: number;
  completedCells: number;
  totalCells: number;
  sections: { key: string; type: SectionType; title: string; completed: number; total: number; percent: number }[];
  minutes30: number;
  attended: number;
  totalSessions: number;
  assignedTotal: number;
  assignedDone: number;
}

const SECTION_ICON: Record<SectionType, LucideIcon> = {
  HOURS: Clock,
  ATTENDANCE: CalendarCheck,
  UNITS: ClipboardList,
  BOOKS: BookOpen,
  SPACED_REPETITION: Repeat,
  CHECKLIST: Sheet,
};

export function lastActiveLabel(iso: string | null) {
  return iso ? `active ${formatDistanceToNow(new Date(iso), { addSuffix: true })}` : "never signed in";
}

/** Short section names so the per-section bars stay readable on small cards. */
const SHORT_LABEL: Partial<Record<SectionType, string>> = {
  HOURS: "Hours",
  ATTENDANCE: "Attendance",
  UNITS: "Homework",
  BOOKS: "Books",
  SPACED_REPETITION: "Spaced rep.",
};

/** Big percentage ring used on learner and class cards. */
export function PercentRing({ value, size = 56 }: { value: number; size?: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 52 52" className="size-full -rotate-90" aria-hidden>
        <circle cx="26" cy="26" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold tabular-nums">{v}%</span>
    </div>
  );
}

/** One learner's progress at a glance: overall %, every sheet section, study time, attendance. */
export function MemberProgressCard({ member: m, href, actions }: { member: MemberProgress; href: string; actions?: React.ReactNode }) {
  return (
    <article className={cn("group rounded-2xl border bg-card p-4 shadow-soft transition-[box-shadow,border-color] duration-300 hover:border-foreground/20 hover:shadow-lift sm:p-5", !m.isActive && "opacity-60")}>
      <div className="flex items-start gap-3">
        <Avatar name={m.name} src={m.avatarUrl} className="size-10" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href={href} className="truncate font-semibold hover:underline">
              {m.name}
            </Link>
            {!m.isActive && <Badge variant="destructive">deactivated</Badge>}
            {m.mustChangePassword && <Badge variant="warning">not signed in yet</Badge>}
            {m.enrollmentStatus === "COMPLETED" && <Badge variant="success">level done</Badge>}
          </div>
          <p className="truncate text-xs text-muted-foreground" suppressHydrationWarning>
            {m.email} · {lastActiveLabel(m.lastActiveAt)}
          </p>
        </div>
        <PercentRing value={m.overallPercent} />
        {actions && <div className="-mr-1.5 -mt-1">{actions}</div>}
      </div>

      {m.sections.length > 0 ? (
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {m.sections.map((s) => {
            const Icon = SECTION_ICON[s.type] ?? Sheet;
            return (
              <li key={s.key} className="min-w-0" title={`${s.title}: ${s.completed}/${s.total}`}>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1 text-muted-foreground">
                    <Icon className="size-3 shrink-0" />
                    <span className="truncate">{SHORT_LABEL[s.type] ?? s.title}</span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {s.completed}/{s.total}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${s.percent}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">No records in this level yet.</p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            <span className="font-medium text-foreground tabular-nums">{m.completedCells}</span>/{m.totalCells || 267} cells
          </span>
          <span>
            <span className="font-medium text-foreground tabular-nums">{formatMinutes(m.minutes30)}</span> study · 30d
          </span>
          {m.assignedTotal > 0 && (
            <span>
              <span className="font-medium text-foreground tabular-nums">
                {m.assignedDone}/{m.assignedTotal}
              </span>{" "}
              assignments
            </span>
          )}
          {m.totalSessions > 0 && (
            <span>
              <span className="font-medium text-foreground tabular-nums">
                {m.attended}/{m.totalSessions}
              </span>{" "}
              attended
            </span>
          )}
        </div>
        <Link
          href={href}
          className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium text-background transition-transform hover:-translate-y-px"
        >
          View progress <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}
