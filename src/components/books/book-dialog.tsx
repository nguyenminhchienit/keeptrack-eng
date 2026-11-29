"use client";

import { useEffect, useState } from "react";
import { BookOpen, School, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, ConfirmDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { EmptyState, Field, NativeSelect } from "@/components/ui/misc";
import { Progress, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { FileUploadButton } from "@/components/ui/file-upload";
import { useAction } from "@/hooks/use-action";
import { BOOK_STATUSES, BOOK_STATUS_LABELS, type BookStatus } from "@/lib/constants";
import { formatDateKey } from "@/lib/dates";
import { percent } from "@/lib/utils";
import { addReadingNoteAction, createBookAction, deleteBookAction, deleteReadingNoteAction, logReadingAction, updateBookAction } from "@/features/books/actions";
import type { BookRow } from "@/features/books/queries";

export interface BookDraft {
  book?: BookRow;
  slotNumber?: number | null;
}

export function BookCover({ book, className = "" }: { book: Pick<BookRow, "title" | "coverUrl" | "author">; className?: string }) {
  if (book.coverUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={book.coverUrl} alt={`Cover of ${book.title}`} className={`aspect-[2/3] w-full rounded-lg border object-cover ${className}`} />;
  }
  return (
    <div className={`flex aspect-[2/3] w-full flex-col justify-between rounded-lg border bg-gradient-to-br from-foreground/[0.07] to-foreground/[0.02] p-3 ${className}`}>
      <BookOpen className="size-4 text-primary" />
      <div>
        <p className="line-clamp-3 text-xs font-semibold leading-tight">{book.title}</p>
        {book.author && <p className="mt-1 line-clamp-1 text-[10px] text-muted-foreground">{book.author}</p>}
      </div>
    </div>
  );
}

export function BookDialog({
  draft,
  onClose,
  slotCount,
  takenSlots,
  today,
}: {
  draft: BookDraft | null;
  onClose: () => void;
  slotCount: number;
  takenSlots: Map<number, string>;
  today: string;
}) {
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent wide>
        {draft && <BookBody key={draft.book?.id ?? `new-${draft.slotNumber ?? ""}`} draft={draft} onClose={onClose} slotCount={slotCount} takenSlots={takenSlots} today={today} />}
      </DialogContent>
    </Dialog>
  );
}

function BookBody({ draft, onClose, slotCount, takenSlots, today }: { draft: BookDraft; onClose: () => void; slotCount: number; takenSlots: Map<number, string>; today: string }) {
  const book = draft.book;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{book ? book.title : "Add a book"}</DialogTitle>
      </DialogHeader>
      {book ? (
        <Tabs defaultValue="details">
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="progress">Progress</TabsTrigger>
            <TabsTrigger value="notes">Notes ({book.notes.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="details">
            {book.assigned && (
              <div className="mb-4 rounded-2xl border bg-muted/40 p-3 text-xs text-muted-foreground">
                <p className="flex items-center gap-1.5 font-medium text-foreground">
                  <School className="size-3.5" /> Assigned by {book.assigned.teacher} · {book.assigned.className}
                </p>
                <p className="mt-1">
                  {book.assigned.dueDate ? `Finish by ${formatDateKey(book.assigned.dueDate, "MMM d")}. ` : ""}Title, author and pages come from your teacher; update your status and pages read as you go.
                </p>
              </div>
            )}
            <DetailsForm book={book} slotNumber={book.slotNumber} onClose={onClose} slotCount={slotCount} takenSlots={takenSlots} today={today} />
          </TabsContent>
          <TabsContent value="progress">
            <ProgressPanel book={book} />
          </TabsContent>
          <TabsContent value="notes">
            <NotesPanel book={book} />
          </TabsContent>
        </Tabs>
      ) : (
        <DetailsForm slotNumber={draft.slotNumber ?? null} onClose={onClose} slotCount={slotCount} takenSlots={takenSlots} today={today} />
      )}
    </>
  );
}

function DetailsForm({
  book,
  slotNumber,
  onClose,
  slotCount,
  takenSlots,
  today,
}: {
  book?: BookRow;
  slotNumber: number | null;
  onClose: () => void;
  slotCount: number;
  takenSlots: Map<number, string>;
  today: string;
}) {
  const { pending, run } = useAction();
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [coverUrl, setCoverUrl] = useState(book?.coverUrl ?? "");
  const [description, setDescription] = useState(book?.description ?? "");
  const [status, setStatus] = useState<BookStatus>((book?.status as BookStatus) ?? (slotNumber ? "READING" : "WANT_TO_READ"));
  const [currentPage, setCurrentPage] = useState(String(book?.currentPage ?? 0));
  const [totalPages, setTotalPages] = useState(book?.totalPages ? String(book.totalPages) : "");
  const [slot, setSlot] = useState(slotNumber ? String(slotNumber) : "");
  const [date, setDate] = useState(book?.completedDate ?? today);

  useEffect(() => {
    if (status === "COMPLETED" && totalPages) setCurrentPage(totalPages);
  }, [status, totalPages]);

  const pct = totalPages ? percent(Number(currentPage || 0), Number(totalPages)) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title,
      author,
      coverUrl,
      description,
      status,
      currentPage: Number(currentPage || 0),
      totalPages: totalPages ? Number(totalPages) : null,
      slotNumber: slot ? Number(slot) : null,
      completedDate: status === "COMPLETED" ? date : null,
    };
    if (book) void run(() => updateBookAction(book.id, payload), { onSuccess: onClose });
    else void run(() => createBookAction(payload), { onSuccess: onClose });
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <div className="mx-auto w-28 space-y-2 sm:w-full">
          <BookCover book={{ title: title || "Untitled", author, coverUrl: coverUrl || null }} />
          <div className="flex flex-wrap justify-center gap-1">
            <FileUploadButton label="Cover" onUploaded={setCoverUrl} />
            {coverUrl && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setCoverUrl("")}>
                Remove
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="b-title">
              <Input id="b-title" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus={!book} disabled={!!book?.assigned} />
            </Field>
            <Field label="Author" htmlFor="b-author">
              <Input id="b-author" value={author} onChange={(e) => setAuthor(e.target.value)} disabled={!!book?.assigned} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status" htmlFor="b-status">
              <NativeSelect id="b-status" value={status} onChange={(e) => setStatus(e.target.value as BookStatus)}>
                {BOOK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {BOOK_STATUS_LABELS[s]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Keep-Track Sheet cell" htmlFor="b-slot" hint={slotCount ? undefined : "This level has no Books section."}>
              <NativeSelect id="b-slot" value={slot} onChange={(e) => setSlot(e.target.value)} disabled={!slotCount}>
                <option value="">Not on sheet</option>
                {Array.from({ length: slotCount }, (_, i) => i + 1).map((n) => {
                  const owner = takenSlots.get(n);
                  const taken = !!owner && n !== book?.slotNumber;
                  return (
                    <option key={n} value={n} disabled={taken}>
                      Cell {n}
                      {taken ? ` — ${owner}` : ""}
                    </option>
                  );
                })}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Current page" htmlFor="b-cur">
              <Input id="b-cur" type="number" min={0} value={currentPage} onChange={(e) => setCurrentPage(e.target.value)} />
            </Field>
            <Field label="Total pages" htmlFor="b-total">
              <Input id="b-total" type="number" min={1} value={totalPages} onChange={(e) => setTotalPages(e.target.value)} disabled={!!book?.assigned} />
            </Field>
            <Field label="Completed on" htmlFor="b-date" className="col-span-2 sm:col-span-1">
              <Input id="b-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} disabled={status !== "COMPLETED"} />
            </Field>
          </div>
          {pct !== null && (
            <div className="flex items-center gap-3">
              <Progress value={pct} className="h-1.5" />
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{pct}%</span>
            </div>
          )}
          <Field label="Cover image URL" htmlFor="b-cover">
            <Input id="b-cover" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://… or upload" />
          </Field>
          <Field label="Description" htmlFor="b-desc">
            <Textarea id="b-desc" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!!book?.assigned} />
          </Field>
        </div>
      </div>
      <DialogFooter className="sm:justify-between">
        {book && !book.assigned ? (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                <Trash2 /> Delete book
              </Button>
            }
            title="Delete this book?"
            description="It is removed from your library and from its Keep-Track Sheet cell."
            confirmLabel="Delete"
            onConfirm={async () => void (await run(() => deleteBookAction(book.id), { onSuccess: onClose }))}
          />
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {book ? "Save" : "Add book"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ProgressPanel({ book }: { book: BookRow }) {
  const { pending, run } = useAction();
  const [toPage, setToPage] = useState(String(book.currentPage));
  const [minutes, setMinutes] = useState("");
  const pct = book.totalPages ? percent(book.currentPage, book.totalPages) : null;
  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-3">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">
            Page {book.currentPage}
            {book.totalPages ? ` of ${book.totalPages}` : ""}
          </span>
          {pct !== null && <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>}
        </div>
        {pct !== null && <Progress value={pct} className="h-1.5" />}
        <p className="mt-2 text-xs text-muted-foreground">
          {book.startedDate ? `Started ${formatDateKey(book.startedDate)}` : "Not started yet"}
          {book.completedDate ? ` · Completed ${formatDateKey(book.completedDate)}` : ""}
        </p>
      </div>
      <form
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => logReadingAction({ bookId: book.id, toPage: Number(toPage || 0), minutes: minutes ? Number(minutes) : null }), {
            onSuccess: (finished) => {
              setMinutes("");
              if (finished) setToPage(String(book.totalPages ?? toPage));
            },
          });
        }}
      >
        <Field label="I'm now on page" htmlFor="log-page" className="flex-1">
          <Input id="log-page" type="number" min={0} max={book.totalPages ?? undefined} value={toPage} onChange={(e) => setToPage(e.target.value)} required />
        </Field>
        <Field label="Minutes read (optional)" htmlFor="log-min" className="flex-1">
          <Input id="log-min" type="number" min={0} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </Field>
        <Button type="submit" loading={pending}>
          Log reading
        </Button>
      </form>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reading history</p>
        {book.readingSessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reading sessions logged yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {book.readingSessions.map((r) => (
              <li key={r.id} className="flex items-center justify-between px-3 py-2">
                <span>{formatDateKey(r.localDate)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  p. {r.fromPage} → {r.toPage} (+{Math.max(0, r.toPage - r.fromPage)})
                  {r.minutes ? ` · ${r.minutes} min` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function NotesPanel({ book }: { book: BookRow }) {
  const { pending, run } = useAction();
  const [content, setContent] = useState("");
  const [page, setPage] = useState("");
  return (
    <div className="space-y-4">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => addReadingNoteAction({ bookId: book.id, content, page: page ? Number(page) : null }), {
            onSuccess: () => {
              setContent("");
              setPage("");
            },
          });
        }}
      >
        <Textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="New words, quotes, thoughts…" required aria-label="Note" />
        <div className="flex gap-2">
          <Input type="number" min={0} value={page} onChange={(e) => setPage(e.target.value)} placeholder="Page (optional)" className="w-40" aria-label="Page" />
          <Button type="submit" loading={pending} className="ml-auto">
            Add note
          </Button>
        </div>
      </form>
      {book.notes.length === 0 ? (
        <EmptyState icon={BookOpen} title="No notes yet" className="py-8" />
      ) : (
        <ul className="space-y-2">
          {book.notes.map((n) => (
            <li key={n.id} className="group rounded-lg border p-3 text-sm">
              <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {n.page !== null ? `Page ${n.page} · ` : ""}
                  {new Date(n.createdAt).toLocaleDateString()}
                </span>
                <Button size="icon-sm" variant="ghost" className="size-7 text-destructive hover:text-destructive" aria-label="Delete note" onClick={() => void run(() => deleteReadingNoteAction(n.id))}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <p className="whitespace-pre-wrap">{n.content}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
