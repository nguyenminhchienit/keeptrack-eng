"use client";

import { memo, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateKey } from "@/lib/dates";
import type { CellState, SheetCell, SheetSection } from "@/features/tracking/sheet";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/menus";
import { Eraser, Eye, CheckCheck } from "lucide-react";

// Spaced-repetition rows: x1 solid ink, x2 and x3 progressively lighter.
const ROW_TONES = [
  { done: "bg-foreground text-background border-foreground", label: "bg-foreground text-background" },
  { done: "bg-foreground/60 text-background border-transparent", label: "bg-foreground/60 text-background" },
  { done: "bg-foreground/30 text-foreground border-transparent", label: "bg-foreground/[0.12] text-foreground" },
];

function stateClass(state: CellState, row: number, isGrid: boolean): string {
  switch (state) {
    case "done":
      return isGrid ? ROW_TONES[(row - 1) % 3]!.done : "bg-cell-done text-primary-foreground border-cell-done";
    case "progress":
      return "bg-foreground/[0.1] text-foreground border-foreground/40";
    case "assigned":
      return "bg-foreground/[0.05] text-foreground border-foreground/20";
    case "late":
      return "bg-warning/25 text-[oklch(0.45_0.11_70)] border-warning/60 dark:text-warning";
    case "absent":
      return "bg-destructive/12 text-destructive border-destructive/40";
    case "excused":
      return "bg-sky/15 text-sky border-sky/40";
    case "overdue":
      return "bg-destructive/10 text-destructive border-destructive ring-1 ring-destructive/40";
    case "due":
      return "bg-warning/20 text-[oklch(0.45_0.11_70)] border-warning ring-1 ring-warning/50 dark:text-warning";
    case "upcoming":
      return "bg-card text-foreground border-dashed border-foreground/50";
    default:
      return "bg-cell text-muted-foreground/80 border-transparent hover:border-foreground/40 hover:bg-card hover:text-foreground";
  }
}

const STATE_LABEL: Record<CellState, string> = {
  empty: "Not started",
  done: "Completed",
  progress: "In progress",
  assigned: "Assigned",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
  overdue: "Overdue",
  due: "Due today",
  upcoming: "Upcoming",
};

function cellTitle(section: SheetSection, c: SheetCell): string {
  const parts = [`${section.title} — ${c.label}`, STATE_LABEL[c.state]];
  if (c.title) parts.push(c.title);
  if (c.date) parts.push(`on ${formatDateKey(c.date)}`);
  if (c.dueDate && c.state !== "done") parts.push(`due ${formatDateKey(c.dueDate)}`);
  return parts.join(" · ");
}

export interface CellHandlers {
  onOpen?: (cell: SheetCell) => void;
  onQuickComplete?: (cell: SheetCell) => void;
  onClear?: (cell: SheetCell) => void;
  /** When set, cells are simple on/off highlights: a tap toggles them. Resolve to false if saving failed. */
  onToggle?: (cell: SheetCell, on: boolean) => Promise<boolean>;
  /** Display only (teachers viewing a learner's sheet). */
  readOnly?: boolean;
}

type CellProps = { section: SheetSection; cell: SheetCell; isGrid: boolean; handlers: CellHandlers };

const Cell = memo(function Cell(props: CellProps) {
  if (props.handlers.readOnly) return <StaticCell {...props} />;
  return props.handlers.onToggle ? <ToggleCell {...props} /> : <DetailCell {...props} />;
});

function StaticCell({ section, cell, isGrid }: CellProps) {
  const on = cell.state === "done" || cell.state === "late";
  const label = `${section.title} ${cell.label}: ${on ? "done" : "not yet"}${cell.date && on ? ` (${formatDateKey(cell.date)})` : ""}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-cell={`${section.key}-${cell.position}`}
      data-on={on ? "true" : "false"}
      className={cn(
        "flex aspect-square min-w-0 select-none items-center justify-center rounded-[7px] border text-[10px] font-medium tabular-nums sm:text-[11px]",
        on ? (isGrid ? ROW_TONES[(cell.row - 1) % 3]!.done : "border-cell-done bg-cell-done text-primary-foreground") : "border-transparent bg-cell text-muted-foreground/70",
      )}
    >
      {isGrid ? cell.number : cell.label}
    </span>
  );
}

/** On/off cell: highlighted when done (attendance counts "late" as attended). Updates optimistically. */
function ToggleCell({ section, cell, isGrid, handlers }: CellProps) {
  const text = isGrid ? String(cell.number) : cell.label;
  const saved = cell.state === "done" || cell.state === "late";
  const [override, setOverride] = useState<boolean | null>(null);
  const [burst, setBurst] = useState(0);
  useEffect(() => setOverride(null), [saved]);
  const on = override ?? saved;
  const toggle = async () => {
    const next = !on;
    setOverride(next);
    if (next) setBurst((b) => b + 1);
    const ok = await handlers.onToggle!(cell, next);
    if (!ok) setOverride(null);
  };
  const label = `${section.title} ${cell.label}: ${on ? "done" : "not yet"}`;
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      data-cell={`${section.key}-${cell.position}`}
      data-on={on ? "true" : "false"}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.86 }}
      transition={{ type: "spring", stiffness: 420, damping: 26, delay: Math.min(cell.position, 120) * 0.005 }}
      onClick={() => void toggle()}
      className={cn(
        "relative flex aspect-square min-w-0 cursor-pointer select-none items-center justify-center rounded-[7px] border text-[10px] font-medium tabular-nums transition-colors duration-200 sm:text-[11px]",
        on
          ? isGrid
            ? ROW_TONES[(cell.row - 1) % 3]!.done
            : "border-cell-done bg-cell-done text-primary-foreground"
          : "border-transparent bg-cell text-muted-foreground/80 hover:border-foreground/40 hover:bg-card hover:text-foreground",
      )}
    >
      <motion.span key={on ? "on" : "off"} initial={on ? { scale: 0.4, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
        {text}
      </motion.span>
      {burst > 0 && (
        <motion.span
          key={burst}
          className="pointer-events-none absolute inset-0 rounded-[7px] border-2 border-foreground"
          initial={{ scale: 1, opacity: 0.6 }}
          animate={{ scale: 2, opacity: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
        />
      )}
    </motion.button>
  );
}

/** Cell that opens a details dialog (used on the Spaced Repetition page). */
function DetailCell({ section, cell, isGrid, handlers }: CellProps) {
  const text = isGrid ? String(cell.number) : cell.label;
  const filled = cell.state !== "empty";
  // A ring bursts out of a cell the moment it becomes completed (not on first render).
  const prev = useRef(cell.state);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (prev.current !== cell.state && cell.state === "done") setBurst((b) => b + 1);
    prev.current = cell.state;
  }, [cell.state]);
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <motion.button
          type="button"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.88 }}
          transition={{ type: "spring", stiffness: 420, damping: 26, delay: Math.min(cell.position, 120) * 0.005 }}
          onClick={() => (!filled && handlers.onQuickComplete ? handlers.onQuickComplete(cell) : handlers.onOpen?.(cell))}
          title={cellTitle(section, cell)}
          aria-label={cellTitle(section, cell)}
          data-cell={`${section.key}-${cell.position}`}
          className={cn(
            "relative flex aspect-square min-w-0 cursor-pointer select-none items-center justify-center rounded-[7px] border text-[10px] font-medium tabular-nums transition-colors duration-200 sm:text-[11px]",
            stateClass(cell.state, cell.row, isGrid),
          )}
        >
          <motion.span key={cell.state} initial={filled ? { scale: 0.4, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
            {text}
          </motion.span>
          {cell.state === "done" && section.type !== "SPACED_REPETITION" && (
            <Check className="absolute right-0.5 top-0.5 hidden size-2.5 opacity-60 sm:block" strokeWidth={3} />
          )}
          {burst > 0 && (
            <motion.span
              key={burst}
              className="pointer-events-none absolute inset-0 rounded-[7px] border-2 border-foreground"
              initial={{ scale: 1, opacity: 0.6 }}
              animate={{ scale: 2, opacity: 0 }}
              transition={{ duration: 0.65, ease: "easeOut" }}
            />
          )}
        </motion.button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => handlers.onOpen?.(cell)}>
          <Eye /> Open details
        </ContextMenuItem>
        {handlers.onQuickComplete && !filled && (
          <ContextMenuItem onSelect={() => handlers.onQuickComplete!(cell)}>
            <CheckCheck /> Mark completed today
          </ContextMenuItem>
        )}
        {handlers.onClear && filled && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={() => handlers.onClear!(cell)}>
              <Eraser /> Clear cell
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** Renders every numbered cell of a section. Linear sections wrap; grid sections render labelled rows (x1, x2, x3). */
export function CellGrid({ section, handlers }: { section: SheetSection; handlers: CellHandlers }) {
  const isGrid = section.rows > 1;
  if (isGrid) {
    const rows = Array.from({ length: section.rows }, (_, i) => section.cells.filter((c) => c.row === i + 1));
    return (
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[270px] gap-1 sm:gap-1.5" style={{ gridTemplateColumns: `1.75rem repeat(${section.columns}, minmax(0, 1fr))` }}>
          <div />
          {rows[0]!.map((c) => (
            <div key={`h-${c.number}`} className="text-center text-[10px] font-medium text-muted-foreground">
              {c.number}
            </div>
          ))}
          {rows.map((cells, r) => (
            <div key={`row-${r}`} className="contents">
              <div className={cn("flex items-center justify-center rounded-[7px] text-[11px] font-semibold", ROW_TONES[r % 3]!.label)}>x{r + 1}</div>
              {cells.map((c) => (
                <Cell key={c.itemId} section={section} cell={c} isGrid handlers={handlers} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }
  const mobileCols = Math.min(section.columns, 10);
  return (
    <div
      className="grid gap-1 sm:gap-1.5 [grid-template-columns:repeat(var(--cols-m),minmax(0,1fr))] sm:[grid-template-columns:repeat(var(--cols-d),minmax(0,1fr))]"
      style={{ ["--cols-m" as string]: mobileCols, ["--cols-d" as string]: section.columns }}
    >
      {section.cells.map((c) => (
        <Cell key={c.itemId} section={section} cell={c} isGrid={false} handlers={handlers} />
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; className: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className={cn("size-2.5 rounded-[3px] border", i.className)} /> {i.label}
        </span>
      ))}
    </div>
  );
}
