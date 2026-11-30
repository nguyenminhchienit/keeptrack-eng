// Upload rules shared by the upload route (validation) and the upload button (file naming).
export const UPLOAD_KINDS = {
  image: { max: 5 * 1024 * 1024, types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } },
  material: {
    // Phone videos get big quickly; Vercel Blob uploads go straight from the browser, so the
    // serverless request limit doesn't apply.
    max: 50 * 1024 * 1024,
    types: {
      "application/pdf": "pdf",
      "image/png": "png",
      "image/jpeg": "jpg",
      "audio/mpeg": "mp3",
      "audio/wav": "wav",
      "audio/mp4": "m4a",
      "audio/x-m4a": "m4a",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "text/plain": "txt",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    },
  },
} as const;

export type UploadKind = keyof typeof UPLOAD_KINDS;

export function isUploadKind(kind: unknown): kind is UploadKind {
  return typeof kind === "string" && kind in UPLOAD_KINDS;
}

/** A file this app stored: local `/uploads/…` in development, a Vercel Blob URL in production. */
export function isUploadedFileUrl(value: string): boolean {
  return value.startsWith("/uploads/") || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(value);
}

// Phones don't always report the standard MIME type: some send "audio/mp3", others nothing at all.
const MIME_ALIASES: Record<string, string> = {
  "audio/mp3": "audio/mpeg",
  "audio/x-mp3": "audio/mpeg",
  "audio/x-mpeg": "audio/mpeg",
  "audio/mpeg3": "audio/mpeg",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/aac": "audio/mp4",
  "image/jpg": "image/jpeg",
};

/**
 * The allowed MIME type and extension for a picked file, or null when it isn't allowed.
 * Normalises phone-specific MIME names and falls back to the file extension when the
 * browser reports no (or a generic) type.
 */
export function resolveUploadType(kind: UploadKind, file: { type: string; name: string }): { mime: string; ext: string } | null {
  const types = UPLOAD_KINDS[kind].types as Record<string, string>;
  const reported = MIME_ALIASES[file.type.toLowerCase()] ?? file.type.toLowerCase();
  if (types[reported]) return { mime: reported, ext: types[reported] };
  if (reported && reported !== "application/octet-stream") return null;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byExt = Object.entries(types).find(([, e]) => e === ext || (ext === "jpeg" && e === "jpg"));
  return byExt ? { mime: byExt[0], ext: byExt[1] } : null;
}
