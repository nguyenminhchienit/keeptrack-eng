"use client";

import { useMemo } from "react";
import { NativeSelect } from "@/components/ui/misc";

/** IANA timezone picker using the browser's supported list. */
export function TimezoneSelect({ id, value, onChange }: { id?: string; value: string; onChange: (tz: string) => void }) {
  const zones = useMemo(() => {
    let list: string[] = [];
    try {
      list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
    } catch {
      list = [];
    }
    if (!list.includes(value)) list = [value, ...list];
    if (!list.includes("UTC")) list = ["UTC", ...list];
    return list;
  }, [value]);
  return (
    <div className="flex gap-2">
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {zones.map((z) => (
          <option key={z} value={z}>
            {z.replaceAll("_", " ")}
          </option>
        ))}
      </NativeSelect>
      <button
        type="button"
        className="h-10 shrink-0 cursor-pointer rounded-xl border bg-card px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground"
        onClick={() => onChange(Intl.DateTimeFormat().resolvedOptions().timeZone)}
      >
        Detect
      </button>
    </div>
  );
}
