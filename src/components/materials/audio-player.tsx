"use client";

import { useEffect, useRef, useState } from "react";
import { Headphones, ListMusic, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
const BARS = [0.45, 0.8, 0.6, 1, 0.7, 0.9, 0.5, 0.75, 0.55];

function clock(s: number) {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export interface PlayerTrack {
  src: string;
  name: string;
}

/**
 * Listening-practice player: big play button, ±10 s skips and playback speed.
 * Several tracks (one material, one script) get a track list and play on one after another.
 * `variant="bar"` is a compact strip for the bottom of the phone screen while the script fills the rest.
 * The <audio> element is always the first child, so switching variants never interrupts playback.
 */
export function AudioPlayer({
  tracks,
  index = 0,
  onIndexChange,
  title,
  onError,
  variant = "card",
}: {
  tracks: PlayerTrack[];
  index?: number;
  onIndexChange?: (i: number) => void;
  title: string;
  onError: () => void;
  variant?: "card" | "bar";
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const autoplay = useRef(false);
  const current = tracks[Math.min(index, tracks.length - 1)]!;
  const src = current.src;
  const many = tracks.length > 1;
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [ready, setReady] = useState(false);
  // This track couldn't be loaded (the others and the script stay usable).
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const a = ref.current;
    if (a) a.playbackRate = speed;
  }, [speed]);

  // Picking a track (or reaching the end of one) starts it from the beginning.
  const pick = (i: number) => {
    if (i === index) {
      const a = ref.current;
      if (a) {
        a.currentTime = 0;
        void a.play().catch(onError);
      }
      return;
    }
    autoplay.current = true;
    setTime(0);
    setReady(false);
    setPlaying(false);
    setBroken(false);
    onIndexChange?.(i);
  };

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
  const bar = variant === "bar";

  const seek = (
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
  );

  const playButton = (
    <button
      type="button"
      onClick={toggle}
      disabled={!ready}
      aria-label={playing ? "Pause" : "Play"}
      className={cn(
        "flex cursor-pointer items-center justify-center rounded-full bg-foreground text-background shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:cursor-default disabled:opacity-40",
        bar ? "size-12" : "size-16",
      )}
    >
      {playing ? <Pause className={cn("fill-current", bar ? "size-5" : "size-6")} /> : <Play className={cn("ml-1 fill-current", bar ? "size-5" : "size-6")} />}
    </button>
  );

  const audio = (
    <audio
      // A fresh element per track, so picking a track always (re)loads it — even when two tracks share a file.
      key={index}
      ref={ref}
      src={src}
      preload="metadata"
      onLoadedMetadata={(e) => {
        const a = e.currentTarget;
        setDuration(a.duration);
        setReady(true);
        a.playbackRate = speed;
        if (autoplay.current) {
          autoplay.current = false;
          void a.play().catch(onError);
        }
      }}
      onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onEnded={() => {
        setPlaying(false);
        // Play the next track of the lesson.
        if (index < tracks.length - 1) pick(index + 1);
      }}
      onError={() => {
        setBroken(true);
        onError();
      }}
    />
  );

  if (bar) {
    const next = SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length]!;
    return (
      <div className="bg-card px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-2.5" data-testid="audio-bar">
        {audio}
        {/* The title is already in the viewer's header above the script. */}
        {seek}
        <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
          <span>{clock(time)}</span>
          <span className={cn(broken && "text-destructive")}>{broken ? "Can't play this file" : ready ? `-${clock(Math.max(0, duration - time))}` : "Loading…"}</span>
        </div>
        <div className="mt-0.5 grid grid-cols-[3.5rem_1fr_3.5rem] items-center">
          <button
            type="button"
            onClick={() => setSpeed(next)}
            aria-label={`Speed ${speed}×, tap for ${next}×`}
            className="h-8 cursor-pointer rounded-full bg-muted text-xs font-medium tabular-nums text-foreground"
          >
            {speed}×
          </button>
          <div className="flex items-center justify-center gap-5">
            <SkipButton label="Back 10 seconds" onClick={() => skip(-10)} disabled={!ready}>
              <RotateCcw className="size-5" />
            </SkipButton>
            {playButton}
            <SkipButton label="Forward 10 seconds" onClick={() => skip(10)} disabled={!ready}>
              <RotateCw className="size-5" />
            </SkipButton>
          </div>
          {many ? (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Tracks (${index + 1} of ${tracks.length})`}
                  className="flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full bg-muted text-xs font-medium tabular-nums"
                >
                  <ListMusic className="size-3.5" /> {index + 1}/{tracks.length}
                </button>
              </PopoverTrigger>
              <PopoverContent side="top" align="end" className="z-[80] w-72 p-1.5">
                <TrackList tracks={tracks} index={index} playing={playing} onPick={pick} />
              </PopoverContent>
            </Popover>
          ) : (
            <span />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center px-6 pb-7 pt-8 sm:px-8">
      {audio}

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
      <p className="mt-1 max-w-sm truncate text-xs text-muted-foreground">
        {many ? `${index + 1}/${tracks.length} · ${current.name}` : "Audio"}
        {broken ? <span className="text-destructive"> · Can&apos;t play this file — try Download</span> : ready ? ` · ${clock(duration)}` : " · Loading…"}
      </p>

      <div className="mt-6 w-full max-w-sm">
        {seek}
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
        {playButton}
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

      {many && (
        <div className="mt-5 w-full max-w-sm border-t pt-3">
          <TrackList tracks={tracks} index={index} playing={playing} onPick={pick} className="max-h-48" />
        </div>
      )}
    </div>
  );
}

function TrackList({
  tracks,
  index,
  playing,
  onPick,
  className,
}: {
  tracks: PlayerTrack[];
  index: number;
  playing: boolean;
  onPick: (i: number) => void;
  className?: string;
}) {
  return (
    <ol aria-label="Tracks" className={cn("max-h-72 space-y-0.5 overflow-y-auto overscroll-contain", className)}>
      {tracks.map((t, i) => {
        const active = i === index;
        return (
          <li key={`${t.src}-${i}`}>
            <button
              type="button"
              onClick={() => onPick(i)}
              aria-current={active ? "true" : undefined}
              aria-label={`Track ${i + 1}: ${t.name}`}
              className={cn("flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors", active ? "bg-muted font-medium" : "hover:bg-muted/60")}
            >
              <span className="flex w-5 shrink-0 justify-center text-xs tabular-nums text-muted-foreground">
                {active && playing ? (
                  <span className="flex h-3 items-end gap-[2px]" aria-hidden>
                    {[0.6, 1, 0.75].map((h, k) => (
                      <span key={k} className="w-[2px] origin-bottom animate-[kt-eq_0.9s_ease-in-out_infinite] rounded-full bg-foreground" style={{ height: `${h * 100}%`, animationDelay: `${k * 0.12}s` }} />
                    ))}
                  </span>
                ) : (
                  i + 1
                )}
              </span>
              <span className="min-w-0 truncate">{t.name}</span>
            </button>
          </li>
        );
      })}
    </ol>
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
