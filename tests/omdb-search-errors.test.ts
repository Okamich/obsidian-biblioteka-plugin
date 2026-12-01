import { describe, expect, it } from "vitest";
import { isOmdbTooManyResultsError } from "../src/services/media-search-service";

describe("isOmdbTooManyResultsError", () => {
  it("recognizes OMDb's broad search query response", () => {
    expect(isOmdbTooManyResultsError(new Error("Too many results."))).toBe(true);
    expect(isOmdbTooManyResultsError(new Error("OMDb: TOO MANY RESULTS"))).toBe(true);
  });

  it("does not suppress unrelated OMDb errors", () => {
    expect(isOmdbTooManyResultsError(new Error("Invalid API key!"))).toBe(false);
    expect(isOmdbTooManyResultsError(new Error("Request timed out"))).toBe(false);
  });
});

