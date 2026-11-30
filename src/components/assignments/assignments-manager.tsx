"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BookMarked, BookOpen, CalendarClock, ChevronDown, ClipboardList, MoreHorizontal, Paperclip, Pencil, Plus, School, Sparkles, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, EmptyState, Field, NativeSelect } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { formatDateKey } from "@/lib/dates";
import { PRIORITIES, type Priority } from "@/lib/constants";
import { createAssignmentAction, deleteAssignmentAction, updateAssignmentAction } from "@/features/assignments/actions";
import type { AssignmentRow, AssignmentsData } from "@/features/assignments/queries";
import { AiListHelper } from "@/components/vocabulary/generate-dialog";
import { AiAssignDialog } from "./ai-assign-dialog";
import { toCefr } from "@/features/vocabulary/ai";

type Kind = AssignmentRow["kind"];
const KINDS: { kind: Kind; label: string; one: string; icon: LucideIcon; learnerPage: string }[] = [
  { kind: "HOMEWORK", label: "Homework", one: "homework", icon: ClipboardList, learnerPage: "Homework" },
  { kind: "BOOK", label: "Books", one: "book", icon: BookOpen, learnerPage: "My Books" },
  { kind: "VOCABULARY", label: "Vocabulary", one: "vocabulary list", icon: BookMarked, learnerPage: "Vocabulary" },
];
const PRIORITY_LABELS: Record<Priority, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };

interface FormState {
  classroomId: string;
  title: string;
  description: string;
  dueDate: string;
  priority: Priority;
  materialId: string;
  author: string;
  totalPages: string;
  wordsText: string;
}
const EMPTY: FormState = { classroomId: "", title: "", description: "", dueDate: "", priority: "MEDIUM", materialId: "", author: "", totalPages: "", wordsText: "" };

function fromRow(a: AssignmentRow): FormState {
  return {
    classroomId: a.classroomId,
    title: a.title,
    description: a.description ?? "",
    dueDate: a.dueDate ?? "",
    priority: (a.priority as Priority) ?? "MEDIUM",
    materialId: a.materialId ?? "",
    author: a.author ?? "",
    totalPages: a.totalPages ? String(a.totalPages) : "",
    wordsText: a.words.map((w) => [w.word, w.meaning, w.example].filter(Boolean).join(" - ")).join("\n"),
  };
}

/** Same rules as the server's parseWordList, for the live count in the dialog. */
function countWords(text: string) {
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const w = line.split(/\t|\s*\|\s*|\s+[-–—]\s+|\s*:\s+/)[0]?.trim().toLowerCase();
    if (w) seen.add(w);
  }
  return seen.size;
}

const STATE_DOT = { done: "bg-foreground", doing: "bg-foreground/40", todo: "bg-transparent border border-foreground/25" } as const;

function AssignmentCard({ a, onEdit }: { a: AssignmentRow; onEdit: () => void }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const total = a.learners.length;
  const pct = total ? Math.round((a.done / total) * 100) : 0;
  const meta = KINDS.find((k) => k.kind === a.kind)!;
  const Icon = meta.icon;
  const doneLabel = a.kind === "BOOK" ? "finished" : a.kind === "VOCABULARY" ? "mastered" : "done";
  return (
    <article className="rounded-2xl border bg-card shadow-soft transition-[border-color,box-shadow] duration-300 hover:border-foreground/20 hover:shadow-lift">
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.05]">
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="min-w-0 font-semibold leading-snug">{a.title}</h3>
            {a.kind === "HOMEWORK" && a.priority === "HIGH" && <Badge variant="warning">High priority</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <School className="size-3" /> {a.className}
            </span>
            {a.dueDate && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3" /> Due {formatDateKey(a.dueDate, "MMM d")}
              </span>
            )}
            {a.kind === "BOOK" && (a.author || a.totalPages) && <span>{[a.author, a.totalPages ? `${a.totalPages} pages` : null].filter(Boolean).join(" · ")}</span>}
            {a.kind === "VOCABULARY" && <span>{a.words.length} words</span>}
            {a.materialTitle && (
              <span className="inline-flex items-center gap-1">
                <Paperclip className="size-3" /> {a.materialTitle}
              </span>
            )}
          </div>
          {a.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>}
          {a.kind === "VOCABULARY" && a.words.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {a.words.slice(0, 8).map((w) => (
                <span key={w.word} className="rounded-full border px-2 py-0.5 text-[11px]">
                  {w.word}
                </span>
              ))}
              {a.words.length > 8 && <span className="px-1 py-0.5 text-[11px] text-muted-foreground">+{a.words.length - 8} more</span>}
            </div>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-2 -mt-1 shrink-0" aria-label={`Actions for ${a.title}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <ConfirmDialog
              trigger={
                <DropdownMenuItem destructive onSelect={(e) => e.preventDefault()}>
                  <Trash2 /> Remove
                </DropdownMenuItem>
              }
              title={`Remove "${a.title}"?`}
              description={
                a.kind === "HOMEWORK"
                  ? "The task disappears from every learner's Homework page."
                  : a.kind === "BOOK"
                    ? "Learners who haven't started the book lose it; started books stay in their library."
                    : "The list disappears from every learner's collections. The words stay in their word list with their review history."
              }
              confirmLabel="Remove"
              onConfirm={() => run(() => deleteAssignmentAction(a.id)).then(() => undefined)}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center gap-3 border-t px-4 py-3 text-left sm:px-5"
      >
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          <span className="font-semibold text-foreground">
            {a.done}/{total}
          </span>{" "}
          {doneLabel}
          {a.doing > 0 && ` · ${a.doing} in progress`}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {total === 0 ? (
              <p className="px-5 pb-4 text-xs text-muted-foreground">No learners in this class yet. New members receive it automatically.</p>
            ) : (
              <ul className="grid gap-x-6 gap-y-1.5 px-4 pb-4 sm:grid-cols-2 sm:px-5">
                {a.learners.map((l) => (
                  <li key={l.userId} className="flex min-w-0 items-center gap-2 text-sm">
                    <span className={cn("size-2 shrink-0 rounded-full", STATE_DOT[l.state])} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{l.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{l.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}

export function AssignmentsManager({ data, aiReady }: { data: AssignmentsData; aiReady: boolean }) {
  const { classes, materials, assignments } = data;
  const { pending, run } = useAction();
  const [tab, setTab] = useState<Kind>("HOMEWORK");
  const [classFilter, setClassFilter] = useState("");
  const [edit, setEdit] = useState<{ id: string | null; kind: Kind; v: FormState } | null>(null);
  const set = <K extends keyof FormState>(k: K, val: FormState[K]) => setEdit((e) => (e ? { ...e, v: { ...e.v, [k]: val } } : e));
  const [aiOpen, setAiOpen] = useState(false);
  const [aiClass, setAiClass] = useState("");
  const params = useSearchParams();
  const openAi = (classId?: string) => {
    setTab("VOCABULARY");
    setAiClass(classId || classFilter || classes[0]?.id || "");
    setAiOpen(true);
  };
  // /teaching/assignments?ai=<classId> (from a class page) opens the AI generator for that class.
  const aiParam = params.get("ai");
  useEffect(() => {
    if (aiParam !== null && classes.length) {
      setTab("VOCABULARY");
      setAiClass(classes.some((c) => c.id === aiParam) ? aiParam : classes[0]!.id);
      setAiOpen(true);
    }
  }, [aiParam, classes]);

  const visible = useMemo(() => assignments.filter((a) => !classFilter || a.classroomId === classFilter), [assignments, classFilter]);
  const openNew = (kind: Kind) => setEdit({ id: null, kind, v: { ...EMPTY, classroomId: classFilter || (classes.length === 1 ? classes[0].id : "") } });

  if (classes.length === 0) {
    return (
      <EmptyState
        icon={School}
        title="Create a class first"
        description="Assignments are given to a class. Create one in My Classes and add your learners."
        action={
          <Button asChild>
            <Link href="/classes">Go to My Classes</Link>
          </Button>
        }
      />
    );
  }

  const meta = edit ? KINDS.find((k) => k.kind === edit.kind)! : null;
  const classMaterials = edit ? materials.filter((m) => m.classroomId === edit.v.classroomId) : [];
  const wordCount = edit?.kind === "VOCABULARY" ? countWords(edit.v.wordsText) : 0;

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as Kind)}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <TabsList className="max-w-full shrink-0">
          {KINDS.map(({ kind, label, icon: Icon }) => (
            <TabsTrigger key={kind} value={kind}>
              <Icon /> {label}
              <span className="text-muted-foreground tabular-nums">{visible.filter((a) => a.kind === kind).length}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="flex w-full gap-2 sm:w-auto">
          <NativeSelect aria-label="Filter by class" value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="min-w-0 flex-1 sm:w-52 sm:flex-none">
            <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
          <Button variant="outline" onClick={() => openAi()} className="shrink-0">
            <Sparkles /> <span className="hidden sm:inline">Generate with AI</span>
            <span className="sm:hidden">AI</span>
          </Button>
          <Button onClick={() => openNew(tab)} className="shrink-0">
            <Plus /> <span className="hidden sm:inline">Assign {KINDS.find((k) => k.kind === tab)!.one}</span>
            <span className="sm:hidden">New</span>
          </Button>
        </div>
      </div>

      <AiAssignDialog open={aiOpen} onOpenChange={setAiOpen} classes={classes} defaultClassId={aiClass} aiReady={aiReady} />

      {KINDS.map(({ kind, one, icon, learnerPage }) => {
        const list = visible.filter((a) => a.kind === kind);
        return (
          <TabsContent key={kind} value={kind}>
            {list.length === 0 ? (
              <EmptyState
                icon={icon}
                title={`No ${one} assigned yet`}
                description={`Everyone in the class gets their own copy on their ${learnerPage} page, and you can follow who has finished it here.`}
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {kind === "VOCABULARY" && (
                      <Button variant="outline" onClick={() => openAi()}>
                        <Sparkles /> Generate with AI
                      </Button>
                    )}
                    <Button onClick={() => openNew(kind)}>
                      <Plus /> Assign {one}
                    </Button>
                  </div>
                }
              />
            ) : (
              <div className="kt-stagger grid gap-3 xl:grid-cols-2">
                {list.map((a) => (
                  <AssignmentCard key={a.id} a={a} onEdit={() => setEdit({ id: a.id, kind: a.kind, v: fromRow(a) })} />
                ))}
              </div>
            )}
          </TabsContent>
        );
      })}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent wide>
          <DialogHeader>
            <DialogTitle>{edit?.id ? `Edit ${meta?.one}` : `Assign ${meta?.one}`}</DialogTitle>
            <DialogDescription>
              {edit?.id
                ? "Changes reach every learner's copy. Their own progress is kept."
                : `Every learner in the class gets it on their ${meta?.learnerPage} page and a notification. Learners who join later get it too.`}
            </DialogDescription>
          </DialogHeader>
          {edit && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const payload = { ...edit.v, kind: edit.kind, totalPages: edit.v.totalPages ? Number(edit.v.totalPages) : null };
                if (edit.id) void run(() => updateAssignmentAction(edit.id!, payload), { onSuccess: () => setEdit(null) });
                else void run(() => createAssignmentAction(payload), { onSuccess: () => setEdit(null) });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Class" htmlFor="as-class">
                  <NativeSelect id="as-class" value={edit.v.classroomId} onChange={(e) => set("classroomId", e.target.value)} disabled={!!edit.id} required placeholder="Choose a class">
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.members} learner{c.members === 1 ? "" : "s"})
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label={edit.kind === "BOOK" ? "Finish by (optional)" : "Due date (optional)"} htmlFor="as-due">
                  <Input id="as-due" type="date" value={edit.v.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
                </Field>
              </div>
              <Field label={edit.kind === "BOOK" ? "Book title" : edit.kind === "VOCABULARY" ? "List name" : "Title"} htmlFor="as-title">
                <Input
                  id="as-title"
                  value={edit.v.title}
                  onChange={(e) => set("title", e.target.value)}
                  required
                  placeholder={edit.kind === "BOOK" ? "Oxford Bookworms: The Last Sherlock Holmes Story" : edit.kind === "VOCABULARY" ? "Unit 3 — Travel words" : "Workbook p.24, exercises 1–4"}
                />
              </Field>
              {edit.kind === "BOOK" && (
                <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                  <Field label="Author" htmlFor="as-author">
                    <Input id="as-author" value={edit.v.author} onChange={(e) => set("author", e.target.value)} />
                  </Field>
                  <Field label="Pages" htmlFor="as-pages">
                    <Input id="as-pages" type="number" min={1} value={edit.v.totalPages} onChange={(e) => set("totalPages", e.target.value)} />
                  </Field>
                </div>
              )}
              {edit.kind === "HOMEWORK" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Priority" htmlFor="as-priority">
                    <NativeSelect id="as-priority" value={edit.v.priority} onChange={(e) => set("priority", e.target.value as Priority)}>
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label="Attach material" htmlFor="as-material" hint={edit.v.classroomId && !classMaterials.length ? "Upload materials for this class in Materials." : undefined}>
                    <NativeSelect id="as-material" value={edit.v.materialId} onChange={(e) => set("materialId", e.target.value)} disabled={!classMaterials.length}>
                      <option value="">None</option>
                      {classMaterials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
              )}
              {edit.kind === "VOCABULARY" && (
                <AiListHelper
                  defaultTopic={edit.v.title}
                  defaultLevel={toCefr(classes.find((c) => c.id === edit.v.classroomId)?.levelCode)}
                  aiReady={aiReady}
                  onWords={(lines) => set("wordsText", edit.v.wordsText.trim() ? `${edit.v.wordsText.trim()}
${lines}` : lines)}
                />
              )}
              {edit.kind === "VOCABULARY" && (
                <Field label={`Words${wordCount ? ` (${wordCount})` : ""}`} htmlFor="as-words" hint="One word per line: word - meaning - example. The meaning and example are optional.">
                  <Textarea
                    id="as-words"
                    value={edit.v.wordsText}
                    onChange={(e) => set("wordsText", e.target.value)}
                    className="min-h-40 font-mono text-[13px]"
                    placeholder={"luggage - hành lý - I lost my luggage at the airport.\nboarding pass - thẻ lên máy bay\ndelay - sự trì hoãn"}
                    required
                  />
                </Field>
              )}
              <Field label={edit.kind === "HOMEWORK" ? "Instructions" : "Note for learners (optional)"} htmlFor="as-desc">
                <Textarea id="as-desc" value={edit.v.description} onChange={(e) => set("description", e.target.value)} className="min-h-20" />
              </Field>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEdit(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={pending}>
                  {edit.id ? "Save changes" : "Assign to class"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}
