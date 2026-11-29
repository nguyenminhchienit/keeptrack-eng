"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { cn } from "@/lib/utils";

const PRESETS = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "year", label: "This year" },
];

/** One filter row above all charts; every stat and chart below uses the same slice. */
export function AnalyticsFilterBar({
  preset,
  from,
  to,
  scope,
  levelName,
  onExportPdf,
}: {
  preset: string;
  from: string;
  to: string;
  scope: "level" | "all";
  levelName: string | null;
  onExportPdf: () => Promise<void>;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [customFrom, setCustomFrom] = useState(from);
  const [customTo, setCustomTo] = useState(to);
  const [pdfBusy, setPdfBusy] = useState(false);

  const push = (next: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v === null) sp.delete(k);
      else sp.set(k, v);
    }
    start(() => router.push(`/analytics?${sp.toString()}`, { scroll: false }));
  };
  const qs = new URLSearchParams({ range: preset, from, to, scope }).toString();

  return (
    <div className={cn("no-print mb-5 flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")}>
      <div className="inline-flex flex-wrap rounded-lg bg-muted p-1">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            onClick={() => push({ range: p.value, from: null, to: null })}
            className={cn("cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition", preset === p.value && "bg-card text-foreground shadow-sm")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <form
        className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto"
        onSubmit={(e) => {
          e.preventDefault();
          push({ range: "custom", from: customFrom, to: customTo });
        }}
      >
        <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="h-8 min-w-0 flex-1 text-xs sm:w-36 sm:flex-none" aria-label="From date" />
        <span className="text-xs text-muted-foreground">to</span>
        <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="h-8 min-w-0 flex-1 text-xs sm:w-36 sm:flex-none" aria-label="To date" />
        <Button type="submit" size="sm" variant={preset === "custom" ? "default" : "outline"}>
          {preset === "custom" && <Check />} Apply
        </Button>
      </form>
      <div className="inline-flex rounded-lg bg-muted p-1">
        {(["level", "all"] as const).map((s) => (
          <button
            key={s}
            onClick={() => push({ scope: s })}
            disabled={s === "level" && !levelName}
            className={cn("cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition disabled:opacity-40", scope === s && "bg-card text-foreground shadow-sm")}
          >
            {s === "level" ? levelName ?? "Current level" : "All levels"}
          </button>
        ))}
      </div>
      <div className="ml-auto">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" loading={pdfBusy}>
              <Download /> Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>CSV</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <a href={`/api/export/summary?${qs}`}>
                <FileText /> Summary report
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={`/api/export/sessions?${qs}`}>
                <FileText /> Study hours
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={`/api/export/reviews?${qs}`}>
                <FileText /> Vocabulary reviews
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                setPdfBusy(true);
                void onExportPdf().finally(() => setPdfBusy(false));
              }}
            >
              <Download /> PDF report
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
