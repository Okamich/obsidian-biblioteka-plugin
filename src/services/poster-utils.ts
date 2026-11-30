/** True when an incoming poster may be added without replacing a note's existing poster. */
export function shouldAttachPoster(existingPoster: unknown, incomingPoster: string): boolean {
  const hasExistingPoster = typeof existingPoster === "string" && existingPoster.trim().length > 0;
  return !hasExistingPoster && incomingPoster.trim().length > 0;
}
