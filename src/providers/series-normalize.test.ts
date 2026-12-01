import { describe, expect, it } from "vitest";
import { normalizeKinopoisk, normalizeOMDb, normalizeTMDBSeries } from "./normalize";
import type { TMDBProvider } from "./tmdb";

describe("series provider normalization", () => {
  it("collects Kinopoisk season and episode statistics without counting specials as seasons", () => {
    const record = normalizeKinopoisk({
      kinopoiskId: 934169,
      type: "TV_SERIES",
      nameRu: "Taskmaster",
      startYear: 2015,
      endYear: 2024,
      completed: true,
      productionStatus: "ENDED",
      premiereWorld: "2015-07-28",
      filmLength: 45,
    }, [], undefined, [
      { number: 0, episodes: [{ episodeNumber: 1, releaseDate: "2015-07-20" }] },
      { number: 1, episodes: [
        { episodeNumber: 1, releaseDate: "2015-07-28" },
        { episodeNumber: 2, releaseDate: "2015-08-04" },
      ] },
      { number: 2, episodes: [{ episodeNumber: 1, releaseDate: "2016-01-12" }] },
    ]);

    expect(record.type).toBe("series");
    expect(record.seasonsCount).toBe(2);
    expect(record.episodesCount).toBe(4);
    expect(record.specialsCount).toBe(1);
    expect(record.firstAirDate).toBe("2015-07-20");
    expect(record.lastAirDate).toBe("2016-01-12");
    expect(record.episodeRuntime).toEqual([45]);
    expect(record.isCompleted).toBe(true);
    expect(record.seriesFormat).toBe("TV_SERIES");
  });

  it("keeps unavailable Kinopoisk season statistics unknown instead of writing zero", () => {
    const record = normalizeKinopoisk({ kinopoiskId: 934169, type: "TV_SERIES" });
    expect(record.seasonsCount).toBeNull();
    expect(record.episodesCount).toBeNull();
    expect(record.specialsCount).toBeNull();
  });

  it("normalizes the OMDb series summary fields", () => {
    const record = normalizeOMDb({
      Title: "Taskmaster",
      Year: "2015–",
      Released: "2015-07-28",
      Runtime: "45 min",
      Language: "English",
      Country: "UK",
      imdbID: "tt4934214",
      Type: "series",
      totalSeasons: "18",
      Response: "True",
    });

    expect(record.seasonsCount).toBe(18);
    expect(record.episodesCount).toBeNull();
    expect(record.episodeRuntime).toEqual([45]);
    expect(record.startYear).toBe(2015);
    expect(record.endYear).toBeNull();
    expect(record.firstAirDate).toBe("2015-07-28");
    expect(record.originalLanguage).toBe("English");
  });

  it("normalizes TMDB TV details, networks, creators and season-zero specials", () => {
    const record = normalizeTMDBSeries({
      id: 123,
      name: "Taskmaster",
      original_name: "Taskmaster",
      first_air_date: "2015-07-28",
      last_air_date: "2025-11-20",
      number_of_seasons: 12,
      number_of_episodes: 140,
      episode_run_time: [45, 60],
      status: "Ended",
      in_production: false,
      type: "Reality",
      seasons: [
        { season_number: 0, episode_count: 2 },
        { season_number: 1, episode_count: 6 },
        { season_number: 2, episode_count: 6 },
      ],
      networks: [{ id: 1, name: "Channel 4" }],
      created_by: [{ id: 2, name: "Alex Horne" }],
      production_companies: [{ id: 3, name: "Avalon" }],
      original_language: "en",
      origin_country: ["GB"],
      vote_average: 8.5,
      vote_count: 500,
    }, { posterUrl: (path?: string | null) => path ? `https://image.tmdb.org/t/p/original${path}` : "" } as unknown as TMDBProvider);

    expect(record.seasonsCount).toBe(2);
    expect(record.episodesCount).toBe(140);
    expect(record.episodeRuntime).toEqual([45, 60]);
    expect(record.firstAirDate).toBe("2015-07-28");
    expect(record.lastAirDate).toBe("2025-11-20");
    expect(record.seriesStatus).toBe("Ended");
    expect(record.isCompleted).toBe(true);
    expect(record.seriesFormat).toBe("Reality");
    expect(record.specialsCount).toBe(2);
    expect(record.network).toEqual(["Channel 4"]);
    expect(record.creators).toEqual(["Alex Horne"]);
    expect(record.productionCompanies).toEqual(["Avalon"]);
    expect(record.originalLanguage).toBe("en");
  });
});
