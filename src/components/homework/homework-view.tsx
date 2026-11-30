"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, CheckCircle2, ClipboardList, Columns3, Link2, List, ListTodo, Search, SlidersHorizontal, Timer, BookOpen } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState, NativeSelect, PageHeader, StatCard } from "@/components/ui/misc";
import { Progress, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { PRIORITIES, TASK_STATUSES, TASK_STATUS_LABELS, type TaskStatus } from "@/lib/constants";
import { cn, percent } from "@/lib/utils";
import { setTaskStatusAction } from "@/features/homework/actions";
import { saveUnitAction } from "@/features/tracking/actions";
import type { HomeworkCourse, HomeworkData, HomeworkTaskRow, HomeworkUnit } from "@/features/homework/queries";
import { TaskBoard, TaskCalendar, TaskList } from "./task-views";
import { PRIORITY_LABELS, TaskDialog } from "./task-dialog";
import { UnitDialog } from "./unit-dialog";

type SortKey = "due" | "priority" | "created";
const PRIORITY_RANK: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export function HomeworkView({ data, today, levelName }: { data: HomeworkData; today: string; levelName: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { run } = useAction();

  const [tab, setTab] = useState<"tasks" | "courses">(params.get("unit") ? "courses" : "tasks");
  const [view, setView] = useState<"list" | "board" | "calendar">("list");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [courseId, setCourseId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [sort, setSort] = useState<SortKey>("due");
  const [showFilters, setShowFilters] = useState(false); // phones: filters fold away
  const [openTask, setOpenTask] = useState<HomeworkTaskRow | null>(null);
  const [openUnitId, setOpenUnitId] = useState<string | null>(params.get("unit"));

  // Focus the unit given in ?unit= (linked from the sheet).
  useEffect(() => {
    const u = params.get("unit");
    if (u) {
      setTab("courses");
      setOpenUnitId(u);
      setTimeout(() => document.getElementById(`unit-${u}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 100);
    }
  }, [params]);

  const unitIndex = useMemo(() => {
    const m = new Map<string, { unit: HomeworkUnit; course: HomeworkCourse }>();
    for (const c of data.courses) for (const u of c.units) m.set(u.id, { unit: u, course: c });
    return m;
  }, [data.courses]);

  const unitLabel = useCallback(
    (id: string | null) => {
      if (!id) return null;
      const x = unitIndex.get(id);
      return x ? `${x.course.title} · Unit ${x.unit.number}${x.unit.title !== `Unit ${x.unit.number}` ? ` — ${x.unit.title}` : ""}` : null;
    },
    [unitIndex],
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = data.tasks.filter((t) => {
      if (term && !`${t.title} ${t.description ?? ""}`.toLowerCase().includes(term)) return false;
      if (status && t.status !== status) return false;
      if (priority && t.priority !== priority) return false;
      if (unitId && t.unitId !== unitId) return false;
      if (courseId && (!t.unitId || unitIndex.get(t.unitId)?.course.id !== courseId)) return false;
      return true;
    });
    return list.sort((a, b) => {
      if (sort === "priority") return (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
      if (sort === "created") return b.createdAt.localeCompare(a.createdAt);
      return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3);
    });
  }, [data.tasks, q, status, priority, unitId, courseId, sort, unitIndex]);

  const changeStatus = (t: HomeworkTaskRow, s: TaskStatus) =>
    void run(() => setTaskStatusAction(t.id, s), { success: false }).then((res) => {
      if (!res.ok) return;
      // Nicety: offer to complete the unit when all its tasks are done.
      if (s === "COMPLETED" && t.unitId) {
        const info = unitIndex.get(t.unitId);
        const siblings = data.tasks.filter((x) => x.unitId === t.unitId);
        const allDone = siblings.every((x) => x.id === t.id || x.status === "COMPLETED");
        if (info && allDone && info.unit.status !== "COMPLETED") {
          toast.success(`All tasks of Unit ${info.unit.number} are done`, {
            action: {
              label: "Complete unit",
              onClick: () =>
                void run(() =>
                  saveUnitAction({ unitId: info.unit.id, title: info.unit.title, description: info.unit.description, status: "COMPLETED", completedDate: today, notes: info.unit.notes }),
                ),
            },
          });
          return;
        }
      }
      toast.success(`Moved to ${TASK_STATUS_LABELS[s]}`);
    });

  const counts = {
    todo: data.tasks.filter((t) => t.status === "TODO").length,
    progress: data.tasks.filter((t) => t.status === "IN_PROGRESS").length,
    done: data.tasks.filter((t) => t.status === "COMPLETED").length,
    overdue: data.tasks.filter((t) => t.status !== "COMPLETED" && t.dueDate && t.dueDate < today).length,
  };
  const filterUnits = data.courses.find((c) => c.id === courseId)?.units ?? [];
  const openUnit = openUnitId ? unitIndex.get(openUnitId) ?? null : null;

  const closeUnit = () => {
    setOpenUnitId(null);
    if (params.get("unit")) router.replace("/homework", { scroll: false });
  };

  return (
    <div>
      <PageHeader
        title="Homework & Units"
        description={`Homework from your teacher and your units for ${levelName}.`}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="To do" value={counts.todo} icon={ListTodo} accent="sky" />
        <StatCard label="In progress" value={counts.progress} icon={Timer} accent="violet" />
        <StatCard label="Completed" value={counts.done} icon={CheckCircle2} accent="success" hint={`${percent(counts.done, data.tasks.length)}% of ${data.tasks.length} tasks`} />
        <StatCard label="Overdue" value={counts.overdue} icon={CalendarDays} accent="warning" />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="tasks">
            <ClipboardList /> Tasks
          </TabsTrigger>
          <TabsTrigger value="courses">
            <BookOpen /> Courses & Units
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tasks" className="space-y-4">
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search tasks…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search tasks" />
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-label="Filters"
                className={cn("relative flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border bg-card px-3 sm:hidden", showFilters && "bg-accent")}
              >
                <SlidersHorizontal className="size-4" />
                {[status, priority, courseId].filter(Boolean).length > 0 && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-primary" />}
              </button>
              <div className="flex h-10 shrink-0 rounded-xl border bg-card p-1">
                {(
                  [
                    ["list", List, "List"],
                    ["board", Columns3, "Board"],
                    ["calendar", CalendarDays, "Calendar"],
                  ] as const
                ).map(([v, Icon, label]) => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    className={cn("flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors", view === v ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground")}
                    aria-pressed={view === v}
                    aria-label={label}
                    title={label}
                  >
                    <Icon className="size-3.5" /> <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className={cn("grid-cols-2 gap-2 sm:grid sm:grid-cols-3 lg:grid-cols-5", showFilters ? "grid" : "hidden")}>
              <NativeSelect aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_LABELS[s]}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="">All priorities</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect
                aria-label="Filter by course"
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setUnitId("");
                }}
               
              >
                <option value="">All courses</option>
                {data.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect aria-label="Filter by unit" value={unitId} onChange={(e) => setUnitId(e.target.value)} disabled={!courseId}>
                <option value="">All units</option>
                {filterUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.number}. {u.title}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect aria-label="Sort tasks" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                <option value="due">Sort: due date</option>
                <option value="priority">Sort: priority</option>
                <option value="created">Sort: newest</option>
              </NativeSelect>
            </div>
          </div>

          {data.tasks.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No homework yet"
              description="Homework your teacher assigns to your class shows up here. Track it in list, board or calendar view."
            />
          ) : view === "calendar" ? (
            <TaskCalendar tasks={filtered} today={today} onOpen={setOpenTask} />
          ) : filtered.length === 0 ? (
            <EmptyState icon={Search} title="No tasks match your filters" />
          ) : view === "board" ? (
            <TaskBoard tasks={filtered} today={today} unitLabel={unitLabel} onOpen={setOpenTask} onStatus={changeStatus} />
          ) : (
            <TaskList tasks={filtered} today={today} unitLabel={unitLabel} onOpen={setOpenTask} onStatus={changeStatus} />
          )}
        </TabsContent>

        <TabsContent value="courses" className="space-y-4">
          {data.courses.length === 0 && <EmptyState icon={BookOpen} title="No courses yet" />}
          {data.courses.map((c) => {
            const done = c.units.filter((u) => u.status === "COMPLETED").length;
            const pct = percent(done, c.units.length);
            const courseTasks = data.tasks.filter((t) => t.unitId && unitIndex.get(t.unitId)?.course.id === c.id);
            return (
              <section key={c.id} className="rounded-xl border bg-card p-4 sm:p-5">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {c.title}
                      {c.linked && (
                        <Badge variant="violet">
                          <Link2 /> Keep-Track Sheet
                        </Badge>
                      )}
                    </h2>
                    {c.description && <p className="mt-0.5 text-xs text-muted-foreground">{c.description}</p>}
                  </div>
                </div>
                <div className="mb-3 flex items-center gap-3">
                  <Progress value={pct} className="h-1.5" />
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {done}/{c.units.length} units · {courseTasks.filter((t) => t.status === "COMPLETED").length}/{courseTasks.length} tasks
                  </span>
                </div>
                {c.units.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No units yet.</p>
                ) : (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-1.5">
                    {c.units.map((u) => {
                      const taskCount = data.tasks.filter((t) => t.unitId === u.id).length;
                      return (
                        <button
                          key={u.id}
                          id={`unit-${u.id}`}
                          onClick={() => setOpenUnitId(u.id)}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition hover:border-primary/50",
                            u.status === "COMPLETED" && "border-cell-done bg-cell-done/10",
                            u.status === "IN_PROGRESS" && "border-primary/50 bg-primary/5",
                            openUnitId === u.id && "ring-2 ring-primary",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold",
                              u.status === "COMPLETED" ? "bg-cell-done text-primary-foreground" : u.status === "IN_PROGRESS" ? "bg-primary/15 text-primary" : "bg-cell text-muted-foreground",
                            )}
                          >
                            {u.number}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{u.title}</span>
                            <span className="block text-[10px] text-muted-foreground">
                              {TASK_STATUS_LABELS[u.status as TaskStatus]}
                              {taskCount > 0 && ` · ${taskCount} task${taskCount > 1 ? "s" : ""}`}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </TabsContent>
      </Tabs>

      <TaskDialog task={openTask} onClose={() => setOpenTask(null)} courses={data.courses} materials={data.materials} />
      <UnitDialog
        unit={openUnit?.unit ?? null}
        course={openUnit?.course ?? null}
        tasks={data.tasks}
        today={today}
        onClose={closeUnit}
        onOpenTask={setOpenTask}
      />
    </div>
  );
}
