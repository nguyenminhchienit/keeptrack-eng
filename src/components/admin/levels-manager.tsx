"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, Copy, Eye, MoreHorizontal, Pencil, Plus, Power, PowerOff, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState, Field, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { deleteLevelAction, duplicateLevelAction, setLevelStatusAction } from "@/features/admin/levels-actions";
import { EMPTY_LEVEL, LevelFormDialog, type LevelFormValues, type TemplateOption } from "./level-form";
import { Layers } from "lucide-react";
import { statusVariant } from "./status";

export interface LevelRow {
  values: LevelFormValues & { id: string };
  templateName: string | null;
  versionLabel: string | null;
  enrolled: number;
  completed: number;
  prerequisiteCode: string | null;
}


export function LevelsManager({ rows, templates }: { rows: LevelRow[]; templates: TemplateOption[] }) {
  const router = useRouter();
  const [form, setForm] = useState<{ open: boolean; values: LevelFormValues; key: number }>({ open: false, values: EMPTY_LEVEL, key: 0 });
  const [dup, setDup] = useState<LevelRow | null>(null);
  const [dupCode, setDupCode] = useState("");
  const [dupName, setDupName] = useState("");
  const { pending, run } = useAction();
  const levels = rows.map((r) => ({ id: r.values.id, code: r.values.code, name: r.values.name }));

  const openForm = (values: LevelFormValues) => setForm((f) => ({ open: true, values, key: f.key + 1 }));

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => openForm({ ...EMPTY_LEVEL, templateId: templates.find((t) => t.status === "ACTIVE")?.id ?? "" })}>
          <Plus /> Create level
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Layers} title="No levels yet" description="Create your first English level." />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <THead>
              <TR>
                <TH>Level</TH>
                <TH>Status</TH>
                <TH className="hidden md:table-cell">Template</TH>
                <TH className="hidden sm:table-cell">Enrollment</TH>
                <TH className="text-right">Users</TH>
                <TH className="w-10" />
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => {
                const l = r.values;
                return (
                  <TR key={l.id}>
                    <TD>
                      <Link href={`/admin/levels/${l.id}`} className="flex items-center gap-2.5">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">{l.code}</span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-medium">
                            {l.name}
                            {l.isDefault && <Star className="size-3.5 fill-warning text-warning" aria-label="Default level" />}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            Order {l.displayOrder}
                            {r.prerequisiteCode ? ` · after ${r.prerequisiteCode}` : ""}
                          </span>
                        </span>
                      </Link>
                    </TD>
                    <TD>
                      <Badge variant={statusVariant(l.status)}>{l.status.toLowerCase()}</Badge>
                    </TD>
                    <TD className="hidden md:table-cell">
                      {r.templateName ? (
                        <span className="text-sm">
                          {r.templateName} <span className="text-xs text-muted-foreground">{r.versionLabel ?? "not published"}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">None</span>
                      )}
                    </TD>
                    <TD className="hidden sm:table-cell">
                      <Badge variant={l.openEnrollment ? "default" : "outline"}>{l.openEnrollment ? "Open" : "Admin assigned"}</Badge>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {r.enrolled}
                      <span className="text-xs text-muted-foreground"> · {r.completed} done</span>
                    </TD>
                    <TD>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${l.code}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => router.push(`/admin/levels/${l.id}`)}>
                            <Eye /> View details
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => openForm(l)}>
                            <Pencil /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => {
                              setDup(r);
                              setDupCode("");
                              setDupName("");
                            }}
                          >
                            <Copy /> Duplicate
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {l.status !== "ACTIVE" && (
                            <DropdownMenuItem onSelect={() => void run(() => setLevelStatusAction(l.id, "ACTIVE"))}>
                              <Power /> Activate
                            </DropdownMenuItem>
                          )}
                          {l.status === "ACTIVE" && (
                            <DropdownMenuItem onSelect={() => void run(() => setLevelStatusAction(l.id, "INACTIVE"))}>
                              <PowerOff /> Deactivate
                            </DropdownMenuItem>
                          )}
                          {l.status !== "ARCHIVED" && (
                            <DropdownMenuItem onSelect={() => void run(() => setLevelStatusAction(l.id, "ARCHIVED"))}>
                              <Archive /> Archive
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                      {/* Delete lives outside the menu so the confirmation dialog can stay mounted. */}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-dashed p-4 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Deleting levels</p>
        <p className="mt-1">A level can only be deleted when no user has ever enrolled in it. Levels with learning history should be archived instead, which keeps every record.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {rows
            .filter((r) => r.enrolled + r.completed === 0 && !r.values.isDefault)
            .map((r) => (
              <ConfirmDialog
                key={r.values.id}
                trigger={
                  <Button variant="outline" size="sm" className="text-destructive">
                    <Trash2 /> Delete {r.values.code}
                  </Button>
                }
                title={`Delete level ${r.values.code}?`}
                description="This level has no enrollments. It will be permanently removed. Its template is kept."
                confirmLabel="Delete level"
                onConfirm={() => run(() => deleteLevelAction(r.values.id)).then(() => undefined)}
              />
            ))}
        </div>
      </div>

      <LevelFormDialog key={form.key} open={form.open} onOpenChange={(o) => setForm((f) => ({ ...f, open: o }))} initial={form.values} levels={levels} templates={templates} />

      <Dialog open={!!dup} onOpenChange={(o) => !o && setDup(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Duplicate {dup?.values.code}</DialogTitle>
            <DialogDescription>
              Creates an inactive level with a deep copy of {dup?.values.code}&apos;s tracking sheet as an independent draft template. {dup?.values.code} and its learners are not affected.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!dup) return;
              void run(() => duplicateLevelAction(dup.values.id, { code: dupCode, name: dupName }), {
                onSuccess: (id) => {
                  setDup(null);
                  if (id) router.push(`/admin/levels/${id}`);
                },
              });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="New code" htmlFor="dup-code">
                <Input id="dup-code" value={dupCode} onChange={(e) => setDupCode(e.target.value.toUpperCase())} required placeholder="B1" />
              </Field>
              <Field label="New name" htmlFor="dup-name" className="sm:col-span-2">
                <Input id="dup-name" value={dupName} onChange={(e) => setDupName(e.target.value)} required placeholder="B1 Intermediate" />
              </Field>
            </div>
            <DialogFooter>
              <Button type="submit" loading={pending}>
                Duplicate level
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Small client wrapper so server pages can open the edit dialog for one level. */
export function EditLevelButton({ values, levels, templates }: { values: LevelFormValues; levels: { id: string; code: string; name: string }[]; templates: TemplateOption[] }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setKey((k) => k + 1);
          setOpen(true);
        }}
      >
        <Pencil /> Edit level
      </Button>
      <LevelFormDialog key={key} open={open} onOpenChange={setOpen} initial={values} levels={levels} templates={templates} />
    </>
  );
}

export function LevelStatusButtons({ id, status }: { id: string; status: string }) {
  const { pending, run } = useAction();
  return (
    <div className="flex gap-2">
      {status !== "ACTIVE" && (
        <Button size="sm" loading={pending} onClick={() => void run(() => setLevelStatusAction(id, "ACTIVE"))}>
          <Power /> Activate
        </Button>
      )}
      {status === "ACTIVE" && (
        <Button size="sm" variant="outline" loading={pending} onClick={() => void run(() => setLevelStatusAction(id, "INACTIVE"))}>
          <PowerOff /> Deactivate
        </Button>
      )}
      {status !== "ARCHIVED" && (
        <Button size="sm" variant="ghost" loading={pending} onClick={() => void run(() => setLevelStatusAction(id, "ARCHIVED"))}>
          <Archive /> Archive
        </Button>
      )}
    </div>
  );
}
