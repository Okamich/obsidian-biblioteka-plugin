import { describe, expect, it } from "vitest";
import { isRatingRefreshTarget } from "./rating-refresh-target";

describe("isRatingRefreshTarget", () => {
  it("includes notes with provider IDs inside the configured Movies folder", () => {
    expect(isRatingRefreshTarget("Media/Movies/Alien.md", {
      source_ids: { kinopoisk: "301" },
    }, "Media/Movies")).toBe(true);
    expect(isRatingRefreshTarget("Media/Movies/Archive/Alien.md", {
      imdb_id: "tt0078748",
    }, "Media/Movies")).toBe(true);
  });

  it("includes Biblioteka-tagged notes moved outside the configured folder", () => {
    expect(isRatingRefreshTarget("Archive/Alien.md", {
      source_ids: { tmdb: "348" },
      tags: ["movies", "Biblioteka"],
    }, "Media/Movies")).toBe(true);
  });

  it("excludes unrelated notes and notes without provider IDs", () => {
    expect(isRatingRefreshTarget("Personal/Alien.md", {
      source_ids: { imdb: "tt0078748" },
    }, "Media/Movies")).toBe(false);
    expect(isRatingRefreshTarget("Media/Movies/Untitled.md", {
      tags: ["Biblioteka"],
    }, "Media/Movies")).toBe(false);
  });
});
