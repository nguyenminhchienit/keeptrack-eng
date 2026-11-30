import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { isUploadKind } from "@/lib/upload-kinds";

/**
 * Serves locally uploaded files (public/uploads/<kind>/<uuid>.<ext>) straight from disk.
 * `next start` only serves public files that existed when it started, so a file uploaded
 * afterwards would 404 until a restart; next.config rewrites /uploads/* here instead.
 * Supports Range requests so audio and video can seek. (On Vercel uploads live in Blob storage.)
 */

const TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  webm: "video/webm",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  txt: "text/plain; charset=utf-8",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const NAME_RE = /^[\w-]{1,100}\.([a-z0-9]{2,5})$/;

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  const [kind, name] = parts;
  const ext = name?.match(NAME_RE)?.[1];
  // Only <kind>/<file> with a known kind and a plain file name: no way out of the uploads folder.
  if (parts.length !== 2 || !isUploadKind(kind) || !ext || !TYPES[ext]) return new Response("Not found", { status: 404 });

  const file = path.join(process.cwd(), "public", "uploads", kind, name!);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return new Response("Not found", { status: 404 });

  const headers: Record<string, string> = {
    "Content-Type": TYPES[ext],
    "Accept-Ranges": "bytes",
    // File names are random UUIDs, so the content never changes.
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };

  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const size = info.size;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "Content-Length": String(info.size) } });
}
