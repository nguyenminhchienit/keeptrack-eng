"use client";

import { useCallback, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

/**
 * Run a server action inside a transition and surface the result as a toast.
 * Returns `run(promiseFactory, opts)` which resolves to the result (or null on failure).
 */
export function useAction() {
  const [pending, startTransition] = useTransition();
  const run = useCallback(
    <T,>(fn: () => Promise<ActionResult<T>>, opts: { success?: string | false; onSuccess?: (data: T | undefined) => void } = {}) =>
      new Promise<ActionResult<T>>((resolve) => {
        startTransition(async () => {
          try {
            const res = await fn();
            if (res.ok) {
              const msg = opts.success === false ? null : opts.success ?? res.message;
              if (msg) toast.success(msg);
              opts.onSuccess?.(res.data);
            } else {
              toast.error(res.error);
            }
            resolve(res);
          } catch (e) {
            toast.error("Network error. Please try again.");
            resolve({ ok: false, error: String(e) });
          }
        });
      }),
    [],
  );
  return { pending, run };
}
