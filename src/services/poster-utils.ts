import type { PosterCandidate } from "../models/movie";

/** True when a non-empty poster selection should be applied to the note. */
export function shouldApplyPoster(incomingPoster: string): boolean {
  return incomingPoster.trim().length > 0;
}

/**
 * Prefer the candidate with the largest known pixel area. Providers that do not
 * expose dimensions remain available, but cannot outrank a measurable image.
 * Stable ordering preserves provider order when dimensions are equal/unknown.
 */
export function rankPosterCandidates(candidates: PosterCandidate[]): PosterCandidate[] {
  const unique = candidates.filter((candidate, index, all) =>
    Boolean(candidate.url)
    && all.findIndex((item) => item.url === candidate.url) === index,
  );

  return unique
    .map((candidate, index) => ({ candidate, index, area:
      candidate.width && candidate.height ? candidate.width * candidate.height : -1,
    }))
    .sort((a, b) => b.area - a.area || a.index - b.index)
    .map(({ candidate }) => candidate);
}
