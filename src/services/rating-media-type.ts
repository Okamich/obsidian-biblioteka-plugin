export type RatingRefreshMediaType = "movie" | "series" | "tv_show";

/** Preserve the selected media type when rebuilding a record for rating refresh. */
export function normalizeRatingMediaType(value: unknown): RatingRefreshMediaType {
  const normalized = String(value ?? "").trim().toLocaleLowerCase().replace(/[\s-]+/g, "_");

  if (normalized === "tv_show" || normalized === "tvshow") return "tv_show";
  if (normalized === "series" || normalized.includes("сериал")) return "series";
  if (normalized === "movie" || normalized === "film" || normalized.includes("фильм")) return "movie";

  // Keep the historical fallback for notes without a recognized type.
  return "movie";
}
