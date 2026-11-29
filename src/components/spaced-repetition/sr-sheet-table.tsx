"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { CellGrid, Legend, type CellHandlers } from "@/components/keep-track/cell-grid";
import { CellDialog } from "@/components/keep-track/cell-dialogs";
import { Badge } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { percent } from "@/lib/utils";
import { clearTrackingCellAction } from "@/features/tracking/actions";
import type { SheetSection } from "@/features/tracking/sheet";

const LEGEND = [
  { label: "x1 done", className: "bg-primary border-primary" },
  { label: "x2 done", className: "bg-violet border-violet" },
  { label: "x3 done", className: "bg-sky border-sky" },
  { label: "Due today", className: "bg-warning/30 border-warning" },
  { label: "Overdue", className: "bg-destructive/15 border-destructive" },
  { label: "Upcoming", className: "bg-card border-dashed border-primary/60" },
];

/** The original 11 × 3 spaced-repetition table from the Keep-Track Sheet, fully interactive. */
export function SpacedRepetitionSheetTable({ section, today, collections }: { section: SheetSection; today: string; collections: { id: string; name: string }[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const { run } = useAction();
  const handlers: CellHandlers = useMemo(
    () => ({
      onOpen: (cell) => setActiveId(cell.itemId),
      onClear: (cell) => void run(() => clearTrackingCellAction(cell.itemId)),
    }),
    [run],
  );
  const activeCell = activeId ? section.cells.find((c) => c.itemId === activeId) ?? null : null;
  const counts = {
    completed: section.cells.filter((c) => c.state === "done").length,
    due: section.cells.filter((c) => c.state === "due").length,
    overdue: section.cells.filter((c) => c.state === "overdue").length,
    upcoming: section.cells.filter((c) => c.state === "upcoming").length,
  };
  const nextUp = section.cells
    .filter((c) => c.state === "overdue" || c.state === "due" || c.state === "upcoming")
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
    .slice(0, 6);

  return (
    <section id="sheet-table" className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide">{section.title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            From your Keep-Track Sheet · {section.columns} columns × {section.rows} reviews · intervals {section.intervals.map((d) => `${d}d`).join(" → ")}
          </p>
        </div>
        <Link href="/sheet#spaced-repetition" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          Open full sheet <ExternalLink className="size-3" />
        </Link>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Summary label="Completed" value={`${counts.completed}/${section.cellCount}`} />
        <Summary label="Due today" value={counts.due} tone={counts.due ? "warning" : undefined} />
        <Summary label="Overdue" value={counts.overdue} tone={counts.overdue ? "destructive" : undefined} />
        <Summary label="Upcoming" value={counts.upcoming} />
      </div>
      <Progress value={percent(counts.completed, section.cellCount)} className="mb-3 h-1.5" />
      <CellGrid section={section} handlers={handlers} />
      <div className="mt-3">
        <Legend items={LEGEND} />
      </div>
      {nextUp.length > 0 && (
        <div className="mt-4 space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Next reviews</p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {nextUp.map((c) => (
              <li key={c.itemId}>
                <button onClick={() => setActiveId(c.itemId)} className="flex w-full cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm hover:bg-accent">
                  <Badge variant={c.row === 1 ? "default" : c.row === 2 ? "violet" : "sky"}>{c.label}</Badge>
                  <span className="min-w-0 flex-1 truncate">{c.title ?? "Untitled content"}</span>
                  <Badge variant={c.state === "overdue" ? "destructive" : c.state === "due" ? "warning" : "outline"}>
                    {c.state === "overdue" ? "Overdue" : c.state === "due" ? "Today" : c.dueDate}
                  </Badge>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <CellDialog
        section={activeCell ? section : null}
        cell={activeCell}
        today={today}
        options={{ collections, libraryBooks: [] }}
        onClose={() => setActiveId(null)}
      />
    </section>
  );
}

function Summary({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "warning" | "destructive" }) {
  return (
    <div className="rounded-lg border px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold tabular-nums ${tone === "destructive" ? "text-destructive" : tone === "warning" ? "text-[oklch(0.55_0.13_70)] dark:text-warning" : ""}`}>{value}</p>
    </div>
  );
}
