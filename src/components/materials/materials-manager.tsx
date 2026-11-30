"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, ExternalLink, FileStack, MoreHorizontal, Pencil, Play, Plus, Search, Trash2, X } from "lucide-react";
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
import { trackName, type AudioTrack } from "@/lib/tracks";

export interface MaterialRow {
  id: string;
  title: string;
  description: string | null;
  type: MaterialType;
  url: string | null;
  filePath: string | null;
  scriptPath: string | null;
  scriptText: string | null;
  tracks: AudioTrack[];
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

const EMPTY = {
  title: "",
  description: "",
  type: "LINK" as MaterialType,
  url: "",
  filePath: "",
  scriptPath: "",
  scriptText: "",
  tracks: [] as AudioTrack[],
  // Display only (not saved): the original names of the uploaded file / script.
  fileLabel: "",
  scriptLabel: "",
  skill: "" as Skill | "",
  classroomId: "",
  isPublished: true,
};

const scriptOfRow = (m: MaterialRow) => (m.scriptPath || m.scriptText ? { href: m.scriptPath, text: m.scriptText } : null);
const tracksOfRow = (m: MaterialRow) => m.tracks.map((t) => ({ href: t.url, name: t.name }));
/** Older audio materials have one file and no track list yet. */
const initialTracks = (m: MaterialRow): AudioTrack[] =>
  m.tracks.length ? m.tracks : m.type === "AUDIO" && m.filePath ? [{ url: m.filePath, name: trackName(m.filePath) }] : [];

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
  // Functional updates: several uploads can finish one after another.
  const setTracks = (fn: (t: AudioTrack[]) => AudioTrack[]) => setEdit((e) => (e ? { ...e, v: { ...e.v, tracks: fn(e.v.tracks) } } : e));
  const moveTrack = (i: number, d: -1 | 1) =>
    setTracks((t) => {
      const n = [...t];
      [n[i], n[i + d]] = [n[i + d]!, n[i]!];
      return n;
    });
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
        <p className="mb-4 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Create a class first — materials are shared with the members of one of your classes.
        </p>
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
                    <p className="mt-0.5 text-[11px] text-muted-foreground md:hidden">
                      {m.className ?? (m.levelCode ? `All ${m.levelCode} learners` : "Everyone")}
                    </p>
                  </TD>
                  <TD className="hidden sm:table-cell">
                    <Badge variant="secondary">{m.type.toLowerCase()}</Badge>
                  </TD>
                  <TD className="hidden md:table-cell">
                    <div className="flex flex-wrap items-center gap-1">
                      {m.className ? (
                        <span className="text-sm">{m.className}</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{m.levelCode ? `All ${m.levelCode} learners` : "Everyone"}</span>
                      )}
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
                          <DropdownMenuItem
                            onSelect={() => setViewing({ title: m.title, href: (m.filePath ?? m.url)!, script: scriptOfRow(m), tracks: tracksOfRow(m) })}
                          >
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
                                  scriptPath: m.scriptPath ?? "",
                                  scriptText: m.scriptText ?? "",
                                  tracks: initialTracks(m),
                                  fileLabel: "",
                                  scriptLabel: "",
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
              {edit.v.type === "AUDIO" ? (
                <div className="space-y-2.5 rounded-xl border border-dashed p-3" data-testid="audio-tracks">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium">Audio files</p>
                    <p className="text-xs text-muted-foreground">
                      {edit.v.tracks.length > 1
                        ? `${edit.v.tracks.length} files, played in this order, sharing one script`
                        : "Add one or several files (e.g. Track 1–5)"}
                    </p>
                  </div>
                  {edit.v.tracks.length > 0 && (
                    <ol className="divide-y rounded-lg border bg-card">
                      {edit.v.tracks.map((t, i) => (
                        <li key={`${t.url}-${i}`} className="flex items-center gap-1.5 px-2 py-1.5">
                          <span className="w-5 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                          <Input
                            value={t.name}
                            onChange={(e) => setTracks((list) => list.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
                            maxLength={120}
                            aria-label={`Name of audio ${i + 1}`}
                            className="h-8 min-w-0 flex-1 text-sm"
                          />
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={i === 0}
                            onClick={() => moveTrack(i, -1)}
                            aria-label={`Move ${t.name} up`}
                          >
                            <ArrowUp />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={i === edit.v.tracks.length - 1}
                            onClick={() => moveTrack(i, 1)}
                            aria-label={`Move ${t.name} down`}
                          >
                            <ArrowDown />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => setTracks((list) => list.filter((_, k) => k !== i))}
                            aria-label={`Remove ${t.name}`}
                          >
                            <X />
                          </Button>
                        </li>
                      ))}
                    </ol>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <FileUploadButton
                      kind="material"
                      multiple
                      accept=".mp3,.wav,.m4a"
                      label={edit.v.tracks.length ? "Add more audio" : "Upload audio"}
                      onUploaded={(url, name) => setTracks((list) => [...list, { url, name: trackName(name) }])}
                    />
                    <span className="text-xs text-muted-foreground">MP3, WAV or M4A (max 50 MB each) — you can pick several at once</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3">
                  <FileUploadButton
                    kind="material"
                    accept=".pdf,.png,.jpg,.jpeg,.mp3,.wav,.m4a,.mp4,.webm,.txt,.docx"
                    label="Upload file"
                    onUploaded={(url, name) =>
                      setEdit((e) =>
                        !e
                          ? e
                          : detectMedia(url).kind === "audio"
                            ? { ...e, v: { ...e.v, type: "AUDIO", filePath: "", tracks: [...e.v.tracks, { url, name: trackName(name) }] } }
                            : { ...e, v: { ...e.v, filePath: url, fileLabel: name } },
                      )
                    }
                  />
                  {edit.v.filePath ? (
                    <span className="flex min-w-0 items-center gap-2 text-xs">
                      <a href={edit.v.filePath} target="_blank" rel="noopener noreferrer" className="truncate underline-offset-2 hover:underline">
                        {edit.v.fileLabel || edit.v.filePath.split("/").pop()}
                      </a>
                      <button type="button" className="cursor-pointer text-muted-foreground hover:text-destructive" onClick={() => set("filePath", "")}>
                        Remove
                      </button>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">PDF, audio, video, image, text or DOCX (max 50 MB)</span>
                  )}
                </div>
              )}
              {(edit.v.type === "AUDIO" || edit.v.scriptPath || edit.v.scriptText) && (
                <fieldset className="space-y-3 rounded-xl border p-3" data-testid="script-fields">
                  <legend className="px-1 text-sm font-medium">Script (optional)</legend>
                  <p className="-mt-1 text-xs text-muted-foreground">Learners can read it next to the audio (all files share it) and turn it on or off.</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <FileUploadButton
                      kind="material"
                      accept=".pdf,.txt,.png,.jpg,.jpeg,.docx"
                      label="Upload script"
                      onUploaded={(url, name) => setEdit((e) => (e ? { ...e, v: { ...e.v, scriptPath: url, scriptLabel: name } } : e))}
                    />
                    {edit.v.scriptPath ? (
                      <span className="flex min-w-0 items-center gap-2 text-xs">
                        <a href={edit.v.scriptPath} target="_blank" rel="noopener noreferrer" className="truncate underline-offset-2 hover:underline">
                          {edit.v.scriptLabel || edit.v.scriptPath.split("/").pop()}
                        </a>
                        <button type="button" className="cursor-pointer text-muted-foreground hover:text-destructive" onClick={() => set("scriptPath", "")}>
                          Remove
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">PDF, TXT or image read best; Word files can only be downloaded</span>
                    )}
                  </div>
                  <Field label="…or paste the script" htmlFor="m-script">
                    <Textarea
                      id="m-script"
                      value={edit.v.scriptText}
                      onChange={(e) => set("scriptText", e.target.value)}
                      maxLength={50000}
                      placeholder="Paste the transcript here (shown instead of the file when both are set)"
                      className="min-h-28"
                    />
                  </Field>
                </fieldset>
              )}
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
              <Button
                variant="destructive"
                loading={pending}
                onClick={() => void run(() => deleteMaterialAction(deleting.id), { onSuccess: () => setDeleting(null) })}
              >
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
