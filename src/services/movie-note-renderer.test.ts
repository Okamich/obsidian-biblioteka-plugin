import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({
  stringifyYaml: (properties: Record<string, unknown>) => {
    const lines: string[] = [];
    for (const [key, value] of Object.entries(properties)) {
      if (Array.isArray(value)) {
        lines.push(key + ":", ...value.map((item) => "  - " + item));
      } else if (value && typeof value === "object") {
        lines.push(key + ":", ...Object.entries(value).map(([name, item]) => "  " + name + ": '" + item + "'"));
      } else {
        lines.push(key + ": " + value);
      }
    }
    return lines.join("\n");
  },
}), { virtual: true });

import { renderMovieNote } from "./movie-note-renderer";

describe("renderMovieNote YAML frontmatter", () => {
  it("uses block-style YAML for arrays and nested source IDs", () => {
    const { content } = renderMovieNote({
      properties: {
        type: "movie",
        sources: ["Кинопоиск", "TMDB", "OMDb"],
        source_ids: { kinopoisk: "41949", tmdb: "395", omdb: "tt0370263" },
        tags: ["Biblioteka"],
        genres: ["триллер", "фантастика"],
      },
      title: "Чужой против Хищника",
      posterPath: "",
      plot: "",
      ratings: [],
      fileNameTemplate: "{{title}} {{year}}",
      year: "2004",
      identity: "41949",
    });

    expect(content).toContain("type: movie");
    expect(content).toContain("sources:\n  - Кинопоиск\n  - TMDB\n  - OMDb");
    expect(content).toContain("source_ids:\n  kinopoisk: '41949'\n  tmdb: '395'\n  omdb: 'tt0370263'");
    expect(content).toContain("genres:\n  - триллер\n  - фантастика");
  });
});
