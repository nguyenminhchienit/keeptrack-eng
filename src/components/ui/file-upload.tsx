"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { upload } from "@vercel/blob/client";
import { Button } from "./button";
import { UPLOAD_KINDS, uploadExtension, type UploadKind } from "@/lib/upload-kinds";

let blobMode: Promise<boolean> | undefined;
/** Asks the server once whether uploads go to Vercel Blob (production) or local disk (dev). */
function blobEnabled() {
  blobMode ??= fetch("/api/upload")
    .then((r) => r.json())
    .then((j: { blob?: boolean }) => Boolean(j.blob))
    .catch(() => false);
  return blobMode;
}

async function uploadFile(file: File, kind: UploadKind): Promise<string> {
  const rules = UPLOAD_KINDS[kind];
  const ext = uploadExtension(kind, file.type);
  if (!ext) throw new Error("Unsupported file type");
  if (file.size > rules.max) throw new Error(`File too large (max ${Math.round(rules.max / 1024 / 1024)} MB)`);

  if (await blobEnabled()) {
    const blob = await upload(`${kind}/${crypto.randomUUID()}.${ext}`, file, {
      access: "public",
      handleUploadUrl: "/api/upload",
      clientPayload: kind,
      contentType: file.type,
      multipart: file.size > 5 * 1024 * 1024,
    });
    return blob.url;
  }

  const body = new FormData();
  body.append("file", file);
  body.append("kind", kind);
  const res = await fetch("/api/upload", { method: "POST", body });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Upload failed");
  return json.url;
}

/** Uploads a file (Vercel Blob in production, /api/upload locally) and returns its public URL. */
export function FileUploadButton({
  kind = "image",
  accept = "image/png,image/jpeg,image/webp,image/gif",
  label = "Upload",
  onUploaded,
}: {
  kind?: "image" | "material";
  accept?: string;
  label?: string;
  onUploaded: (url: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            onUploaded(await uploadFile(file, kind));
            toast.success("File uploaded");
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Upload failed");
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
