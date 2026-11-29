"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, Clock, Search, TrendingUp, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState, NativeSelect, StatCard } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { formatMinutes } from "@/lib/utils";
import { MemberProgressCard, type MemberProgress } from "./member-progress";

export interface OverviewClass {
  id: string;
  name: string;
  schedule: string | null;
  levelCode: string;
  levelName: string;
  teacherName: string;
  averagePercent: number;
  members: MemberProgress[];
}

type SortKey = "progress-desc" | "progress-asc" | "active" | "name";
const WEEK = 7 * 24 * 60 * 60 * 1000;

function sortMembers(list: MemberProgress[], sort: SortKey) {
  const out = [...list];
  if (sort === "progress-desc") out.sort((a, b) => b.overallPercent - a.overallPercent || a.name.localeCompare(b.name));
  if (sort === "progress-asc") out.sort((a, b) => a.overallPercent - b.overallPercent || a.name.localeCompare(b.name));
  if (sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "active") out.sort((a, b) => (b.lastActiveAt ?? "").localeCompare(a.lastActiveAt ?? ""));
  return out;
}

export function ProgressOverview({ classes, showTeacher }: { classes: OverviewClass[]; showTeacher: boolean }) {
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [sort, setSort] = useState<SortKey>("progress-desc");
  // Rendered once on the client; stats only need day-level precision.
  const [now] = useState(() => Date.now());

  const stats = useMemo(() => {
    const unique = new Map(classes.flatMap((c) => c.members).map((m) => [m.userId, m]));
    const learners = [...unique.values()];
    return {
      learners: learners.length,
      average: learners.length ? Math.round(learners.reduce((a, m) => a + m.overallPercent, 0) / learners.length) : 0,
      activeWeek: learners.filter((m) => m.lastActiveAt && now - new Date(m.lastActiveAt).getTime() < WEEK).length,
      minutes: learners.reduce((a, m) => a + m.minutes30, 0),
    };
  }, [classes, now]);

  const term = q.trim().toLowerCase();
  const visible = classes
    .filter((c) => !classId || c.id === classId)
    .map((c) => ({
      ...c,
      members: sortMembers(
        c.members.filter((m) => !term || m.name.toLowerCase().includes(term) || m.email.toLowerCase().includes(term)),
        sort,
      ),
    }))
    .filter((c) => c.members.length > 0 || (!term && classId === c.id));

  if (classes.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No classes yet"
        description="Create a class in My Classes and add learners — their progress shows up here."
        action={
          <Link href="/classes" className="text-sm font-medium underline underline-offset-4">
            Go to My Classes
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="kt-stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Learners" value={stats.learners} hint={`in ${classes.length} class${classes.length === 1 ? "" : "es"}`} icon={Users} />
        <StatCard label="Average progress" value={stats.average} suffix="%" hint="of the 267-cell sheet" icon={TrendingUp} />
        <StatCard label="Active this week" value={stats.activeWeek} hint={`of ${stats.learners} learners`} icon={Activity} />
        <StatCard label="Study time (30d)" value={formatMinutes(stats.minutes)} hint="all learners" icon={Clock} />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_14rem_12rem]">
        <div className="relative col-span-2 sm:col-span-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search learners…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search learners" />
        </div>
        <NativeSelect aria-label="Filter by class" value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Sort learners" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="progress-desc">Most progress</option>
          <option value="progress-asc">Least progress</option>
          <option value="active">Recently active</option>
          <option value="name">Name A–Z</option>
        </NativeSelect>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={Search} title="No learners match" description="Try another name or class." />
      ) : (
        visible.map((c) => (
          <section key={c.id} className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/classes/${c.id}`} className="truncate text-lg font-semibold tracking-tight hover:underline">
                    {c.name}
                  </Link>
                  <Badge variant="ink">{c.levelCode}</Badge>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {[c.schedule, showTeacher ? `Teacher: ${c.teacherName}` : null, `${c.members.length} learner${c.members.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex w-full items-center gap-2 sm:w-56">
                <span className="shrink-0 text-xs text-muted-foreground">Class average</span>
                <Progress value={c.averagePercent} className="h-1.5" />
                <span className="w-9 shrink-0 text-right text-xs font-semibold tabular-nums">{c.averagePercent}%</span>
              </div>
            </div>
            {c.members.length === 0 ? (
              <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">No learners in this class yet.</p>
            ) : (
              <div className="grid gap-3 xl:grid-cols-2">
                {c.members.map((m) => (
                  <MemberProgressCard key={m.userId} member={m} href={`/classes/${c.id}/members/${m.userId}`} />
                ))}
              </div>
            )}
          </section>
        ))
      )}
    </div>
  );
}
