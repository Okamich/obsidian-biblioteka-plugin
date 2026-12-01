# Movies regression checklist

Run after changes to movie search, provider resolution, preview, note creation, or update.

> [x] means the behavior has been verified in the current implementation and/or automated tests. It does not imply that every live API scenario has been manually repeated in Obsidian. Keep live integration checks open until they are actually run.

## Search and provider failures
- [ ] Run a live search for a Russian title that OMDb does not index directly (for example, «Матрица»).
- [x] Kinopoisk/TMDB results expose original or English titles as additional OMDb queries.
- [x] The original user query is searched before alternate titles.
- [x] Duplicate OMDb results are deduplicated by IMDb ID.
- [x] A failed alternate-title query does not discard results from successful queries.
- [x] A provider/API failure is reported without hiding results from other providers.
- [x] Providers are queried in configured priority order; later providers fill only missing fields.

## Identity and media types
- [x] Source IDs are stored under their provider key (for example, a Kinopoisk ID is not treated as an IMDb/TMDB ID).
- [x] IMDb ID is used for cross-provider matching whenever available.
- [x] Title matching accepts localized and original titles and requires a unique match for the expected year.
- [x] Ambiguous title/year matches are not linked automatically.
- [x] Kinopoisk TV_SERIES and MINI_SERIES are normalized as series.
- [ ] Verify TV_SHOW end to end through search, selection, resolution, and note creation. Defensive normalization at the note-write boundary is still in open PR #29.
- [x] TMDB movie enrichment is skipped for series and TV_SHOW records.

## Metadata and posters
- [x] Enabled fields are populated and disabled fields are excluded from provider enrichment.
- [x] Ratings from successful providers are collected, including vote counts when supplied.
- [x] Poster candidates are ranked by known image resolution, with stable provider order as the fallback.
- [x] Update preserves an existing poster property and its embed.
- [x] Update checks for an existing poster before downloading an incoming one.
- [x] A failed poster download is caught and does not abort metadata updates.

## Note workflow
- [x] Creating a new note writes selected metadata and provider-specific source IDs.
- [x] Duplicate warning offers open existing, update existing, create copy, and cancel.
- [x] Update fills missing metadata without replacing existing user-authored values.
- [x] Tags and source IDs are merged without deleting existing values.
- [x] The managed ratings block is replaced in place rather than duplicated.
- [x] Create copy bypasses duplicate detection only for that explicit action.
