import { describe, expect, it } from "vitest";
import { generateApiKey, parseApiKey } from "./api-keys";

describe("api keys", () => {
  it("generates keys that parse back to their prefix", () => {
    const { prefix, key } = generateApiKey();
    expect(prefix).toMatch(/^mzn_[a-z0-9]{8}$/);
    expect(parseApiKey(key)).toEqual({ prefix, key });
  });
  it("rejects malformed keys", () => {
    expect(parseApiKey("mzn_short.secret")).toBeNull();
    expect(parseApiKey("")).toBeNull();
    expect(parseApiKey(null)).toBeNull();
  });
});
