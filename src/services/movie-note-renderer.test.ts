import { describe, expect, it } from "vitest";
import { renderMovieNote } from "./movie-note-renderer";

describe("renderMovieNote YAML frontmatter", () => {
  it("serializes arrays and nested objects as readable block YAML", () => {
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
    expect(content).toContain("source_ids:\n  kinopoisk: '41949'\n  tmdb: '395'\n  omdb: tt0370263");
    expect(content).toContain("genres:\n  - триллер\n  - фантастика");
    expect(content).not.toContain('sources: ["Кинопоиск"');
  });
});
