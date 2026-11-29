"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { saveRegistrationSettingsAction } from "@/features/admin/settings-actions";

export function RegistrationSettingsForm({ initial }: { initial: { requireEmailVerification: boolean } }) {
  const [v, setV] = useState(initial);
  const { pending, run } = useAction();
  const dirty = v.requireEmailVerification !== initial.requireEmailVerification;
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-dashed p-3 text-sm">
        <span className="font-medium">Self-registration is disabled</span>
        <span className="block text-xs text-muted-foreground">Teachers create learner accounts from My Classes; administrators create any account from User Management.</span>
      </div>
      <label className="flex items-center justify-between gap-4 rounded-lg border p-3 text-sm">
        <span>
          <span className="font-medium">Require email verification</span>
          <span className="block text-xs text-muted-foreground">Learners must confirm their email before signing in (administrators are exempt)</span>
        </span>
        <Switch checked={v.requireEmailVerification} onCheckedChange={(c) => setV((p) => ({ ...p, requireEmailVerification: c }))} />
      </label>
      <div className="flex justify-end">
        <Button loading={pending} disabled={!dirty} onClick={() => void run(() => saveRegistrationSettingsAction(v))}>
          Save settings
        </Button>
      </div>
    </div>
  );
}
