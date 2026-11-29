"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Check, CheckCircle2, GraduationCap, Lock, Sheet, Sparkles, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { completeLevelAction, selfEnrollAction, switchLevelAction } from "@/features/levels/actions";
import { cn } from "@/lib/utils";

export interface EnrolledLevel {
  enrollmentId: string;
  code: string;
  name: string;
  description: string | null;
  status: string;
  enrolledAt: string;
  completedAt: string | null;
  isCurrent: boolean;
  overallPercent: number;
  completedCells: number;
  totalCells: number;
  sections: { key: string; title: string; completed: number; total: number; percent: number }[];
  canComplete: boolean;
  requirementText: string;
}

export interface AvailableLevel {
  id: string;
  code: string;
  name: string;
  description: string | null;
  objectives: string[];
  state: "open" | "locked-prereq" | "admin" | "revoked" | "unpublished";
  prerequisite: string | null;
}

export function CurrentLevelCard({ level }: { level: EnrolledLevel }) {
  const { run } = useAction();
  const router = useRouter();
  return (
    <div className="relative overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-foreground text-xl font-bold text-background shadow-sm">{level.code}</div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Current level</p>
            <Badge variant={level.status === "COMPLETED" ? "success" : "default"}>{level.status === "COMPLETED" ? "Completed" : "In progress"}</Badge>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">{level.name}</h2>
          {level.description && <p className="text-sm text-muted-foreground">{level.description}</p>}
          <div className="flex items-center gap-3">
            <Progress value={level.overallPercent} />
            <span className="shrink-0 text-sm font-semibold tabular-nums">{level.overallPercent}%</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {level.completedCells}/{level.totalCells} tracking cells · {level.requirementText}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <Button asChild>
            <Link href="/sheet">
              <Sheet /> Open Keep-Track Sheet
            </Link>
          </Button>
          {level.status === "ACTIVE" &&
            (level.canComplete ? (
              <ConfirmDialog
                trigger={
                  <Button variant="outline">
                    <Trophy /> Complete level
                  </Button>
                }
                title={`Complete ${level.name}?`}
                description="Your level is marked as completed. All progress stays available and you can keep using this sheet."
                confirmLabel="Complete level"
                destructive={false}
                onConfirm={() => run(() => completeLevelAction(level.enrollmentId), { onSuccess: () => router.refresh() }).then(() => undefined)}
              />
            ) : (
              <Button variant="outline" disabled title={level.requirementText}>
                <Lock /> Complete level
              </Button>
            ))}
        </div>
      </div>
    </div>
  );
}

export function EnrolledLevelsGrid({ levels }: { levels: EnrolledLevel[] }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {levels.map((l, i) => (
        <motion.div
          key={l.enrollmentId}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04 }}
          className={cn("flex flex-col rounded-xl border bg-card p-4", l.isCurrent && "border-primary/50 ring-1 ring-primary/20")}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">{l.code}</span>
              <div>
                <p className="font-medium">{l.name}</p>
                <p className="text-xs text-muted-foreground">
                  Since {new Date(l.enrolledAt).toLocaleDateString()}
                  {l.completedAt ? ` · done ${new Date(l.completedAt).toLocaleDateString()}` : ""}
                </p>
              </div>
            </div>
            {l.status === "COMPLETED" ? (
              <Badge variant="success">
                <CheckCircle2 /> Completed
              </Badge>
            ) : l.isCurrent ? (
              <Badge>Current</Badge>
            ) : (
              <Badge variant="secondary">Active</Badge>
            )}
          </div>
          <div className="mt-4 space-y-2">
            {l.sections.map((s) => (
              <div key={s.key}>
                <div className="flex justify-between text-xs">
                  <span className="truncate text-muted-foreground">{s.title}</span>
                  <span className="tabular-nums">
                    {s.completed}/{s.total}
                  </span>
                </div>
                <Progress value={s.percent} className="mt-1 h-1" />
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t pt-3">
            <span className="text-sm font-semibold tabular-nums">{l.overallPercent}% overall</span>
            {l.isCurrent ? (
              <Button size="sm" variant="ghost" asChild>
                <Link href="/sheet">
                  Open sheet <ArrowRight />
                </Link>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                loading={pending}
                onClick={() => void run(() => switchLevelAction(l.enrollmentId), { success: `Switched to ${l.name}`, onSuccess: () => router.refresh() })}
              >
                Switch to {l.code}
              </Button>
            )}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

const STATE_COPY: Record<AvailableLevel["state"], string> = {
  open: "Open for enrollment",
  "locked-prereq": "Prerequisite required",
  admin: "Assigned by an administrator",
  revoked: "Access removed by an administrator",
  unpublished: "Coming soon",
};

export function AvailableLevelsGrid({ levels }: { levels: AvailableLevel[] }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {levels.map((l) => (
        <div key={l.id} className="flex flex-col rounded-xl border bg-card p-4">
          <div className="flex items-center gap-2.5">
            <span className={cn("flex size-9 items-center justify-center rounded-lg text-xs font-bold", l.state === "open" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{l.code}</span>
            <div className="min-w-0">
              <p className="font-medium">{l.name}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                {l.state !== "open" && <Lock className="size-3" />}
                {STATE_COPY[l.state]}
                {l.state === "locked-prereq" && l.prerequisite ? ` — complete ${l.prerequisite} first` : ""}
              </p>
            </div>
          </div>
          {l.description && <p className="mt-3 text-sm text-muted-foreground">{l.description}</p>}
          {l.objectives.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs">
              {l.objectives.slice(0, 4).map((o) => (
                <li key={o} className="flex items-start gap-1.5">
                  <Check className="mt-0.5 size-3 shrink-0 text-primary" /> {o}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto pt-4">
            {l.state === "open" ? (
              <Button size="sm" className="w-full" loading={pending} onClick={() => void run(() => selfEnrollAction(l.id), { onSuccess: () => router.refresh() })}>
                <Sparkles /> Enroll in {l.code}
              </Button>
            ) : (
              <Button size="sm" variant="outline" className="w-full" disabled>
                <Lock /> {l.state === "locked-prereq" ? "Locked" : "Not available"}
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function NoLevelsState() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
      <GraduationCap className="size-8 text-muted-foreground" />
      <p className="text-sm font-medium">You are not enrolled in any level yet</p>
      <p className="text-xs text-muted-foreground">Enroll in an open level below or ask your administrator for access.</p>
    </div>
  );
}
