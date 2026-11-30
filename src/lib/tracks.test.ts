import { describe, expect, it } from "vitest";
import { parseTracks, trackName } from "./tracks";

describe("audio tracks", () => {
  it("names a track after its original file", () => {
    expect(trackName("Unit 4 - Track_02.mp3")).toBe("Unit 4 - Track_02");
    expect(trackName("/uploads/material/ab70a5f8-606d-4cd0-9664-a50d97485458.mp3")).toBe("Audio");
  });
  it("reads the stored list and ignores broken entries", () => {
    expect(parseTracks('[{"url":"/uploads/material/a.mp3","name":"Part 1"},{"url":""},{"url":"/uploads/material/b.mp3"}]')).toEqual([
      { url: "/uploads/material/a.mp3", name: "Part 1" },
      { url: "/uploads/material/b.mp3", name: "b" },
    ]);
    expect(parseTracks("oops")).toEqual([]);
    expect(parseTracks(null)).toEqual([]);
  });
});
