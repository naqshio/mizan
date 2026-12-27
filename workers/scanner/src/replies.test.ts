import { describe, expect, it } from "vitest";
import { REPLY_LIMITS, buildReplyText, checkGuards, type GuardState } from "./replies";

const src = {
  summary:
    "This verse refers to a specific battle with a group that had broken a treaty. The very next verse commands giving protection to anyone who asks for it, and classical exegetes read it within that historical setting.",
  reference: "Quran 9:5-6",
  pageUrl: "https://mizan.example/claims/kill-them-wherever-you-find-them",
};

describe("buildReplyText", () => {
  it("always keeps the source and link within platform limits", () => {
    for (const platform of ["x", "bluesky", "tiktok", "youtube", "reddit", "instagram"] as const) {
      const text = buildReplyText(platform, src);
      expect(text).toContain("Source: Quran 9:5-6");
      expect(text).toContain(src.pageUrl);
      const weighted = platform === "x" ? text.length - src.pageUrl.length + 23 : [...text].length;
      expect(weighted).toBeLessThanOrEqual(REPLY_LIMITS[platform]);
    }
  });
  it("keeps short summaries intact", () => {
    expect(buildReplyText("reddit", { ...src, summary: "Short answer." })).toMatch(/^Short answer\.\n/);
  });
});

const ok: GuardState = { paused: false, repliesLastHour: 0, repliesPerHour: 6, authorRepliedLast24h: false, itemCreatedAt: null, now: new Date("2026-01-05T00:00:00Z") };

describe("checkGuards", () => {
  it("allows a reply when all limits pass", () => {
    expect(checkGuards(ok)).toEqual({ ok: true });
  });
  const cases: [Partial<GuardState>, string][] = [
    [{ paused: true }, "platform paused"],
    [{ repliesLastHour: 6 }, "hourly reply cap reached"],
    [{ authorRepliedLast24h: true }, "already replied to this author in the last 24 hours"],
    [{ itemCreatedAt: new Date("2026-01-01T00:00:00Z") }, "post older than 72 hours"],
  ];
  it.each(cases)("blocks %o", (patch, reason) => {
    expect(checkGuards({ ...ok, ...patch })).toEqual({ ok: false, reason });
  });
});
