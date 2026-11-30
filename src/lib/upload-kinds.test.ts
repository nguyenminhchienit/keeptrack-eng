import { describe, expect, it } from "vitest";
import { isUploadedFileUrl, resolveUploadType } from "./upload-kinds";

describe("resolveUploadType", () => {
  it("accepts standard MIME types", () => {
    expect(resolveUploadType("material", { type: "audio/mpeg", name: "a.mp3" })).toEqual({ mime: "audio/mpeg", ext: "mp3" });
    expect(resolveUploadType("material", { type: "application/pdf", name: "book.pdf" })).toEqual({ mime: "application/pdf", ext: "pdf" });
  });

  it("normalises phone-specific MIME names", () => {
    expect(resolveUploadType("material", { type: "audio/mp3", name: "a.mp3" })).toEqual({ mime: "audio/mpeg", ext: "mp3" });
    expect(resolveUploadType("material", { type: "audio/x-wav", name: "a.wav" })).toEqual({ mime: "audio/wav", ext: "wav" });
    expect(resolveUploadType("material", { type: "audio/x-m4a", name: "memo.m4a" })).toEqual({ mime: "audio/x-m4a", ext: "m4a" });
  });

  it("falls back to the extension when the browser reports no type", () => {
    expect(resolveUploadType("material", { type: "", name: "Lesson 3.MP3" })).toEqual({ mime: "audio/mpeg", ext: "mp3" });
    expect(resolveUploadType("material", { type: "application/octet-stream", name: "notes.pdf" })).toEqual({ mime: "application/pdf", ext: "pdf" });
    expect(resolveUploadType("image", { type: "", name: "photo.jpeg" })).toEqual({ mime: "image/jpeg", ext: "jpg" });
  });

  it("rejects types that aren't allowed for the kind", () => {
    expect(resolveUploadType("material", { type: "application/x-msdownload", name: "x.exe" })).toBeNull();
    expect(resolveUploadType("material", { type: "", name: "x.exe" })).toBeNull();
    expect(resolveUploadType("image", { type: "audio/mpeg", name: "a.mp3" })).toBeNull();
    // A real but disallowed type is not rescued by a misleading extension.
    expect(resolveUploadType("material", { type: "text/html", name: "page.pdf" })).toBeNull();
  });
});

describe("isUploadedFileUrl", () => {
  it("accepts local uploads and Vercel Blob URLs only", () => {
    expect(isUploadedFileUrl("/uploads/material/a.pdf")).toBe(true);
    expect(isUploadedFileUrl("https://abc123.public.blob.vercel-storage.com/material/a-xyz.pdf")).toBe(true);
    expect(isUploadedFileUrl("https://evil.example.com/a.pdf")).toBe(false);
    expect(isUploadedFileUrl("https://public.blob.vercel-storage.com.evil.com/a.pdf")).toBe(false);
  });
});
