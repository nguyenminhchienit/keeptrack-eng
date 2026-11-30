"use client";

import { useMemo, useState } from "react";
import { Download, Eye, EyeOff, ExternalLink, FileStack, MoreHorizontal, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, EmptyState, Field, NativeSelect, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Switch } from "@/components/ui/primitives";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileUploadButton } from "@/components/ui/file-upload";
import { useAction } from "@/hooks/use-action";
import { MATERIAL_TYPES, SKILLS, SKILL_LABELS, type MaterialType, type Skill } from "@/lib/constants";
import { createMaterialAction, deleteMaterialAction, setMaterialPublishedAction, updateMaterialAction } from "@/features/materials/actions";
import { detectMedia, downloadHref, isPreviewable } from "@/lib/media";
import { MaterialViewer, type ViewableMaterial } from "./material-viewer";

export interface MaterialRow {
  id: string;
  title: string;
  description: string | null;
  type: MaterialType;
  url: string | null;
  filePath: string | null;
  skill: Skill | null;
  classroomId: string | null;
  className: string | null;
  levelCode: string | null;
  author: string | null;
  isPublished: boolean;
  tasks: number;
}

export interface ClassOption {
  id: string;
  name: string;
  levelCode: string;
}

const EMPTY = { title: "", description: "", type: "LINK" as MaterialType, url: "", filePath: "", skill: "" as Skill | "", classroomId: "", isPublished: true };

/**
 * Teachers ("teacher" mode) add and edit materials for their classes.
 * Administrators ("admin" mode) see every material and can hide or delete it, but don't upload.
 */
export function MaterialsManager({ rows, classes, mode }: { rows: MaterialRow[]; classes: ClassOption[]; mode: "teacher" | "admin" }) {
  const { pending, run } = useAction();
  const [q, setQ] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [edit, setEdit] = useState<{ id: string | null; v: typeof EMPTY } | null>(null);
  const [deleting, setDeleting] = useState<MaterialRow | null>(null);
  const [viewing, setViewing] = useState<ViewableMaterial | null>(null);
  const teacher = mode === "teacher";

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!q || r.title.toLowerCase().includes(q.toLowerCase()) || r.description?.toLowerCase().includes(q.toLowerCase())) &&
          (!classFilter || (classFilter === "none" ? !r.classroomId : r.classroomId === classFilter)),
      ),
    [rows, q, classFilter],
  );

  const set = <K extends keyof typeof EMPTY>(k: K, val: (typeof EMPTY)[K]) => setEdit((e) => (e ? { ...e, v: { ...e.v, [k]: val } } : e));
  const openNew = () => setEdit({ id: null, v: { ...EMPTY, classroomId: classes.length === 1 ? classes[0]!.id : "" } });

  return (
    <>
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search materials…" className="pl-10" aria-label="Search materials" />
        </div>
        <NativeSelect value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="sm:w-56" aria-label="Filter by class">
          <option value="">All classes</option>
          {!teacher && <option value="none">Not tied to a class</option>}
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        {teacher && (
          <Button onClick={openNew} disabled={classes.length === 0}>
            <Plus /> Add material
          </Button>
        )}
      </div>

      {teacher && classes.length === 0 && (
        <p className="mb-4 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">Create a class first — materials are shared with the members of one of your classes.</p>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileStack}
          title={rows.length ? "No matching materials" : "No learning materials yet"}
          description={teacher ? "Add links, documents, audio or video for your learners." : "Teachers upload materials for their classes."}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
          <Table>
            <THead>
              <TR>
                <TH>Material</TH>
                <TH className="hidden sm:table-cell">Type</TH>
                <TH className="hidden md:table-cell">Class</TH>
                {!teacher && <TH className="hidden lg:table-cell">Uploaded by</TH>}
                <TH>Status</TH>
                <TH className="w-10" />
              </TR>
            </THead>
            <TBody>
              {filtered.map((m) => (
                <TR key={m.id}>
                  <TD>
                    <p className="font-medium">{m.title}</p>
                    {m.description && <p className="line-clamp-1 max-w-md text-xs text-muted-foreground">{m.description}</p>}
                    <p className="mt-0.5 text-[11px] text-muted-foreground md:hidden">{m.className ?? (m.levelCode ? `All ${m.levelCode} learners` : "Everyone")}</p>
                  </TD>
                  <TD className="hidden sm:table-cell">
                    <Badge variant="secondary">{m.type.toLowerCase()}</Badge>
                  </TD>
                  <TD className="hidden md:table-cell">
                    <div className="flex flex-wrap items-center gap-1">
                      {m.className ? <span className="text-sm">{m.className}</span> : <span className="text-xs text-muted-foreground">{m.levelCode ? `All ${m.levelCode} learners` : "Everyone"}</span>}
                      {m.skill && <Badge variant="outline">{SKILL_LABELS[m.skill]}</Badge>}
                    </div>
                  </TD>
                  {!teacher && <TD className="hidden text-sm text-muted-foreground lg:table-cell">{m.author ?? "—"}</TD>}
                  <TD>
                    <Badge variant={m.isPublished ? "success" : "outline"}>{m.isPublished ? "published" : "hidden"}</Badge>
                  </TD>
                  <TD>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.title}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {isPreviewable(m.filePath ?? m.url ?? "") && (
                          <DropdownMenuItem onSelect={() => setViewing({ title: m.title, href: (m.filePath ?? m.url)! })}>
                            <Play /> Preview
                          </DropdownMenuItem>
                        )}
                        {isPreviewable(m.filePath ?? m.url ?? "") && detectMedia(m.filePath ?? m.url ?? "").kind !== "embed" ? (
                          <DropdownMenuItem asChild>
                            <a href={downloadHref((m.filePath ?? m.url)!)} download>
                              <Download /> Download
                            </a>
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem asChild>
                            <a href={m.filePath ?? m.url ?? "#"} target="_blank" rel="noopener noreferrer">
                              <ExternalLink /> Open
                            </a>
                          </DropdownMenuItem>
                        )}
                        {teacher && (
                          <DropdownMenuItem
                            onSelect={() =>
                              setEdit({
                                id: m.id,
                                v: {
                                  title: m.title,
                                  description: m.description ?? "",
                                  type: m.type,
                                  url: m.url ?? "",
                                  filePath: m.filePath ?? "",
                                  skill: m.skill ?? "",
                                  classroomId: m.classroomId ?? "",
                                  isPublished: m.isPublished,
                                },
                              })
                            }
                          >
                            <Pencil /> Edit
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => void run(() => setMaterialPublishedAction(m.id, !m.isPublished))}>
                          {m.isPublished ? <EyeOff /> : <Eye />} {m.isPublished ? "Hide" : "Publish"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => setDeleting(m)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent wide>
          <DialogHeader>
            <DialogTitle>{edit?.id ? "Edit material" : "Add learning material"}</DialogTitle>
          </DialogHeader>
          {edit && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const payload = { ...edit.v, skill: edit.v.skill || null };
                if (edit.id) void run(() => updateMaterialAction(edit.id!, payload), { onSuccess: () => setEdit(null) });
                else void run(() => createMaterialAction(payload), { onSuccess: () => setEdit(null) });
              }}
            >
              <Field label="Title" htmlFor="m-title">
                <Input id="m-title" value={edit.v.title} onChange={(e) => set("title", e.target.value)} required />
              </Field>
              <Field label="Description" htmlFor="m-desc">
                <Textarea id="m-desc" value={edit.v.description} onChange={(e) => set("description", e.target.value)} className="min-h-16" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Class" htmlFor="m-class">
                  <NativeSelect id="m-class" value={edit.v.classroomId} onChange={(e) => set("classroomId", e.target.value)} required>
                    <option value="" disabled>
                      Choose a class
                    </option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.levelCode})
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Type" htmlFor="m-type">
                  <NativeSelect id="m-type" value={edit.v.type} onChange={(e) => set("type", e.target.value as MaterialType)}>
                    {MATERIAL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.charAt(0) + t.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Skill" htmlFor="m-skill">
                  <NativeSelect id="m-skill" value={edit.v.skill} onChange={(e) => set("skill", e.target.value as Skill | "")}>
                    <option value="">Any</option>
                    {SKILLS.map((s) => (
                      <option key={s} value={s}>
                        {SKILL_LABELS[s]}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
              <Field label="Link (URL)" htmlFor="m-url">
                <Input id="m-url" type="url" value={edit.v.url} onChange={(e) => set("url", e.target.value)} placeholder="https://…" />
              </Field>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3">
                <FileUploadButton kind="material" accept=".pdf,.png,.jpg,.jpeg,.mp3,.wav,.m4a,.mp4,.webm,.txt,.docx" label="Upload file" onUploaded={(url) => set("filePath", url)} />
                {edit.v.filePath ? (
                  <span className="flex min-w-0 items-center gap-2 text-xs">
                    <a href={edit.v.filePath} target="_blank" rel="noopener noreferrer" className="truncate underline-offset-2 hover:underline">
                      {edit.v.filePath.split("/").pop()}
                    </a>
                    <button type="button" className="cursor-pointer text-muted-foreground hover:text-destructive" onClick={() => set("filePath", "")}>
                      Remove
                    </button>
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">PDF, audio, video, image, text or DOCX (max 50 MB)</span>
                )}
              </div>
              <label className="flex items-center justify-between rounded-xl border p-3 text-sm">
                <span>Published (visible to the class)</span>
                <Switch checked={edit.v.isPublished} onCheckedChange={(c) => set("isPublished", c)} />
              </label>
              <DialogFooter>
                <Button type="submit" loading={pending}>
                  Save material
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <MaterialViewer material={viewing} onClose={() => setViewing(null)} />

      {deleting && (
        <Dialog open onOpenChange={(o) => !o && setDeleting(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete “{deleting.title}”?</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">The material is hidden from learners. Homework tasks that reference it keep working.</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(null)}>
                Cancel
              </Button>
              <Button variant="destructive" loading={pending} onClick={() => void run(() => deleteMaterialAction(deleting.id), { onSuccess: () => setDeleting(null) })}>
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
