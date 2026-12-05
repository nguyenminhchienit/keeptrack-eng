import "server-only";

/**
 * Minimal Groq client (OpenAI-compatible chat completions, free tier).
 * Key: GROQ_API_KEY. Model: GROQ_MODEL (optional), then free fallbacks in order —
 * Groq retires models from time to time, so a decommissioned model falls through to the next one.
 */

const ENDPOINT = process.env.GROQ_BASE_URL?.replace(/\/$/, "") || "https://api.groq.com/openai/v1";
const FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];

export class AiError extends Error {
  constructor(
    message: string,
    readonly code: "not_configured" | "rate_limited" | "unavailable" | "bad_output",
  ) {
    super(message);
  }
}

export function isAiConfigured() {
  return !!process.env.GROQ_API_KEY;
}

function models() {
  const preferred = process.env.GROQ_MODEL?.trim();
  return preferred ? [preferred, ...FALLBACK_MODELS.filter((m) => m !== preferred)] : FALLBACK_MODELS;
}

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

/** Ask for a JSON object and return it parsed. */
export async function groqJson(
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number; reasoning?: "low" | "medium" } = {},
): Promise<unknown> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new AiError("AI generation is not set up yet (missing GROQ_API_KEY).", "not_configured");

  let lastError = "";
  for (const model of models()) {
    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: opts.temperature ?? 0.7,
      max_completion_tokens: opts.maxTokens ?? 6000,
      response_format: { type: "json_object" },
    };
    // gpt-oss models reason before answering; keep it short so the reply is fast.
    if (model.startsWith("openai/gpt-oss")) body.reasoning_effort = opts.reasoning ?? "low";

    let res: Response;
    try {
      res = await fetch(`${ENDPOINT}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      });
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      continue;
    }

    if (res.status === 401 || res.status === 403) throw new AiError("The Groq API key was rejected. Check GROQ_API_KEY.", "not_configured");
    if (res.status === 429) throw new AiError("The free AI quota is used up for now. Try again in a minute.", "rate_limited");
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      lastError = `${model}: ${res.status} ${text.slice(0, 200)}`;
      // Retired / unknown model or a JSON-mode failure: try the next model.
      if (res.status === 400 || res.status === 404) continue;
      if (res.status >= 500) continue;
      break;
    }

    const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      lastError = `${model}: empty reply`;
      continue;
    }
    try {
      return JSON.parse(content);
    } catch {
      // Some models wrap JSON in prose or code fences.
      const match = content.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          return JSON.parse(match[0]);
        } catch {}
      }
      lastError = `${model}: reply was not JSON`;
    }
  }
  console.error("[groq] all models failed:", lastError);
  throw new AiError("The AI service is unavailable right now. Please try again.", "unavailable");
}

const WHISPER_MODELS = ["whisper-large-v3-turbo", "whisper-large-v3"];

/**
 * Speech to text with Groq's hosted Whisper (same key, free tier). English only: the app checks
 * what learners say in English, so a fixed language avoids Whisper "translating" accented speech.
 */
export async function groqTranscribe(audio: Blob, filename: string): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new AiError("Speech recognition is not set up yet (missing GROQ_API_KEY).", "not_configured");
  let lastError = "";
  for (const model of WHISPER_MODELS) {
    const form = new FormData();
    form.append("file", audio, filename);
    form.append("model", model);
    form.append("language", "en");
    form.append("response_format", "json");
    form.append("temperature", "0");
    let res: Response;
    try {
      res = await fetch(`${ENDPOINT}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      });
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new AiError("The Groq API key was rejected. Check GROQ_API_KEY.", "not_configured");
    if (res.status === 429) throw new AiError("The free speech quota is used up for now. Try again in a minute.", "rate_limited");
    if (!res.ok) {
      lastError = `${model}: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`;
      if (res.status === 400 && /audio|file|format|duration/i.test(lastError)) throw new AiError("That recording couldn't be read. Try recording again.", "bad_output");
      continue;
    }
    const data = (await res.json().catch(() => null)) as { text?: string } | null;
    return (data?.text ?? "").trim();
  }
  console.error("[groq] transcription failed:", lastError);
  throw new AiError("Speech recognition is unavailable right now. Please try again.", "unavailable");
}
