# Movies regression checklist

Run after changes to movie search, provider resolution, preview, note creation, or update.

## Search and provider failures
- [ ] Search a Russian title that OMDb does not index directly (for example, «Матрица»).
- [ ] Confirm Kinopoisk/TMDB results expose the original or English title as an additional OMDb query.
- [ ] Confirm the original user query is still searched first.
- [ ] Confirm duplicate OMDb results are deduplicated by IMDb ID.
- [ ] Confirm a failed alternate-title query does not discard results from successful queries.
- [ ] Confirm a primary provider/API failure is reported without hiding results from other providers.
- [ ] Confirm provider priority remains the configured order and later providers only fill missing fields.

## Identity and media types
- [ ] Confirm source ID is stored with its provider key (for example, Kinopoisk ID is not treated as an IMDb/TMDB ID).
- [ ] Confirm IMDb ID is used for cross-provider matching whenever available.
- [ ] Confirm title matching accepts localized and original titles, but only links a unique result for the expected year.
- [ ] Confirm ambiguous title/year matches are not linked.
- [ ] Confirm Kinopoisk TV_SERIES and MINI_SERIES remain series.
- [ ] Confirm Kinopoisk TV_SHOW remains tv_show through search, selection, resolution, and note creation.
- [ ] Confirm TMDB movie enrichment is not applied to series or TV_SHOW records.

## Metadata and posters
- [ ] Confirm enabled fields are populated and disabled fields remain untouched.
- [ ] Confirm ratings from all successful providers are collected with vote counts where available.
- [ ] Confirm poster candidates are ranked by known image resolution while preserving stable fallback order.
- [ ] Confirm Update preserves an existing poster property and its embed.
- [ ] Confirm Update does not download an incoming poster when a poster already exists.
- [ ] Confirm a failed poster download does not prevent metadata update.

## Note workflow
- [ ] Confirm creating a new note writes selected metadata and source IDs.
- [ ] Confirm duplicate warning offers open existing, update missing fields, create copy, and cancel.
- [ ] Confirm Update fills missing metadata without overwriting user-authored values.
- [ ] Confirm tags and source IDs are merged without deleting existing values.
- [ ] Confirm ratings block is updated without duplicating it.
- [ ] Confirm Create copy bypasses duplicate detection only for that explicit action.
