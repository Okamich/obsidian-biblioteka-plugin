import { describe, expect, it } from "vitest";
import { createEmptyMovieRecord, mergeMovieRecord } from "./movie";

describe("provider identity accumulation", () => {
  it("uses a canonical machine-readable media type by default", () => {
    expect(createEmptyMovieRecord().type).toBe("movie");
    expect(createEmptyMovieRecord("series").type).toBe("series");
    expect(createEmptyMovieRecord("tv_show").type).toBe("tv_show");
    expect(createEmptyMovieRecord("game").type).toBe("game");
  });
  it("keeps IDs discovered by earlier providers available to later providers", () => {
    const identity = createEmptyMovieRecord();

    const kinopoisk = createEmptyMovieRecord();
    kinopoisk.sourceIds.kinopoisk = "301";
    kinopoisk.externalIds.imdb = "tt0133093";
    mergeMovieRecord(identity, kinopoisk, "kinopoisk");

    const omdb = createEmptyMovieRecord();
    omdb.sourceIds.omdb = "tt0133093";
    omdb.externalIds.imdb = "tt0133093";
    mergeMovieRecord(identity, omdb, "omdb");

    expect(identity.sourceIds).toEqual({
      kinopoisk: "301",
      omdb: "tt0133093",
    });
    expect(identity.externalIds.imdb).toBe("tt0133093");
  });

  it("does not discard ratings while provider identities are accumulated", () => {
    const identity = createEmptyMovieRecord();
    const first = createEmptyMovieRecord();
    first.ratings.push({ source: "Kinopoisk", value: 8.5, scale: "10" });
    first.sourceIds.kinopoisk = "301";
    mergeMovieRecord(identity, first, "kinopoisk");

    const second = createEmptyMovieRecord();
    second.ratings.push({ source: "Metascore", value: 73, scale: "100" });
    second.sourceIds.omdb = "tt0133093";
    mergeMovieRecord(identity, second, "omdb");

    expect(identity.ratings.map((rating) => rating.source)).toEqual([
      "Kinopoisk",
      "Metascore",
    ]);
    expect(identity.sourceIds).toEqual({
      kinopoisk: "301",
      omdb: "tt0133093",
    });
  });
});

describe("series metadata merging", () => {
  it("merges series-only fields without changing the Movies field set", () => {
    const target = createEmptyMovieRecord("series");
    const incoming = createEmptyMovieRecord("series");
    incoming.seasonsCount = 4;
    incoming.episodesCount = 36;
    incoming.episodeRuntime = [45, 60];
    incoming.seriesStatus = "Ended";
    mergeMovieRecord(target, incoming, "tmdb");
    expect(target.seasonsCount).toBe(4);
    expect(target.episodesCount).toBe(36);
    expect(target.episodeRuntime).toEqual([45, 60]);
    expect(target.seriesStatus).toBe("Ended");
  });

  it("does not replace existing series metadata with missing provider values", () => {
    const target = createEmptyMovieRecord("series");
    target.seasonsCount = 3;
    const incoming = createEmptyMovieRecord("series");
    mergeMovieRecord(target, incoming, "omdb");
    expect(target.seasonsCount).toBe(3);
  });
});
