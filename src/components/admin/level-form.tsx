"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { Switch } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { LEVEL_STATUSES, type LevelStatus } from "@/lib/constants";
import { createLevelAction, updateLevelAction, type LevelInput } from "@/features/admin/levels-actions";

export interface TemplateOption {
  id: string;
  name: string;
  status: string;
  versions: { id: string; version: number; status: string; sections: { key: string; title: string }[] }[];
}

export interface LevelFormValues {
  id?: string;
  code: string;
  name: string;
  description: string;
  status: LevelStatus;
  displayOrder: number;
  isDefault: boolean;
  openEnrollment: boolean;
  prerequisiteLevelId: string;
  objectives: string[];
  minOverallPercent: number;
  sectionRequirements: Record<string, number>;
  templateId: string;
  publishedVersionId: string;
}

export const EMPTY_LEVEL: LevelFormValues = {
  code: "",
  name: "",
  description: "",
  status: "INACTIVE",
  displayOrder: 10,
  isDefault: false,
  openEnrollment: false,
  prerequisiteLevelId: "",
  objectives: [],
  minOverallPercent: 100,
  sectionRequirements: {},
  templateId: "",
  publishedVersionId: "",
};

export function LevelFormDialog({
  open,
  onOpenChange,
  initial,
  levels,
  templates,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: LevelFormValues;
  levels: { id: string; code: string; name: string }[];
  templates: TemplateOption[];
}) {
  const router = useRouter();
  const editing = !!initial.id;
  const [v, setV] = useState<LevelFormValues>(initial);
  const [mode, setMode] = useState<"none" | "existing" | "duplicate">(initial.templateId ? "existing" : editing ? "none" : "duplicate");
  const [newObjective, setNewObjective] = useState("");
  const { pending, run } = useAction();
  const set = <K extends keyof LevelFormValues>(k: K, val: LevelFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  const template = templates.find((t) => t.id === v.templateId);
  const releasable = useMemo(() => template?.versions.filter((x) => x.status !== "DRAFT") ?? [], [template]);
  const sectionSource = useMemo(() => {
    if (!template) return [];
    const ver = template.versions.find((x) => x.id === v.publishedVersionId) ?? releasable[0] ?? template.versions[0];
    return ver?.sections ?? [];
  }, [template, v.publishedVersionId, releasable]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: LevelInput = {
      ...v,
      templateMode: mode,
      templateId: mode === "none" ? null : v.templateId || null,
      publishedVersionId: mode === "existing" ? v.publishedVersionId || null : null,
      prerequisiteLevelId: v.prerequisiteLevelId || null,
    };
    if (editing) {
      void run(() => updateLevelAction(initial.id!, payload), { onSuccess: () => onOpenChange(false) });
    } else {
      void run(() => createLevelAction(payload), {
        onSuccess: (id) => {
          onOpenChange(false);
          if (id) router.push(`/admin/levels/${id}`);
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>{editing ? `Edit level ${initial.code}` : "Create English level"}</DialogTitle>
          <DialogDescription>Levels are fully database-driven. Each level has its own tracking sheet and independent progress.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Code" htmlFor="lv-code" hint="e.g. B1">
              <Input id="lv-code" value={v.code} onChange={(e) => set("code", e.target.value.toUpperCase())} required maxLength={12} />
            </Field>
            <Field label="Name" htmlFor="lv-name" className="sm:col-span-2">
              <Input id="lv-name" value={v.name} onChange={(e) => set("name", e.target.value)} required placeholder="B1 Intermediate" />
            </Field>
          </div>
          <Field label="Description" htmlFor="lv-desc">
            <Textarea id="lv-desc" value={v.description} onChange={(e) => set("description", e.target.value)} className="min-h-16" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Status" htmlFor="lv-status">
              <NativeSelect id="lv-status" value={v.status} onChange={(e) => set("status", e.target.value as LevelStatus)}>
                {LEVEL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0) + s.slice(1).toLowerCase()}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Display order" htmlFor="lv-order">
              <Input id="lv-order" type="number" min={0} value={v.displayOrder} onChange={(e) => set("displayOrder", Number(e.target.value))} />
            </Field>
            <Field label="Prerequisite level" htmlFor="lv-prereq">
              <NativeSelect id="lv-prereq" value={v.prerequisiteLevelId} onChange={(e) => set("prerequisiteLevelId", e.target.value)}>
                <option value="">None</option>
                {levels
                  .filter((l) => l.id !== initial.id)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span>
                <span className="font-medium">Open enrollment</span>
                <span className="block text-xs text-muted-foreground">Users can enroll themselves (prerequisites still apply)</span>
              </span>
              <Switch checked={v.openEnrollment} onCheckedChange={(c) => set("openEnrollment", c)} />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span>
                <span className="font-medium">Default level</span>
                <span className="block text-xs text-muted-foreground">New users are enrolled here automatically</span>
              </span>
              <Switch checked={v.isDefault} onCheckedChange={(c) => set("isDefault", c)} />
            </label>
          </div>

          <fieldset className="space-y-3 rounded-xl border p-4">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tracking sheet template</legend>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["duplicate", "Duplicate a template"],
                  ["existing", "Use existing"],
                  ["none", "None yet"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-medium transition sm:text-sm ${mode === m ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode !== "none" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={mode === "duplicate" ? "Template to copy" : "Template"} htmlFor="lv-tpl">
                  <NativeSelect
                    id="lv-tpl"
                    value={v.templateId}
                    onChange={(e) => setV((p) => ({ ...p, templateId: e.target.value, publishedVersionId: "" }))}
                    required
                  >
                    <option value="">Select a template…</option>
                    {templates
                      .filter((t) => t.status === "ACTIVE" || t.id === initial.templateId)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </NativeSelect>
                </Field>
                {mode === "existing" && (
                  <Field label="Version for new enrollments" htmlFor="lv-ver" hint="Existing enrollments keep the version they started with.">
                    <NativeSelect id="lv-ver" value={v.publishedVersionId} onChange={(e) => set("publishedVersionId", e.target.value)}>
                      <option value="">{releasable.length ? "Latest published" : "No published version yet"}</option>
                      {releasable.map((x) => (
                        <option key={x.id} value={x.id}>
                          v{x.version} ({x.status.toLowerCase()})
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                )}
              </div>
            )}
            {mode === "duplicate" && (
              <p className="text-xs text-muted-foreground">
                A new, independent template is created as a draft. Customize it in Level Templates and publish it — changes never affect the original level.
              </p>
            )}
          </fieldset>

          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground/80">Learning objectives</p>
            {v.objectives.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  value={o}
                  onChange={(e) => set("objectives", v.objectives.map((x, j) => (j === i ? e.target.value : x)))}
                  aria-label={`Objective ${i + 1}`}
                />
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => set("objectives", v.objectives.filter((_, j) => j !== i))} aria-label="Remove objective">
                  <X />
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                value={newObjective}
                onChange={(e) => setNewObjective(e.target.value)}
                placeholder="Add an objective…"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (newObjective.trim()) {
                      set("objectives", [...v.objectives, newObjective.trim()]);
                      setNewObjective("");
                    }
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (newObjective.trim()) {
                    set("objectives", [...v.objectives, newObjective.trim()]);
                    setNewObjective("");
                  }
                }}
              >
                <Plus /> Add
              </Button>
            </div>
          </div>

          <fieldset className="space-y-3 rounded-xl border p-4">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Completion requirements</legend>
            <Field label="Minimum overall sheet progress (%)" htmlFor="lv-min">
              <Input id="lv-min" type="number" min={0} max={100} value={v.minOverallPercent} onChange={(e) => set("minOverallPercent", Number(e.target.value))} />
            </Field>
            {sectionSource.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {sectionSource.map((s) => (
                  <Field key={s.key} label={`${s.title} (min %)`} htmlFor={`req-${s.key}`}>
                    <Input
                      id={`req-${s.key}`}
                      type="number"
                      min={0}
                      max={100}
                      placeholder="No requirement"
                      value={v.sectionRequirements[s.key] ?? ""}
                      onChange={(e) => {
                        const next = { ...v.sectionRequirements };
                        if (e.target.value === "") delete next[s.key];
                        else next[s.key] = Number(e.target.value);
                        set("sectionRequirements", next);
                      }}
                    />
                  </Field>
                ))}
              </div>
            )}
          </fieldset>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {editing ? "Save level" : "Create level"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
