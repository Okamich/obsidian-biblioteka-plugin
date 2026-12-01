import { App, Notice, TFile } from "obsidian";
import { MovieField, MovieRecord, MovieProviderId, SeriesField } from "../models/movie";
import { MOVIE_FIELD_ORDER, MOVIE_FIELD_DEFAULTS as CONFIG_MOVIE_DEFAULTS, SERIES_FIELD_ORDER, SERIES_FIELD_DEFAULTS } from "../settings";
import { createMarkdownFile, saveRemoteImage } from "./note-file-service";
import { renderMovieNote } from "./movie-note-renderer";
import type { PosterStorageMode } from "../settings";

type MovieFieldSetting = { enabled: boolean; property: string };
type MovieFields = Record<string, string>;

const MOVIE_FIELD_DEFAULTS: Record<MovieField, string> = {
  title: "title",
  originalTitle: "originalTitle",
  year: "year",
  genres: "genres",
  countries: "countries",
  plot: "plot",
  director: "director",
  writer: "writer",
  duration: "duration",
  studio: "studio",
  actors: "actors",
};

const MOVIE_FIELD_ORDER: MovieField[] = [
  "title", "originalTitle", "year", "genres", "countries", "plot",
  "director", "writer", "duration", "studio", "actors",
];

export interface CreateMovieNoteOptions {
  moviesFolder: string;
  fileNameTemplate: string;
  movieFields: Record<string, MovieFieldSetting>;
  posterStorageMode: PosterStorageMode;
  posterFolder: string;
}

export async function createMovieNote(
  app: App,
  record: MovieRecord,
  fields: MovieFields,
  posterUrl: string,
  options: CreateMovieNoteOptions,
): Promise<{ file: TFile; notePath: string }> {
  const read = (key: string): string => fields[key] ?? "";
  const title = read("title");
  const year = Number(read("year")) || 0;
  const genres = splitList(read("genres"));
  const countries = splitList(read("countries"));
  const sourceIds = { ...record.sourceIds };
  const tags = splitList(read("tags"));
  if (!tags.includes("Biblioteka")) tags.push("Biblioteka");
  const ratings = record.ratings;

  const folder = normalizeVaultPath(options.moviesFolder) || "Media/Movies";
  let posterReference = "";
  if (posterUrl) {
    if (options.posterStorageMode === "remote") {
      posterReference = posterUrl;
    } else {
      const identity = getPosterIdentity(record, posterUrl);
      const posterFolder = resolvePosterFolder(folder, options.posterFolder);
      try {
        posterReference = await saveRemoteImage(app, posterUrl, posterFolder, identity);
      } catch (error) {
        console.warn("Biblioteka: poster download failed", error);
        new Notice("The note will be created, but the poster could not be downloaded.");
      }
    }
  }

  const duration = Number(read("duration"));
  const personalRating = Number(read("personalRating"));
  const properties: Record<string, unknown> = {
    type: record.type,
    sources: Object.keys(sourceIds).map((id) => getProviderDisplayName(id as MovieProviderId)),
    source_ids: sourceIds,
    tags,
  };
  const fieldValues: Record<string, unknown> = {
    title, originalTitle: read("originalTitle"), year: year > 0 ? year : undefined,
    genres, countries, plot: read("plot"), director: splitList(read("director")),
    writer: splitList(read("writer")),
    duration: Number.isFinite(duration) && read("duration") !== "" ? duration : undefined,
    studio: splitList(read("studio")), actors: splitList(read("actors")),
  };
  if (record.type === "series") {
    const numberOrUndefined = (key: string): number | undefined => read(key) === "" ? undefined : (Number.isFinite(Number(read(key))) ? Number(read(key)) : undefined);
    fieldValues.seasonsCount = numberOrUndefined("seasonsCount");
    fieldValues.episodesCount = numberOrUndefined("episodesCount");
    fieldValues.episodeRuntime = splitList(read("episodeRuntime")).map(Number).filter((value) => Number.isFinite(value) && value > 0);
    fieldValues.firstAirDate = read("firstAirDate");
    fieldValues.lastAirDate = read("lastAirDate");
    fieldValues.startYear = numberOrUndefined("startYear");
    fieldValues.endYear = numberOrUndefined("endYear");
    fieldValues.seriesStatus = read("seriesStatus");
    fieldValues.isCompleted = read("isCompleted") === "" ? undefined : read("isCompleted") === "true";
    fieldValues.seriesFormat = read("seriesFormat");
    fieldValues.specialsCount = numberOrUndefined("specialsCount");
    fieldValues.network = splitList(read("network"));
    fieldValues.streamingPlatforms = splitList(read("streamingPlatforms"));
    fieldValues.creators = splitList(read("creators"));
    fieldValues.productionCompanies = splitList(read("productionCompanies"));
    fieldValues.originalLanguage = read("originalLanguage");
  }
  const fieldOrder: string[] = record.type === "series" ? SERIES_FIELD_ORDER : MOVIE_FIELD_ORDER;
  for (const field of fieldOrder) {
    const setting = options.movieFields[field];
    const value = fieldValues[field];
    const fallback = record.type === "series"
      ? SERIES_FIELD_DEFAULTS[field as SeriesField].property
      : MOVIE_FIELD_DEFAULTS[field as MovieField];
    if (setting?.enabled && !isEmptyFieldValue(value)) properties[setting.property.trim() || fallback] = value;
  }
  if (ratings.length) properties.ratings = ratings;
  if (read("watched")) properties.watched = read("watched");
  if (read("lastWatched")) properties.lastWatched = read("lastWatched");
  if (read("personalRating") !== "" && Number.isFinite(personalRating)) properties.personalRating = personalRating;
  if (read("personalReview")) properties.personalReview = read("personalReview");
  if (posterReference) properties.poster = posterReference;

  const { content, baseName } = renderMovieNote({
    properties,
    title,
    posterPath: posterReference,
    plot: read("plot"),
    ratings,
    fileNameTemplate: options.fileNameTemplate,
    year: read("year"),
    identity: sourceIds.kinopoisk || sourceIds.omdb || sourceIds.tmdb || "untitled",
  });
  const { file, path: notePath } = await createMarkdownFile(app, folder, baseName, content);
  return { file, notePath };
}

function getPosterIdentity(record: MovieRecord, posterUrl: string): string {
  const candidate = record.posterCandidates.find((item) => item.url === posterUrl);
  const provider = candidate?.source ?? record.fieldSources.poster
    ?? (record.sourceIds.kinopoisk ? "kinopoisk" : record.sourceIds.omdb ? "omdb" : "tmdb");
  const id = record.sourceIds[provider];
  return `${provider}-${id ?? "unknown"}`;
}

function resolvePosterFolder(moviesFolder: string, posterFolder: string): string {
  const configured = normalizeVaultPath(posterFolder) || "_posters";
  return configured.includes("/") ? configured : normalizeVaultPath(`${moviesFolder}/${configured}`);
}

function normalizeVaultPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")
    .split("/").filter((part) => part && part !== "." && part !== "..").join("/");
}

function isEmptyFieldValue(value: unknown): boolean {
  return value === undefined || value === null || value === ""
    || (Array.isArray(value) && value.length === 0);
}

function splitList(value: string): string[] {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
}

function getProviderDisplayName(providerId: MovieProviderId): string {
  return providerId === "kinopoisk" ? "Кинопоиск" : providerId === "omdb" ? "OMDb" : "TMDB";
}
