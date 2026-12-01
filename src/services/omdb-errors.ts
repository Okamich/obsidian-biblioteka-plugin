export function isOmdbTooManyResultsError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "An unexpected error occurred.";
  return /too many results/i.test(message);
}
