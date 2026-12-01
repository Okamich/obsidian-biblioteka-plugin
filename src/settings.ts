import type { MovieField, MovieProviderId } from "./models/movie";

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
  title: "Title",
  originalTitle: "Original title",
  year: "Year",
  genres: "Genres",
  countries: "Production countries",
  plot: "Plot / annotation",
  director: "Director",
  writer: "Writer",
  duration: "Duration",
  studio: "Studio / production company",
  actors: "Cast",
};

export const MOVIE_FIELD_ORDER: MovieField[] = [
  "title", "originalTitle", "year", "genres", "countries", "plot",
  "director", "writer", "duration", "studio", "actors",
];

const RESERVED_MOVIE_PROPERTIES = new Set([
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
  seriesFields: Record<MovieField, MovieFieldSetting>;
}

export function getMovieFieldPropertyError(
  field: MovieField,
  property: string,
  movieFields: Record<MovieField, MovieFieldSetting>,
): string | undefined {
  const normalized = property.trim().toLocaleLowerCase();
  if (!normalized) return undefined;
  if (RESERVED_MOVIE_PROPERTIES.has(normalized)) {
    return `"${property}" is reserved for Biblioteka data.`;
  }
  const duplicate = normalized
    ? MOVIE_FIELD_ORDER.find((other) =>
      other !== field && movieFields[other]?.property.trim().toLocaleLowerCase() === normalized,
    )
    : undefined;
  if (duplicate) return `"${property}" is already used by ${MOVIE_FIELD_LABELS[duplicate]}.`;
  return undefined;
}

export function normalizeMovieFieldSettings(
  savedFields?: Partial<Record<MovieField, Partial<MovieFieldSetting>>>,
): Record<MovieField, MovieFieldSetting> {
  const normalized = {} as Record<MovieField, MovieFieldSetting>;
  const used = new Set<string>([
    ...RESERVED_MOVIE_PROPERTIES,
    ...MOVIE_FIELD_ORDER.map((field) => MOVIE_FIELD_DEFAULTS[field].property.toLocaleLowerCase()),
  ]);

  for (const field of MOVIE_FIELD_ORDER) {
    const saved = savedFields?.[field] ?? {};
    const candidate = typeof saved.property === "string"
      ? saved.property.trim()
      : MOVIE_FIELD_DEFAULTS[field].property;
    const key = candidate.toLocaleLowerCase();
    const isOwnDefault = key === MOVIE_FIELD_DEFAULTS[field].property.toLocaleLowerCase();
    const conflictsWithDefault = MOVIE_FIELD_ORDER.some((other) =>
      other !== field && MOVIE_FIELD_DEFAULTS[other].property.toLocaleLowerCase() === key,
    );
    const invalid = Boolean(key) && (RESERVED_MOVIE_PROPERTIES.has(key)
      || (used.has(key) && !isOwnDefault)
      || conflictsWithDefault);

    const property = invalid ? MOVIE_FIELD_DEFAULTS[field].property : candidate;
    normalized[field] = {
      enabled: field === "title" ? true : typeof saved.enabled === "boolean" ? saved.enabled : MOVIE_FIELD_DEFAULTS[field].enabled,
      property,
    };
    if (property) used.add(property.toLocaleLowerCase());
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
  seriesFields: MOVIE_FIELD_ORDER.reduce((fields, field) => {
    fields[field] = { ...MOVIE_FIELD_DEFAULTS[field] };
    return fields;
  }, {} as Record<MovieField, MovieFieldSetting>),
};
