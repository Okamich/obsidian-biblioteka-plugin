type Frontmatter = Record<string, unknown>;

/** Identify rating-refresh candidates without touching unrelated notes elsewhere in the vault. */
export function isRatingRefreshTarget(
  filePath: string,
  frontmatter: Frontmatter | undefined,
  moviesFolder: string,
): boolean {
  if (!frontmatter) return false;

  const sourceIds = frontmatter.source_ids && typeof frontmatter.source_ids === "object"
    ? frontmatter.source_ids as Record<string, unknown>
    : {};
  const hasProviderIds = Object.values(sourceIds).some((id) => id != null && String(id).trim().length > 0)
    || [frontmatter.kinopoisk_id, frontmatter.imdb_id].some((id) => id != null && String(id).trim().length > 0);
  if (!hasProviderIds) return false;

  const root = normalizeVaultPath(moviesFolder || "Media/Movies");
  const path = normalizeVaultPath(filePath);
  const isInsideMoviesFolder = path.startsWith(`${root}/`);
  const tags = Array.isArray(frontmatter.tags)
    ? frontmatter.tags
    : typeof frontmatter.tags === "string" ? [frontmatter.tags] : [];
  const isBibliotekaTagged = tags.some((tag) =>
    typeof tag === "string" && tag.trim().replace(/^#/, "").toLocaleLowerCase() === "biblioteka",
  );

  // The configured Movies folder keeps legacy notes eligible; the tag follows
  // Biblioteka notes that the user has moved elsewhere in the vault.
  return isInsideMoviesFolder || isBibliotekaTagged;
}

function normalizeVaultPath(value: string): string {
  return value.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}
