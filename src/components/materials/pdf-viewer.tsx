"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Renders a PDF page by page with pdf.js, so it reads the same on phones (where browsers can't
 * show PDFs inside a page) as on desktop. pdf.js is only downloaded when a PDF is opened.
 * Pages are drawn when they scroll near the screen and released when far away, to keep memory low.
 */
export function PdfViewer({ url, onError }: { url: string; onError: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(1.414); // height / width of page 1, for placeholders
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
      const loading = pdfjs.getDocument({ url });
      task = loading;
      const loaded = await loading.promise;
      const first = await loaded.getPage(1);
      const vp = first.getViewport({ scale: 1 });
      if (cancelled) return;
      setRatio(vp.height / vp.width);
      setDoc(loaded);
    })().catch(() => {
      if (!cancelled) onError();
    });
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [url, onError]);

  // Fit pages to the viewer width (minus padding).
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.min(el.clientWidth - 24, 1000)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pageWidth = Math.max(0, Math.round(width * zoom));
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={boxRef} className="min-h-0 flex-1 overflow-auto bg-muted/50 px-3 py-3">
        {!doc ? (
          <div className="flex h-full min-h-60 items-center justify-center text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : (
          <div className="mx-auto flex w-max flex-col items-center gap-3">
            {Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPage key={i + 1} doc={doc} number={i + 1} width={pageWidth} ratio={ratio} onVisible={setPage} />
            ))}
          </div>
        )}
      </div>
      {doc && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border bg-card/95 px-1.5 py-1 text-xs shadow-soft backdrop-blur">
            <Button size="icon-sm" variant="ghost" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}>
              <Minus />
            </Button>
            <button type="button" className="min-w-16 cursor-pointer px-1 text-center tabular-nums" onClick={() => setZoom(1)} title="Fit to width">
              {page} / {doc.numPages}
            </button>
            <Button size="icon-sm" variant="ghost" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}>
              <Plus />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function PdfPage({ doc, number, width, ratio, onVisible }: { doc: PDFDocumentProxy; number: number; width: number; ratio: number; onVisible: (n: number) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(number <= 2);
  const [height, setHeight] = useState(Math.round(width * ratio));

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const nearObs = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { rootMargin: "1200px 0px" });
    const seenObs = new IntersectionObserver(([e]) => e?.isIntersecting && onVisible(number), { threshold: 0.5 });
    nearObs.observe(el);
    seenObs.observe(el);
    return () => {
      nearObs.disconnect();
      seenObs.disconnect();
    };
  }, [number, onVisible]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width) return;
    if (!near) {
      // Free the bitmap of pages far off screen.
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    let task: RenderTask | null = null;
    let cancelled = false;
    void doc.getPage(number).then((p) => {
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = p.getViewport({ scale: (width / base.width) * dpr });
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      setHeight(Math.round(vp.height / dpr));
      task = p.render({ canvas, viewport: vp });
      task.promise.catch(() => undefined);
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, number, width, near]);

  return (
    <div ref={wrapRef} className="overflow-hidden rounded-md bg-white shadow-soft" style={{ width, height: height || Math.round(width * ratio) }}>
      <canvas ref={canvasRef} className="block h-full w-full" aria-label={`Page ${number}`} />
    </div>
  );
}
