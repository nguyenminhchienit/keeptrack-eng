"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { BookMarked, ChevronDown, Download, FolderOpen, FolderPlus, Layers, List, MoreHorizontal, Pencil, Plus, RotateCcw, School, Search, Sparkles, Trash2, Upload, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState, NativeSelect, type BadgeVariant } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { formatDateKey } from "@/lib/dates";
import { cn, splitList } from "@/lib/utils";
import { DIFFICULTIES } from "@/lib/constants";
import { addToCollectionAction, deleteVocabularyAction, removeFromCollectionAction, resetVocabularyProgressAction } from "@/features/vocabulary/actions";
import { formatInterval, isMastered } from "@/features/vocabulary/sm2";
import type { CollectionListItem, VocabularyListItem } from "@/features/vocabulary/queries";
import { VocabularyFormDialog } from "./vocab-form-dialog";
import { ImportDialog } from "./import-dialog";
import { CollectionsPanel } from "./collections-panel";
import { GenerateVocabularyDialog } from "./generate-dialog";
import { Flashcards } from "./flashcards";
import { speak } from "./flip-card";

type Status = "all" | "new" | "due" | "learning" | "mastered";
type Sort = "newest" | "az" | "next";

function reviewStatus(v: VocabularyListItem, now: number): { key: Exclude<Status, "all">; label: string; variant: BadgeVariant } {
  if (!v.nextReviewAt) return { key: "new", label: "New", variant: "sky" };
  const at = new Date(v.nextReviewAt).getTime();
  if (at <= now) return { key: "due", label: "Due", variant: "warning" };
  if (isMastered(v.intervalDays)) return { key: "mastered", label: "Mastered", variant: "success" };
  const days = Math.max(1, Math.ceil((at - now) / 86_400_000));
  return { key: "learning", label: `In ${formatInterval(days)}`, variant: "outline" };
}

const DIFF_VARIANT: Record<string, BadgeVariant> = { EASY: "success", MEDIUM: "secondary", HARD: "destructive" };

export function VocabularyView({
  items,
  collections,
  levels,
  currentLevelId,
  aiReady,
}: {
  items: VocabularyListItem[];
  collections: CollectionListItem[];
  levels: { id: string; code: string; name: string }[];
  currentLevelId: string | null;
  aiReady: boolean;
}) {
  const [tab, setTab] = useState("list");
  const [q, setQ] = useState("");
  const [level, setLevel] = useState<string>(currentLevelId ?? "all");
  const [tag, setTag] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [collection, setCollection] = useState("all");
  const [status, setStatus] = useState<Status>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<VocabularyListItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const { run } = useAction();
  // Captured once per render pass; good enough for status badges.
  const [now] = useState(() => Date.now());

  const allTags = useMemo(() => [...new Set(items.flatMap((i) => splitList(i.tags)))].sort((a, b) => a.localeCompare(b)), [items]);
  const levelName = useMemo(() => new Map(levels.map((l) => [l.id, l.code])), [levels]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = items.filter((v) => {
      if (level !== "all" && v.levelId !== level) return false;
      if (difficulty !== "all" && v.difficulty !== difficulty) return false;
      if (collection !== "all" && !v.collectionIds.includes(collection)) return false;
      if (tag !== "all" && !splitList(v.tags).includes(tag)) return false;
      if (status !== "all" && reviewStatus(v, now).key !== status) return false;
      if (term) {
        const hay = [v.word, v.vietnameseMeaning, v.definition, v.example, v.tags, v.synonyms].join(" ").toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
    return out.sort((a, b) => {
      if (sort === "az") return a.word.localeCompare(b.word);
      if (sort === "next") {
        const ax = a.nextReviewAt ? new Date(a.nextReviewAt).getTime() : -1;
        const bx = b.nextReviewAt ? new Date(b.nextReviewAt).getTime() : -1;
        return ax - bx;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [items, q, level, difficulty, collection, tag, status, sort, now]);

  const filtersActive = q || tag !== "all" || difficulty !== "all" || collection !== "all" || status !== "all" || level !== (currentLevelId ?? "all");
  const clearFilters = () => {
    setQ("");
    setTag("all");
    setDifficulty("all");
    setCollection("all");
    setStatus("all");
    setLevel(currentLevelId ?? "all");
  };

  const exportHref = (format: "csv" | "json") => {
    const p = new URLSearchParams({ format });
    if (level !== "all") p.set("levelId", level);
    if (collection !== "all") p.set("collectionId", collection);
    return `/api/vocabulary/export?${p}`;
  };

  const deckLabel = collection !== "all" ? collections.find((c) => c.id === collection)?.name ?? "Collection" : filtersActive ? "Filtered words" : "All words";
  const counts = useMemo(() => {
    const c = { new: 0, due: 0, mastered: 0 };
    for (const v of items) {
      if (level !== "all" && v.levelId !== level) continue;
      const s = reviewStatus(v, now).key;
      if (s === "new") c.new++;
      if (s === "due") c.due++;
      if (s === "mastered") c.mastered++;
    }
    return c;
  }, [items, level, now]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus /> Add word
        </Button>
        <Button variant="outline" onClick={() => setGenerateOpen(true)}>
          <Sparkles /> Generate with AI
        </Button>
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload /> Import
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              <Download /> Export <ChevronDown className="opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Uses current level & collection filter</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <a href={exportHref("csv")} download>
                Export CSV
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={exportHref("json")} download>
                Export JSON
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="secondary" asChild className="ml-auto">
          <Link href="/spaced-repetition?tab=review">
            <RotateCcw /> Review due ({counts.due})
          </Link>
        </Button>
      </div>

      {collections.some((c) => c.assigned) && (
        <section className="mb-5 rounded-2xl border bg-card p-4 shadow-soft">
          <p className="mb-3 flex items-center gap-1.5 text-[13px] font-medium">
            <School className="size-4" /> From your teacher
          </p>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {collections
              .filter((c) => c.assigned)
              .map((c) => (
                <div key={c.id} className="flex items-center gap-3 rounded-xl border px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.assigned!.className} · {c.count} words{c.assigned!.dueDate ? ` · due ${formatDateKey(c.assigned!.dueDate, "MMM d")}` : ""}
                    </p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`View words in ${c.name}`}
                    onClick={() => {
                      setCollection(c.id);
                      setLevel("all");
                      setTab("list");
                    }}
                  >
                    <FolderOpen />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!c.count}
                    onClick={() => {
                      setCollection(c.id);
                      setLevel("all");
                      setTab("flashcards");
                    }}
                  >
                    <Layers /> Study
                  </Button>
                </div>
              ))}
          </div>
        </section>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="list">
            <List /> Word list
          </TabsTrigger>
          <TabsTrigger value="flashcards">
            <Layers /> Flashcards
          </TabsTrigger>
          <TabsTrigger value="collections">
            <FolderPlus /> Collections ({collections.length})
          </TabsTrigger>
        </TabsList>

        {tab !== "collections" && (
          <div className="mt-4 space-y-2 rounded-xl border bg-card p-3">
            <div className="flex flex-col gap-2 lg:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search words, meanings, examples…" className="pl-8" aria-label="Search vocabulary" />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
                <NativeSelect value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Filter by level" className="lg:w-32">
                  <option value="all">All levels</option>
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </NativeSelect>
                <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label="Filter by review status" className="lg:w-32">
                  <option value="all">Any status</option>
                  <option value="new">New ({counts.new})</option>
                  <option value="due">Due ({counts.due})</option>
                  <option value="learning">Learning</option>
                  <option value="mastered">Mastered ({counts.mastered})</option>
                </NativeSelect>
                <NativeSelect value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Filter by difficulty" className="lg:w-32">
                  <option value="all">Any difficulty</option>
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d[0] + d.slice(1).toLowerCase()}
                    </option>
                  ))}
                </NativeSelect>
                <NativeSelect value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Filter by tag" className="lg:w-32">
                  <option value="all">Any tag</option>
                  {allTags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </NativeSelect>
                <NativeSelect value={collection} onChange={(e) => setCollection(e.target.value)} aria-label="Filter by collection" className="lg:w-36">
                  <option value="all">All collections</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
                <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort" className="lg:w-32">
                  <option value="newest">Newest</option>
                  <option value="az">A → Z</option>
                  <option value="next">Next review</option>
                </NativeSelect>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                {filtered.length} of {items.length} word(s)
              </span>
              {filtersActive && (
                <button className="inline-flex cursor-pointer items-center gap-1 text-primary hover:underline" onClick={clearFilters}>
                  <X className="size-3" /> Clear filters
                </button>
              )}
              {collections.length > 0 && filtered.length > 0 && tab === "list" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="ml-auto inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline">
                      <FolderPlus className="size-3.5" /> Add {filtered.length} to collection
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {collections.map((c) => (
                      <DropdownMenuItem
                        key={c.id}
                        onSelect={() =>
                          void run(
                            () =>
                              addToCollectionAction(
                                c.id,
                                filtered.map((f) => f.id),
                              ),
                            { success: false, onSuccess: (n) => toast.success(`${n ?? 0} word(s) added to ${c.name}`) },
                          )
                        }
                      >
                        {c.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        )}

        <TabsContent value="list">
          {items.length === 0 ? (
            <EmptyState
              icon={BookMarked}
              title="Your vocabulary list is empty"
              description="Add words you meet in class, books and podcasts — or import a CSV."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus /> Add your first word
                </Button>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState icon={Search} title="No words match these filters" action={<Button size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>} />
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {filtered.map((v) => {
                const st = reviewStatus(v, now);
                const open = expanded === v.id;
                return (
                  <li key={v.id}>
                    <div className="flex items-start gap-3 px-3 py-3 sm:px-4">
                      <button
                        className="min-w-0 flex-1 cursor-pointer text-left"
                        onClick={() => setExpanded(open ? null : v.id)}
                        aria-expanded={open}
                      >
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          <span className="font-semibold">{v.word}</span>
                          {v.pronunciation && <span className="font-mono text-xs text-muted-foreground">{v.pronunciation}</span>}
                          {v.partOfSpeech && <Badge variant="secondary">{v.partOfSpeech}</Badge>}
                          {v.levelId && levelName.get(v.levelId) && <Badge variant="outline">{levelName.get(v.levelId)}</Badge>}
                        </div>
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">
                          {[v.vietnameseMeaning, v.definition].filter(Boolean).join(" — ") || "No meaning yet"}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge variant={DIFF_VARIANT[v.difficulty] ?? "secondary"} className="hidden sm:inline-flex">
                          {v.difficulty[0] + v.difficulty.slice(1).toLowerCase()}
                        </Badge>
                        <Badge variant={st.variant}>{st.label}</Badge>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${v.word}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => speak(v.word)}>
                              <Volume2 /> Pronounce
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => {
                                setEditing(v);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil /> Edit
                            </DropdownMenuItem>
                            {v.nextReviewAt && (
                              <DropdownMenuItem onSelect={() => void run(() => resetVocabularyProgressAction(v.id))}>
                                <RotateCcw /> Reset review progress
                              </DropdownMenuItem>
                            )}
                            {collection !== "all" && (
                              <DropdownMenuItem onSelect={() => void run(() => removeFromCollectionAction(collection, v.id))}>
                                <X /> Remove from this collection
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem destructive onSelect={() => void run(() => deleteVocabularyAction(v.id))}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    {open && (
                      <div className="grid gap-3 border-t bg-muted/30 px-4 py-3 text-sm sm:grid-cols-2">
                        <Detail label="Vietnamese meaning" value={v.vietnameseMeaning} />
                        <Detail label="English definition" value={v.definition} />
                        <Detail label="Example" value={v.example} italic />
                        <Detail label="Synonyms" value={v.synonyms} />
                        <Detail label="Antonyms" value={v.antonyms} />
                        <Detail label="Tags" value={splitList(v.tags).map((t) => `#${t}`).join(" ")} />
                        <Detail label="Notes" value={v.notes} />
                        <Detail
                          label="Review"
                          value={
                            v.lastReviewedAt
                              ? `${v.repetitions} successful review(s) · interval ${formatInterval(v.intervalDays)} · ease ${v.easeFactor.toFixed(2)}${v.lapses ? ` · ${v.lapses} lapse(s)` : ""}`
                              : "Not reviewed yet"
                          }
                        />
                        <div className="flex gap-2 sm:col-span-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditing(v);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil /> Edit
                          </Button>
                          <ConfirmDialog
                            trigger={
                              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
                                <Trash2 /> Delete
                              </Button>
                            }
                            title={`Delete "${v.word}"?`}
                            description="The word and its review schedule will be removed from your list."
                            confirmLabel="Delete"
                            onConfirm={async () => void (await run(() => deleteVocabularyAction(v.id)))}
                          />
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="flashcards">
          <Flashcards cards={filtered} deckLabel={deckLabel} />
        </TabsContent>

        <TabsContent value="collections">
          <CollectionsPanel
            collections={collections}
            onOpen={(id) => {
              setCollection(id);
              setLevel("all");
              setTab("list");
            }}
            onStudy={(id) => {
              setCollection(id);
              setLevel("all");
              setTab("flashcards");
            }}
          />
        </TabsContent>
      </Tabs>

      <VocabularyFormDialog open={formOpen} onOpenChange={setFormOpen} item={editing} levels={levels} collections={collections} defaultLevelId={currentLevelId} />
      <GenerateVocabularyDialog open={generateOpen} onOpenChange={setGenerateOpen} levels={levels} defaultLevelId={currentLevelId} aiReady={aiReady} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} levels={levels} collections={collections} defaultLevelId={currentLevelId} />
    </>
  );
}

function Detail({ label, value, italic }: { label: string; value: string | null | undefined; italic?: boolean }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5", italic && "italic", !value && "text-muted-foreground")}>{value || "—"}</p>
    </div>
  );
}
