import { describe, expect, it } from "vitest";
import { shouldApplyPoster } from "./poster-utils";

describe("shouldApplyPoster", () => {
  it("applies a selected poster whether or not the note already has one", () => {
    expect(shouldApplyPoster("https://example.com/poster.jpg")).toBe(true);
  });

  it("does not apply an empty poster selection", () => {
    expect(shouldApplyPoster("  ")).toBe(false);
  });
});
