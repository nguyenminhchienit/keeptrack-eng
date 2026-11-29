"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ORIGINAL_RULES } from "@/lib/constants";
import { cn } from "@/lib/utils";

// The five blocks of the original paper sheet: 100 + 36 + 80 + 18 + 33 = 267 cells.
const BLOCKS = [
  { label: "Hours", count: 100 },
  { label: "Attendance", count: 36 },
  { label: "Units", count: 80 },
  { label: "Books", count: 18 },
  { label: "Reviews", count: 33 },
] as const;
const TOTAL = BLOCKS.reduce((a, b) => a + b.count, 0);

// Timeline (ms): fill every cell, hold, clear, pause — then loop.
const FILL = 6200;
const HOLD = 2600;
const CLEAR = 700;
const PAUSE = 600;
const CYCLE = FILL + HOLD + CLEAR + PAUSE;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function useSheetFill() {
  const [state, setState] = useState({ filled: 0, clearing: false });
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setState({ filled: Math.round(TOTAL * 0.62), clearing: false });
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) % CYCLE;
      let filled = TOTAL;
      let clearing = false;
      if (t < FILL) filled = Math.floor(easeInOut(t / FILL) * TOTAL);
      else if (t < FILL + HOLD) filled = TOTAL;
      else if (t < FILL + HOLD + CLEAR) clearing = true;
      else filled = 0;
      setState((s) => (s.filled === filled && s.clearing === clearing ? s : { filled, clearing }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return state;
}

/** A miniature Keep-Track Sheet (all 267 cells) that fills itself in, on a loop. */
export function SheetWave({ className, columns = 30, showLegend = true }: { className?: string; columns?: number; showLegend?: boolean }) {
  const { filled, clearing } = useSheetFill();
  const shown = clearing ? 0 : filled;
  let offset = 0;
  return (
    <div className={className}>
      {showLegend && (
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-white/45">Cells completed</p>
            <p className="mt-1 font-display text-4xl leading-none tabular-nums">
              {shown}
              <span className="text-white/35"> / {TOTAL}</span>
            </p>
          </div>
          <p className="pb-1 text-sm tabular-nums text-white/55">{Math.round((shown / TOTAL) * 100)}%</p>
        </div>
      )}
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} aria-hidden>
        {Array.from({ length: TOTAL }, (_, i) => {
          const on = i < filled && !clearing;
          const fresh = on && i >= filled - 4;
          return (
            <span
              key={i}
              className={cn(
                "aspect-square rounded-[3px] transition-[background-color,transform,opacity] ease-out",
                clearing ? "duration-700" : "duration-300",
                on ? "bg-[var(--auth-ink)]" : "bg-[var(--auth-cell)]",
                fresh && "scale-125",
              )}
            />
          );
        })}
      </div>
      {showLegend && (
        <div className="mt-5 grid grid-cols-5 gap-3">
          {BLOCKS.map((b) => {
            const start = offset;
            offset += b.count;
            const done = Math.max(0, Math.min(b.count, shown - start));
            return (
              <div key={b.label} className="min-w-0">
                <div className="h-[3px] overflow-hidden rounded-full bg-white/10">
                  <div className={cn("h-full rounded-full bg-white/80 transition-[width] ease-out", clearing ? "duration-700" : "duration-200")} style={{ width: `${(done / b.count) * 100}%` }} />
                </div>
                <p className="mt-2 truncate text-[11px] text-white/55">{b.label}</p>
                <p className="text-xs tabular-nums text-white/85">
                  {done}
                  <span className="text-white/35">/{b.count}</span>
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Cycles through the five original rules. */
export function RuleCarousel() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % ORIGINAL_RULES.length), 4200);
    return () => clearInterval(t);
  }, [i]);
  return (
    <div className="flex items-end gap-5">
      <span className="relative h-14 w-9 overflow-hidden font-display text-6xl leading-none text-white/90">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={i}
            className="absolute inset-x-0 bottom-0"
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "-100%", opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            {i + 1}
          </motion.span>
        </AnimatePresence>
      </span>
      <div className="min-w-0 flex-1 pb-1">
        <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-white/45">Rule {i + 1} of 5</p>
        <div className="relative h-6 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={i}
              className="absolute inset-0 truncate text-[15px] text-white/85"
              initial={{ y: 14, opacity: 0, filter: "blur(4px)" }}
              animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
              exit={{ y: -14, opacity: 0, filter: "blur(4px)" }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              {ORIGINAL_RULES[i]}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="mt-3 flex gap-1.5">
          {ORIGINAL_RULES.map((r, k) => (
            <button
              key={r}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Show rule ${k + 1}`}
              className={cn("h-1 cursor-pointer rounded-full transition-all duration-500", k === i ? "w-8 bg-white" : "w-3 bg-white/25 hover:bg-white/50")}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
