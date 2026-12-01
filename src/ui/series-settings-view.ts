import { App, Notice, Setting, SettingGroup } from "obsidian";
import { MovieProviderId } from "../models/movie";
import {
  BibliotekaSettings,
  getSeriesFieldPropertyError,
  SERIES_FIELD_DEFAULTS,
  SERIES_FIELD_LABELS,
  SERIES_FIELD_ORDER,
} from "../settings";
import { FolderSuggest } from "./folder-suggest";
import type { SettingsPlugin } from "./movie-settings-view";

export function renderSeriesSettings(containerEl: HTMLElement, app: App, plugin: SettingsPlugin): void {
  const group = new SettingGroup(containerEl);
  group.setHeading("Series");
  const section = group.listEl;
  section.createEl("p", {
    text: "Independent settings for TV series. Sources, metadata fields and note storage are configured separately from Movies.",
    cls: "biblioteka-muted",
  });

  section.createEl("h4", { text: "Folders", cls: "biblioteka-settings-subheading" });
  new Setting(section)
    .setName("Series folder")
    .setDesc("Destination folder for series notes. Default: Media/Series.")
    .addText((text) => {
      text.setPlaceholder("Media/Series")
        .setValue(plugin.settings.seriesFolder)
        .onChange(async (value) => {
          plugin.settings.seriesFolder = value.trim() || "Media/Series";
          await plugin.saveSettings();
        });
      new FolderSuggest(app, text.inputEl);
    });

  section.createEl("h4", { text: "File name", cls: "biblioteka-settings-subheading" });
  new Setting(section)
    .setName("File name format")
    .setDesc("Available variables: {{title}} and {{year}}. Default: {{title}}.")
    .addText((text) => text
      .setPlaceholder("{{title}}")
      .setValue(plugin.settings.seriesFileNameTemplate)
      .onChange(async (value) => {
        plugin.settings.seriesFileNameTemplate = value.trim() || "{{title}}";
        await plugin.saveSettings();
      }));

  section.createEl("h4", { text: "API sources", cls: "biblioteka-settings-subheading" });
  section.createEl("p", {
    text: "Choose the providers used for series and drag them to set search and metadata priority.",
    cls: "biblioteka-muted",
  });
  const providerRows = section.createDiv({ cls: "biblioteka-provider-list" });
  const moveProvider = async (providerId: MovieProviderId, direction: -1 | 1): Promise<void> => {
    const order = [...plugin.settings.seriesProviderOrder];
    const from = order.indexOf(providerId);
    const to = from + direction;
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    plugin.settings.seriesProviderOrder = order;
    await plugin.saveSettings();
    renderProviderRows();
  };
  const renderProviderRows = (): void => {
    providerRows.empty();
    for (const providerId of plugin.settings.seriesProviderOrder) {
      const label = providerId === "kinopoisk" ? "Kinopoisk" : providerId === "omdb" ? "OMDb" : "TMDB";
      const row = providerRows.createDiv({ cls: "biblioteka-provider-row" });
      row.draggable = true;
      row.createSpan({ text: "☰", cls: "biblioteka-provider-handle" }).setAttribute("aria-label", "Drag to reorder");
      row.createSpan({ text: label, cls: "biblioteka-provider-name" });
      const toggle = row.createEl("input", { attr: { type: "checkbox" } });
      toggle.checked = plugin.settings.seriesEnabledProviders[providerId];
      toggle.setAttribute("aria-label", `Enable ${label} for Series`);
      toggle.addEventListener("change", async () => {
        plugin.settings.seriesEnabledProviders[providerId] = toggle.checked;
        await plugin.saveSettings();
        renderProviderRows();
      });
      const up = row.createEl("button", { text: "↑", cls: "biblioteka-provider-move" });
      up.setAttribute("aria-label", `Move ${label} up`);
      up.disabled = plugin.settings.seriesProviderOrder[0] === providerId;
      up.addEventListener("click", () => void moveProvider(providerId, -1));
      const down = row.createEl("button", { text: "↓", cls: "biblioteka-provider-move" });
      down.setAttribute("aria-label", `Move ${label} down`);
      down.disabled = plugin.settings.seriesProviderOrder[plugin.settings.seriesProviderOrder.length - 1] === providerId;
      down.addEventListener("click", () => void moveProvider(providerId, 1));
      row.addEventListener("dragstart", (event) => {
        event.dataTransfer?.setData("text/plain", providerId);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        row.addClass("is-dragging");
      });
      row.addEventListener("dragend", () => row.removeClass("is-dragging"));
      row.addEventListener("dragover", (event) => event.preventDefault());
      row.addEventListener("drop", (event) => {
        event.preventDefault();
        const dragged = event.dataTransfer?.getData("text/plain") as MovieProviderId;
        if (!dragged || dragged === providerId) return;
        const order = [...plugin.settings.seriesProviderOrder];
        const from = order.indexOf(dragged);
        const to = order.indexOf(providerId);
        if (from < 0 || to < 0) return;
        order.splice(from, 1);
        order.splice(to, 0, dragged);
        plugin.settings.seriesProviderOrder = order;
        void plugin.saveSettings().then(renderProviderRows);
      });
    }
  };
  renderProviderRows();

  const fields = section.createEl("details", { cls: "biblioteka-settings-disclosure biblioteka-fields-disclosure" });
  fields.createEl("summary", { text: "Metadata fields" });
  const fieldsContent = fields.createDiv({ cls: "biblioteka-settings-section-content" });
  fieldsContent.createEl("p", {
    text: "Choose which series metadata fields to process and the property names used in note frontmatter. These settings do not affect Movies.",
    cls: "biblioteka-muted",
  });
  const metadataGroup = new SettingGroup(fieldsContent);
  for (const field of SERIES_FIELD_ORDER) {
    const fieldSetting = plugin.settings.seriesFields[field];
    new Setting(metadataGroup.listEl)
      .setName(SERIES_FIELD_LABELS[field])
      .addText((text) => text
        .setPlaceholder(SERIES_FIELD_DEFAULTS[field].property)
        .setValue(fieldSetting.property)
        .onChange(async (value) => {
          const candidate = value.trim();
          const error = getSeriesFieldPropertyError(field, candidate, plugin.settings.seriesFields);
          if (error) {
            new Notice(error);
            text.setValue(fieldSetting.property);
            return;
          }
          plugin.settings.seriesFields[field].property = candidate;
          await plugin.saveSettings();
        }))
      .addToggle((toggle) => toggle
        .setValue(field === "title" ? true : fieldSetting.enabled)
        .setDisabled(field === "title")
        .onChange(async (value) => {
          if (field === "title") return;
          plugin.settings.seriesFields[field].enabled = value;
          await plugin.saveSettings();
        }));
  }
}
