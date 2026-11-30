// The audio files of one material (e.g. Track 1–5 of a listening lesson), stored as JSON on LearningMaterial.tracks.

export interface AudioTrack {
  url: string;
  name: string;
}

export const MAX_TRACKS = 30;

/** "Track_01 - Intro.mp3" → "Track_01 - Intro"; an uploaded "<uuid>.mp3" → "Audio". */
export function trackName(fileName: string) {
  const base = decodeURIComponent(fileName.split("/").pop() ?? fileName).replace(/\.[a-z0-9]{2,5}$/i, "").trim();
  return !base || /^[0-9a-f-]{32,36}$/i.test(base) ? "Audio" : base.slice(0, 120);
}

export function parseTracks(json: string | null | undefined): AudioTrack[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v)
      ? v.filter((t) => t && typeof t.url === "string" && t.url).map((t) => ({ url: String(t.url), name: typeof t.name === "string" && t.name ? t.name : trackName(t.url) }))
      : [];
  } catch {
    return [];
  }
}
