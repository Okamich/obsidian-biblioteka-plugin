import {
  createEmptyMovieRecord,
  MovieRecord,
  MovieRating,
  MovieField,
  SeriesField,
  mergeMovieRecord,
} from "../models/movie";
import { KinopoiskProvider, KinopoiskDetails, KinopoiskSeason } from "./kinopoisk";
import { OMDbProvider, OMDbDetails } from "./omdb";
import { TMDBProvider, TMDBMovieDetails, TMDBSeriesDetails } from "./tmdb";

function fieldEnabled(fields: SeriesField[] | undefined, field: SeriesField): boolean {
  return !fields || fields.includes(field);
}

export interface KinopoiskStaffItem {
  staffId: number;
  nameRu?: string;
  nameEn?: string;
  description?: string;
  professionKey?: string;
  professionText?: string;
}

function clean(value?: string | null): string {
  const normalized = value?.trim() ?? "";
  return normalized.toUpperCase() === "N/A" ? "" : normalized;
}

function split(value?: string): string[] {
  return [...new Set((value ?? "").split(",").map(clean).filter(Boolean))];
}

function unique(values: Array<string | undefined>): string[] {
  return [...new Set(values.map((value) => clean(value)).filter(Boolean))];
}

function rating(source: string, value?: number, votes?: number, url?: string, scale = "10"): MovieRating[] {
  return typeof value === "number" && Number.isFinite(value)
    ? [{ source, value, scale, ...(typeof votes === "number" ? { votes } : {}), ...(url ? { url } : {}) }]
    : [];
}

function parseRatingDetails(value: string): { value: number; scale?: string } | undefined {
  const parsed = parseRating(value);
  if (parsed == null) return undefined;
  if (value.includes("%")) return { value: parsed, scale: "%" };
  if (/\/100\b/.test(value)) return { value: parsed, scale: "100" };
  if (/\/10\b/.test(value)) return { value: parsed, scale: "10" };
  return { value: parsed };
}

export function normalizeKinopoisk(
  details: KinopoiskDetails,
  staff: KinopoiskStaffItem[] = [],
  enabledFields?: SeriesField[],
  seasons?: KinopoiskSeason[],
): MovieRecord {
  const kpType = (details.type ?? "").toUpperCase();
  const record = createEmptyMovieRecord(kpType.includes("TV") || kpType.includes("SERIES") ? "series" : "movie");
  if (fieldEnabled(enabledFields, "title")) record.title = clean(details.nameRu) || clean(details.nameEn) || clean(details.nameOriginal);
  if (fieldEnabled(enabledFields, "originalTitle")) record.originalTitle = clean(details.nameOriginal);
  if (fieldEnabled(enabledFields, "year")) record.year = details.year ?? null;
  if (fieldEnabled(enabledFields, "genres")) record.genres = unique((details.genres ?? []).map((item) => item.genre));
  if (fieldEnabled(enabledFields, "countries")) record.countries = unique((details.countries ?? []).map((item) => item.country));
  if (fieldEnabled(enabledFields, "plot")) record.plot = clean(details.description) || clean(details.shortDescription);
  if (fieldEnabled(enabledFields, "duration")) record.duration = details.filmLength ?? null;
  if (fieldEnabled(enabledFields, "studio")) record.studio = unique((details.productionCompanies ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "director")) record.director = unique(staff.filter((item) => item.professionKey === "DIRECTOR").map((item) => item.nameRu || item.nameEn));
  if (fieldEnabled(enabledFields, "writer")) record.writer = unique(staff.filter((item) => item.professionKey === "WRITER").map((item) => item.nameRu || item.nameEn));
  if (fieldEnabled(enabledFields, "actors")) record.actors = unique(staff.filter((item) => item.professionKey === "ACTOR").slice(0, 10).map((item) => item.nameRu || item.nameEn));
  if (record.type === "series") {
    if (seasons) {
      const seasonItems = seasons;
      const episodeItems = seasonItems.flatMap((season) => season.episodes ?? []);
      if (fieldEnabled(enabledFields, "seasonsCount")) record.seasonsCount = seasonItems.filter((season) => season.number > 0).length;
      if (fieldEnabled(enabledFields, "episodesCount")) record.episodesCount = episodeItems.length;
      if (fieldEnabled(enabledFields, "specialsCount")) record.specialsCount = seasonItems.filter((season) => season.number === 0).reduce((sum, season) => sum + (season.episodes?.length ?? 0), 0);
      if (fieldEnabled(enabledFields, "firstAirDate")) record.firstAirDate = clean(episodeItems.map((item) => item.releaseDate).filter(Boolean).sort()[0]) || clean(details.premiereWorld) || clean(details.premiereRu);
      if (fieldEnabled(enabledFields, "lastAirDate")) record.lastAirDate = clean(episodeItems.map((item) => item.releaseDate).filter(Boolean).sort().slice(-1)[0]);
    }
    if (fieldEnabled(enabledFields, "episodeRuntime") && details.filmLength && details.filmLength > 0) record.episodeRuntime = [details.filmLength];
    if (fieldEnabled(enabledFields, "startYear")) record.startYear = details.startYear ?? details.year ?? null;
    if (fieldEnabled(enabledFields, "endYear")) record.endYear = details.endYear ?? null;
    if (fieldEnabled(enabledFields, "seriesStatus")) record.seriesStatus = clean(details.productionStatus);
    if (fieldEnabled(enabledFields, "isCompleted")) record.isCompleted = typeof details.completed === "boolean" ? details.completed : null;
    if (fieldEnabled(enabledFields, "seriesFormat")) record.seriesFormat = clean(details.type);
    if (fieldEnabled(enabledFields, "productionCompanies")) record.productionCompanies = unique((details.productionCompanies ?? []).map((item) => item.name));
  }
  record.poster = clean(details.posterUrl);
  if (record.poster) record.posterCandidates.push({ source: "kinopoisk", url: record.poster });
  record.ratings.push(...rating("Kinopoisk", details.ratingKinopoisk, details.ratingKinopoiskVoteCount, details.webUrl));
  record.ratings.push(...rating("IMDb", details.ratingImdb, details.ratingImdbVoteCount,
    details.imdbId ? `https://www.imdb.com/title/${details.imdbId}/` : undefined));
  if (details.kinopoiskId > 0) record.sourceIds.kinopoisk = String(details.kinopoiskId);
  if (details.imdbId) record.externalIds.imdb = details.imdbId;
  return record;
}

export function normalizeOMDb(details: OMDbDetails, enabledFields?: SeriesField[]): MovieRecord {
  const record = createEmptyMovieRecord(details.Type === "series" ? "series" : "movie");
  if (fieldEnabled(enabledFields, "title")) record.title = clean(details.Title);
  // OMDb Title is not guaranteed to be the original title; do not populate originalTitle from it.
  if (fieldEnabled(enabledFields, "year")) record.year = Number(details.Year.match(/\d{4}/)?.[0] ?? 0) || null;
  if (fieldEnabled(enabledFields, "genres")) record.genres = split(details.Genre);
  if (fieldEnabled(enabledFields, "countries")) record.countries = split(details.Country);
  if (fieldEnabled(enabledFields, "studio")) record.studio = split(details.Production);
  if (fieldEnabled(enabledFields, "plot")) record.plot = clean(details.Plot);
  if (fieldEnabled(enabledFields, "director")) record.director = split(details.Director);
  if (fieldEnabled(enabledFields, "writer")) record.writer = split(details.Writer);
  if (fieldEnabled(enabledFields, "actors")) record.actors = split(details.Actors);
  if (fieldEnabled(enabledFields, "duration")) record.duration = Number(details.Runtime?.match(/\d+/)?.[0] ?? 0) || null;
  if (record.type === "series") {
    const runtime = Number(details.Runtime?.match(/\d+/)?.[0] ?? 0) || null;
    if (fieldEnabled(enabledFields, "episodeRuntime")) record.episodeRuntime = runtime ? [runtime] : [];
    if (fieldEnabled(enabledFields, "seasonsCount")) record.seasonsCount = Number(details.totalSeasons) || null;
    const years = (details.Year ?? "").match(/\d{4}/g) ?? [];
    if (fieldEnabled(enabledFields, "startYear")) record.startYear = years[0] ? Number(years[0]) : null;
    if (fieldEnabled(enabledFields, "endYear")) record.endYear = years.length > 1 ? Number(years[1]) : null;
    if (fieldEnabled(enabledFields, "firstAirDate")) record.firstAirDate = clean(details.Released);
    if (fieldEnabled(enabledFields, "originalLanguage")) record.originalLanguage = clean(details.Language);
    if (fieldEnabled(enabledFields, "productionCompanies")) record.productionCompanies = split(details.Production);
  }
  record.poster = clean(details.Poster);
  if (record.poster) record.posterCandidates.push({ source: "omdb", url: record.poster });
  record.ratings.push(...rating("IMDb", parseRating(details.imdbRating), parseVotes(details.imdbVotes),
    details.imdbID ? `https://www.imdb.com/title/${details.imdbID}/` : undefined));
  const metascore = parseRating(details.Metascore);
  if (metascore != null) record.ratings.push({ source: "Metascore", value: metascore, scale: "100" });
  for (const item of details.Ratings ?? []) {
    if (/internet movie database/i.test(item.Source)) continue;
    const parsed = parseRatingDetails(item.Value);
    if (parsed) record.ratings.push({ source: item.Source, ...parsed });
  }
  if (details.imdbID) { record.sourceIds.omdb = details.imdbID; record.externalIds.imdb = details.imdbID; }
  return record;
}

export function normalizeTMDB(details: TMDBMovieDetails, provider: TMDBProvider, enabledFields?: SeriesField[]): MovieRecord {
  const record = createEmptyMovieRecord("movie");
  if (fieldEnabled(enabledFields, "title")) record.title = clean(details.title);
  if (fieldEnabled(enabledFields, "originalTitle")) record.originalTitle = clean(details.original_title);
  if (fieldEnabled(enabledFields, "year")) record.year = Number(details.release_date?.slice(0, 4) ?? 0) || null;
  if (fieldEnabled(enabledFields, "genres")) record.genres = unique((details.genres ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "countries")) record.countries = unique((details.production_countries ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "plot")) record.plot = clean(details.overview);
  if (fieldEnabled(enabledFields, "duration")) record.duration = details.runtime ?? null;
  if (fieldEnabled(enabledFields, "studio")) record.studio = unique((details.production_companies ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "director")) record.director = unique((details.credits?.crew ?? []).filter((item) => item.job === "Director").map((item) => item.name));
  if (fieldEnabled(enabledFields, "writer")) record.writer = unique((details.credits?.crew ?? []).filter((item) => /writer|screenplay|story/i.test(item.job)).map((item) => item.name));
  if (fieldEnabled(enabledFields, "actors")) record.actors = unique((details.credits?.cast ?? []).sort((a, b) => a.order - b.order).slice(0, 10).map((item) => item.name));
  const tmdbPosters = [...(details.images?.posters ?? [])]
    .sort((a, b) => b.width * b.height - a.width * a.height)
    .slice(0, 20);
  const primaryPoster = provider.posterUrl(details.poster_path);
  if (primaryPoster) {
    const primaryMetadata = tmdbPosters.find((poster) => provider.posterUrl(poster.file_path) === primaryPoster);
    record.posterCandidates.push({
      source: "tmdb",
      url: primaryPoster,
      ...(primaryMetadata ? {
        width: primaryMetadata.width,
        height: primaryMetadata.height,
        language: primaryMetadata.iso_639_1,
      } : {}),
    });
  }
  if ((details.vote_count ?? 0) > 0) record.ratings.push(...rating("TMDB", details.vote_average, details.vote_count,
    `https://www.themoviedb.org/movie/${details.id}`));
  if (details.external_ids?.imdb_id) record.externalIds.imdb = details.external_ids.imdb_id;
  record.sourceIds.tmdb = String(details.id);
  for (const poster of tmdbPosters) {
    const url = provider.posterUrl(poster.file_path);
    if (url && url !== primaryPoster) record.posterCandidates.push({
      source: "tmdb", url, width: poster.width, height: poster.height, language: poster.iso_639_1,
    });
  }
  return record;
}


export function normalizeTMDBSeries(details: TMDBSeriesDetails, provider: TMDBProvider, enabledFields?: SeriesField[]): MovieRecord {
  const record = createEmptyMovieRecord("series");
  if (fieldEnabled(enabledFields, "title")) record.title = clean(details.name);
  if (fieldEnabled(enabledFields, "originalTitle")) record.originalTitle = clean(details.original_name);
  if (fieldEnabled(enabledFields, "year")) record.year = Number(details.first_air_date?.slice(0, 4) ?? 0) || null;
  if (fieldEnabled(enabledFields, "genres")) record.genres = unique((details.genres ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "countries")) record.countries = unique(details.origin_country ?? []);
  if (fieldEnabled(enabledFields, "plot")) record.plot = clean(details.overview);
  if (fieldEnabled(enabledFields, "seasonsCount")) record.seasonsCount = details.seasons?.length ? details.seasons.filter((season) => season.season_number > 0).length : details.number_of_seasons ?? null;
  if (fieldEnabled(enabledFields, "episodesCount")) record.episodesCount = details.number_of_episodes ?? null;
  if (fieldEnabled(enabledFields, "episodeRuntime")) record.episodeRuntime = [...new Set((details.episode_run_time ?? []).filter((n) => Number.isFinite(n) && n > 0))];
  if (fieldEnabled(enabledFields, "firstAirDate")) record.firstAirDate = clean(details.first_air_date);
  if (fieldEnabled(enabledFields, "lastAirDate")) record.lastAirDate = clean(details.last_air_date);
  if (fieldEnabled(enabledFields, "startYear")) record.startYear = Number(details.first_air_date?.slice(0, 4) ?? 0) || null;
  if (fieldEnabled(enabledFields, "endYear")) record.endYear = Number(details.last_air_date?.slice(0, 4) ?? 0) || null;
  if (fieldEnabled(enabledFields, "seriesStatus")) record.seriesStatus = clean(details.status);
  if (fieldEnabled(enabledFields, "isCompleted")) record.isCompleted = /^(ended|canceled)$/i.test(details.status ?? "") ? true : details.in_production ? false : null;
  if (fieldEnabled(enabledFields, "seriesFormat")) record.seriesFormat = clean(details.type);
  if (fieldEnabled(enabledFields, "specialsCount")) record.specialsCount = details.seasons?.find((season) => season.season_number === 0)?.episode_count ?? null;
  if (fieldEnabled(enabledFields, "network")) record.network = unique((details.networks ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "creators")) record.creators = unique((details.created_by ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "productionCompanies")) record.productionCompanies = unique((details.production_companies ?? []).map((item) => item.name));
  if (fieldEnabled(enabledFields, "originalLanguage")) record.originalLanguage = clean(details.original_language);
  if (fieldEnabled(enabledFields, "writer")) record.writer = unique((details.credits?.crew ?? []).filter((item) => /writer|screenplay|story/i.test(item.job)).map((item) => item.name));
  if (fieldEnabled(enabledFields, "actors")) record.actors = unique((details.credits?.cast ?? []).sort((a, b) => a.order - b.order).slice(0, 10).map((item) => item.name));
  const posters = [...(details.images?.posters ?? [])].sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 20);
  const primaryPoster = provider.posterUrl(details.poster_path);
  if (primaryPoster) {
    const meta = posters.find((poster) => provider.posterUrl(poster.file_path) === primaryPoster);
    record.posterCandidates.push({ source: "tmdb", url: primaryPoster, ...(meta ? { width: meta.width, height: meta.height, language: meta.iso_639_1 } : {}) });
  }
  if (primaryPoster) record.poster = primaryPoster;
  if ((details.vote_count ?? 0) > 0) record.ratings.push(...rating("TMDB", details.vote_average, details.vote_count, `https://www.themoviedb.org/tv/${details.id}`));
  if (details.external_ids?.imdb_id) record.externalIds.imdb = details.external_ids.imdb_id;
  record.sourceIds.tmdb = String(details.id);
  for (const poster of posters) {
    const url = provider.posterUrl(poster.file_path);
    if (url && url !== primaryPoster) record.posterCandidates.push({ source: "tmdb", url, width: poster.width, height: poster.height, language: poster.iso_639_1 });
  }
  return record;
}

function parseRating(value?: string): number | undefined {
  if (!value || value === "N/A") return undefined;
  const match = value.match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

function parseVotes(value?: string): number | undefined {
  if (!value || value === "N/A") return undefined;
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function fetchKinopoiskRecord(provider: KinopoiskProvider, id: number, enabledFields?: SeriesField[]): Promise<MovieRecord> {
  const details = await provider.getDetails(id);
  let seasons: KinopoiskSeason[] | undefined;
  if (/TV|SERIES/i.test(details.type ?? "")) { try { seasons = (await provider.getSeasons(id)).items ?? []; } catch { /* Season statistics are supplemental; keep unknown values empty. */ } }
  let staff: KinopoiskStaffItem[] = [];
  const needsStaff = ["director", "writer", "actors"].some((field) => fieldEnabled(enabledFields, field as MovieField));
  if (needsStaff) {
    try { staff = await provider.getStaff(id); } catch { /* Staff is supplemental; retain the core record. */ }
  }
  return normalizeKinopoisk(details, staff, enabledFields, seasons);
}

export async function fetchOMDbRecord(provider: OMDbProvider, id: string, enabledFields?: SeriesField[]): Promise<MovieRecord> {
  return normalizeOMDb(await provider.getDetails(id), enabledFields);
}

export async function fetchTMDBRecord(provider: TMDBProvider, id: number, enabledFields?: SeriesField[]): Promise<MovieRecord> {
  const needsCredits = ["director", "writer", "actors"].some((field) => fieldEnabled(enabledFields, field as MovieField));
  return normalizeTMDB(await provider.getDetails(id, needsCredits), provider, enabledFields);
}

export async function fetchTMDBSeriesRecord(provider: TMDBProvider, id: number, enabledFields?: SeriesField[]): Promise<MovieRecord> {
  const needsCredits = ["writer", "actors"].some((field) => fieldEnabled(enabledFields, field as SeriesField));
  return normalizeTMDBSeries(await provider.getSeriesDetails(id, needsCredits), provider, enabledFields);
}

export function mergeProviderRecord(target: MovieRecord, incoming: MovieRecord, provider: "kinopoisk" | "omdb" | "tmdb"): MovieRecord {
  return mergeMovieRecord(target, incoming, provider);
}
