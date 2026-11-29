"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { format } from "date-fns";
import { Archive, ArchiveRestore, Copy, LayoutTemplate, MoreHorizontal, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, EmptyState, Field, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { createTemplateAction, duplicateTemplateAction, setTemplateArchivedAction } from "@/features/admin/templates-actions";

export interface TemplateRow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  createdAt: string;
  versions: number;
  published: { version: number; cells: number; sections: number } | null;
  hasDraft: boolean;
  levels: string[];
  enrollments: number;
}

export function TemplatesList({ rows }: { rows: TemplateRow[] }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState<"original" | "blank">("original");

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button
          onClick={() => {
            setName("");
            setDescription("");
            setStart("original");
            setCreateOpen(true);
          }}
        >
          <Plus /> New template
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={LayoutTemplate} title="No templates" description="Templates define the numbered sections of a level's Keep-Track Sheet." />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <THead>
              <TR>
                <TH>Template</TH>
                <TH>Status</TH>
                <TH className="hidden md:table-cell">Published</TH>
                <TH className="hidden sm:table-cell">Used by</TH>
                <TH className="hidden lg:table-cell">Created</TH>
                <TH className="w-10" />
              </TR>
            </THead>
            <TBody>
              {rows.map((t) => (
                <TR key={t.id}>
                  <TD>
                    <Link href={`/admin/templates/${t.id}`} className="font-medium hover:text-primary">
                      {t.name}
                    </Link>
                    {t.description && <p className="line-clamp-1 max-w-md text-xs text-muted-foreground">{t.description}</p>}
                  </TD>
                  <TD>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={t.status === "ACTIVE" ? "success" : "outline"}>{t.status.toLowerCase()}</Badge>
                      {t.hasDraft && <Badge variant="warning">draft</Badge>}
                    </div>
                  </TD>
                  <TD className="hidden text-sm md:table-cell">
                    {t.published ? (
                      <>
                        v{t.published.version} <span className="text-xs text-muted-foreground">· {t.published.sections} sections · {t.published.cells} cells</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">Not published</span>
                    )}
                  </TD>
                  <TD className="hidden sm:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {t.levels.length ? t.levels.map((l) => <Badge key={l} variant="secondary">{l}</Badge>) : <span className="text-xs text-muted-foreground">No levels</span>}
                    </div>
                    <span className="text-xs text-muted-foreground">{t.enrollments} enrollment(s)</span>
                  </TD>
                  <TD className="hidden text-xs text-muted-foreground lg:table-cell">{format(new Date(t.createdAt), "MMM d, yyyy")}</TD>
                  <TD>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${t.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => router.push(`/admin/templates/${t.id}`)}>
                          <Pencil /> Open editor
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() =>
                            void run(() => duplicateTemplateAction(t.id), {
                              onSuccess: (id) => id && router.push(`/admin/templates/${id}`),
                            })
                          }
                        >
                          <Copy /> Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {t.status === "ACTIVE" ? (
                          <DropdownMenuItem onSelect={() => void run(() => setTemplateArchivedAction(t.id, true))}>
                            <Archive /> Archive
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={() => void run(() => setTemplateArchivedAction(t.id, false))}>
                            <ArchiveRestore /> Restore
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New level template</DialogTitle>
            <DialogDescription>Starts as a draft. Publish it when the structure is ready.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => createTemplateAction({ name, description, start }), {
                onSuccess: (id) => {
                  setCreateOpen(false);
                  if (id) router.push(`/admin/templates/${id}`);
                },
              });
            }}
          >
            <Field label="Name" htmlFor="tpl-name">
              <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="B1 Keep-Track Sheet" />
            </Field>
            <Field label="Description" htmlFor="tpl-desc">
              <Textarea id="tpl-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-16" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["original", "Original sheet (267 cells)"],
                  ["blank", "Blank (one section)"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setStart(v)}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${start === v ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <DialogFooter>
              <Button type="submit" loading={pending}>
                Create template
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
