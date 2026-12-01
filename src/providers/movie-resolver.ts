import { createEmptyMovieRecord, mergeMovieRecord, SeriesField, MovieProviderId, MovieRecord } from "../models/movie";
import { KinopoiskProvider, KinopoiskSearchItem } from "./kinopoisk";
import { OMDbProvider, OMDbSearchItem } from "./omdb";
import { TMDBProvider, TMDBSearchItem } from "./tmdb";
import { fetchKinopoiskRecord, fetchOMDbRecord, fetchTMDBRecord, fetchTMDBSeriesRecord } from "./normalize";
import { rankPosterCandidates } from "../services/poster-utils";

export interface MovieSearchSelection {
  source: MovieProviderId;
  id: string;
  title: string;
  originalTitle?: string;
  year: number;
  mediaType: "movie" | "series" | "tv_show";
}

export interface MovieProviderKeys {
  kinopoisk: string;
  omdb: string;
  tmdb: string;
}

function normalizeTitle(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase()
    .replace(/[’‘']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function sameYear(value: string | number | undefined, year: number): boolean {
  if (!year || !value) return true;
  const match = String(value).match(/\d{4}/);
  return !match || Number(match[0]) === year;
}

function isSameTitle(candidate: string | undefined, titles: string[]): boolean {
  return Boolean(candidate && titles.some((title) => normalizeTitle(candidate) === normalizeTitle(title)));
}

function getSearchTitles(selection: MovieSearchSelection, record?: MovieRecord): string[] {
  return [...new Set([
    selection.title, selection.originalTitle, record?.title, record?.originalTitle,
  ].map((value) => value?.trim()).filter((value): value is string => Boolean(value)))];
}

async function loadKinopoisk(
  provider: KinopoiskProvider,
  selection: MovieSearchSelection,
  record: MovieRecord,
  enabledFields?: SeriesField[],
): Promise<MovieRecord | undefined> {
  if (selection.source === "kinopoisk") return fetchKinopoiskRecord(provider, Number(selection.id), enabledFields);
  const knownId = record.sourceIds.kinopoisk;
  if (knownId) return fetchKinopoiskRecord(provider, Number(knownId), enabledFields);
  const titles = getSearchTitles(selection, record);
  const found = new Map<number, KinopoiskSearchItem>();
  for (const title of titles) {
    const response = await provider.search(title);
    for (const item of response.films ?? []) found.set(item.filmId, item);
  }
  const matches = [...found.values()].filter((item) =>
    [item.nameRu, item.nameEn, item.nameOriginal].some((title) => isSameTitle(title, titles))
    && sameYear(item.year, selection.year)
    && (selection.mediaType === "tv_show"
      ? (item.type ?? "").toUpperCase() === "TV_SHOW"
      : selection.mediaType === "series"
        ? /TV|SERIES/i.test(item.type ?? "") && true
        : !/TV|SERIES/i.test(item.type ?? "")),
  );
  if (matches.length !== 1) return undefined;
  return fetchKinopoiskRecord(provider, matches[0].filmId, enabledFields);
}

async function loadOMDb(
  provider: OMDbProvider,
  selection: MovieSearchSelection,
  record: MovieRecord,
  enabledFields?: SeriesField[],
): Promise<MovieRecord | undefined> {
  if (selection.source === "omdb") return fetchOMDbRecord(provider, selection.id, enabledFields);
  const imdbId = record.externalIds.imdb;
  if (imdbId) return fetchOMDbRecord(provider, imdbId, enabledFields);
  const titles = getSearchTitles(selection, record);
  const found = new Map<string, OMDbSearchItem>();
  const omdbType = selection.mediaType === "movie" ? "movie" : "series";
  for (const title of titles) {
    const response = await provider.search(title, 1, omdbType);
    for (const item of response.Search ?? []) found.set(item.imdbID, item);
  }
  const matches = [...found.values()].filter((item) =>
    item.Type === omdbType
    && isSameTitle(item.Title, titles)
    && sameYear(item.Year, selection.year),
  );
  if (matches.length !== 1) return undefined;
  return fetchOMDbRecord(provider, matches[0].imdbID, enabledFields);
}

async function searchTMDBByTitle(
  provider: TMDBProvider,
  selection: MovieSearchSelection,
  record: MovieRecord,
  enabledFields?: SeriesField[],
): Promise<MovieRecord | undefined> {
  const titles = getSearchTitles(selection, record);
  const found = new Map<number, TMDBSearchItem>();
  for (const title of titles) {
    const response = await provider.search(title);
    for (const item of response.results ?? []) found.set(item.id, item);
  }
  const matches = [...found.values()].filter((item) =>
    [item.title, item.original_title].some((title) => isSameTitle(title, titles))
    && sameYear(item.release_date, selection.year),
  );
  if (matches.length !== 1) return undefined;
  return fetchTMDBRecord(provider, matches[0].id, enabledFields);
}

async function searchTMDBSeriesByTitle(
  provider: TMDBProvider,
  selection: MovieSearchSelection,
  record: MovieRecord,
  enabledFields?: SeriesField[],
): Promise<MovieRecord | undefined> {
  const titles = getSearchTitles(selection, record);
  const found = new Map<number, import("./tmdb").TMDBSeriesSearchItem>();
  for (const title of titles) {
    const response = await provider.searchSeries(title);
    for (const item of response.results ?? []) found.set(item.id, item);
  }
  const matches = [...found.values()].filter((item) =>
    [item.name, item.original_name].some((title) => isSameTitle(title, titles))
    && sameYear(item.first_air_date, selection.year),
  );
  if (matches.length !== 1) return undefined;
  return fetchTMDBSeriesRecord(provider, matches[0].id, enabledFields);
}

async function loadTMDBSeries(
  provider: TMDBProvider,
  selection: MovieSearchSelection,
  record: MovieRecord,
  enabledFields?: SeriesField[],
): Promise<MovieRecord | undefined> {
  if (selection.source === "tmdb") return fetchTMDBSeriesRecord(provider, Number(selection.id), enabledFields);
  const imdbId = selection.source === "omdb" ? selection.id : record.externalIds.imdb;
  if (imdbId) {
    const found = await provider.findByExternalId(imdbId);
    const matches = found.tv_results ?? [];
    if (matches.length === 1) return fetchTMDBSeriesRecord(provider, matches[0].id, enabledFields);
    if (matches.length > 1) {
      const titles = getSearchTitles(selection, record);
      const exact = matches.filter((item) =>
        [item.name, item.original_name].some((title) => isSameTitle(title, titles))
        && sameYear(item.first_air_date, selection.year),
      );
      if (exact.length === 1) return fetchTMDBSeriesRecord(provider, exact[0].id, enabledFields);
    }
    return searchTMDBSeriesByTitle(provider, selection, record, enabledFields);
  }
  return searchTMDBSeriesByTitle(provider, selection, record, enabledFields);
}

async function loadTMDB(
  provider: TMDBProvider,
  selection: MovieSearchSelection,
  record: MovieRecord,
  enabledFields?: SeriesField[],
): Promise<MovieRecord | undefined> {
  if (selection.mediaType === "series" || selection.mediaType === "tv_show") return loadTMDBSeries(provider, selection, record, enabledFields);
  if (selection.source === "tmdb") return fetchTMDBRecord(provider, Number(selection.id), enabledFields);
  const imdbId = selection.source === "omdb" ? selection.id : record.externalIds.imdb;
  if (imdbId) {
    const found = await provider.findByExternalId(imdbId);
    const matches = found.movie_results ?? [];
    if (matches.length === 1) return fetchTMDBRecord(provider, matches[0].id, enabledFields);
    if (matches.length > 1) {
      const titles = getSearchTitles(selection, record);
      const exact = matches.filter((item) =>
        [item.title, item.original_title].some((title) => isSameTitle(title, titles))
        && sameYear(item.release_date, selection.year),
      );
      if (exact.length === 1) return fetchTMDBRecord(provider, exact[0].id, enabledFields);
    }
    return searchTMDBByTitle(provider, selection, record, enabledFields);
  }
  return searchTMDBByTitle(provider, selection, record, enabledFields);
}

/** Query providers sequentially in the user's configured order. */
export async function resolveMovieRecord(
  selection: MovieSearchSelection,
  order: MovieProviderId[],
  keys: MovieProviderKeys,
  onProviderError?: (provider: MovieProviderId, error: unknown) => void,
  enabledFields?: SeriesField[],
): Promise<MovieRecord> {
  const record = createEmptyMovieRecord(selection.mediaType);
  let identityRecord: MovieRecord | undefined;

  try {
    const selectedKey = keys[selection.source]?.trim();
    if (selectedKey) {
      if (selection.source === "kinopoisk") identityRecord = await fetchKinopoiskRecord(new KinopoiskProvider(selectedKey), Number(selection.id), enabledFields);
      else if (selection.source === "omdb") identityRecord = await fetchOMDbRecord(new OMDbProvider(selectedKey), selection.id, enabledFields);
      else identityRecord = selection.mediaType === "movie"\n        ? await fetchTMDBRecord(new TMDBProvider(selectedKey), Number(selection.id), enabledFields)\n        : await fetchTMDBSeriesRecord(new TMDBProvider(selectedKey), Number(selection.id), enabledFields);
    }
  } catch (error) {
    onProviderError?.(selection.source, error);
  }

  for (const providerId of order) {
    const key = keys[providerId]?.trim();
    if (!key) continue;
    try {
      let incoming: MovieRecord | undefined;
      if (providerId === selection.source && identityRecord) incoming = identityRecord;
      else if (providerId === "kinopoisk") incoming = await loadKinopoisk(new KinopoiskProvider(key), selection, identityRecord ?? record, enabledFields);
      else if (providerId === "omdb") incoming = await loadOMDb(new OMDbProvider(key), selection, identityRecord ?? record, enabledFields);
      else incoming = await loadTMDB(new TMDBProvider(key), selection, identityRecord ?? record, enabledFields);
      if (incoming) {
        mergeMovieRecord(record, incoming, providerId, enabledFields);
        if (identityRecord) mergeMovieRecord(identityRecord, incoming, providerId, enabledFields);
        else identityRecord = incoming;
      }
    } catch (error) {
      onProviderError?.(providerId, error);
    }
  }

  if (!record.sourceIds[selection.source]) record.sourceIds[selection.source] = selection.id;
  record.posterCandidates = rankPosterCandidates(record.posterCandidates);
  if (record.posterCandidates.length > 0) {
    const bestPoster = record.posterCandidates[0];
    record.poster = bestPoster.url;
    record.fieldSources.poster = bestPoster.source;
  }
  return record;
}
