"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookCheck, BookOpen, BookOpenText, Bookmark, LayoutGrid, List, Plus, School, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR, type BadgeVariant } from "@/components/ui/misc";
import { Progress, Tabs, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { BOOK_STATUS_LABELS, type BookStatus } from "@/lib/constants";
import { formatDateKey } from "@/lib/dates";
import { cn, percent } from "@/lib/utils";
import type { BookRow, BooksData } from "@/features/books/queries";
import { BookCover, BookDialog, type BookDraft } from "./book-dialog";

const STATUS_VARIANT: Record<string, BadgeVariant> = { WANT_TO_READ: "outline", READING: "default", COMPLETED: "success", PAUSED: "warning" };

function StatusBadge({ status }: { status: string }) {
  return <Badge variant={STATUS_VARIANT[status] ?? "outline"}>{BOOK_STATUS_LABELS[status as BookStatus] ?? status}</Badge>;
}

export function BooksView({ data, today, levelName }: { data: BooksData; today: string; levelName: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [filter, setFilter] = useState<"ALL" | "TEACHER" | BookStatus>("ALL");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [q, setQ] = useState("");
  const [draft, setDraftState] = useState<BookDraft | null>(null);
  const [openId, setOpenId] = useState<string | null>(params.get("book"));

  useEffect(() => {
    const id = params.get("book");
    if (id) setOpenId(id);
  }, [params]);

  const takenSlots = useMemo(() => {
    const m = new Map<number, string>();
    for (const b of data.books) if (b.slotNumber) m.set(b.slotNumber, b.title);
    return m;
  }, [data.books]);

  const bySlot = useMemo(() => new Map(data.books.filter((b) => b.slotNumber).map((b) => [b.slotNumber!, b])), [data.books]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return data.books.filter(
      (b) => (filter === "ALL" || (filter === "TEACHER" ? !!b.assigned : b.status === filter)) && (!term || `${b.title} ${b.author ?? ""}`.toLowerCase().includes(term)),
    );
  }, [data.books, filter, q]);

  const count = (s: BookStatus) => data.books.filter((b) => b.status === s).length;
  const slotsDone = data.books.filter((b) => b.slotNumber && b.slotNumber <= data.slotCount && b.status === "COMPLETED").length;

  // Re-resolve the open book from fresh data so the dialog never shows stale values.
  const openBook = openId ? data.books.find((b) => b.id === openId) : undefined;
  const activeDraft: BookDraft | null = openBook ? { book: openBook } : draft;
  const closeDialog = () => {
    setOpenId(null);
    setDraftState(null);
    if (params.get("book")) router.replace("/books", { scroll: false });
  };
  const open = (b: BookRow) => setOpenId(b.id);

  return (
    <div>
      <PageHeader
        title="My Books"
        description={`Your English reading library for ${levelName}.`}
        actions={
          <Button onClick={() => setDraftState({})}>
            <Plus /> Add book
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Currently reading" value={count("READING")} icon={BookOpenText} />
        <StatCard label="Want to read" value={count("WANT_TO_READ")} icon={Bookmark} accent="sky" />
        <StatCard label="Completed" value={count("COMPLETED")} icon={BookCheck} accent="success" />
        <StatCard label="Sheet progress" value={`${slotsDone}/${data.slotCount}`} icon={BookOpen} accent="violet" hint={`${percent(slotsDone, data.slotCount)}% of book cells completed`} />
      </div>

      {data.slotCount > 0 && (
        <section className="mb-6 rounded-xl border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{data.slotTitle} — Keep-Track Sheet</h2>
            <span className="text-xs text-muted-foreground">Tap an empty cell to add a book</span>
          </div>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-9 lg:grid-cols-[repeat(18,minmax(0,1fr))]">
            {Array.from({ length: data.slotCount }, (_, i) => i + 1).map((n) => {
              const b = bySlot.get(n);
              return (
                <button
                  key={n}
                  type="button"
                  title={b ? `${n}. ${b.title} — ${BOOK_STATUS_LABELS[b.status as BookStatus]}` : `Cell ${n}: empty`}
                  onClick={() => (b ? open(b) : setDraftState({ slotNumber: n }))}
                  className={cn(
                    "flex aspect-square cursor-pointer items-center justify-center rounded-md border text-[11px] font-semibold tabular-nums transition",
                    !b && "bg-cell text-muted-foreground hover:border-primary/50",
                    b?.status === "COMPLETED" && "border-cell-done bg-cell-done text-primary-foreground",
                    b?.status === "READING" && "border-primary/50 bg-primary/15 text-primary",
                    b && b.status !== "COMPLETED" && b.status !== "READING" && "border-primary/25 bg-accent text-accent-foreground",
                  )}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)} className="min-w-0 max-w-full">
          <TabsList>
            <TabsTrigger value="ALL">All ({data.books.length})</TabsTrigger>
            {data.books.some((b) => b.assigned) && (
              <TabsTrigger value="TEACHER">
                <School /> From teacher ({data.books.filter((b) => b.assigned).length})
              </TabsTrigger>
            )}
            <TabsTrigger value="READING">Currently Reading</TabsTrigger>
            <TabsTrigger value="WANT_TO_READ">Want to Read</TabsTrigger>
            <TabsTrigger value="COMPLETED">Completed</TabsTrigger>
            <TabsTrigger value="PAUSED">Paused</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex w-full gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search title or author…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search books" />
          </div>
          <div className="flex rounded-lg border bg-card p-0.5">
            <button onClick={() => setLayout("grid")} aria-pressed={layout === "grid"} aria-label="Grid view" className={cn("cursor-pointer rounded-md px-2.5", layout === "grid" ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>
              <LayoutGrid className="size-4" />
            </button>
            <button onClick={() => setLayout("list")} aria-pressed={layout === "list"} aria-label="List view" className={cn("cursor-pointer rounded-md px-2.5", layout === "list" ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>
              <List className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {data.books.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Your library is empty"
          description="Add the English books you're reading or want to read. Place them on your Keep-Track Sheet's book cells."
          action={
            <Button onClick={() => setDraftState({})}>
              <Plus /> Add book
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No books match" />
      ) : layout === "grid" ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {filtered.map((b) => {
            const pct = b.totalPages ? percent(b.currentPage, b.totalPages) : null;
            return (
              <button key={b.id} type="button" onClick={() => open(b)} className="group cursor-pointer text-left">
                <div className="relative transition group-hover:-translate-y-0.5">
                  <BookCover book={b} className="shadow-sm group-hover:shadow-md" />
                  {b.slotNumber && <span className="absolute left-1.5 top-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold shadow-sm">#{b.slotNumber}</span>}
                </div>
                <p className="mt-2 line-clamp-1 text-sm font-medium">{b.title}</p>
                <p className="line-clamp-1 text-xs text-muted-foreground">{b.author || "Unknown author"}</p>
                {b.assigned && (
                  <p className="mt-1 flex items-center gap-1 truncate text-[11px] font-medium" title={`Assigned by ${b.assigned.teacher}`}>
                    <School className="size-3 shrink-0" /> <span className="truncate">{b.assigned.className}</span>
                  </p>
                )}
                <div className="mt-1.5 flex items-center gap-2">
                  <StatusBadge status={b.status} />
                  {pct !== null && b.status !== "COMPLETED" && <span className="text-[11px] tabular-nums text-muted-foreground">{pct}%</span>}
                </div>
                {pct !== null && b.status === "READING" && <Progress value={pct} className="mt-1.5 h-1" />}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <THead>
              <TR>
                <TH>Title</TH>
                <TH className="hidden sm:table-cell">Author</TH>
                <TH>Status</TH>
                <TH className="hidden md:table-cell">Progress</TH>
                <TH className="hidden md:table-cell">Cell</TH>
                <TH className="hidden lg:table-cell">Completed</TH>
              </TR>
            </THead>
            <TBody>
              {filtered.map((b) => {
                const pct = b.totalPages ? percent(b.currentPage, b.totalPages) : null;
                return (
                  <TR key={b.id} className="cursor-pointer" onClick={() => open(b)}>
                    <TD className="font-medium">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {b.title}
                        {b.assigned && (
                          <Badge variant="ink" title={`Assigned by ${b.assigned.teacher}`}>
                            <School /> {b.assigned.className}
                          </Badge>
                        )}
                      </span>
                    </TD>
                    <TD className="hidden text-muted-foreground sm:table-cell">{b.author || "—"}</TD>
                    <TD>
                      <StatusBadge status={b.status} />
                    </TD>
                    <TD className="hidden md:table-cell">
                      {pct !== null ? (
                        <div className="flex w-36 items-center gap-2">
                          <Progress value={pct} className="h-1.5" />
                          <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">p. {b.currentPage}</span>
                      )}
                    </TD>
                    <TD className="hidden md:table-cell">{b.slotNumber ? `#${b.slotNumber}` : "—"}</TD>
                    <TD className="hidden text-muted-foreground lg:table-cell">{b.completedDate ? formatDateKey(b.completedDate) : "—"}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}

      <BookDialog draft={activeDraft} onClose={closeDialog} slotCount={data.slotCount} takenSlots={takenSlots} today={today} />
    </div>
  );
}
