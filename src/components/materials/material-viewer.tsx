"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Download, ExternalLink, FileText, FileWarning, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { detectMedia, downloadHref } from "@/lib/media";
import { AudioPlayer } from "./audio-player";

// pdf.js is large: load it only when a PDF is actually opened.
const PdfViewer = dynamic(() => import("./pdf-viewer").then((m) => m.PdfViewer), { ssr: false });

/** A transcript: an uploaded file and/or pasted text. */
export interface MaterialScript {
  href: string | null;
  text: string | null;
}

export interface ViewableMaterial {
  title: string;
  href: string;
  script?: MaterialScript | null;
  /** Several audio files of one lesson (sharing the script). `href` is the first one. */
  tracks?: { href: string; name: string }[] | null;
}

const SCRIPT_PREF = "kt-show-script";

function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

/**
 * Plays PDFs, audio, video, images and YouTube/Vimeo links in place.
 * Audio gets a compact card (a bottom sheet on phones). Audio with a script opens a split view:
 * script on the left and player on the right (desktop), or script on top and a player bar at the
 * bottom (phones). The learner can hide the script; the choice is remembered.
 */
export function MaterialViewer({ material, onClose }: { material: ViewableMaterial | null; onClose: () => void }) {
  const isAudio = material ? detectMedia(material.href).kind === "audio" : false;
  const hasScript = isAudio && !!(material?.script?.href || material?.script?.text);
  const [showScript, setShowScript] = useState(true);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(SCRIPT_PREF) === "0") setShowScript(false);
    } catch {}
  }, []);
  const toggleScript = () => {
    setShowScript((v) => {
      try {
        window.localStorage.setItem(SCRIPT_PREF, v ? "0" : "1");
      } catch {}
      return !v;
    });
  };
  const split = hasScript && showScript;

  return (
    <Dialog open={!!material} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className={cn(
          "gap-0 overflow-hidden p-0 sm:p-0",
          isAudio && !split ? "sm:max-w-md" : "top-0 h-dvh max-h-dvh rounded-none sm:h-[88dvh] sm:max-h-[88dvh] sm:max-w-5xl sm:rounded-3xl",
        )}
      >
        {material && <ViewerBody key={material.href} material={material} hasScript={hasScript} split={split} onToggleScript={toggleScript} />}
      </DialogContent>
    </Dialog>
  );
}

function ViewerBody({
  material,
  hasScript,
  split,
  onToggleScript,
}: {
  material: ViewableMaterial;
  hasScript: boolean;
  split: boolean;
  onToggleScript: () => void;
}) {
  const { kind, src } = detectMedia(material.href);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  const embed = kind === "embed";
  const wide = useWide();
  const tracks = material.tracks?.length ? material.tracks : [{ href: material.href, name: material.title }];
  const [trackIndex, setTrackIndex] = useState(0);
  const fileHref = kind === "audio" ? (tracks[trackIndex]?.href ?? material.href) : material.href;

  const openButton = (
    <Button asChild size="sm" variant="ghost" className="shrink-0">
      <a
        href={embed ? material.href : downloadHref(fileHref)}
        {...(embed ? { target: "_blank", rel: "noopener noreferrer" } : { download: "" })}
        aria-label={embed ? "Open in a new tab" : "Download"}
      >
        {embed ? <ExternalLink /> : <Download />}
        <span className="hidden sm:inline">{embed ? "Open" : "Download"}</span>
      </a>
    </Button>
  );

  if (kind === "audio" && !failed) {
    return (
      <>
        <div className={cn("flex shrink-0 items-center gap-1 px-3 pt-3 pr-12", split && "border-b pb-2.5")}>
          <DialogTitle className={split ? "mr-auto min-w-0 truncate pl-1 text-sm font-semibold sm:text-base" : "sr-only"}>{material.title}</DialogTitle>
          {openButton}
          {hasScript && (
            <Button
              type="button"
              size="sm"
              variant={split ? "secondary" : "ghost"}
              aria-pressed={split}
              onClick={onToggleScript}
              className="shrink-0"
              title={split ? "Hide the script" : "Show the script"}
            >
              <FileText /> Script
            </Button>
          )}
        </div>
        {/* The player keeps its place in the tree so showing / hiding the script never stops the audio. */}
        <div className={cn("flex min-h-0 flex-1 flex-col", split && "sm:flex-row")}>
          {split ? <ScriptPanel script={material.script!} title={material.title} /> : null}
          <div className={cn(split && "shrink-0 border-t sm:flex sm:w-[22rem] sm:items-center sm:justify-center sm:border-l sm:border-t-0")}>
            <AudioPlayer
              tracks={tracks.map((t) => ({ src: detectMedia(t.href).src, name: t.name }))}
              index={trackIndex}
              onIndexChange={setTrackIndex}
              title={material.title}
              // A single audio file without a script falls back to the "can't be shown" screen; otherwise the
              // player reports the broken track itself and the script / other tracks stay usable.
              onError={hasScript || tracks.length > 1 ? () => undefined : fail}
              variant={split && !wide ? "bar" : "card"}
            />
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-3 pr-12">
        <DialogTitle className="min-w-0 flex-1 truncate text-sm font-semibold sm:text-base">{material.title}</DialogTitle>
        {openButton}
      </div>

      <div className="flex min-h-0 flex-1 flex-col bg-muted/30">
        {failed || kind === "other" ? (
          <CantShow message={failed ? "This file can't be shown here." : "This file type can't be previewed."} href={material.href} />
        ) : kind === "pdf" ? (
          <PdfViewer url={src} onError={fail} />
        ) : kind === "video" ? (
          <div className="flex flex-1 items-center justify-center bg-black">
            <video src={src} controls playsInline preload="metadata" className="max-h-full w-full" onError={fail} />
          </div>
        ) : kind === "image" ? (
          <div className="flex flex-1 items-center justify-center overflow-auto p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded file of unknown size */}
            <img src={src} alt={material.title} className="max-h-full max-w-full rounded-lg object-contain" onError={fail} />
          </div>
        ) : (
          // YouTube / Vimeo players and plain-text files
          <iframe
            src={src}
            title={material.title}
            className="min-h-0 w-full flex-1 bg-card"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}
      </div>
    </>
  );
}

function CantShow({ message, href, download }: { message: string; href: string; download?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <FileWarning className="size-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button asChild>
        <a href={download ? downloadHref(href) : href} {...(download ? { download: "" } : { target: "_blank", rel: "noopener noreferrer" })}>
          {download ? <Download /> : <ExternalLink />} {download ? "Download script" : "Open file"}
        </a>
      </Button>
    </div>
  );
}

/** Readable, scrollable transcript: pasted text, a TXT / PDF / image file, or a download link for other files. */
function ScriptPanel({ script, title }: { script: MaterialScript; title: string }) {
  const media = script.href ? detectMedia(script.href) : null;
  const [fileText, setFileText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);

  // Plain-text files are fetched and shown like pasted text (nicer than a bare iframe).
  useEffect(() => {
    if (script.text || media?.kind !== "text") return;
    let cancelled = false;
    fetch(media.src)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => !cancelled && setFileText(t))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [script.text, media?.kind, media?.src]);

  const text = script.text ?? fileText;
  return (
    <section aria-label="Script" className="flex min-h-0 flex-1 flex-col bg-muted/30" data-testid="script-panel">
      {text ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-10 sm:py-8">
          <p className="mx-auto max-w-prose whitespace-pre-wrap text-[15px] leading-7 sm:text-base sm:leading-8">{text}</p>
        </div>
      ) : !media || failed ? (
        <CantShow message="The script can't be shown here." href={script.href ?? "#"} download />
      ) : media.kind === "text" ? (
        <div className="flex flex-1 items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : media.kind === "pdf" ? (
        <PdfViewer url={media.src} onError={fail} />
      ) : media.kind === "image" ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded file of unknown size */}
          <img src={media.src} alt={`Script of ${title}`} className="mx-auto w-full max-w-3xl rounded-lg" onError={fail} />
        </div>
      ) : (
        <CantShow message="This script file (e.g. Word) can't be shown here — download it to read along." href={script.href!} download />
      )}
    </section>
  );
}
