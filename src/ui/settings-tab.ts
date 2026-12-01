import { App, Plugin, PluginSettingTab, Setting, SettingGroup } from "obsidian";
import { BibliotekaSettings } from "../settings";
import { renderApiSettings } from "./api-settings-view";
import { FolderSuggest } from "./folder-suggest";
import { renderMovieSettings, SettingsPlugin } from "./movie-settings-view";\nimport { renderSeriesSettings } from "./series-settings-view";

export class BibliotekaSettingTab extends PluginSettingTab {
  plugin: SettingsPlugin;

  constructor(app: App, plugin: SettingsPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Biblioteka" });
    containerEl.createEl("p", {
      text: "Media Library for Obsidian — development build.",
      cls: "biblioteka-status",
    });

    const generalGroup = new SettingGroup(containerEl);
    const generalSection = generalGroup.listEl;
    new Setting(generalSection)
      .setName("Library folder")
      .setDesc("Root folder for the media library. Default: Media.")
      .addText((text) => {
        text.setPlaceholder("Media")
          .setValue(this.plugin.settings.defaultMediaFolder)
          .onChange(async (value) => {
            this.plugin.settings.defaultMediaFolder = value.trim() || "Media";
            await this.plugin.saveSettings();
          });
        new FolderSuggest(this.app, text.inputEl);
      });

    new Setting(generalSection)
      .setName("Remote poster URLs")
      .setDesc("When enabled, embed poster images from their source without downloading them. When disabled, save posters locally.")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.posterStorageMode === "remote")
        .onChange(async (value) => {
          this.plugin.settings.posterStorageMode = value ? "remote" : "local";
          await this.plugin.saveSettings();
        }));

    new Setting(generalSection)
      .setName("Posters folder")
      .setDesc("Vault folder for locally saved posters. Default: Media/_posters. A simple name such as _posters is relative to the Movies folder; a full path is used as-is.")
      .addText((text) => {
        text.setPlaceholder("Media/_posters")
          .setValue(this.plugin.settings.posterFolder || "Media/_posters")
          .onChange(async (value) => {
            this.plugin.settings.posterFolder = value.trim().replace(/^\/+|\/+$/g, "") || "Media/_posters";
            await this.plugin.saveSettings();
          });
        new FolderSuggest(this.app, text.inputEl);
      });

    new Setting(generalSection)
      .setName("NSFW filter")
      .setDesc("Hide explicitly pornographic and adult content. Ordinary 18+ movies remain visible.")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.sfwFilter)
        .onChange(async (value) => {
          this.plugin.settings.sfwFilter = value;
          await this.plugin.saveSettings();
        }));

    renderApiSettings(containerEl, this.plugin);
    renderMovieSettings(containerEl, this.app, this.plugin);\n    renderSeriesSettings(containerEl, this.app, this.plugin);
  }
}
