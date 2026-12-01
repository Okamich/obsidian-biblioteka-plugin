import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  getMovieFieldPropertyError,
  normalizeMovieFieldSettings,
  normalizeSeriesFieldSettings,
} from "./settings";

describe("movie field property settings", () => {
  it("rejects Biblioteka-managed properties", () => {
    expect(getMovieFieldPropertyError("genres", "source_ids", DEFAULT_SETTINGS.movieFields))
      .toContain("reserved");
    expect(getMovieFieldPropertyError("plot", "ratings", DEFAULT_SETTINGS.movieFields))
      .toContain("reserved");
  });

  it("allows empty property names to fall back to defaults", () => {
    expect(getMovieFieldPropertyError("genres", "", DEFAULT_SETTINGS.movieFields)).toBeUndefined();
    const normalized = normalizeMovieFieldSettings({ genres: { property: "" } });
    expect(normalized.genres.property).toBe("");
  });

  it("rejects duplicate property names", () => {
    expect(getMovieFieldPropertyError("genres", "title", DEFAULT_SETTINGS.movieFields))
      .toContain("already used by Title");
  });

  it("keeps Title enabled and repairs invalid saved properties", () => {
    const normalized = normalizeMovieFieldSettings({
      title: { enabled: false, property: "source_ids" },
      genres: { enabled: true, property: "title" },
      plot: { enabled: false, property: "customPlot" },
    });

    expect(normalized.title).toEqual({ enabled: true, property: "title" });
    expect(normalized.genres.property).toBe("genres");
    expect(normalized.plot).toEqual({ enabled: false, property: "customPlot" });
  });
});

describe("series field settings", () => {
  it("initializes the extended series field catalog independently", () => {
    const normalized = normalizeSeriesFieldSettings();
    expect(normalized.seasonsCount).toEqual({ enabled: true, property: "seasonsCount" });
    expect(normalized.episodeRuntime).toEqual({ enabled: true, property: "episodeRuntime" });
    expect(normalized.streamingPlatforms.enabled).toBe(false);
    expect(normalized.duration.enabled).toBe(false);
  });

  it("repairs duplicate series properties while preserving custom names", () => {
    const normalized = normalizeSeriesFieldSettings({
      seasonsCount: { property: "episodesCount" },
      episodesCount: { property: "totalEpisodes" },
      creators: { property: "showCreators" },
    });
    expect(normalized.seasonsCount.property).toBe("seasonsCount");
    expect(normalized.episodesCount.property).toBe("totalEpisodes");
    expect(normalized.creators.property).toBe("showCreators");
  });
});
