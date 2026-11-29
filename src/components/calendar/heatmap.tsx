"use client";

import { addDays, format, getDay, parseISO, startOfWeek } from "date-fns";
import { cn, formatMinutes } from "@/lib/utils";

export function heatLevel(minutes: number): number {
  if (minutes <= 0) return 0;
  if (minutes < 30) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  return 4;
}

export const HEAT_CLASSES = ["bg-heat-0", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4"];

/** GitHub-style contribution heatmap for one year. Weeks are columns, Monday-first rows. */
export function YearHeatmap({ year, minutes, today, onSelect }: { year: number; minutes: Record<string, number>; today: string; onSelect: (date: string) => void }) {
  const first = parseISO(`${year}-01-01`);
  const gridStart = startOfWeek(first, { weekStartsOn: 1 });
  const weeks: { date: string; inYear: boolean }[][] = [];
  const last = parseISO(`${year}-12-31`);
  let cursor = gridStart;
  while (cursor <= last) {
    const week: { date: string; inYear: boolean }[] = [];
    for (let i = 0; i < 7; i++) {
      week.push({ date: format(cursor, "yyyy-MM-dd"), inYear: cursor.getFullYear() === year });
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  }
  const total = Object.entries(minutes).reduce((a, [k, v]) => (k.startsWith(String(year)) ? a + v : a), 0);
  const activeDays = Object.entries(minutes).filter(([k, v]) => k.startsWith(String(year)) && v > 0).length;

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1">
          <div className="ml-7 flex gap-[3px] text-[10px] text-muted-foreground">
            {weeks.map((w, i) => {
              const firstOfMonth = w.find((d) => d.inYear && d.date.endsWith("-01"));
              return (
                <span key={i} className="w-[11px] shrink-0 overflow-visible whitespace-nowrap">
                  {firstOfMonth ? format(parseISO(firstOfMonth.date), "MMM") : ""}
                </span>
              );
            })}
          </div>
          <div className="flex gap-[3px]">
            <div className="flex w-6 shrink-0 flex-col gap-[3px] text-[9px] text-muted-foreground">
              {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => (
                <span key={i} className="h-[11px] leading-[11px]">
                  {d}
                </span>
              ))}
            </div>
            {weeks.map((w, i) => (
              <div key={i} className="flex flex-col gap-[3px]">
                {w.map((d) => {
                  const m = minutes[d.date] ?? 0;
                  if (!d.inYear) return <span key={d.date} className="size-[11px]" />;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => onSelect(d.date)}
                      title={`${format(parseISO(d.date), "EEE, MMM d, yyyy")}: ${m ? formatMinutes(m) : "no study"}`}
                      aria-label={`${d.date}: ${m} minutes`}
                      className={cn(
                        "size-[11px] cursor-pointer rounded-[2px] transition hover:ring-1 hover:ring-primary",
                        HEAT_CLASSES[heatLevel(m)],
                        d.date === today && "ring-1 ring-foreground/60",
                      )}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>
          {formatMinutes(total)} studied on {activeDays} day{activeDays === 1 ? "" : "s"} in {year}
        </span>
        <span className="flex items-center gap-1">
          Less
          {HEAT_CLASSES.map((c) => (
            <span key={c} className={cn("size-[11px] rounded-[2px]", c)} />
          ))}
          More
        </span>
      </div>
    </div>
  );
}

export function weekdayMondayIndex(key: string) {
  return (getDay(parseISO(key)) + 6) % 7;
}
