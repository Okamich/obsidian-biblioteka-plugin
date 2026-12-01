import { KinopoiskProvider, KinopoiskSearchItem, MediaKind } from "../providers/kinopoisk";
import { OMDbProvider, OMDbSearchItem } from "../providers/omdb";
import { TMDBProvider, TMDBSearchItem, TMDBSeriesSearchItem } from "../providers/tmdb";
import { MovieProviderId } from "../models/movie";
import { BibliotekaSettings } from "../settings";
import { isOmdbTooManyResultsError } from "./omdb-errors";

export interface UnifiedSearchResult {
  source: MovieProviderId;
  id: string;
  title: string;
  year: number;
  type: string;
  posterUrl: string;
  rating?: string | number;
  kinopoiskItem?: KinopoiskSearchItem;
  omdbItem?: OMDbSearchItem;
  tmdbItem?: TMDBSearchItem;\n  tmdbSeriesItem?: TMDBSeriesSearchItem;
}

export interface MediaSearchResponse {
  items: UnifiedSearchResult[];
  failures: string[];
}

export async function searchMedia(
  query: string,
  kind: MediaKind,
  settings: BibliotekaSettings,
): Promise<MediaSearchResponse> {
  const items: UnifiedSearchResult[] = [];
  const failures: string[] = [];
  const providerIds = getEnabledProviderIds(settings, kind);
  for (const providerId of providerIds) {
    try {
      if (providerId === "kinopoisk") {
        const key = settings.kinopoiskApiKey.trim();
        if (!key) { failures.push("Kinopoisk: API key missing"); continue; }
        const response = await new KinopoiskProvider(key).search(query);
        const matches = (response.films ?? []).filter((item) => matchesKind(item, kind));
        const filtered = settings.sfwFilter
          ? matches.filter((item) => !isExplicitAdultContent(item))
          : matches;
        for (const item of filtered) items.push({
          source: "kinopoisk",
          id: String(item.filmId),
          title: item.nameRu || item.nameEn || item.nameOriginal || "Untitled",
          year: item.year ?? 0,
          type: formatMediaType(item.type),
          posterUrl: item.posterUrlPreview || item.posterUrl || "",
          rating: item.rating,
          kinopoiskItem: item,
        });
      } else if (providerId === "omdb") {
        const key = settings.omdbApiKey.trim();
        if (!key) { failures.push("OMDb: API key missing"); continue; }
        const omdbType = kind === "movie" ? "movie" : kind === "series" ? "series" : undefined;
        const provider = new OMDbProvider(key);
        // OMDb indexes titles primarily by their English/original title. Search
        // the user's query first, then alternate titles discovered from earlier providers.
        const alternateTitles = items.flatMap((result) => {
          if (result.source === "kinopoisk" && result.kinopoiskItem) {
            const item = result.kinopoiskItem;
            return [item.nameOriginal, item.nameEn, item.nameRu];
          }
          if (result.source === "tmdb" && result.tmdbItem) {
            return [result.tmdbItem.original_title, result.tmdbItem.title];
          }
          return [];
        }).filter((title): title is string => Boolean(title?.trim()));
        const searchQueries = [...new Set([query, ...alternateTitles].map((title) => title.trim()).filter(Boolean))];
        const found = new Map<string, OMDbSearchItem>();
        for (const searchQuery of searchQueries) {
          try {
            const response = await provider.search(searchQuery, 1, omdbType);
            for (const item of response.Search ?? []) found.set(item.imdbID, item);
          } catch (error) {
            // OMDb reports this for broad terms. It is a search limitation, not
            // an outage: keep trying provider-discovered original titles.
            if (isOmdbTooManyResultsError(error)) continue;
            // A failed alternate query must not discard results from other queries.
            if (searchQuery === query) throw error;
          }
        }
        for (const item of found.values()) {
          if (item.Type === "episode") continue;
          if (kind === "movie" && item.Type !== "movie") continue;
          if (kind === "series" && item.Type !== "series") continue;
          if (settings.sfwFilter && isExplicitAdultContent({ filmId: 0, nameRu: item.Title })) continue;
          const year = Number(item.Year.match(/\d{4}/)?.[0] ?? 0);
          items.push({
            source: "omdb",
            id: item.imdbID,
            title: item.Title,
            year,
            type: item.Type === "series" ? "TV series" : "Movie",
            posterUrl: item.Poster !== "N/A" ? item.Poster : "",
            omdbItem: item,
          });
        }
      } else {
        const key = settings.tmdbApiKey.trim();
        if (!key) { failures.push("TMDB: API key missing"); continue; }
        const provider = new TMDBProvider(key);
        if (kind !== "series") {
          const response = await provider.search(query);
          for (const item of response.results ?? []) {
            if (settings.sfwFilter && isExplicitAdultContent({ filmId: 0, nameRu: item.title })) continue;
            items.push({
              source: "tmdb", id: String(item.id), title: item.title || item.original_title || "Untitled",
              year: Number(item.release_date?.slice(0, 4) ?? 0), type: "Movie",
              posterUrl: provider.posterUrl(item.poster_path), rating: item.vote_average, tmdbItem: item,
            });
          }
        }
        if (kind !== "movie") {
          const response = await provider.searchSeries(query);
          for (const item of response.results ?? []) {
            if (settings.sfwFilter && isExplicitAdultContent({ filmId: 0, nameRu: item.name })) continue;
            items.push({
              source: "tmdb", id: String(item.id), title: item.name || item.original_name || "Untitled",
              year: Number(item.first_air_date?.slice(0, 4) ?? 0), type: "TV series",
              posterUrl: provider.posterUrl(item.poster_path), rating: item.vote_average, tmdbSeriesItem: item,
            });
          }
        }
      }
    } catch (error) {
      failures.push(`${providerId === "kinopoisk" ? "Kinopoisk" : providerId === "omdb" ? "OMDb" : "TMDB"}: ${getErrorMessage(error)}`);
    }
  }
  return { items, failures };
}

function getProviderApiKey(settings: BibliotekaSettings, providerId: MovieProviderId): string {
  if (providerId === "kinopoisk") return settings.kinopoiskApiKey.trim();
  if (providerId === "omdb") return settings.omdbApiKey.trim();
  return settings.tmdbApiKey.trim();
}

export function getEnabledProviderIds(settings: BibliotekaSettings, kind: MediaKind = "movie"): MovieProviderId[] {
  if (kind === "all") {
    const combined = [...settings.providerOrder, ...settings.seriesProviderOrder];
    return [...new Set(combined)].filter((id) =>
      (settings.enabledProviders[id] || settings.seriesEnabledProviders[id])
      && Boolean(getProviderApiKey(settings, id)),
    );
  }
  const isSeries = kind === "series";
  const order = isSeries ? settings.seriesProviderOrder : settings.providerOrder;
  const enabled = isSeries ? settings.seriesEnabledProviders : settings.enabledProviders;
  return order.filter((id) => enabled[id] && Boolean(getProviderApiKey(settings, id)));
}


function isExplicitAdultContent(item: KinopoiskSearchItem): boolean {
  const genreNames = (item.genres ?? []).map((genre) =>
    typeof genre === "string" ? genre : genre.genre ?? "",
  );

  const metadata = [
    item.nameRu,
    item.nameEn,
    item.nameOriginal,
    item.description,
    ...genreNames,
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFKC")
    .toLocaleLowerCase();

  // Kinopoisk does not consistently expose a dedicated "erotica" genre.
  // Check titles, descriptions and any genre labels that are available.
  const explicitTerms =
    /(?:^|[^\p{L}\p{N}])(?:порно(?:граф\p{L}*)?|эротик\p{L}*|нимфоман\p{L}*|для\s+взрослых|xxx|хентай|hentai|porn(?:ography)?|erotic\p{L}*|nymphomaniac|nymphomania|sexploitation|softcore|hardcore|adult\s+(?:film|content))(?:$|[^\p{L}\p{N}])/iu;

  const explicitPhrases =
    /(?:откровенн\p{L}*\s+(?:сексуальн\p{L}*\s+)?сцен\p{L}*|сцен\p{L}*\s+(?:откровенного\s+)?секс\p{L}*|explicit\s+(?:sexual\s+)?content|graphic\s+sex(?:ual)?)/iu;

  return explicitTerms.test(metadata) || explicitPhrases.test(metadata);
}


function matchesKind(item: KinopoiskSearchItem, kind: MediaKind): boolean {
  if (kind === "all") return true;
  const type = (item.type ?? "").toUpperCase();
  const isSeries = type.includes("TV") || type.includes("SERIES");
  return kind === "series" ? isSeries : !isSeries;
}

function formatMediaType(type?: string): string {
  switch ((type ?? "").toUpperCase()) {
    case "FILM":
      return "Movie";
    case "TV_SERIES":
    case "MINI_SERIES":
      return "TV series";
    case "TV_SHOW":
      return "TV series";
    default:
      return type ?? "";
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred.";
}
