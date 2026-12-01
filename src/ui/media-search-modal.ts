import { App, Modal, Notice, Plugin } from "obsidian";
import { SeriesField, MovieRecord } from "../models/movie";
import { resolveMovieRecord } from "../providers/movie-resolver";
import { DuplicateWarningModal } from "./duplicate-warning-modal";
import { renderMoviePreview } from "./movie-preview-view";
import type { MoviePreviewFields } from "./movie-preview-view";
import {
  collectMovieNoteValues,
  createMovieNoteFromPreview,
  findMovieNoteDuplicates,
  updateMovieNoteFromPreview,
} from "../services/movie-note-workflow-service";
import { BibliotekaSettings, MOVIE_FIELD_ORDER, SERIES_FIELD_ORDER } from "../settings";
import type { MediaKind } from "../providers/kinopoisk";
import { searchMedia } from "../services/media-search-service";
import type { UnifiedSearchResult } from "../services/media-search-service";

interface MediaSearchPlugin extends Plugin {
  settings: BibliotekaSettings;
}

export class MediaSearchModal extends Modal {
  private readonly plugin: MediaSearchPlugin;
  private resultsEl: HTMLElement;
  private controlsEl: HTMLElement;
  private queryInput: HTMLInputElement;
  private kindSelect: HTMLSelectElement;
  private searchButton: HTMLButtonElement;

  constructor(app: App, plugin: MediaSearchPlugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("biblioteka-search-modal");

    contentEl.createEl("h2", { text: "Add media" });
    contentEl.createEl("p", {
      text: "Search movies and TV series across enabled providers.",
      cls: "biblioteka-muted",
    });

    this.controlsEl = contentEl.createDiv({ cls: "biblioteka-search-controls" });
    const controls = this.controlsEl;
    this.queryInput = controls.createEl("input", {
      attr: { type: "search", placeholder: "Enter a title…" },
    });
    this.queryInput.setAttribute("aria-label", "Media title");

    this.kindSelect = controls.createEl("select", {
      attr: { "aria-label": "Media type" },
    });
    this.kindSelect.createEl("option", { text: "All types", attr: { value: "all" } });
    this.kindSelect.createEl("option", { text: "Movies", attr: { value: "movie" } });
    this.kindSelect.createEl("option", { text: "TV series", attr: { value: "series" } });

    this.searchButton = controls.createEl("button", {
      text: "Search",
      cls: "mod-cta",
    });
    this.searchButton.addEventListener("click", () => void this.runSearch());
    this.queryInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") void this.runSearch();
    });

    this.resultsEl = contentEl.createDiv({ cls: "biblioteka-search-results" });
    this.queryInput.focus();
  }

  private async runSearch(): Promise<void> {
    const query = this.queryInput.value.trim();
    if (!query) {
      new Notice("Enter a title to search.");
      return;
    }

    this.searchButton.disabled = true;
    this.searchButton.setText("Searching…");
    this.resultsEl.empty();
    this.resultsEl.createEl("p", { text: "Searching enabled providers…" });

    try {
      const kind = this.kindSelect.value as MediaKind;
      const { items, failures } = await searchMedia(query, kind, this.plugin.settings);

      this.resultsEl.empty();
      if (items.length === 0) {
        this.resultsEl.createEl("p", {
          text: failures.length ? `No results. ${failures.join(" · ")}` : "No matching titles found.",
          cls: failures.length ? "biblioteka-error" : "biblioteka-muted",
        });
        return;
      }

      this.resultsEl.createEl("p", {
        text: `Found ${items.length} result(s).${failures.length ? " Some providers could not be searched: " + failures.join(" · ") : ""}`,
        cls: failures.length ? "biblioteka-error" : "biblioteka-muted",
      });
      for (const item of items) this.renderResult(item);
    } catch (error) {
      this.resultsEl.empty();
      this.resultsEl.createEl("p", {
        text: getErrorMessage(error),
        cls: "biblioteka-error",
      });
    } finally {
      this.searchButton.disabled = false;
      this.searchButton.setText("Search");
    }
  }

  private renderResult(item: UnifiedSearchResult): void {
    const row = this.resultsEl.createDiv({ cls: "biblioteka-result" });
    const posterUrl = item.posterUrl;
    if (posterUrl) {
      row.createEl("img", {
        attr: {
          src: posterUrl,
          alt: item.title || "Poster",
          loading: "lazy",
        },
        cls: "biblioteka-result-poster",
      });
    }

    const info = row.createDiv({ cls: "biblioteka-result-info" });
    info.createEl("strong", { text: item.title });
    const details = [
      item.year ? String(item.year) : "",
      item.type,
      item.rating ? `★ ${item.rating}` : "",
      item.source === "kinopoisk" ? "Kinopoisk" : item.source === "omdb" ? "OMDb" : "TMDB",
    ].filter(Boolean);
    info.createEl("div", {
      text: details.join(" · ") || "Details unavailable",
      cls: "biblioteka-muted",
    });

    const selectButton = info.createEl("button", {
      text: "Select",
      cls: "biblioteka-result-select",
    });
    selectButton.addEventListener("click", () => void this.openPreview(item, selectButton));
  }

  private async openPreview(
    item: UnifiedSearchResult,
    selectButton: HTMLButtonElement,
  ): Promise<void> {
    selectButton.disabled = true;
    selectButton.setText("Loading and combining sources…");
    try {
      const selection = {
        source: item.source,
        id: item.id,
        title: item.title,
        year: item.year,
        mediaType: item.type === "TV series" || item.type === "TV show" ? "series" as const : "movie" as const,
        originalTitle: item.kinopoiskItem?.nameOriginal || item.kinopoiskItem?.nameEn || item.tmdbItem?.original_title || item.tmdbSeriesItem?.original_name,
      };
      const failures: string[] = [];
      const record = await resolveMovieRecord(
        selection,
        (selection.mediaType === "series"
          ? this.plugin.settings.seriesProviderOrder.filter((id) => this.plugin.settings.seriesEnabledProviders[id])
          : this.plugin.settings.providerOrder.filter((id) => this.plugin.settings.enabledProviders[id])),
        {
          kinopoisk: this.plugin.settings.kinopoiskApiKey,
          omdb: this.plugin.settings.omdbApiKey,
          tmdb: this.plugin.settings.tmdbApiKey,
        },
        (provider, error) => failures.push(`${provider}: ${getErrorMessage(error)}`),
        getEnabledMovieFields(this.plugin.settings, selection.mediaType === "series"),
      );
      if (!record.title) record.title = item.title;
      if (!record.year && item.year) record.year = item.year;
      if (record.posterCandidates.length === 0 && item.posterUrl) {
        record.poster = item.posterUrl;
        record.posterCandidates.push({ source: item.source, url: item.posterUrl });
      }
      if (failures.length) new Notice(`Some providers could not enrich this title: ${failures.join(" · ")}`);
      this.showPreview(record, selectButton);
    } catch (error) {
      new Notice(`Could not load media details: ${getErrorMessage(error)}`);
      selectButton.disabled = false;
      selectButton.setText("Select");
    }
  }

  private showPreview(record: MovieRecord, selectButton: HTMLButtonElement): void {
    this.controlsEl.hide();
    this.resultsEl.hide();

    renderMoviePreview(this.contentEl, record, this.plugin.settings, {
      onBack: () => {
        const preview = this.contentEl.querySelector(".biblioteka-preview");
        preview?.remove();
        this.controlsEl.show();
        this.resultsEl.show();
        selectButton.disabled = false;
        selectButton.setText("Select");
      },
      onCreate: (posterUrl, fields, button) => {
        void this.createNote(record, posterUrl, fields, button);
      },
    });
  }

  private async createNote(
    record: MovieRecord,
    posterUrl: string,
    fields: MoviePreviewFields,
    button: HTMLButtonElement,
    skipDuplicateCheck = false,
  ): Promise<void> {
    const values = collectMovieNoteValues(fields);
    const title = values.title ?? "";
    if (!title) {
      new Notice("A title is required to create a note.");
      fields.title?.focus();
      return;
    }

    button.disabled = true;
    button.setText(skipDuplicateCheck ? "Creating…" : "Checking duplicates…");
    try {
      if (!skipDuplicateCheck) {
        const duplicates = await findMovieNoteDuplicates(this.app, this.plugin.settings, record, values);
        if (duplicates.length > 0) {
          new DuplicateWarningModal(
            this.app,
            duplicates,
            async (file) => {
              await this.app.workspace.getLeaf(false).openFile(file);
              this.close();
            },
            async (file) => {
              button.setText("Updating…");
              try {
                await updateMovieNoteFromPreview(this.app, file, record, values, this.plugin.settings, posterUrl);
                new Notice(`Updated: ${file.path}`);
                this.close();
              } catch (error) {
                new Notice(`Could not update note: ${getErrorMessage(error)}`);
                button.disabled = false;
                button.setText("Create note");
              }
            },
            () => void this.createNote(record, posterUrl, fields, button, true),
            () => {
              button.disabled = false;
              button.setText("Create note");
            },
          ).open();
          return;
        }
      }

      button.setText("Creating…");
      const { file, notePath } = await createMovieNoteFromPreview(
        this.app,
        record,
        values,
        posterUrl,
        this.plugin.settings,
      );
      await this.app.workspace.getLeaf(false).openFile(file);
      new Notice(`Created: ${notePath}`);
      this.close();
    } catch (error) {
      new Notice(`Could not create note: ${getErrorMessage(error)}`);
      button.disabled = false;
      button.setText("Create note");
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

function getEnabledMovieFields(settings: BibliotekaSettings, series = false): SeriesField[] {
  if (series) return SERIES_FIELD_ORDER.filter((field) => settings.seriesFields[field]?.enabled !== false);
  return MOVIE_FIELD_ORDER.filter((field) => settings.movieFields[field]?.enabled !== false);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred.";
}
