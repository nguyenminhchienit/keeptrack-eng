"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { upload } from "@vercel/blob/client";
import { Button } from "./button";
import { UPLOAD_KINDS, resolveUploadType, type UploadKind } from "@/lib/upload-kinds";

let blobMode: Promise<boolean> | undefined;
/** Asks the server once whether uploads go to Vercel Blob (production) or local disk (dev). */
function blobEnabled() {
  blobMode ??= fetch("/api/upload")
    .then((r) => r.json())
    .then((j: { blob?: boolean }) => Boolean(j.blob))
    .catch(() => false);
  return blobMode;
}

/** randomUUID only exists on https/localhost; phones testing over the LAN use plain http. */
function randomId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function uploadFile(file: File, kind: UploadKind): Promise<string> {
  const rules = UPLOAD_KINDS[kind];
  const type = resolveUploadType(kind, file);
  if (!type) throw new Error("Unsupported file type");
  if (file.size > rules.max) throw new Error(`File too large (max ${Math.round(rules.max / 1024 / 1024)} MB)`);

  if (await blobEnabled()) {
    const blob = await upload(`${kind}/${randomId()}.${type.ext}`, file, {
      access: "public",
      handleUploadUrl: "/api/upload",
      clientPayload: kind,
      contentType: type.mime,
      multipart: file.size > 5 * 1024 * 1024,
    });
    return blob.url;
  }

  const body = new FormData();
  body.append("file", file);
  body.append("kind", kind);
  const res = await fetch("/api/upload", { method: "POST", body });
  // Never call res.json() blindly: a proxy error page isn't JSON, and Safari then reports
  // the cryptic "The string did not match the expected pattern".
  const json = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (res.ok && json?.url) return json.url;
  if (json?.error) throw new Error(json.error);
  if (res.status === 413) throw new Error("This file is too large for the server.");
  throw new Error(`Upload failed (error ${res.status}). Please try again.`);
}

/** Uploads a file (Vercel Blob in production, /api/upload locally) and returns its public URL. */
export function FileUploadButton({
  kind = "image",
  accept = "image/png,image/jpeg,image/webp,image/gif",
  label = "Upload",
  multiple = false,
  onUploaded,
}: {
  kind?: "image" | "material";
  accept?: string;
  label?: string;
  /** Pick several files at once; they upload one by one in name order. */
  multiple?: boolean;
  /** Called for every uploaded file, with its public URL and original file name. */
  onUploaded: (url: string, fileName: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
          e.target.value = "";
          if (!files.length) return;
          setBusy(true);
          let done = 0;
          try {
            for (const file of files) {
              onUploaded(await uploadFile(file, kind), file.name);
              done++;
            }
            toast.success(done === 1 ? "File uploaded" : `${done} files uploaded`);
          } catch (err) {
            toast.error(`${done ? `${done} uploaded, then: ` : ""}${err instanceof Error ? err.message : "Upload failed"}`);
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button type="button" variant="outline" size="sm" loading={busy} onClick={() => ref.current?.click()}>
        <Upload /> {label}
      </Button>
    </>
  );
}
