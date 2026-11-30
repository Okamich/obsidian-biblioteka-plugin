import { describe, expect, it } from "vitest";
import { shouldAttachPoster } from "./poster-utils";

describe("shouldAttachPoster", () => {
  it("adds a poster when the note has none", () => {
    expect(shouldAttachPoster(undefined, "https://example.com/poster.jpg")).toBe(true);
    expect(shouldAttachPoster("", "https://example.com/poster.jpg")).toBe(true);
  });

  it("does not replace an existing poster or add an empty URL", () => {
    expect(shouldAttachPoster("Media/Movies/_posters/custom.jpg", "https://example.com/new.jpg")).toBe(false);
    expect(shouldAttachPoster(undefined, "  ")).toBe(false);
  });
});
