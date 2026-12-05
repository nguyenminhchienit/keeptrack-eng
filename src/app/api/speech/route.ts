import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { AiError, groqTranscribe, isAiConfigured } from "@/lib/ai/groq";
import { takeAiQuota } from "@/lib/ai/quota";
import { ActionError } from "@/lib/action";

// Speech to text for the speaking practice. The browser records a short clip (≤ 60 s) and posts it here.
// A route rather than a server action because the body is binary audio.
const MAX_BYTES = 4 * 1024 * 1024; // under Vercel's 4.5 MB request limit
const TRANSCRIPTIONS_PER_HOUR = 60;

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!isAiConfigured()) return NextResponse.json({ error: "Speech recognition isn't set up on this server yet (GROQ_API_KEY)." }, { status: 503 });

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return NextResponse.json({ error: "No recording received." }, { status: 400 });
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: "That recording is too long. Keep it under a minute." }, { status: 413 });
  if (audio.type && !/^(audio|video)\//.test(audio.type)) return NextResponse.json({ error: "Unsupported recording format." }, { status: 415 });

  try {
    takeAiQuota("speech", user.id, TRANSCRIPTIONS_PER_HOUR, "recordings");
    const ext = /mp4|m4a|aac/.test(audio.type) ? "m4a" : /ogg/.test(audio.type) ? "ogg" : /wav/.test(audio.type) ? "wav" : "webm";
    const text = await groqTranscribe(audio, `speech.${ext}`);
    return NextResponse.json({ text });
  } catch (e) {
    if (e instanceof ActionError || e instanceof AiError) return NextResponse.json({ error: e.message }, { status: e instanceof AiError && e.code === "rate_limited" ? 429 : 400 });
    console.error("[speech]", e);
    return NextResponse.json({ error: "Speech recognition failed. Please try again." }, { status: 500 });
  }
}
