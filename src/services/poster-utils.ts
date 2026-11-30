/** True when a non-empty poster selection should be applied to the note. */
export function shouldApplyPoster(incomingPoster: string): boolean {
  return incomingPoster.trim().length > 0;
}
