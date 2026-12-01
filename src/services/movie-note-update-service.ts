import { App, Notice, TFile } from "obsidian";
import { MovieField, MovieRecord, MovieProviderId, SeriesField, mergeMovieRatings } from "../models/movie";
import { SERIES_FIELD_ORDER, SERIES_FIELD_DEFAULTS } from "../settings";
import { renderRatingsTable } from "./ratings-renderer";
import { saveRemoteImage } from "./note-file-service";
import { shouldApplyPoster } from "./poster-utils";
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

/** Merge resolved media metadata into an existing note without overwriting user-authored values. */
export async function updateExistingMovieNote(
  app: App,
  file: TFile,
  record: MovieRecord,
  fields: MovieFields,
  movieFields: Record<string, MovieFieldSetting>,
  moviesFolder: string,
  posterUrl: string,
  posterStorageMode: PosterStorageMode,
  posterFolder: string,
): Promise<void> {
  const read = (key: string): string => fields[key] ?? "";
  const sourceIds = { ...record.sourceIds };
  const tags = splitList(read("tags"));
  if (!tags.includes("Biblioteka")) tags.push("Biblioteka");
  const candidate: Record<string, unknown> = {
    type: record.type,
    watched: read("watched"),
    lastWatched: read("lastWatched"),
    personalRating: read("personalRating") === "" ? undefined : Number(read("personalRating")),
    personalReview: read("personalReview"),
    tags,
    source_ids: sourceIds,
    sources: Object.keys(sourceIds).map((id) => getProviderDisplayName(id as MovieProviderId)),
  };
  const fieldValues: Record<string, unknown> = {
    title: read("title"), originalTitle: read("originalTitle"),
    year: Number(read("year")) || undefined,
    genres: splitList(read("genres")), countries: splitList(read("countries")),
    plot: read("plot"), director: splitList(read("director")), writer: splitList(read("writer")),
    duration: read("duration") === "" ? undefined : Number(read("duration")),
    studio: splitList(read("studio")), actors: splitList(read("actors")),
  };
  const fieldOrder: string[] = record.type === "series" ? SERIES_FIELD_ORDER : MOVIE_FIELD_ORDER;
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
  for (const field of fieldOrder) {
    const setting = movieFields[field];
    const fallback = record.type === "series"
      ? SERIES_FIELD_DEFAULTS[field as SeriesField].property
      : MOVIE_FIELD_DEFAULTS[field as MovieField];
    if (setting?.enabled && fields[field]) candidate[setting.property.trim() || fallback] = fieldValues[field];
  }

  let posterReference = "";
  let previousPosterReference = "";
  const existingPoster = app.metadataCache.getFileCache(file)?.frontmatter?.poster;
  const incomingPoster = posterUrl.trim() || record.poster;
  // Update means filling missing metadata, not replacing a poster the user already has.
  // Check before downloading so we do not leave an unused image in the vault.
  if (!existingPoster && shouldApplyPoster(incomingPoster)) {
    if (posterStorageMode === "remote") {
      posterReference = incomingPoster;
    } else {
      const folder = normalizeVaultPath(moviesFolder) || "Media/Movies";
      const posterDestination = resolvePosterFolder(folder, posterFolder);
      const identity = getPosterIdentity(record, incomingPoster, file.basename);
      try {
        posterReference = await saveRemoteImage(app, incomingPoster, posterDestination, identity);
      } catch (error) {
        console.warn("Biblioteka: poster download failed during note update", error);
        new Notice("The note was updated, but its poster could not be downloaded.");
      }
    }
  }

  let posterWasAttached = false;
  let mergedRatings = mergeMovieRatings(app.metadataCache.getFileCache(file)?.frontmatter?.ratings, record.ratings);

  await app.fileManager.processFrontMatter(file, (fm) => {
    const existingIds = (fm.source_ids && typeof fm.source_ids === "object") ? fm.source_ids as Record<string, string> : {};
    fm.source_ids = { ...sourceIds, ...existingIds };
    const existingSources = Array.isArray(fm.sources) ? fm.sources as string[] : typeof fm.sources === "string" ? [fm.sources] : [];
    fm.sources = [...new Set([...existingSources, ...Object.keys(sourceIds).map((id) => getProviderDisplayName(id as MovieProviderId))])];
    for (const [key, value] of Object.entries(candidate)) {
      if (key === "source_ids" || key === "sources" || key === "tags" || value === undefined || value === null || value === "") continue;
      if (Array.isArray(value) && value.length === 0) continue;
      const current = fm[key];
      if (current === undefined || current === null || current === "") fm[key] = value;
    }
    const existingTags = Array.isArray(fm.tags) ? fm.tags as string[] : typeof fm.tags === "string" ? [fm.tags] : [];
    fm.tags = [...new Set([...existingTags, ...tags, "Biblioteka"])];
    if (!fm.poster && posterReference) {
      previousPosterReference = typeof fm.poster === "string" ? fm.poster : "";
      fm.poster = posterReference;
      posterWasAttached = true;
    }
    if (record.ratings.length) {
      mergedRatings = mergeMovieRatings(fm.ratings, record.ratings);
      fm.ratings = mergedRatings;
    }
  });

  const current = await app.vault.read(file);
  let next = current;
  if (posterWasAttached) {
    next = replacePosterEmbed(next, previousPosterReference, posterReference);
  }

  const start = "<!-- biblioteka:ratings:start -->";
  const end = "<!-- biblioteka:ratings:end -->";
  if (record.ratings.length) {
    const block = [start, "## Ratings", "", renderRatingsTable(mergedRatings), end].join("\n");
    const startIndex = next.indexOf(start);
    const endIndex = next.indexOf(end);
    if (startIndex >= 0 && endIndex > startIndex) next = next.slice(0, startIndex) + block + next.slice(endIndex + end.length);
    else next = `${next.trimEnd()}\n\n${block}\n`;
  }
  const plot = movieFields.plot.enabled ? read("plot") : "";
  if (plot) {
    const body = next.replace(/^---\n[\s\S]*?\n---\n?/, "").trim();
    const withoutManaged = body
      .replace(/^# .*$/m, "")
      .replace(/!\[\[[^\]]+\]\]/g, "")
      .replace(/!\[Poster\]\([^\n]+\)/g, "")
      .replace(/<!-- biblioteka:ratings:start -->[\s\S]*?<!-- biblioteka:ratings:end -->/g, "")
      .trim();
    if (!withoutManaged) {
      const heading = `# ${read("title")}\n`;
      const headingIndex = next.indexOf(heading);
      if (headingIndex >= 0) {
        const insertAt = headingIndex + heading.length;
        next = `${next.slice(0, insertAt)}\n${plot}\n${next.slice(insertAt)}`;
      } else next = `${next.trimEnd()}\n\n${plot}\n`;
    }
  }
  if (next !== current) await app.vault.modify(file, next);
}

function posterEmbed(reference: string): string {
  return /^https?:\/\//i.test(reference)
    ? `![Poster](${reference})`
    : `![[${reference}]]`;
}

function replacePosterEmbed(content: string, previousReference: string, nextReference: string): string {
  const nextEmbed = posterEmbed(nextReference);
  if (previousReference) {
    const previousEmbed = posterEmbed(previousReference);
    const previousIndex = content.indexOf(previousEmbed);
    if (previousIndex >= 0) {
      return `${content.slice(0, previousIndex)}${nextEmbed}${content.slice(previousIndex + previousEmbed.length)}`;
    }
  }
  if (content.includes(nextEmbed)) return content;
  return insertPosterEmbed(content, nextEmbed);
}

function insertPosterEmbed(content: string, embed: string): string {
  const heading = content.match(/^# .+$/m);
  if (heading && heading.index !== undefined) {
    const insertAt = heading.index + heading[0].length;
    return `${content.slice(0, insertAt)}\n\n${embed}${content.slice(insertAt)}`;
  }
  const frontmatter = content.match(/^---\n[\s\S]*?\n---\n?/);
  if (frontmatter) {
    const insertAt = frontmatter[0].length;
    return `${content.slice(0, insertAt)}\n${embed}\n${content.slice(insertAt)}`;
  }
  return `${embed}\n\n${content}`;
}

function resolvePosterFolder(moviesFolder: string, posterFolder: string): string {
  const configured = normalizeVaultPath(posterFolder) || "_posters";
  return configured.includes("/") ? configured : normalizeVaultPath(`${moviesFolder}/${configured}`);
}

function normalizeVaultPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")
    .split("/").filter((part) => part && part !== "." && part !== "..").join("/");
}

function getPosterIdentity(record: MovieRecord, posterUrl: string, fallback: string): string {
  const candidate = record.posterCandidates.find((item) => item.url === posterUrl);
  const provider = candidate?.source ?? record.fieldSources.poster
    ?? (record.sourceIds.kinopoisk ? "kinopoisk" : record.sourceIds.omdb ? "omdb" : "tmdb");
  const id = record.sourceIds[provider];
  return `${provider}-${id ?? fallback.replace(/[^a-zA-Z0-9-]+/g, "-").slice(0, 60)}`;
}

function splitList(value: string): string[] {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
}

function getProviderDisplayName(providerId: MovieProviderId): string {
  return providerId === "kinopoisk" ? "Кинопоиск" : providerId === "omdb" ? "OMDb" : "TMDB";
}
