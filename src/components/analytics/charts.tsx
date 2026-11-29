"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis, type TooltipProps } from "recharts";
import { BarChart3, Table2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn, formatMinutes } from "@/lib/utils";
import { shiftDateKey, weekdayOfKey } from "@/lib/dates";
import { SKILL_COLORS, SKILL_LABELS, type Skill } from "@/lib/constants";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";

/**
 * Chart tokens. Single-series charts use the brand indigo (--primary); multi-series
 * charts use the validated categorical order (blue, orange, aqua, yellow, magenta…),
 * with separately stepped dark-mode values. Text always uses text tokens.
 */
export function VizStyles() {
  return (
    <style>{`
.viz-root{--series-1:#257de0;--series-2:#f47230;--series-3:#00b894;--series-4:#f2a600;--series-5:#ee7fac;--series-6:#008a17;--series-7:#6a4ce2;--series-8:#ec4647;--viz-grid:var(--border);--viz-text:var(--muted-foreground);--viz-single:var(--primary)}
.dark .viz-root{--series-1:#338ced;--series-2:#e76624;--series-3:#00a888;--series-4:#d28e05;--series-5:#e24d8b;--series-6:#0aac23;--series-7:#9887ef;--series-8:#eb6263}
`}</style>
  );
}

const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);
const axisProps = { axisLine: false, tickLine: false, tick: { fill: "var(--viz-text)", fontSize: 11 } } as const;

function TooltipBox({ title, rows }: { title: string; rows: { key: string; color: string; label: string; value: string }[] }) {
  return (
    <div className="min-w-36 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 text-muted-foreground">{title}</p>
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2">
          <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: r.color }} />
          <span className="font-semibold tabular-nums text-foreground">{r.value}</span>
          <span className="text-muted-foreground">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Card with a Chart / Table toggle so every value is reachable without hovering. */
export function ChartCard({
  title,
  description,
  table,
  children,
  actions,
  className,
}: {
  title: string;
  description?: string;
  table: { head: string[]; rows: (string | number)[][] };
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <section className={cn("viz-root rounded-xl border bg-card p-4 sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {actions}
          <div className="inline-flex rounded-md bg-muted p-0.5">
            {(["chart", "table"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                aria-pressed={view === v}
                aria-label={v === "chart" ? "Show chart" : "Show table"}
                className={cn("flex h-6 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground", view === v && "bg-card text-foreground shadow-sm")}
              >
                {v === "chart" ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
              </button>
            ))}
          </div>
        </div>
      </div>
      {view === "chart" ? (
        children
      ) : (
        <div className="max-h-72 overflow-y-auto">
          <Table>
            <THead>
              <TR>
                {table.head.map((h) => (
                  <TH key={h}>{h}</TH>
                ))}
              </TR>
            </THead>
            <TBody>
              {table.rows.length === 0 ? (
                <TR>
                  <TD colSpan={table.head.length} className="text-center text-muted-foreground">
                    No data in this range.
                  </TD>
                </TR>
              ) : (
                table.rows.map((r, i) => (
                  <TR key={i}>
                    {r.map((c, j) => (
                      <TD key={j} className={j > 0 ? "tabular-nums" : undefined}>
                        {c}
                      </TD>
                    ))}
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </div>
      )}
    </section>
  );
}

// ── Study time trend ──────────────────────────────────────
type Granularity = "day" | "week" | "month";

function bucket(daily: { date: string; minutes: number }[], g: Granularity) {
  if (g === "day") return daily.map((d) => ({ key: d.date, label: format(parseISO(d.date), "MMM d"), minutes: d.minutes }));
  const map = new Map<string, number>();
  for (const d of daily) {
    const k = g === "week" ? shiftDateKey(d.date, -((weekdayOfKey(d.date) + 6) % 7)) : `${d.date.slice(0, 7)}-01`;
    map.set(k, (map.get(k) ?? 0) + d.minutes);
  }
  return [...map.entries()].map(([k, minutes]) => ({ key: k, label: g === "week" ? `Wk of ${format(parseISO(k), "MMM d")}` : format(parseISO(k), "MMM yyyy"), minutes }));
}

export function StudyTrendChart({ daily, className }: { daily: { date: string; minutes: number }[]; className?: string }) {
  const [g, setG] = useState<Granularity>(daily.length <= 31 ? "day" : daily.length <= 120 ? "week" : "month");
  const data = useMemo(() => bucket(daily, g), [daily, g]);
  const useHours = data.some((d) => d.minutes >= 180);
  const peak = data.reduce((m, d) => (d.minutes > m.minutes ? d : m), data[0] ?? { key: "", label: "", minutes: 0 });
  return (
    <ChartCard
      className={className}
      title="Study time"
      description={peak.minutes ? `Peak: ${formatMinutes(peak.minutes)} (${peak.label})` : "No study sessions in this range yet."}
      table={{ head: [g === "day" ? "Date" : g === "week" ? "Week" : "Month", "Study time"], rows: data.filter((d) => d.minutes).map((d) => [d.label, formatMinutes(d.minutes)]) }}
      actions={
        <div className="inline-flex rounded-md bg-muted p-0.5 text-[11px]">
          {(["day", "week", "month"] as const).map((x) => (
            <button key={x} onClick={() => setG(x)} className={cn("cursor-pointer rounded px-2 py-0.5 capitalize text-muted-foreground", g === x && "bg-card text-foreground shadow-sm")}>
              {x === "day" ? "Daily" : x === "week" ? "Weekly" : "Monthly"}
            </button>
          ))}
        </div>
      }
    >
      <div className="h-64" role="img" aria-label="Column chart of study time per period">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -8 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={24} />
            <YAxis {...axisProps} width={44} allowDecimals={false} tickFormatter={(v: number) => (useHours ? `${Math.round(v / 60)}h` : `${v}m`)} />
            <RTooltip
              cursor={{ fill: "var(--accent)", opacity: 0.6 }}
              content={({ active, payload }: TooltipProps<number, string>) =>
                active && payload?.length ? (
                  <TooltipBox title={String(payload[0]!.payload.label)} rows={[{ key: "m", color: "var(--viz-single)", label: "studied", value: formatMinutes(Number(payload[0]!.value)) }]} />
                ) : null
              }
            />
            <Bar dataKey="minutes" fill="var(--viz-single)" radius={[4, 4, 0, 0]} maxBarSize={24} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ── Time by skill: meter list ─────────────────────────────
export function SkillBreakdown({ skills }: { skills: { skill: string; minutes: number; sessions: number }[] }) {
  const total = skills.reduce((a, s) => a + s.minutes, 0);
  const max = Math.max(1, ...skills.map((s) => s.minutes));
  return (
    <ChartCard
      title="Time by skill"
      description={total ? `${formatMinutes(total)} across ${skills.length} skill${skills.length === 1 ? "" : "s"}` : "Log sessions to see your skill balance."}
      table={{ head: ["Skill", "Time", "Sessions", "Share"], rows: skills.map((s) => [SKILL_LABELS[s.skill as Skill] ?? s.skill, formatMinutes(s.minutes), s.sessions, `${Math.round((s.minutes / (total || 1)) * 100)}%`]) }}
    >
      {skills.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No data in this range.</p>
      ) : (
        <ul className="space-y-2.5">
          {skills.map((s) => (
            <li key={s.skill} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-xs" title={`${SKILL_LABELS[s.skill as Skill]}: ${formatMinutes(s.minutes)} in ${s.sessions} sessions`}>
              <span className="flex items-center gap-1.5 truncate">
                <span className="size-2 shrink-0 rounded-full" style={{ background: SKILL_COLORS[s.skill as Skill] ?? "#94a3b8" }} />
                {SKILL_LABELS[s.skill as Skill] ?? s.skill}
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-primary/10">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(s.minutes / max) * 100}%` }} />
              </span>
              <span className="w-20 text-right tabular-nums">
                <span className="font-medium">{formatMinutes(s.minutes)}</span> <span className="text-muted-foreground">{Math.round((s.minutes / (total || 1)) * 100)}%</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}

// ── Vocabulary growth ─────────────────────────────────────
export function VocabGrowthChart({ data }: { data: { date: string; total: number; added: number }[] }) {
  const last = data[data.length - 1];
  const first = data[0];
  return (
    <ChartCard
      title="Vocabulary growth"
      description={last ? `${last.total} words total · +${last.total - (first ? first.total - first.added : 0)} in this range` : undefined}
      table={{ head: ["Date", "Added", "Total"], rows: data.filter((d) => d.added).map((d) => [format(parseISO(d.date), "MMM d, yyyy"), d.added, d.total]) }}
    >
      <div className="h-56" role="img" aria-label="Line chart of cumulative vocabulary">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis dataKey="date" {...axisProps} minTickGap={32} tickFormatter={(d: string) => format(parseISO(d), "MMM d")} />
            <YAxis {...axisProps} width={40} allowDecimals={false} />
            <RTooltip
              cursor={{ stroke: "var(--viz-text)", strokeWidth: 1 }}
              content={({ active, payload }: TooltipProps<number, string>) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={format(parseISO(String(payload[0]!.payload.date)), "EEE, MMM d")}
                    rows={[{ key: "t", color: "var(--viz-single)", label: `words (+${payload[0]!.payload.added})`, value: String(payload[0]!.value) }]}
                  />
                ) : null
              }
            />
            <Area type="monotone" dataKey="total" stroke="var(--viz-single)" strokeWidth={2} fill="var(--viz-single)" fillOpacity={0.1} activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ── Level comparison: grouped bars ────────────────────────
export interface LevelCompare {
  enrollmentId: string;
  name: string;
  overallPercent: number;
  totalMinutes: number;
  sections: { key: string; title: string; percent: number }[];
}

export function LevelComparisonChart({ levels }: { levels: LevelCompare[] }) {
  const shown = levels.slice(0, 8);
  const titles = [...new Set(shown.flatMap((l) => l.sections.map((s) => s.title)))];
  const data = [
    { title: "Overall", ...Object.fromEntries(shown.map((l) => [l.enrollmentId, l.overallPercent])) },
    ...titles.map((t) => ({ title: t, ...Object.fromEntries(shown.map((l) => [l.enrollmentId, l.sections.find((s) => s.title === t)?.percent ?? null])) })),
  ];
  const multi = shown.length > 1;
  return (
    <ChartCard
      title={multi ? "Progress by level" : `${shown[0]?.name ?? "Level"} progress by section`}
      description="Completion percentage of each Keep-Track Sheet section."
      table={{ head: ["Section", ...shown.map((l) => l.name)], rows: data.map((d) => [d.title, ...shown.map((l) => { const v = (d as Record<string, unknown>)[l.enrollmentId]; return v === null || v === undefined ? "—" : `${v}%`; })]) }}
    >
      {multi && (
        <div className="mb-2 flex flex-wrap gap-3" aria-label="Legend">
          {shown.map((l, i) => (
            <span key={l.enrollmentId} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-2.5 rounded-sm" style={{ background: SERIES[i] }} /> {l.name}
            </span>
          ))}
        </div>
      )}
      <div className="h-64" role="img" aria-label="Grouped bar chart of section completion by level">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 4, bottom: 0, left: -8 }} barGap={2}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis dataKey="title" {...axisProps} interval={0} tickFormatter={(t: string) => (t.length > 14 ? `${t.slice(0, 13)}…` : t)} />
            <YAxis {...axisProps} width={40} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`} />
            <RTooltip
              cursor={{ fill: "var(--accent)", opacity: 0.6 }}
              content={({ active, payload, label }: TooltipProps<number, string>) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={String(label)}
                    rows={payload.map((p) => {
                      const i = shown.findIndex((l) => l.enrollmentId === p.dataKey);
                      return { key: String(p.dataKey), color: multi ? SERIES[i]! : "var(--viz-single)", label: shown[i]?.name ?? "", value: `${p.value ?? 0}%` };
                    })}
                  />
                ) : null
              }
            />
            {shown.map((l, i) => (
              <Bar
                key={l.enrollmentId}
                dataKey={l.enrollmentId}
                name={l.name}
                fill={multi ? SERIES[i] : "var(--viz-single)"}
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                label={multi ? undefined : { position: "top", fill: "var(--foreground)", fontSize: 11, formatter: (v: number) => `${v}%` }}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ── All-time yearly totals ────────────────────────────────
export function YearlyTotals({ yearly }: { yearly: { year: string; minutes: number }[] }) {
  const max = Math.max(1, ...yearly.map((y) => y.minutes));
  return (
    <ChartCard title="Yearly totals" description="All-time study time per year." table={{ head: ["Year", "Study time"], rows: yearly.map((y) => [y.year, formatMinutes(y.minutes)]) }}>
      {yearly.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No sessions yet.</p>
      ) : (
        <ul className="space-y-2.5">
          {yearly.map((y) => (
            <li key={y.year} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 text-xs">
              <span className="font-medium">{y.year}</span>
              <span className="h-2 overflow-hidden rounded-full bg-primary/10">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(y.minutes / max) * 100}%` }} />
              </span>
              <span className="w-16 text-right font-medium tabular-nums">{formatMinutes(y.minutes)}</span>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}
