"use client";

import { useMemo, useState } from "react";
import { RotateCcw, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { assignLevelAction, restoreEnrollmentAction, revokeEnrollmentAction } from "@/features/admin/users-actions";

export function AssignLevelForm({
  users,
  levels,
  defaultUserId,
  defaultLevelId,
}: {
  users: { id: string; label: string }[];
  levels: { id: string; label: string; disabled: boolean }[];
  defaultUserId?: string;
  defaultLevelId?: string;
}) {
  const { pending, run } = useAction();
  const [filter, setFilter] = useState("");
  const [userId, setUserId] = useState(defaultUserId ?? "");
  const [levelId, setLevelId] = useState(defaultLevelId ?? levels.find((l) => !l.disabled)?.id ?? "");
  const shown = useMemo(() => users.filter((u) => !filter || u.label.toLowerCase().includes(filter.toLowerCase()) || u.id === userId), [users, filter, userId]);
  return (
    <form
      className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_1fr_180px_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => assignLevelAction({ userId, levelId }));
      }}
    >
      <Field label="Find user" htmlFor="as-filter">
        <Input id="as-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Name or email…" />
      </Field>
      <Field label="User" htmlFor="as-user">
        <NativeSelect id="as-user" value={userId} onChange={(e) => setUserId(e.target.value)} required>
          <option value="">Select a user…</option>
          {shown.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Level" htmlFor="as-level">
        <NativeSelect id="as-level" value={levelId} onChange={(e) => setLevelId(e.target.value)} required>
          {levels.map((l) => (
            <option key={l.id} value={l.id} disabled={l.disabled}>
              {l.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Button type="submit" loading={pending} disabled={!userId || !levelId}>
        <UserPlus /> Assign
      </Button>
    </form>
  );
}

export function EnrollmentRowActions({ enrollmentId, status }: { enrollmentId: string; status: string }) {
  const { pending, run } = useAction();
  if (status === "REVOKED") {
    return (
      <Button size="sm" variant="outline" loading={pending} onClick={() => void run(() => restoreEnrollmentAction(enrollmentId))} aria-label="Restore access">
        <RotateCcw /> <span className="hidden sm:inline">Restore</span>
      </Button>
    );
  }
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost" className="text-destructive" aria-label="Remove access">
          <UserMinus /> <span className="hidden sm:inline">Remove access</span>
        </Button>
      }
      title="Remove level access?"
      description="The learner can no longer open this level. All their progress and records are kept and access can be restored later."
      confirmLabel="Remove access"
      onConfirm={() => run(() => revokeEnrollmentAction(enrollmentId)).then(() => undefined)}
    />
  );
}
