import type { MovieField, MovieProviderId, SeriesField } from "./models/movie";

export type MovieFieldSetting = { enabled: boolean; property: string };
export type PosterStorageMode = "local" | "remote";

export const MOVIE_FIELD_DEFAULTS: Record<MovieField, MovieFieldSetting> = {
  title: { enabled: true, property: "title" },
  originalTitle: { enabled: true, property: "originalTitle" },
  year: { enabled: true, property: "year" },
  genres: { enabled: true, property: "genres" },
  countries: { enabled: true, property: "countries" },
  plot: { enabled: true, property: "plot" },
  director: { enabled: true, property: "director" },
  writer: { enabled: true, property: "writer" },
  duration: { enabled: true, property: "duration" },
  studio: { enabled: true, property: "studio" },
  actors: { enabled: true, property: "actors" },
};

export const MOVIE_FIELD_LABELS: Record<MovieField, string> = {
  title: "Title", originalTitle: "Original title", year: "Year", genres: "Genres",
  countries: "Production countries", plot: "Plot / annotation", director: "Director",
  writer: "Writer", duration: "Duration", studio: "Studio / production company", actors: "Cast",
};

export const MOVIE_FIELD_ORDER: MovieField[] = [
  "title", "originalTitle", "year", "genres", "countries", "plot",
  "director", "writer", "duration", "studio", "actors",
];

export const SERIES_FIELD_DEFAULTS: Record<SeriesField, MovieFieldSetting> = {
  ...MOVIE_FIELD_DEFAULTS,
  duration: { enabled: false, property: "duration" },
  studio: { enabled: false, property: "studio" },
  seasonsCount: { enabled: true, property: "seasonsCount" },
  episodesCount: { enabled: true, property: "episodesCount" },
  episodeRuntime: { enabled: true, property: "episodeRuntime" },
  firstAirDate: { enabled: true, property: "firstAirDate" },
  lastAirDate: { enabled: true, property: "lastAirDate" },
  startYear: { enabled: true, property: "startYear" },
  endYear: { enabled: true, property: "endYear" },
  seriesStatus: { enabled: true, property: "seriesStatus" },
  isCompleted: { enabled: true, property: "isCompleted" },
  seriesFormat: { enabled: true, property: "seriesFormat" },
  specialsCount: { enabled: true, property: "specialsCount" },
  network: { enabled: true, property: "network" },
  streamingPlatforms: { enabled: false, property: "streamingPlatforms" },
  creators: { enabled: true, property: "creators" },
  productionCompanies: { enabled: true, property: "productionCompanies" },
  originalLanguage: { enabled: true, property: "originalLanguage" },
};

export const SERIES_FIELD_LABELS: Record<SeriesField, string> = {
  ...MOVIE_FIELD_LABELS,
  seasonsCount: "Number of seasons",
  episodesCount: "Total episodes",
  episodeRuntime: "Episode runtime (minutes)",
  firstAirDate: "First air date",
  lastAirDate: "Last air date",
  startYear: "Start year",
  endYear: "End year",
  seriesStatus: "Series status",
  isCompleted: "Completed",
  seriesFormat: "Series format",
  specialsCount: "Special episodes",
  network: "TV networks",
  streamingPlatforms: "Streaming platforms",
  creators: "Creators",
  productionCompanies: "Production companies",
  originalLanguage: "Original language",
};

export const SERIES_FIELD_ORDER: SeriesField[] = [
  ...MOVIE_FIELD_ORDER,
  "seasonsCount", "episodesCount", "episodeRuntime", "firstAirDate", "lastAirDate",
  "startYear", "endYear", "seriesStatus", "isCompleted", "seriesFormat", "specialsCount",
  "network", "streamingPlatforms", "creators", "productionCompanies", "originalLanguage",
];

const RESERVED_PROPERTIES = new Set([
  "type", "sources", "source_ids", "ratings", "poster", "tags",
  "watched", "lastwatched", "personalrating", "personalreview",
  "kinopoisk_id", "imdb_id",
]);

export interface BibliotekaSettings {
  defaultMediaFolder: string;
  moviesFolder: string;
  movieFileNameTemplate: string;
  seriesFolder: string;
  seriesFileNameTemplate: string;
  posterStorageMode: PosterStorageMode;
  posterFolder: string;
  kinopoiskApiKey: string;
  omdbApiKey: string;
  tmdbApiKey: string;
  sfwFilter: boolean;
  enabledProviders: Record<MovieProviderId, boolean>;
  providerOrder: MovieProviderId[];
  movieFields: Record<MovieField, MovieFieldSetting>;
  seriesEnabledProviders: Record<MovieProviderId, boolean>;
  seriesProviderOrder: MovieProviderId[];
  seriesFields: Record<SeriesField, MovieFieldSetting>;
}

function validateFieldProperty(
  field: SeriesField,
  property: string,
  fields: Record<SeriesField, MovieFieldSetting>,
  order: SeriesField[],
): string | undefined {
  const normalized = property.trim().toLocaleLowerCase();
  if (!normalized) return undefined;
  if (RESERVED_PROPERTIES.has(normalized)) return `"${property}" is reserved for Biblioteka data.`;
  const duplicate = order.find((other) =>
    other !== field && fields[other]?.property.trim().toLocaleLowerCase() === normalized,
  );
  if (duplicate) return `"${property}" is already used by ${SERIES_FIELD_LABELS[duplicate]}.`;
  return undefined;
}

export function getMovieFieldPropertyError(
  field: MovieField,
  property: string,
  movieFields: Record<MovieField, MovieFieldSetting>,
): string | undefined {
  return validateFieldProperty(field, property, movieFields as Record<SeriesField, MovieFieldSetting>, MOVIE_FIELD_ORDER);
}

export function getSeriesFieldPropertyError(
  field: SeriesField,
  property: string,
  seriesFields: Record<SeriesField, MovieFieldSetting>,
): string | undefined {
  return validateFieldProperty(field, property, seriesFields, SERIES_FIELD_ORDER);
}

export function normalizeMovieFieldSettings(
  savedFields?: Partial<Record<MovieField, Partial<MovieFieldSetting>>>,
): Record<MovieField, MovieFieldSetting> {
  const normalized = {} as Record<MovieField, MovieFieldSetting>;
  const used = new Set<string>([...RESERVED_PROPERTIES, ...MOVIE_FIELD_ORDER.map((field) => MOVIE_FIELD_DEFAULTS[field].property.toLowerCase())]);
  for (const field of MOVIE_FIELD_ORDER) {
    const saved = savedFields?.[field] ?? {};
    const candidate = typeof saved.property === "string" ? saved.property.trim() : MOVIE_FIELD_DEFAULTS[field].property;
    const key = candidate.toLowerCase();
    const isOwnDefault = key === MOVIE_FIELD_DEFAULTS[field].property.toLowerCase();
    const conflictsWithDefault = MOVIE_FIELD_ORDER.some((other) => other !== field && MOVIE_FIELD_DEFAULTS[other].property.toLowerCase() === key);
    const invalid = Boolean(key) && (RESERVED_PROPERTIES.has(key) || (used.has(key) && !isOwnDefault) || conflictsWithDefault);
    const property = invalid ? MOVIE_FIELD_DEFAULTS[field].property : candidate;
    normalized[field] = { enabled: field === "title" ? true : typeof saved.enabled === "boolean" ? saved.enabled : MOVIE_FIELD_DEFAULTS[field].enabled, property };
    if (property) used.add(property.toLowerCase());
  }
  return normalized;
}

export function normalizeSeriesFieldSettings(
  savedFields?: Partial<Record<SeriesField, Partial<MovieFieldSetting>>>,
): Record<SeriesField, MovieFieldSetting> {
  const normalized = {} as Record<SeriesField, MovieFieldSetting>;
  const used = new Set<string>([...RESERVED_PROPERTIES, ...SERIES_FIELD_ORDER.map((field) => SERIES_FIELD_DEFAULTS[field].property.toLowerCase())]);
  for (const field of SERIES_FIELD_ORDER) {
    const saved = savedFields?.[field] ?? {};
    const candidate = typeof saved.property === "string" ? saved.property.trim() : SERIES_FIELD_DEFAULTS[field].property;
    const key = candidate.toLowerCase();
    const isOwnDefault = key === SERIES_FIELD_DEFAULTS[field].property.toLowerCase();
    const conflictsWithDefault = SERIES_FIELD_ORDER.some((other) => other !== field && SERIES_FIELD_DEFAULTS[other].property.toLowerCase() === key);
    const invalid = Boolean(key) && (RESERVED_PROPERTIES.has(key) || (used.has(key) && !isOwnDefault) || conflictsWithDefault);
    const property = invalid ? SERIES_FIELD_DEFAULTS[field].property : candidate;
    normalized[field] = { enabled: field === "title" ? true : typeof saved.enabled === "boolean" ? saved.enabled : SERIES_FIELD_DEFAULTS[field].enabled, property };
    if (property) used.add(property.toLowerCase());
  }
  return normalized;
}

export const DEFAULT_SETTINGS: BibliotekaSettings = {
  defaultMediaFolder: "Media",
  moviesFolder: "Media/Movies",
  movieFileNameTemplate: "{{title}} {{year}}",
  seriesFolder: "Media/Series",
  seriesFileNameTemplate: "{{title}}",
  posterStorageMode: "local",
  posterFolder: "Media/_posters",
  kinopoiskApiKey: "",
  omdbApiKey: "",
  tmdbApiKey: "",
  sfwFilter: true,
  enabledProviders: { kinopoisk: true, omdb: true, tmdb: true },
  providerOrder: ["kinopoisk", "omdb", "tmdb"],
  movieFields: MOVIE_FIELD_DEFAULTS,
  seriesEnabledProviders: { kinopoisk: true, omdb: true, tmdb: false },
  seriesProviderOrder: ["kinopoisk", "omdb", "tmdb"],
  seriesFields: SERIES_FIELD_DEFAULTS,
};
