// Upload rules shared by the upload route (validation) and the upload button (file naming).
export const UPLOAD_KINDS = {
  image: { max: 5 * 1024 * 1024, types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } },
  material: {
    max: 20 * 1024 * 1024,
    types: {
      "application/pdf": "pdf",
      "image/png": "png",
      "image/jpeg": "jpg",
      "audio/mpeg": "mp3",
      "audio/wav": "wav",
      "video/mp4": "mp4",
      "text/plain": "txt",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    },
  },
} as const;

export type UploadKind = keyof typeof UPLOAD_KINDS;

export function isUploadKind(kind: unknown): kind is UploadKind {
  return typeof kind === "string" && kind in UPLOAD_KINDS;
}

/** File extension for an allowed MIME type of this kind, or undefined when the type is not allowed. */
export function uploadExtension(kind: UploadKind, mime: string): string | undefined {
  return (UPLOAD_KINDS[kind].types as Record<string, string>)[mime];
}
