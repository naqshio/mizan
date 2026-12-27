import { describe, expect, it } from "vitest";
import { cardHash, isCardHash } from "./hash";

describe("cardHash", () => {
  it("is deterministic and 16 hex chars", async () => {
    const a = await cardHash("s".repeat(32), "slug", "c".repeat(64), "2026-01-01T00:00:00Z");
    expect(a).toBe(await cardHash("s".repeat(32), "slug", "c".repeat(64), "2026-01-01T00:00:00Z"));
    expect(isCardHash(a)).toBe(true);
  });
  it("changes when the content changes", async () => {
    const a = await cardHash("s".repeat(32), "slug", "c".repeat(64), "2026-01-01T00:00:00Z");
    const b = await cardHash("s".repeat(32), "slug", "d".repeat(64), "2026-01-01T00:00:00Z");
    expect(a).not.toBe(b);
  });
});
