import { describe, expect, it } from "vitest";
import { normalizeRatingMediaType } from "./rating-media-type";

describe("normalizeRatingMediaType", () => {
  it("preserves TV_SHOW as its own media type", () => {
    expect(normalizeRatingMediaType("tv_show")).toBe("tv_show");
    expect(normalizeRatingMediaType("TV_SHOW")).toBe("tv_show");
    expect(normalizeRatingMediaType("TV Show")).toBe("tv_show");
  });

  it("keeps movies and series mapped to their resolver types", () => {
    expect(normalizeRatingMediaType("movie")).toBe("movie");
    expect(normalizeRatingMediaType("film")).toBe("movie");
    expect(normalizeRatingMediaType("series")).toBe("series");
    expect(normalizeRatingMediaType("сериал")).toBe("series");
  });

  it("retains the movie fallback for missing or unknown legacy values", () => {
    expect(normalizeRatingMediaType(undefined)).toBe("movie");
    expect(normalizeRatingMediaType("unknown")).toBe("movie");
  });
});
