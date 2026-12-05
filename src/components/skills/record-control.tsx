"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import type { useRecorder } from "@/hooks/use-recorder";

/** Big record / stop button with a timer; shared by the speaking modes. */
export function RecordControl({ recorder, disabled, max, busy }: { recorder: ReturnType<typeof useRecorder>; disabled: boolean; max: number; busy: boolean }) {
  const recording = recorder.state === "recording";
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={() => (recording ? recorder.stop() : void recorder.start())}
        disabled={disabled || busy}
        aria-label={recording ? "Stop recording" : "Record"}
        className={cn(
          "relative flex size-20 cursor-pointer items-center justify-center rounded-full text-background shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40",
          recording ? "bg-destructive" : "bg-foreground",
        )}
      >
        {recording && <span className="absolute inset-0 animate-ping rounded-full bg-destructive/40" aria-hidden />}
        {busy ? <Loader2 className="size-7 animate-spin" /> : recording ? <Square className="relative size-6 fill-current" /> : <Mic className="size-8" />}
      </button>
      <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
        {busy ? "Listening to your recording…" : recording ? `Recording… 0:${String(recorder.seconds).padStart(2, "0")} / 0:${max} · tap to stop` : "Tap to record"}
      </p>
      {recorder.error && <p className="max-w-sm text-center text-xs text-destructive">{recorder.error}</p>}
    </div>
  );
}

