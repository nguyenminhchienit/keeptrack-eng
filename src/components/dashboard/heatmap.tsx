"use client";

import { useEffect, useMemo, useRef } from "react";
import { format, parseISO } from "date-fns";
import { cn, formatMinutes } from "@/lib/utils";

/** Sequential single-hue scale (indigo) keyed to minutes studied. */
export function heatLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0;
  if (minutes < 20) return 1;
  if (minutes < 45) return 2;
  if (minutes < 90) return 3;
  return 4;
}
const HEAT = ["bg-heat-0", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4"];

/** GitHub-style contribution heatmap. `days` must start on a Monday and be contiguous. */
export function YearHeatmap({ days, onSelect }: { days: { date: string; minutes: number }[]; onSelect?: (date: string) => void }) {
  const weeks = useMemo(() => {
    const out: { date: string; minutes: number }[][] = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  }, [days]);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [days]);
  const total = days.reduce((a, d) => a + d.minutes, 0);
  const active = days.filter((d) => d.minutes > 0).length;
  return (
    <div>
      <div ref={scroller} className="overflow-x-auto pb-1">
        <div className="inline-flex min-w-full flex-col gap-1">
          <div className="flex gap-[3px] pl-7 text-[10px] text-muted-foreground">
            {weeks.map((w) => {
              const first = w[0]!;
              // Label the week that contains the 1st of each month, so labels never collide.
              const showMonth = parseISO(first.date).getDate() <= 7;
              return (
                <span key={first.date} className="w-[11px] shrink-0 overflow-visible whitespace-nowrap">
                  {showMonth ? format(parseISO(first.date), "MMM") : ""}
                </span>
              );
            })}
          </div>
          <div className="flex gap-[3px]">
            <div className="flex w-6 shrink-0 flex-col gap-[3px] text-[9px] text-muted-foreground">
              {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
                <span key={i} className="h-[11px] leading-[11px]">
                  {d}
                </span>
              ))}
            </div>
            {weeks.map((w) => (
              <div key={w[0]!.date} className="flex flex-col gap-[3px]">
                {w.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => onSelect?.(d.date)}
                    title={`${format(parseISO(d.date), "EEE, MMM d, yyyy")}: ${d.minutes ? formatMinutes(d.minutes) : "no study"}`}
                    aria-label={`${d.date}: ${d.minutes} minutes`}
                    className={cn("size-[11px] shrink-0 rounded-[3px] outline-offset-1 transition duration-200 hover:scale-125 hover:outline hover:outline-1 hover:outline-foreground/40", HEAT[heatLevel(d.minutes)], onSelect ? "cursor-pointer" : "cursor-default")}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>
          {active} active day{active === 1 ? "" : "s"} · {formatMinutes(total)} in the last year
        </span>
        <span className="flex items-center gap-1">
          Less {HEAT.map((c) => <span key={c} className={cn("size-[10px] rounded-[2px]", c)} />)} More
        </span>
      </div>
    </div>
  );
}
