"use client";

import { useEffect, useRef, useState } from "react";
import { Headphones, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
const BARS = [0.45, 0.8, 0.6, 1, 0.7, 0.9, 0.5, 0.75, 0.55];

function clock(s: number) {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

/** Listening-practice player: big play button, ±10 s skips and playback speed. */
export function AudioPlayer({ src, title, onError }: { src: string; title: string; onError: () => void }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const a = ref.current;
    if (a) a.playbackRate = speed;
  }, [speed]);

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) void a.play().catch(onError);
    else a.pause();
  };
  const skip = (delta: number) => {
    const a = ref.current;
    if (!a) return;
    a.currentTime = Math.min(Math.max(0, a.currentTime + delta), duration || a.duration || 0);
  };
  const pct = duration ? (time / duration) * 100 : 0;

  return (
    <div className="flex flex-col items-center px-6 pb-7 pt-8 sm:px-8">
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          setReady(true);
        }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={onError}
      />

      {/* Cover: icon with a soft equalizer that moves while playing */}
      <div className="relative flex size-28 items-center justify-center rounded-[28px] border bg-gradient-to-b from-muted/40 to-muted shadow-soft">
        <Headphones className={cn("size-9 transition-transform duration-500", playing && "scale-90")} />
        <div className="absolute inset-x-0 bottom-4 flex h-5 items-end justify-center gap-[3px]" aria-hidden>
          {BARS.map((h, i) => (
            <span
              key={i}
              className={cn("w-[3px] origin-bottom rounded-full bg-foreground/70 transition-opacity", playing ? "animate-[kt-eq_0.9s_ease-in-out_infinite] opacity-100" : "opacity-0")}
              style={{ height: `${h * 100}%`, animationDelay: `${i * 0.09}s` }}
            />
          ))}
        </div>
      </div>

      <p className="mt-5 line-clamp-2 max-w-sm text-center text-base font-semibold tracking-tight">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{ready ? `Audio · ${clock(duration)}` : "Loading…"}</p>

      {/* Seek bar: a styled track with an invisible range input on top for dragging */}
      <div className="mt-6 w-full max-w-sm">
        <div className="group relative h-5">
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
          </div>
          <div
            className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground shadow ring-4 ring-card transition-transform group-active:scale-125"
            style={{ left: `${pct}%` }}
          />
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={time}
            disabled={!ready}
            onChange={(e) => {
              const a = ref.current;
              if (a) a.currentTime = Number(e.target.value);
              setTime(Number(e.target.value));
            }}
            aria-label="Seek"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
          />
        </div>
        <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
          <span>{clock(time)}</span>
          <span>-{clock(Math.max(0, duration - time))}</span>
        </div>
      </div>

      {/* Transport */}
      <div className="mt-3 flex items-center gap-6">
        <SkipButton label="Back 10 seconds" onClick={() => skip(-10)} disabled={!ready}>
          <RotateCcw className="size-6" />
        </SkipButton>
        <button
          type="button"
          onClick={toggle}
          disabled={!ready}
          aria-label={playing ? "Pause" : "Play"}
          className="flex size-16 cursor-pointer items-center justify-center rounded-full bg-foreground text-background shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:cursor-default disabled:opacity-40"
        >
          {playing ? <Pause className="size-6 fill-current" /> : <Play className="ml-1 size-6 fill-current" />}
        </button>
        <SkipButton label="Forward 10 seconds" onClick={() => skip(10)} disabled={!ready}>
          <RotateCw className="size-6" />
        </SkipButton>
      </div>

      {/* Speed */}
      <div className="mt-6 flex rounded-full bg-muted p-1" role="radiogroup" aria-label="Playback speed">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={speed === s}
            onClick={() => setSpeed(s)}
            className={cn(
              "min-w-12 cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium tabular-nums transition-colors",
              speed === s ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}

function SkipButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="relative flex size-11 cursor-pointer items-center justify-center rounded-full text-foreground/80 transition hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-40"
    >
      {children}
      <span className="absolute text-[8px] font-bold">10</span>
    </button>
  );
}
