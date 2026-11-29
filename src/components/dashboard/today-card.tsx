"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { CheckCircle2, Circle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { checkInAction } from "@/features/study/actions";
import { cn, formatMinutes } from "@/lib/utils";
import { MOODS } from "@/lib/constants";

const MOOD_EMOJI: Record<string, string> = { GREAT: "🤩", GOOD: "🙂", OKAY: "😐", TIRED: "😴" };

function Ring({ value }: { value: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, value);
  return (
    <svg viewBox="0 0 80 80" className="size-24 -rotate-90" aria-hidden>
      <circle cx="40" cy="40" r={r} fill="none" stroke="var(--muted)" strokeWidth="8" />
      <motion.circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke="var(--primary)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - v) }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

export function TodayCard({
  target,
  minutes,
  completed,
  pending,
  checkin,
}: {
  target: number;
  minutes: number;
  completed: { label: string; detail: string }[];
  pending: { label: string; href: string }[];
  checkin: { mood: string | null; note: string | null } | null;
}) {
  const { pending: busy, run } = useAction();
  const remaining = Math.max(0, target - minutes);
  return (
    <div className="grid gap-5 md:grid-cols-[auto_1fr_1fr]">
      <div className="flex flex-col items-start gap-4 min-[360px]:flex-row min-[360px]:items-center md:flex-col md:items-start">
        <div className="relative">
          <Ring value={target ? minutes / target : 0} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-semibold tabular-nums">{formatMinutes(minutes)}</span>
            <span className="text-[10px] text-muted-foreground">of {formatMinutes(target)}</span>
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{remaining ? `${formatMinutes(remaining)} remaining today` : "Daily target reached 🎉"}</p>
          <Button asChild size="sm">
            <Link href="/sheet#hours">
              <Play /> Log a self-study hour
            </Link>
          </Button>
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Completed today</p>
        {completed.length ? (
          <ul className="space-y-1.5">
            {completed.slice(0, 5).map((c, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                <span className="min-w-0">
                  <span className="block truncate">{c.label}</span>
                  <span className="text-xs text-muted-foreground">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing yet — tick one hour on your sheet to start.</p>
        )}
      </div>
      <div className="space-y-4">
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Pending</p>
          {pending.length ? (
            <ul className="space-y-1.5">
              {pending.slice(0, 5).map((p, i) => (
                <li key={i}>
                  <Link href={p.href} className="flex items-start gap-2 text-sm hover:text-primary">
                    <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{p.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">All caught up.</p>
          )}
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">{checkin ? "Today's check-in" : "Quick check-in — how was English today?"}</p>
          <div className="flex gap-1.5">
            {MOODS.map((m) => (
              <button
                key={m}
                type="button"
                disabled={busy}
                onClick={() => void run(() => checkInAction({ mood: m }), { success: "Checked in for today" })}
                className={cn(
                  "flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg border text-lg transition hover:bg-accent disabled:opacity-50",
                  checkin?.mood === m && "border-primary bg-primary/10",
                )}
                aria-label={`Check in: ${m.toLowerCase()}`}
                title={m.charAt(0) + m.slice(1).toLowerCase()}
              >
                {MOOD_EMOJI[m]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
