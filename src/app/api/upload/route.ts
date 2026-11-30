import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { UPLOAD_KINDS, isUploadKind, resolveUploadType, type UploadKind } from "@/lib/upload-kinds";

// Two storage modes:
// - Vercel Blob (a read-write token is set, i.e. on Vercel): the browser uploads straight to
//   Blob storage; this route only authorizes the upload and issues a short-lived token.
//   Going direct also avoids Vercel's ~4.5 MB request-body limit on serverless functions.
// - Local disk (development): files land in public/uploads/<kind>/<uuid>.<ext>.
// Filenames are random UUIDs either way; the original name is never used.
//
// The store must be *public* (learners open files by URL) and connected with a read-write
// token. Its env prefix is BLOB by default; FILES is accepted too, for a project that already
// has another (private) store using the BLOB_ names.
const blobToken = () => process.env.BLOB_READ_WRITE_TOKEN || process.env.FILES_READ_WRITE_TOKEN || "";
const blobEnabled = () => Boolean(blobToken());

/** Tells the upload button which mode to use. */
export function GET() {
  return NextResponse.json({ blob: blobEnabled() });
}

function checkAccess(user: SessionUser | null, kind: unknown): { error: string; status: number } | null {
  if (!user) return { error: "Unauthorized", status: 401 };
  if (!isUploadKind(kind)) return { error: "Unknown upload kind", status: 400 };
  // Learning materials are uploaded by teachers (and administrators).
  if (kind === "material" && user.role !== "TEACHER" && user.role !== "ADMIN") return { error: "Forbidden", status: 403 };
  return null;
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (req.headers.get("content-type")?.includes("application/json")) return blobUpload(req, user);
  return localUpload(req, user);
}

async function blobUpload(req: Request, user: SessionUser | null) {
  if (!blobEnabled()) return NextResponse.json({ error: "Blob storage is not configured" }, { status: 501 });
  try {
    const body = (await req.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request: req,
      token: blobToken(),
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const denied = checkAccess(user, clientPayload);
        if (denied) throw new Error(denied.error);
        const kind = clientPayload as UploadKind;
        if (!pathname.startsWith(`${kind}/`)) throw new Error("Invalid upload path");
        const rules = UPLOAD_KINDS[kind];
        return {
          allowedContentTypes: Object.keys(rules.types),
          maximumSizeInBytes: rules.max,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Upload failed" }, { status: 400 });
  }
}

async function localUpload(req: Request, user: SessionUser | null) {
  if (blobEnabled()) return NextResponse.json({ error: "Use Blob uploads" }, { status: 400 });
  // Vercel's file system is read-only: without a Blob store there is nowhere to save files.
  if (process.env.VERCEL) {
    return NextResponse.json({ error: "File storage isn't set up yet. An administrator needs to connect a Vercel Blob store to this project." }, { status: 503 });
  }
  const form = await req.formData();
  const kind = (form.get("kind") as string) || "image";
  const denied = checkAccess(user, kind);
  if (denied) return NextResponse.json({ error: denied.error }, { status: denied.status });

  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  const rules = UPLOAD_KINDS[kind as UploadKind];
  const type = resolveUploadType(kind as UploadKind, file);
  if (!type) return NextResponse.json({ error: "Unsupported file type" }, { status: 415 });
  if (file.size > rules.max) return NextResponse.json({ error: `File too large (max ${Math.round(rules.max / 1024 / 1024)} MB)` }, { status: 413 });

  try {
    const dir = path.join(process.cwd(), "public", "uploads", kind);
    await mkdir(dir, { recursive: true });
    const name = `${randomUUID()}.${type.ext}`;
    await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ url: `/uploads/${kind}/${name}` });
  } catch (err) {
    console.error("[upload]", err);
    return NextResponse.json({ error: "The file couldn't be saved on the server." }, { status: 500 });
  }
}
