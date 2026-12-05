"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Short voice recordings for the speaking practice (MediaRecorder: webm/opus in Chrome, mp4/aac in Safari).
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export type RecorderState = "idle" | "recording" | "done";

export function useRecorder(maxSeconds = 60) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => release, [release]);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setBlob(null);
    setSeconds(0);
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser can't record audio. Try Chrome, Edge or Safari.");
      return;
    }
    if (!window.isSecureContext) {
      setError("Recording needs a secure (https) connection.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setError(name === "NotAllowedError" ? "Microphone access was blocked. Allow it in the browser's site settings, then try again." : "No microphone was found.");
      return;
    }
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t));
    const rec = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
    const chunks: BlobPart[] = [];
    rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    rec.onstop = () => {
      release();
      const out = new Blob(chunks, { type: rec.mimeType || type || "audio/webm" });
      setBlob(out.size ? out : null);
      setState(out.size ? "done" : "idle");
      if (!out.size) setError("Nothing was recorded. Please try again.");
    };
    recorder.current = rec;
    rec.start();
    setState("recording");
    const began = Date.now();
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= maxSeconds) stop();
    }, 250);
  }, [maxSeconds, release, stop]);

  const reset = useCallback(() => {
    setBlob(null);
    setSeconds(0);
    setError(null);
    setState("idle");
  }, []);

  return { state, seconds, blob, error, start, stop, reset };
}

/** Send a recording to the server for speech-to-text. */
export async function transcribe(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append("audio", blob, "speech");
  const res = await fetch("/api/speech", { method: "POST", body: form });
  const json = (await res.json().catch(() => null)) as { text?: string; error?: string } | null;
  if (!res.ok) throw new Error(json?.error ?? `Speech recognition failed (error ${res.status}).`);
  return json?.text ?? "";
}
