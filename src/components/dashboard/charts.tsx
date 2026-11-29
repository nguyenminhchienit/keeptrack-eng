"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SKILL_LABELS, type Skill } from "@/lib/constants";
import { formatMinutes } from "@/lib/utils";

const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;

function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: { value: number }[]; label?: string; format: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold tabular-nums">{format(payload[0]!.value)}</p>
    </div>
  );
}

/** One series: hours per week. */
export function WeeklyHoursChart({ data }: { data: { label: string; hours: number }[] }) {
  return (
    <div className="h-48" role="img" aria-label="Study hours per week for the last 12 weeks">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }} barCategoryGap={4}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...axis} allowDecimals={false} width={44} />
          <Tooltip cursor={{ fill: "var(--accent)" }} content={<ChartTooltip format={(v) => `${v} h`} />} />
          <Bar dataKey="hours" fill="var(--primary)" radius={[6, 6, 6, 6]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** One series: cumulative Keep-Track Sheet completion. */
export function MonthlyProgressChart({ data }: { data: { label: string; percent: number; cells: number }[] }) {
  return (
    <div className="h-48" role="img" aria-label="Cumulative Keep-Track Sheet completion over the last 6 months">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="kt-progress" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.12} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" {...axis} />
          <YAxis {...axis} unit="%" width={44} domain={[0, (max: number) => Math.max(10, Math.ceil(max / 10) * 10)]} />
          <Tooltip cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: 3 }} content={<ChartTooltip format={(v) => `${v}% of sheet`} />} />
          <Area type="monotone" dataKey="percent" stroke="var(--primary)" strokeWidth={2} fill="url(#kt-progress)" dot={{ r: 4, strokeWidth: 2, fill: "var(--card)" }} activeDot={{ r: 5 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Magnitude per skill, sorted: single hue bars with direct value labels. */
export function SkillBars({ data }: { data: { skill: string; minutes: number; sessions: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.minutes));
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.skill} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-2 text-xs" title={`${SKILL_LABELS[d.skill as Skill] ?? d.skill}: ${formatMinutes(d.minutes)} in ${d.sessions} session(s)`}>
          <span className="truncate text-muted-foreground">{SKILL_LABELS[d.skill as Skill] ?? d.skill}</span>
          <span className="h-2 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${(d.minutes / max) * 100}%` }} />
          </span>
          <span className="text-right font-medium tabular-nums">{formatMinutes(d.minutes)}</span>
        </li>
      ))}
    </ul>
  );
}
