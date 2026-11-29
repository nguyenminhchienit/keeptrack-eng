"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Pencil, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { percent } from "@/lib/utils";
import type { SheetSection } from "@/features/tracking/sheet";
import { toggleSheetCellAction, updateSheetProfileAction } from "@/features/tracking/actions";
import { CellGrid, Legend, type CellHandlers } from "./cell-grid";
import { MotivationsEditor, type Motivation } from "./motivations";

const DONE_LEGEND = [
  { label: "Done", className: "bg-cell-done border-cell-done" },
  { label: "Not yet", className: "bg-cell" },
];
const SIMPLE_LEGENDS: Record<string, { label: string; className: string }[]> = {
  SPACED_REPETITION: [
    { label: "x1 done", className: "bg-foreground border-foreground" },
    { label: "x2 done", className: "bg-foreground/60 border-transparent" },
    { label: "x3 done", className: "bg-foreground/30 border-transparent" },
    { label: "Not yet", className: "bg-cell" },
  ],
};


function SectionCard({ section, index, handlers }: { section: SheetSection; index: number; handlers: CellHandlers }) {
  const pct = percent(section.completed, section.cellCount);
  return (
    <section id={section.key} className="scroll-mt-24 rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Part {index}</p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">{section.title}</h2>
          {section.description && <p className="mt-1 text-[13px] text-muted-foreground">{section.description}</p>}
        </div>
        <div className="sm:text-right">
          <p className="text-3xl font-semibold leading-none tracking-[-0.04em] tabular-nums">
            {section.completed}
            <span className="text-base font-normal tracking-normal text-muted-foreground"> / {section.cellCount}</span>
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {pct}% · {section.cellCount - section.completed} remaining
          </p>
        </div>
      </div>
      <Progress value={pct} className="mb-5 h-1" />
      <CellGrid section={section} handlers={handlers} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <Legend items={SIMPLE_LEGENDS[section.type] ?? DONE_LEGEND} />
      </div>
    </section>
  );
}

function ProfileDialog({ open, onOpenChange, fullName, className }: { open: boolean; onOpenChange: (o: boolean) => void; fullName: string; className: string }) {
  const [name, setName] = useState(fullName);
  const [cls, setCls] = useState(className);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit sheet details</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => updateSheetProfileAction({ fullName: name, className: cls }), { onSuccess: () => onOpenChange(false) });
          }}
        >
          <Field label="Name" htmlFor="p-name">
            <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Class / Course" htmlFor="p-class">
            <Input id="p-class" value={cls} onChange={(e) => setCls(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="submit" loading={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function KeepTrackSheetView({
  sections,
  rules,
  motivations,
  profile,
  levelName,
}: {
  sections: SheetSection[];
  today: string;
  rules: string[];
  motivations: Motivation[];
  profile: { fullName: string; className: string };
  levelName: string;
}) {
  const [editProfile, setEditProfile] = useState(false);

  // Every cell is a simple highlight: tap to mark it done, tap again to clear it.
  const handlers = useMemo<CellHandlers>(
    () => ({
      onToggle: async (cell, on) => {
        const res = await toggleSheetCellAction({ itemId: cell.itemId, on });
        if (!res.ok) toast.error(res.error);
        return res.ok;
      },
    }),
    [],
  );

  const total = sections.reduce((a, s) => a + s.cellCount, 0);
  const done = sections.reduce((a, s) => a + s.completed, 0);

  return (
    <div className="space-y-6">
      {/* Sheet header, modelled after the paper sheet */}
      <div className="relative animate-rise overflow-hidden rounded-3xl border bg-card shadow-soft">
        <div className="kt-dots flex flex-col gap-6 p-5 sm:p-9 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">KeepTrack English</p>
            <h1 className="mt-3 font-display text-[40px] leading-[0.95] sm:text-6xl">
              My Keep-Track <em className="text-muted-foreground">Sheet</em>
            </h1>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:min-w-[440px]">
            <div className="col-span-2 rounded-2xl border bg-background/80 px-4 py-3 backdrop-blur sm:col-span-1">
              <p className="text-[11px] text-muted-foreground">Name</p>
              <p className="mt-0.5 truncate font-medium">{profile.fullName}</p>
            </div>
            <div className="rounded-2xl border bg-background/80 px-4 py-3 backdrop-blur">
              <p className="text-[11px] text-muted-foreground">Class</p>
              <p className="mt-0.5 truncate font-medium">{profile.className || "—"}</p>
            </div>
            <div className="rounded-2xl bg-foreground px-4 py-3 text-background">
              <p className="text-[11px] opacity-60">Level</p>
              <p className="mt-0.5 truncate font-semibold">{levelName}</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-5 py-3.5 sm:px-9">
          <div className="flex min-w-48 flex-1 items-center gap-4">
            <Progress value={percent(done, total)} className="h-1" />
            <span className="shrink-0 text-[13px] tabular-nums">
              <span className="font-semibold">{done}</span>
              <span className="text-muted-foreground">
                /{total} cells · {percent(done, total)}%
              </span>
            </span>
          </div>
          <div className="no-print flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setEditProfile(true)}>
              <Pencil /> Edit details
            </Button>
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
          </div>
        </div>
      </div>

      <div className="kt-stagger grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border bg-card p-6 shadow-soft sm:p-7">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">The rules</p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">{rules.length} rules to learn English</h2>
          <ol className="mt-5 space-y-1">
            {rules.map((r, i) => (
              <li key={i} className="group -mx-2 flex items-baseline gap-4 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/[0.03]">
                <span className="w-6 shrink-0 font-display text-2xl leading-none text-muted-foreground transition-colors group-hover:text-foreground">{i + 1}</span>
                <span className="text-[15px]">{r}</span>
              </li>
            ))}
          </ol>
        </section>
        <section id="motivations" className="scroll-mt-24 rounded-3xl border bg-card p-6 shadow-soft sm:p-7">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">My reasons</p>
          <h2 className="mb-5 mt-1 text-xl font-semibold tracking-[-0.025em]">Why I want to master English</h2>
          <MotivationsEditor items={motivations} />
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {sections.map((s, i) => (
          <div key={s.id} className={s.type === "HOURS" || s.type === "UNITS" || s.cellCount > 60 ? "xl:col-span-2" : undefined}>
            <SectionCard section={s} index={i + 1} handlers={handlers} />
          </div>
        ))}
      </div>

      <p className="no-print flex items-center gap-1.5 text-xs text-muted-foreground">
        <Check className="size-3.5" /> Tap a cell to highlight it. Tap it again to clear it.
      </p>

      <ProfileDialog open={editProfile} onOpenChange={setEditProfile} fullName={profile.fullName} className={profile.className} />
    </div>
  );
}
