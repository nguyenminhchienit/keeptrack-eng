"use client";

import Link from "next/link";
import { BookMarked, CalendarCheck, ClipboardList, Clock, Repeat, Sheet } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/misc";
import { ATTENDANCE_LABELS, TASK_STATUS_LABELS, type AttendanceStatus, type TaskStatus } from "@/lib/constants";
import type { DayActivity } from "@/features/study/calendar-data";

const ATT_VARIANT: Record<string, BadgeVariant> = { PRESENT: "success", LATE: "warning", ABSENT: "destructive", EXCUSED: "sky" };

function Group({ icon: Icon, title, count, children, href }: { icon: typeof Clock; title: string; count?: number; children: React.ReactNode; href?: string }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <Icon className="size-3.5 text-primary" />
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
        {count !== undefined && count > 0 && <Badge variant="secondary">{count}</Badge>}
        {href && (
          <Link href={href} className="ml-auto text-[11px] text-primary hover:underline">
            Open
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ text }: { text: string }) => <p className="text-xs text-muted-foreground">{text}</p>;

export function DayActivityView({ activity }: { activity: DayActivity }) {
  return (
    <div className="space-y-5">
      <Group icon={Sheet} title={`Self-study hours · ${activity.hours.length}h`} count={activity.hours.length} href="/sheet#hours">
        {activity.hours.length ? (
          <div className="flex flex-wrap gap-1">
            {activity.hours.map((h) => (
              <span key={h} className="flex size-7 items-center justify-center rounded-md bg-cell-done text-[11px] font-semibold text-primary-foreground">
                {h}
              </span>
            ))}
          </div>
        ) : (
          <Empty text="No hour cells completed." />
        )}
      </Group>

      <Group icon={CalendarCheck} title="Attendance" count={activity.attendance.length} href="/attendance">
        {activity.attendance.length ? (
          <ul className="space-y-1">
            {activity.attendance.map((a) => (
              <li key={a.id} className="flex items-center gap-2 text-sm">
                <Badge variant={ATT_VARIANT[a.status] ?? "outline"}>{ATTENDANCE_LABELS[a.status as AttendanceStatus] ?? a.status}</Badge>
                <span>
                  {a.className} · session {a.sessionNumber}
                </span>
                {a.notes && <span className="truncate text-xs text-muted-foreground">— {a.notes}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty text="No class attendance recorded." />
        )}
      </Group>

      <Group icon={ClipboardList} title="Homework due" count={activity.tasks.length} href="/homework">
        {activity.tasks.length ? (
          <ul className="space-y-1">
            {activity.tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-sm">
                <Badge variant={t.status === "COMPLETED" ? "success" : t.status === "IN_PROGRESS" ? "default" : "outline"}>{TASK_STATUS_LABELS[t.status as TaskStatus] ?? t.status}</Badge>
                <span className={t.status === "COMPLETED" ? "text-muted-foreground line-through" : ""}>{t.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty text="No homework deadlines." />
        )}
      </Group>

      <Group icon={BookMarked} title="Vocabulary reviews" count={activity.reviews.length} href="/spaced-repetition">
        {activity.reviews.length ? (
          <div className="flex flex-wrap gap-1">
            {activity.reviews.slice(0, 40).map((r) => (
              <Badge key={r.id} variant={r.rating === "AGAIN" ? "destructive" : r.rating === "HARD" ? "warning" : r.rating === "EASY" ? "sky" : "success"}>
                {r.word}
              </Badge>
            ))}
            {activity.reviews.length > 40 && <span className="text-xs text-muted-foreground">+{activity.reviews.length - 40} more</span>}
          </div>
        ) : (
          <Empty text="No vocabulary reviewed." />
        )}
      </Group>

      <Group icon={Repeat} title="Spaced repetition (sheet)" count={activity.srDone.length + activity.srDue.length} href="/sheet#spaced-repetition">
        {activity.srDone.length || activity.srDue.length ? (
          <ul className="space-y-1 text-sm">
            {activity.srDone.map((c) => (
              <li key={`d-${c.label}`} className="flex items-center gap-2">
                <Badge variant="success">Done</Badge> {c.label}
                {c.title && <span className="text-xs text-muted-foreground">— {c.title}</span>}
              </li>
            ))}
            {activity.srDue.map((c) => (
              <li key={`u-${c.label}`} className="flex items-center gap-2">
                <Badge variant="warning">Due</Badge> {c.label}
                {c.title && <span className="text-xs text-muted-foreground">— {c.title}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty text="No spaced repetition reviews." />
        )}
      </Group>
    </div>
  );
}
