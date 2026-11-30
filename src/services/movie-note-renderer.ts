import { stringifyYaml } from "obsidian";
import { MovieRecord } from "../models/movie";
import { renderRatingsTable } from "./ratings-renderer";

interface RenderMovieNoteOptions {
  properties: Record<string, unknown>;
  title: string;
  posterPath: string;
  plot: string;
  ratings: MovieRecord["ratings"];
  fileNameTemplate: string;
  year: string;
  identity: string;
}

export function renderMovieNote(options: RenderMovieNoteOptions): { content: string; baseName: string } {
  const { properties, title, posterPath, plot, ratings, fileNameTemplate, year, identity } = options;
  const frontmatter = stringifyYaml(properties).trimEnd();
  const posterEmbed = posterPath
    ? /^https?:\/\//i.test(posterPath)
      ? `![Poster](${posterPath})`
      : `![[${posterPath}]]`
    : "";
  const body = [
    `# ${title}`,
    posterEmbed,
    plot,
    ratings.length ? ["", "<!-- biblioteka:ratings:start -->", "## Ratings", "", renderRatingsTable(ratings), "<!-- biblioteka:ratings:end -->"].join("\n") : "",
  ].filter(Boolean).join("\n\n");
  const content = `---\n${frontmatter}\n---\n\n${body.trim()}\n`;
  const fileName = renderFileNameTemplate(fileNameTemplate, title, year);
  const baseName = sanitizeFileName(fileName) || `media-${identity}`;
  return { content, baseName };
}

function renderFileNameTemplate(template: string, title: string, year: string): string {
  return template
    .replace(/\{\{\s*title\s*\}\}/gi, title)
    .replace(/\{\{\s*year\s*\}\}/gi, year)
    .replace(/\{\{[^{}]+\}\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeFileName(value: string): string {
  return value
    .replace(/[\/:*?"<>|#^\[\]\\]/g, "")
    .replace(/[. ]+$/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 100);
}
