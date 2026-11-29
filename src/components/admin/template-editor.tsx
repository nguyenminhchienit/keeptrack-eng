"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, ChevronRight, Eye, Lock, Plus, Rocket, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Field, NativeSelect } from "@/components/ui/misc";
import { Checkbox } from "@/components/ui/primitives";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { SECTION_TYPES, SECTION_TYPE_LABELS, UNIQUE_SECTION_TYPES, type SectionType } from "@/lib/constants";
import { generateCells, normaliseSection } from "@/lib/templates/cells";
import { cn } from "@/lib/utils";
import { discardDraftAction, publishVersionAction, saveDraftAction } from "@/features/admin/templates-actions";

export interface EditorSection {
  uid: string;
  key: string | null;
  type: SectionType;
  title: string;
  description: string;
  cellCount: number;
  rows: number;
  columns: number;
  numberingStart: number;
  labelFormat: string;
  intervals: string;
  completionPercent: number;
}

const DEFAULTS: Record<SectionType, Partial<EditorSection>> = {
  HOURS: { title: "Self-study hours", cellCount: 100, columns: 20 },
  ATTENDANCE: { title: "Days of attendance", cellCount: 36, columns: 12 },
  UNITS: { title: "Homework units", cellCount: 80, columns: 20 },
  BOOKS: { title: "Books", cellCount: 18, columns: 9 },
  SPACED_REPETITION: { title: "Spaced repetition", cellCount: 33, rows: 3, columns: 11, labelFormat: "{n} (x{r})", intervals: "1, 3, 7" },
  CHECKLIST: { title: "Custom checklist", cellCount: 20, columns: 10 },
};

function sectionError(s: EditorSection): string | null {
  if (!s.title.trim()) return "Title is required.";
  if (s.rows < 1 || s.rows > 10) return "Rows must be between 1 and 10.";
  if (s.columns < 1 || s.columns > 40) return "Columns must be between 1 and 40.";
  const count = s.rows > 1 ? s.rows * s.columns : s.cellCount;
  if (count < 1 || count > 500) return "Cell count must be between 1 and 500.";
  if (!s.labelFormat.includes("{n}")) return "Label format must include {n}.";
  if (s.completionPercent < 1 || s.completionPercent > 100) return "Completion % must be 1–100.";
  if (s.type === "SPACED_REPETITION") {
    const iv = parseIntervals(s.intervals);
    if (!iv || iv.some((d) => d < 1 || d > 365)) return "Intervals must be comma-separated whole days (1–365).";
  }
  return null;
}

function parseIntervals(v: string): number[] | null {
  const parts = v
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (!parts.length) return [];
  const nums = parts.map(Number);
  return nums.every((n) => Number.isInteger(n)) ? nums : null;
}

function CellPreview({ s }: { s: EditorSection }) {
  const cells = useMemo(() => {
    if (sectionError(s)) return [];
    return generateCells(normaliseSection({ ...s, key: s.key ?? "x", description: null, displayOrder: 0 }));
  }, [s]);
  if (!cells.length) return null;
  const grid = s.rows > 1;
  return (
    <div className="overflow-x-auto rounded-lg border bg-muted/30 p-2">
      <div className="grid min-w-[280px] gap-1" style={{ gridTemplateColumns: `${grid ? "2rem " : ""}repeat(${s.columns}, minmax(0, 1fr))` }}>
        {grid
          ? Array.from({ length: s.rows }, (_, r) => (
              <div key={r} className="contents">
                <div className="flex items-center justify-center rounded bg-primary/10 text-[10px] font-bold text-primary">x{r + 1}</div>
                {cells
                  .filter((c) => c.row === r + 1)
                  .map((c) => (
                    <div key={c.position} title={c.label} className="flex aspect-square items-center justify-center rounded border bg-card text-[9px] tabular-nums text-muted-foreground">
                      {c.number}
                    </div>
                  ))}
              </div>
            ))
          : cells.map((c) => (
              <div key={c.position} title={c.label} className="flex aspect-square min-w-0 items-center justify-center truncate rounded border bg-card text-[9px] tabular-nums text-muted-foreground">
                {c.label}
              </div>
            ))}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        {cells.length} cells · first “{cells[0]?.label}”, last “{cells[cells.length - 1]?.label}”
      </p>
    </div>
  );
}

let uidCounter = 0;
const nextUid = () => `new-${++uidCounter}`;

export function TemplateEditor({
  versionId,
  version,
  readOnly,
  initialSections,
  initialRules,
  initialNotes,
  levelsUsingTemplate,
}: {
  versionId: string;
  version: number;
  readOnly: boolean;
  initialSections: EditorSection[];
  initialRules: string[];
  initialNotes: string;
  levelsUsingTemplate: { code: string; name: string }[];
}) {
  const router = useRouter();
  const [sections, setSections] = useState(initialSections);
  const [rules, setRules] = useState(initialRules);
  const [notes, setNotes] = useState(initialNotes);
  const [dirty, setDirty] = useState(false);
  const [openPreview, setOpenPreview] = useState<Record<string, boolean>>({});
  const [addType, setAddType] = useState<SectionType>("CHECKLIST");
  const [publishOpen, setPublishOpen] = useState(false);
  const [apply, setApply] = useState(true);
  const { pending, run } = useAction();

  const update = (uid: string, patch: Partial<EditorSection>) => {
    setDirty(true);
    setSections((list) =>
      list.map((s) => {
        if (s.uid !== uid) return s;
        const next = { ...s, ...patch };
        if (next.rows > 1) next.cellCount = next.rows * next.columns;
        return next;
      }),
    );
  };
  const move = (idx: number, dir: -1 | 1) => {
    setDirty(true);
    setSections((list) => {
      const copy = [...list];
      const j = idx + dir;
      if (j < 0 || j >= copy.length) return list;
      [copy[idx], copy[j]] = [copy[j]!, copy[idx]!];
      return copy;
    });
  };
  const usedUnique = new Set(sections.filter((s) => UNIQUE_SECTION_TYPES.includes(s.type)).map((s) => s.type));
  const addable = SECTION_TYPES.filter((t) => !usedUnique.has(t));
  const totalCells = sections.reduce((a, s) => a + (s.rows > 1 ? s.rows * s.columns : s.cellCount), 0);
  const errors = sections.map(sectionError);
  const hasErrors = errors.some(Boolean) || sections.length === 0;

  const save = () =>
    run(
      () =>
        saveDraftAction({
          versionId,
          notes,
          rules,
          sections: sections.map((s) => ({
            key: s.key,
            type: s.type,
            title: s.title,
            description: s.description,
            cellCount: s.rows > 1 ? s.rows * s.columns : s.cellCount,
            rows: s.rows,
            columns: s.columns,
            numberingStart: s.numberingStart,
            labelFormat: s.labelFormat,
            intervals: s.type === "SPACED_REPETITION" ? parseIntervals(s.intervals) : null,
            completionPercent: s.completionPercent,
          })),
        }),
      { onSuccess: () => setDirty(false) },
    );

  return (
    <div className="space-y-4">
      {readOnly ? (
        <div className="flex items-start gap-3 rounded-xl border bg-muted/40 p-4 text-sm">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p>
            Version {version} is published and <strong>immutable</strong>. Learners enrolled on it keep exactly this structure. Use “Edit as new draft” to make changes —
            existing enrollments will not be affected.
          </p>
        </div>
      ) : (
        <div className="sticky top-14 z-20 -mx-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur">
          <div className="flex items-center gap-2 text-sm">
            <Badge variant="warning">Draft v{version}</Badge>
            <span className="text-muted-foreground">
              {sections.length} sections · {totalCells} cells · {rules.filter((r) => r.trim()).length} rules
            </span>
            {dirty && <span className="text-xs text-[oklch(0.55_0.13_70)] dark:text-warning">Unsaved changes</span>}
          </div>
          <div className="flex gap-2">
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm" className="text-destructive">
                  <Trash2 /> Discard draft
                </Button>
              }
              title="Discard this draft?"
              description="The draft version is deleted. Published versions are not affected."
              confirmLabel="Discard"
              onConfirm={() => run(() => discardDraftAction(versionId), { onSuccess: () => router.refresh() }).then(() => undefined)}
            />
            <Button variant="outline" size="sm" onClick={() => void save()} loading={pending} disabled={hasErrors}>
              <Save /> Save draft
            </Button>
            <Button size="sm" onClick={() => setPublishOpen(true)} disabled={hasErrors || pending}>
              <Rocket /> Publish
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {sections.map((s, i) => {
            const err = errors[i];
            const previewOpen = readOnly || openPreview[s.uid];
            return (
              <div key={s.uid} className={cn("rounded-xl border bg-card p-4", err && "border-destructive/50")}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                    <Badge variant="secondary">{SECTION_TYPE_LABELS[s.type]}</Badge>
                    {s.key && <span className="font-mono text-[11px] text-muted-foreground">{s.key}</span>}
                  </div>
                  {!readOnly && (
                    <div className="flex gap-0.5">
                      <Button size="icon-sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move section up">
                        <ArrowUp />
                      </Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === sections.length - 1} aria-label="Move section down">
                        <ArrowDown />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => {
                          setDirty(true);
                          setSections((l) => l.filter((x) => x.uid !== s.uid));
                        }}
                        aria-label="Remove section"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </div>
                <fieldset disabled={readOnly} className="grid gap-3 sm:grid-cols-6">
                  <Field label="Title" htmlFor={`t-${s.uid}`} className="sm:col-span-4">
                    <Input id={`t-${s.uid}`} value={s.title} onChange={(e) => update(s.uid, { title: e.target.value })} />
                  </Field>
                  <Field label="Completion %" htmlFor={`cp-${s.uid}`} className="sm:col-span-2">
                    <Input id={`cp-${s.uid}`} type="number" min={1} max={100} value={s.completionPercent} onChange={(e) => update(s.uid, { completionPercent: Number(e.target.value) })} />
                  </Field>
                  <Field label="Description" htmlFor={`d-${s.uid}`} className="sm:col-span-6">
                    <Input id={`d-${s.uid}`} value={s.description} onChange={(e) => update(s.uid, { description: e.target.value })} />
                  </Field>
                  <Field label="Rows" htmlFor={`r-${s.uid}`}>
                    <Input id={`r-${s.uid}`} type="number" min={1} max={10} value={s.rows} onChange={(e) => update(s.uid, { rows: Number(e.target.value) })} />
                  </Field>
                  <Field label="Columns" htmlFor={`c-${s.uid}`}>
                    <Input id={`c-${s.uid}`} type="number" min={1} max={40} value={s.columns} onChange={(e) => update(s.uid, { columns: Number(e.target.value) })} />
                  </Field>
                  <Field label="Cells" htmlFor={`n-${s.uid}`} hint={s.rows > 1 ? "rows × columns" : undefined}>
                    <Input
                      id={`n-${s.uid}`}
                      type="number"
                      min={1}
                      max={500}
                      value={s.rows > 1 ? s.rows * s.columns : s.cellCount}
                      disabled={s.rows > 1 || readOnly}
                      onChange={(e) => update(s.uid, { cellCount: Number(e.target.value) })}
                    />
                  </Field>
                  <Field label="Start at" htmlFor={`s-${s.uid}`}>
                    <Input id={`s-${s.uid}`} type="number" min={0} value={s.numberingStart} onChange={(e) => update(s.uid, { numberingStart: Number(e.target.value) })} />
                  </Field>
                  <Field label="Label format" htmlFor={`l-${s.uid}`} hint="{n} number, {r} row" className="sm:col-span-2">
                    <Input id={`l-${s.uid}`} value={s.labelFormat} onChange={(e) => update(s.uid, { labelFormat: e.target.value })} className="font-mono" />
                  </Field>
                  {s.type === "SPACED_REPETITION" && (
                    <Field label="Review intervals (days)" htmlFor={`iv-${s.uid}`} hint="Days before x1, x2, x3 …" className="sm:col-span-3">
                      <Input id={`iv-${s.uid}`} value={s.intervals} onChange={(e) => update(s.uid, { intervals: e.target.value })} placeholder="1, 3, 7" />
                    </Field>
                  )}
                </fieldset>
                {err && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
                    <AlertTriangle className="size-3.5" /> {err}
                  </p>
                )}
                <div className="mt-3">
                  {!readOnly && (
                    <button
                      type="button"
                      className="mb-2 flex cursor-pointer items-center gap-1 text-xs font-medium text-primary"
                      onClick={() => setOpenPreview((p) => ({ ...p, [s.uid]: !p[s.uid] }))}
                    >
                      {previewOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                      <Eye className="size-3.5" /> Preview numbered cells
                    </button>
                  )}
                  {previewOpen && <CellPreview s={s} />}
                </div>
              </div>
            );
          })}
          {!readOnly && (
            <div className="flex flex-col gap-2 rounded-xl border border-dashed p-4 sm:flex-row sm:items-end">
              <Field label="Add section" htmlFor="add-type" className="flex-1">
                <NativeSelect id="add-type" value={addable.includes(addType) ? addType : "CHECKLIST"} onChange={(e) => setAddType(e.target.value as SectionType)}>
                  {addable.map((t) => (
                    <option key={t} value={t}>
                      {SECTION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Button
                variant="outline"
                onClick={() => {
                  const type = addable.includes(addType) ? addType : "CHECKLIST";
                  const d = DEFAULTS[type];
                  setDirty(true);
                  setSections((l) => [
                    ...l,
                    {
                      uid: nextUid(),
                      key: null,
                      type,
                      title: d.title ?? "Section",
                      description: "",
                      cellCount: d.cellCount ?? 10,
                      rows: d.rows ?? 1,
                      columns: d.columns ?? 10,
                      numberingStart: 1,
                      labelFormat: d.labelFormat ?? "{n}",
                      intervals: d.intervals ?? "",
                      completionPercent: 100,
                    },
                  ]);
                }}
              >
                <Plus /> Add section
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-4">
            <p className="mb-3 text-sm font-semibold">Learning rules</p>
            <div className="space-y-2">
              {rules.map((r, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <span className="mt-2 flex size-5 shrink-0 items-center justify-center rounded bg-primary text-[11px] font-semibold text-primary-foreground">{i + 1}</span>
                  <Textarea
                    value={r}
                    disabled={readOnly}
                    onChange={(e) => {
                      setDirty(true);
                      setRules((l) => l.map((x, j) => (j === i ? e.target.value : x)));
                    }}
                    className="min-h-9 py-1.5"
                    aria-label={`Rule ${i + 1}`}
                  />
                  {!readOnly && (
                    <div className="flex flex-col">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="size-6"
                        disabled={i === 0}
                        onClick={() => {
                          setDirty(true);
                          setRules((l) => {
                            const c = [...l];
                            [c[i - 1], c[i]] = [c[i]!, c[i - 1]!];
                            return c;
                          });
                        }}
                        aria-label="Move rule up"
                      >
                        <ArrowUp className="size-3" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="size-6 text-destructive"
                        onClick={() => {
                          setDirty(true);
                          setRules((l) => l.filter((_, j) => j !== i));
                        }}
                        aria-label="Delete rule"
                      >
                        <X className="size-3" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {!rules.length && <p className="text-xs text-muted-foreground">No rules.</p>}
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-primary"
                  onClick={() => {
                    setDirty(true);
                    setRules((l) => [...l, ""]);
                  }}
                  disabled={rules.length >= 20}
                >
                  <Plus /> Add rule
                </Button>
              )}
            </div>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <Field label="Version notes" htmlFor="v-notes">
              <Textarea
                id="v-notes"
                value={notes}
                disabled={readOnly}
                onChange={(e) => {
                  setDirty(true);
                  setNotes(e.target.value);
                }}
                className="min-h-16"
              />
            </Field>
          </div>
        </div>
      </div>

      <Dialog open={publishOpen} onOpenChange={setPublishOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish version {version}</DialogTitle>
            <DialogDescription>
              After publishing, this version is immutable. {sections.length} sections · {totalCells} numbered cells.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
              <Checkbox checked={apply} onCheckedChange={(c) => setApply(c === true)} className="mt-0.5" />
              <span>
                <span className="font-medium">Use for new enrollments of levels using this template</span>
                <span className="block text-xs text-muted-foreground">
                  {levelsUsingTemplate.length ? levelsUsingTemplate.map((l) => l.code).join(", ") : "No levels use this template yet."} Existing enrollments keep their current version — their
                  progress is never rewritten.
                </span>
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={pending}
              onClick={async () => {
                if (dirty) {
                  const saved = await save();
                  if (!saved.ok) return;
                }
                const res = await run(() => publishVersionAction(versionId, apply));
                if (res.ok) {
                  setPublishOpen(false);
                  router.refresh();
                }
              }}
            >
              <Rocket /> {dirty ? "Save & publish" : "Publish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
