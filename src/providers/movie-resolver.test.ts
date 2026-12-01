import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyMovieRecord } from "../models/movie";

const mocks = vi.hoisted(() => ({
  fetchKinopoiskRecord: vi.fn(),
  fetchOMDbRecord: vi.fn(),
  fetchTMDBRecord: vi.fn(),
  findByExternalId: vi.fn(),
  searchTMDB: vi.fn(),
}));

vi.mock("./kinopoisk", () => ({
  KinopoiskProvider: class {
    constructor(_apiKey: string) {}
  },
}));

vi.mock("./omdb", () => ({
  OMDbProvider: class {
    constructor(_apiKey: string) {}
  },
}));

vi.mock("./tmdb", () => ({
  TMDBProvider: class {
    constructor(_apiKey: string) {}
    findByExternalId = mocks.findByExternalId;
    search = mocks.searchTMDB;
    posterUrl(path?: string | null): string { return path ?? ""; }
  },
}));

vi.mock("./normalize", () => ({
  fetchKinopoiskRecord: mocks.fetchKinopoiskRecord,
  fetchOMDbRecord: mocks.fetchOMDbRecord,
  fetchTMDBRecord: mocks.fetchTMDBRecord,
}));

import { resolveMovieRecord } from "./movie-resolver";

function movieRecord(source: "kinopoisk" | "omdb" | "tmdb", id: string) {
  const record = createEmptyMovieRecord("movie");
  record.title = "The Matrix";
  record.year = 1999;
  if (source === "kinopoisk") {
    record.sourceIds.kinopoisk = id;
    record.externalIds.imdb = "tt0133093";
  } else if (source === "omdb") {
    record.sourceIds.omdb = id;
    record.externalIds.imdb = id;
  } else {
    record.sourceIds.tmdb = id;
  }
  return record;
}

describe("movie resolver TMDB identity fallback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchKinopoiskRecord.mockResolvedValue(movieRecord("kinopoisk", "301"));
    mocks.fetchOMDbRecord.mockResolvedValue(movieRecord("omdb", "tt0133093"));
    mocks.fetchTMDBRecord.mockImplementation(async (_provider, id: number) => movieRecord("tmdb", String(id)));
  });

  it("falls back to an exact title and year search when IMDb lookup has no TMDB result", async () => {
    mocks.findByExternalId.mockResolvedValue({ movie_results: [] });
    mocks.searchTMDB.mockResolvedValue({
      results: [{ id: 603, title: "The Matrix", release_date: "1999-03-30" }],
    });

    const result = await resolveMovieRecord(
      { source: "kinopoisk", id: "301", title: "The Matrix", year: 1999, mediaType: "movie" },
      ["kinopoisk", "omdb", "tmdb"],
      { kinopoisk: "kp-key", omdb: "omdb-key", tmdb: "tmdb-key" },
    );

    expect(mocks.findByExternalId).toHaveBeenCalledWith("tt0133093");
    expect(mocks.searchTMDB).toHaveBeenCalledWith("The Matrix");
    expect(mocks.fetchTMDBRecord).toHaveBeenCalledWith(expect.anything(), 603, undefined);
    expect(result.sourceIds.tmdb).toBe("603");
  });

  it("does not use an ambiguous title search result as a fallback", async () => {
    mocks.findByExternalId.mockResolvedValue({ movie_results: [] });
    mocks.searchTMDB.mockResolvedValue({
      results: [
        { id: 603, title: "The Matrix", release_date: "1999-03-30" },
        { id: 604, title: "The Matrix", release_date: "1999-03-31" },
      ],
    });

    const result = await resolveMovieRecord(
      { source: "kinopoisk", id: "301", title: "The Matrix", year: 1999, mediaType: "movie" },
      ["kinopoisk", "omdb", "tmdb"],
      { kinopoisk: "kp-key", omdb: "omdb-key", tmdb: "tmdb-key" },
    );

    expect(mocks.searchTMDB).toHaveBeenCalledWith("The Matrix");
    expect(mocks.fetchTMDBRecord).not.toHaveBeenCalled();
    expect(result.sourceIds.tmdb).toBeUndefined();
  });

  it("matches TMDB by original title discovered from the selected provider", async () => {
    mocks.findByExternalId.mockResolvedValue({ movie_results: [] });
    mocks.searchTMDB.mockImplementation(async (query: string) => ({
      results: query === "Матрица"
        ? [{ id: 603, title: "Матрица", original_title: "The Matrix", release_date: "1999-03-30" }]
        : [],
    }));

    const result = await resolveMovieRecord(
      { source: "kinopoisk", id: "301", title: "Матрица", originalTitle: "The Matrix", year: 1999, mediaType: "movie" },
      ["kinopoisk", "omdb", "tmdb"],
      { kinopoisk: "kp-key", omdb: "omdb-key", tmdb: "tmdb-key" },
    );

    expect(mocks.searchTMDB).toHaveBeenCalledWith("Матрица");
    expect(mocks.searchTMDB).toHaveBeenCalledWith("The Matrix");
    expect(mocks.fetchTMDBRecord).toHaveBeenCalledWith(expect.anything(), 603, undefined);
    expect(result.sourceIds.tmdb).toBe("603");
  });

  it("preserves TV_SHOW as a distinct media type", async () => {
    mocks.fetchKinopoiskRecord.mockResolvedValueOnce(movieRecord("kinopoisk", "777"));
    const result = await resolveMovieRecord(
      { source: "kinopoisk", id: "777", title: "Test show", year: 2020, mediaType: "tv_show" },
      ["kinopoisk"],
      { kinopoisk: "kp-key", omdb: "", tmdb: "" },
    );

    expect(result.type).toBe("tv_show");
    expect(result.sourceIds.kinopoisk).toBe("777");
  });

  it("does not use a title-search result with a different year", async () => {
    mocks.findByExternalId.mockResolvedValue({ movie_results: [] });
    mocks.searchTMDB.mockResolvedValue({
      results: [{ id: 603, title: "The Matrix", release_date: "2003-05-15" }],
    });

    const result = await resolveMovieRecord(
      { source: "kinopoisk", id: "301", title: "The Matrix", year: 1999, mediaType: "movie" },
      ["kinopoisk", "omdb", "tmdb"],
      { kinopoisk: "kp-key", omdb: "omdb-key", tmdb: "tmdb-key" },
    );

    expect(mocks.fetchTMDBRecord).not.toHaveBeenCalled();
    expect(result.sourceIds.tmdb).toBeUndefined();
  });
});
