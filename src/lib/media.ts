// Decides how a material link can be shown inside the app.

export type MediaKind = "pdf" | "audio" | "video" | "image" | "text" | "embed" | "other";

const EXT_KIND: Record<string, MediaKind> = {
  pdf: "pdf",
  mp3: "audio",
  wav: "audio",
  m4a: "audio",
  ogg: "audio",
  aac: "audio",
  mp4: "video",
  webm: "video",
  m4v: "video",
  mov: "video",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  txt: "text",
};

/** `kind` says which player to use; `src` is what to load (an embed URL for YouTube/Vimeo links). */
export function detectMedia(href: string): { kind: MediaKind; src: string } {
  let url: URL;
  try {
    url = new URL(href, "https://app.invalid");
  } catch {
    return { kind: "other", src: href };
  }
  const host = url.hostname.replace(/^www\.|^m\./, "");

  // YouTube: watch?v=…, youtu.be/…, /shorts/…, /embed/…
  let yt: string | null = null;
  if (host === "youtu.be") yt = url.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    yt = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1] ?? null;
  }
  if (yt && /^[\w-]{6,}$/.test(yt)) return { kind: "embed", src: `https://www.youtube-nocookie.com/embed/${yt}?rel=0` };

  const vimeo = host === "vimeo.com" ? url.pathname.match(/^\/(\d+)/)?.[1] : null;
  if (vimeo) return { kind: "embed", src: `https://player.vimeo.com/video/${vimeo}` };

  const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
  return { kind: EXT_KIND[ext] ?? "other", src: href };
}

export const isPreviewable = (href: string) => detectMedia(href).kind !== "other";

/**
 * A link that saves the file instead of opening the browser's bare file page.
 * Same-origin files honour the `download` attribute; Vercel Blob needs `?download=1`.
 */
export function downloadHref(href: string): string {
  if (/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(href)) return `${href}${href.includes("?") ? "&" : "?"}download=1`;
  return href;
}
