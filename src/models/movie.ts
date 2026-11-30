export type MovieProviderId = "kinopoisk" | "omdb" | "tmdb";

export type MediaType = "movie" | "series" | "tv_show" | "game";

export function normalizeMediaType(value: unknown): MediaType {
  const normalized = String(value ?? "").trim().toLocaleLowerCase().replace(/[ _-]+/g, "");
  if (["series", "tvseries", "сериал", "минисериал", "miniseries"].includes(normalized)) return "series";
  if (["tvshow", "телешоу"].includes(normalized)) return "tv_show";
  if (["game", "игра"].includes(normalized)) return "game";
  return "movie";
}

export type MovieField =
  | "title"
  | "originalTitle"
  | "year"
  | "genres"
  | "countries"
  | "plot"
  | "director"
  | "writer"
  | "duration"
  | "studio"
  | "actors";

export interface MovieRating {
  source: string;
  value: number;
  scale?: string;
  votes?: number;
  url?: string;
}

export interface PosterCandidate {
  source: MovieProviderId;
  url: string;
  width?: number;
  height?: number;
  language?: string | null;
}

export interface MovieRecord {
  type: MediaType;
  title: string;
  originalTitle: string;
  year: number | null;
  genres: string[];
  countries: string[];
  plot: string;
  director: string[];
  writer: string[];
  duration: number | null;
  studio: string[];
  actors: string[];
  poster: string;
  posterCandidates: PosterCandidate[];
  ratings: MovieRating[];
  sourceIds: Partial<Record<MovieProviderId, string>>;
  externalIds: { imdb?: string };
  fieldSources: Partial<Record<MovieField | "poster", MovieProviderId>>;
  watched: "" | "Просмотрен" | "Собираюсь посмотреть";
  lastWatched: string;
  personalRating: number | null;
  personalReview: string;
  tags: string[];
}

export function createEmptyMovieRecord(type: MovieRecord["type"] = "movie"): MovieRecord {
  return {
    type,
    title: "",
    originalTitle: "",
    year: null,
    genres: [],
    countries: [],
    plot: "",
    director: [],
    writer: [],
    duration: null,
    studio: [],
    actors: [],
    poster: "",
    posterCandidates: [],
    ratings: [],
    sourceIds: {},
    externalIds: {},
    fieldSources: {},
    watched: "",
    lastWatched: "",
    personalRating: null,
    personalReview: "",
    tags: ["Biblioteka"],
  };
}

/**
 * Merge a partial provider response into ratings already stored on a note.
 * A missing provider rating must never delete a previously known rating.
 */
export function mergeMovieRatings(existing: unknown, incoming: MovieRating[]): MovieRating[] {
  const merged: MovieRating[] = Array.isArray(existing)
    ? existing
      .filter((item): item is MovieRating =>
        Boolean(item)
        && typeof item.source === "string"
        && item.source.trim().length > 0
        && typeof item.value === "number"
        && Number.isFinite(item.value),
      )
      .map((item) => ({ ...item }))
    : [];

  for (const rating of incoming) {
    if (!rating || typeof rating.source !== "string" || !rating.source.trim()
      || typeof rating.value !== "number" || !Number.isFinite(rating.value)) continue;

    const index = merged.findIndex(
      (item) => item.source.toLocaleLowerCase() === rating.source.toLocaleLowerCase(),
    );
    if (index < 0) {
      merged.push({ ...rating });
      continue;
    }

    const current = merged[index];
    merged[index] = {
      ...current,
      ...rating,
      scale: rating.scale ?? current.scale,
      votes: rating.votes ?? current.votes,
      url: rating.url ?? current.url,
    };
  }

  return merged;
}

function isMissing(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * First valid provider value wins for ordinary fields. Ratings and poster
 * candidates are collected independently; the selected poster remains the
 * first available candidate until the user chooses another one.
 */
export function mergeMovieRecord(
  target: MovieRecord,
  incoming: Partial<MovieRecord>,
  provider: MovieProviderId,
  enabledFields?: MovieField[],
): MovieRecord {
  const fields: MovieField[] = [
    "title", "originalTitle", "year", "genres", "countries", "plot",
    "director", "writer", "duration", "studio", "actors",
  ];

  for (const field of fields) {
    if (enabledFields && !enabledFields.includes(field)) continue;
    const value = incoming[field];
    if (isMissing(target[field]) && !isMissing(value)) {
      (target as unknown as Record<string, unknown>)[field] = value;
      target.fieldSources[field] = provider;
    }
  }

  if (isMissing(target.poster) && incoming.poster) {
    target.poster = incoming.poster;
    target.fieldSources.poster = provider;
  }

  for (const candidate of incoming.posterCandidates ?? []) {
    if (!target.posterCandidates.some((item) => item.source === candidate.source && item.url === candidate.url)) {
      target.posterCandidates.push(candidate);
    }
  }

  for (const rating of incoming.ratings ?? []) {
    const existing = target.ratings.find((item) =>
      item.source.toLocaleLowerCase() === rating.source.toLocaleLowerCase(),
    );
    if (!existing) target.ratings.push(rating);
    else {
      if (!existing.scale && rating.scale) existing.scale = rating.scale;
      if (existing.votes == null && rating.votes != null) existing.votes = rating.votes;
      if (!existing.url && rating.url) existing.url = rating.url;
    }
  }

  if (incoming.sourceIds?.[provider]) target.sourceIds[provider] = incoming.sourceIds[provider];
  if (incoming.externalIds?.imdb) target.externalIds.imdb = incoming.externalIds.imdb;
  return target;
}

export function hasMissingMovieFields(record: MovieRecord): boolean {
  return [
    record.title, record.originalTitle, record.year, record.genres, record.countries,
    record.plot, record.director, record.writer, record.duration, record.studio,
    record.actors, record.poster,
  ].some(isMissing);
}
