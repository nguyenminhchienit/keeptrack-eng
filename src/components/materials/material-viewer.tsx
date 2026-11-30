"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { Download, ExternalLink, FileWarning } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { detectMedia, downloadHref } from "@/lib/media";
import { AudioPlayer } from "./audio-player";

// pdf.js is large: load it only when a PDF is actually opened.
const PdfViewer = dynamic(() => import("./pdf-viewer").then((m) => m.PdfViewer), { ssr: false });

export interface ViewableMaterial {
  title: string;
  href: string;
}

/**
 * Plays PDFs, audio, video, images and YouTube/Vimeo links in place.
 * Audio gets a compact card (a bottom sheet on phones); everything else a large window
 * that fills the screen on phones.
 */
export function MaterialViewer({ material, onClose }: { material: ViewableMaterial | null; onClose: () => void }) {
  const compact = material ? detectMedia(material.href).kind === "audio" : false;
  return (
    <Dialog open={!!material} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className={cn(
          "gap-0 overflow-hidden p-0 sm:p-0",
          compact ? "sm:max-w-md" : "top-0 h-dvh max-h-dvh rounded-none sm:h-[88dvh] sm:max-h-[88dvh] sm:max-w-5xl sm:rounded-3xl",
        )}
      >
        {material && <ViewerBody key={material.href} material={material} />}
      </DialogContent>
    </Dialog>
  );
}

function ViewerBody({ material }: { material: ViewableMaterial }) {
  const { kind, src } = detectMedia(material.href);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  const embed = kind === "embed";

  const openButton = (
    <Button asChild size="sm" variant="ghost" className="shrink-0">
      <a
        href={embed ? material.href : downloadHref(material.href)}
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
        <div className="flex items-center px-3 pt-3 pr-12">
          <DialogTitle className="sr-only">{material.title}</DialogTitle>
          {openButton}
        </div>
        <AudioPlayer src={src} title={material.title} onError={fail} />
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
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <FileWarning className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{failed ? "This file can't be shown here." : "This file type can't be previewed."}</p>
            <Button asChild>
              <a href={material.href} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open file
              </a>
            </Button>
          </div>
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
