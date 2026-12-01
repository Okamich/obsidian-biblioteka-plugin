import { Notice, Plugin } from "obsidian";
import { MovieProviderId } from "./models/movie";
import { refreshRatings } from "./services/rating-service";
import { registerPosterCleanup } from "./services/poster-cleanup-service";
import { MediaSearchModal } from "./ui/media-search-modal";
import { getEnabledProviderIds } from "./services/media-search-service";
import { DEFAULT_SETTINGS, BibliotekaSettings, normalizeMovieFieldSettings, normalizeSeriesFieldSettings } from "./settings";
import { BibliotekaSettingTab } from "./ui/settings-tab";

export default class BibliotekaPlugin extends Plugin {
  settings: BibliotekaSettings;

  async onload(): Promise<void> {
    await this.loadSettings();
    registerPosterCleanup(this);

    this.addCommand({
      id: "add-media",
      name: "Add media",
      callback: () => {
        if (![...getEnabledProviderIds(this.settings, "movie"), ...getEnabledProviderIds(this.settings, "series")].some((id) => getProviderApiKey(this.settings, id))) {
          new Notice("Enable at least one provider and add its API key in Biblioteka settings.");
          return;
        }
        new MediaSearchModal(this.app, this).open();
      },
    });

    this.addCommand({
      id: "refresh-ratings",
      name: "Refresh Ratings",
      callback: () => void refreshRatings(this.app, this.settings),
    });

    this.addSettingTab(new BibliotekaSettingTab(this.app, this));
    console.log("Biblioteka loaded");
  }

  async loadSettings(): Promise<void> {
    const saved = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
    // Migrate the previous default (relative to Movies) to the shared media-library folder.
    if (!saved?.posterFolder || saved.posterFolder === "_posters") {
      this.settings.posterFolder = DEFAULT_SETTINGS.posterFolder;
    }
    this.settings.enabledProviders = {
      ...DEFAULT_SETTINGS.enabledProviders,
      ...(saved?.enabledProviders ?? {}),
    };
    this.settings.movieFields = normalizeMovieFieldSettings(saved?.movieFields);
    this.settings.seriesFields = normalizeSeriesFieldSettings(saved?.seriesFields);
    this.settings.seriesEnabledProviders = {
      ...DEFAULT_SETTINGS.seriesEnabledProviders,
      ...(saved?.seriesEnabledProviders ?? {}),
    };
    const savedSeriesOrder = Array.isArray(saved?.seriesProviderOrder) ? saved.seriesProviderOrder : [];
    this.settings.seriesProviderOrder = [
      ...savedSeriesOrder.filter((id: string) => id === "kinopoisk" || id === "omdb" || id === "tmdb"),
      ...DEFAULT_SETTINGS.seriesProviderOrder.filter((id) => !savedSeriesOrder.includes(id)),
    ];
    const savedOrder = Array.isArray(saved?.providerOrder) ? saved.providerOrder : [];
    this.settings.providerOrder = [
      ...savedOrder.filter((id: string) => id === "kinopoisk" || id === "omdb" || id === "tmdb"),
      ...DEFAULT_SETTINGS.providerOrder.filter((id) => !savedOrder.includes(id)),
    ];
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}

function getProviderApiKey(settings: BibliotekaSettings, providerId: MovieProviderId): string {
  if (providerId === "kinopoisk") return settings.kinopoiskApiKey.trim();
  if (providerId === "omdb") return settings.omdbApiKey.trim();
  return settings.tmdbApiKey.trim();
}
