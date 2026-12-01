import { App, TFile } from "obsidian";
import { MovieField, MovieRecord } from "../models/movie";
import { BibliotekaSettings, MOVIE_FIELD_DEFAULTS } from "../settings";
import { findDuplicateNotes, DuplicateMatch } from "./duplicate-service";
import { createMovieNote } from "./movie-note-service";
import { updateExistingMovieNote } from "./movie-note-update-service";

export type MovieNoteValues = Record<string, string>;

export function collectMovieNoteValues(fields: Record<string, { value: string }>): MovieNoteValues {
  const values: MovieNoteValues = {};
  for (const [key, field] of Object.entries(fields)) values[key] = field.value.trim();
  return values;
}

export async function findMovieNoteDuplicates(
  app: App,
  settings: BibliotekaSettings,
  record: MovieRecord,
  values: MovieNoteValues,
): Promise<DuplicateMatch[]> {
  const isSeries = record.type === "series";
  const fields = isSeries ? settings.seriesFields : settings.movieFields;
  const folder = isSeries ? settings.seriesFolder : settings.moviesFolder;
  return findDuplicateNotes(
    app,
    folder,
    { ...record.sourceIds },
    values.title ?? "",
    Number(values.year) || 0,
    record.type,
    getMovieFieldProperty(fields, "title"),
    getMovieFieldProperty(fields, "year"),
  );
}

export async function updateMovieNoteFromPreview(
  app: App,
  file: TFile,
  record: MovieRecord,
  values: MovieNoteValues,
  settings: BibliotekaSettings,
  posterUrl: string,
): Promise<void> {
  const isSeries = record.type === "series";
  const fields = isSeries ? settings.seriesFields : settings.movieFields;
  const folder = isSeries ? settings.seriesFolder : settings.moviesFolder;
  await updateExistingMovieNote(
    app,
    file,
    record,
    values,
    fields,
    folder,
    posterUrl,
    settings.posterStorageMode === "remote" ? "remote" : "local",
    settings.posterFolder || "_posters",
  );
}

export async function createMovieNoteFromPreview(
  app: App,
  record: MovieRecord,
  values: MovieNoteValues,
  posterUrl: string,
  settings: BibliotekaSettings,
): Promise<{ file: TFile; notePath: string }> {
  const isSeries = record.type === "series";
  return createMovieNote(app, record, values, posterUrl, {
    moviesFolder: isSeries ? settings.seriesFolder : settings.moviesFolder,
    fileNameTemplate: isSeries ? settings.seriesFileNameTemplate : settings.movieFileNameTemplate,
    movieFields: isSeries ? settings.seriesFields : settings.movieFields,
    posterStorageMode: settings.posterStorageMode === "remote" ? "remote" : "local",
    posterFolder: settings.posterFolder || "_posters",
  });
}

function getMovieFieldProperty(fields: BibliotekaSettings["movieFields"], field: MovieField): string {
  return fields[field]?.property.trim() || MOVIE_FIELD_DEFAULTS[field].property;
}
