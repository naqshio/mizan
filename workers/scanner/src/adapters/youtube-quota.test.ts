import { describe, expect, it } from "vitest";
import { YoutubeQuota, memoryQuotaStore } from "./youtube-quota";

describe("YoutubeQuota", () => {
  it("has room while both caps are unmet", async () => {
    const q = new YoutubeQuota(memoryQuotaStore(), { searchCalls: 2, readUnits: 3 });
    expect(await q.exhaustedReason()).toBeNull();
  });

  it("stops at the search cap", async () => {
    const q = new YoutubeQuota(memoryQuotaStore(), { searchCalls: 2, readUnits: 100 });
    await q.recordSearch();
    expect(await q.exhaustedReason()).toBeNull();
    await q.recordSearch();
    expect(await q.exhaustedReason()).toMatch(/search cap reached \(2\/2/);
  });

  it("stops at the read cap", async () => {
    const q = new YoutubeQuota(memoryQuotaStore(), { searchCalls: 100, readUnits: 2 });
    await q.recordRead();
    await q.recordRead();
    expect(await q.exhaustedReason()).toMatch(/read cap reached \(2\/2/);
  });

  it("starts from usage already recorded earlier in the day", async () => {
    const q = new YoutubeQuota(memoryQuotaStore({ searchCalls: 80, readUnits: 10 }), { searchCalls: 80, readUnits: 4000 });
    expect(await q.exhaustedReason()).toMatch(/search cap/);
  });

  it("writes every call back to the store with the caps in force", async () => {
    const calls: unknown[] = [];
    const store = { load: async () => ({ searchCalls: 0, readUnits: 0 }), add: async (d: unknown, c: unknown) => void calls.push([d, c]) };
    const q = new YoutubeQuota(store, { searchCalls: 80, readUnits: 4000 });
    await q.recordSearch();
    await q.recordRead();
    expect(calls).toEqual([
      [{ searchCalls: 1, searchUnits: 100, readCalls: 0, readUnits: 0 }, { searchCalls: 80, readUnits: 4000 }],
      [{ searchCalls: 0, searchUnits: 0, readCalls: 1, readUnits: 1 }, { searchCalls: 80, readUnits: 4000 }],
    ]);
  });

  it("a cap of zero disables YouTube", async () => {
    const q = new YoutubeQuota(memoryQuotaStore(), { searchCalls: 0, readUnits: 4000 });
    expect(await q.exhaustedReason()).not.toBeNull();
  });
});
