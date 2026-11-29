"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, ArchiveRestore, Copy, FilePen, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { createDraftVersionAction, duplicateTemplateAction, setTemplateArchivedAction, updateTemplateMetaAction } from "@/features/admin/templates-actions";

export function TemplateHeaderActions({ id, name, description, status }: { id: string; name: string; description: string; status: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(name);
  const [d, setD] = useState(description);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil /> Rename
      </Button>
      <Button variant="outline" size="sm" loading={pending} onClick={() => void run(() => duplicateTemplateAction(id), { onSuccess: (nid) => nid && router.push(`/admin/templates/${nid}`) })}>
        <Copy /> Duplicate
      </Button>
      {status === "ACTIVE" ? (
        <Button variant="ghost" size="sm" onClick={() => void run(() => setTemplateArchivedAction(id, true))}>
          <Archive /> Archive
        </Button>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => void run(() => setTemplateArchivedAction(id, false))}>
          <ArchiveRestore /> Restore
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Template details</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => updateTemplateMetaAction(id, { name: n, description: d }), { onSuccess: () => setOpen(false) });
            }}
          >
            <Field label="Name" htmlFor="tm-name">
              <Input id="tm-name" value={n} onChange={(e) => setN(e.target.value)} required />
            </Field>
            <Field label="Description" htmlFor="tm-desc">
              <Textarea id="tm-desc" value={d} onChange={(e) => setD(e.target.value)} />
            </Field>
            <DialogFooter>
              <Button type="submit" loading={pending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CreateDraftButton({ templateId, fromVersionId, existingDraftId }: { templateId: string; fromVersionId: string; existingDraftId: string | null }) {
  const router = useRouter();
  const { pending, run } = useAction();
  if (existingDraftId) {
    return (
      <Button size="sm" onClick={() => router.push(`/admin/templates/${templateId}?version=${existingDraftId}`)}>
        <FilePen /> Open current draft
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      loading={pending}
      onClick={() => void run(() => createDraftVersionAction(templateId, fromVersionId), { onSuccess: (vid) => vid && router.push(`/admin/templates/${templateId}?version=${vid}`) })}
    >
      <FilePen /> Edit as new draft
    </Button>
  );
}
