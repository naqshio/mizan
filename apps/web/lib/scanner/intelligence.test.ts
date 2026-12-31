import { describe, expect, it } from "vitest";
import {
  FEEDBACK_VERDICTS,
  FeedbackVerdictSchema,
  STANCE_ORDER,
  Summary,
  parseDays,
  pct,
  quotaMeters,
  reasonLabel,
  runMode,
  topReasons,
  total,
  withAllKeys,
} from "./intelligence";

describe("reasonLabel", () => {
  it.each([
    ["post is 72 hours old or older", "AGE_72H"],
    ["post age unknown", "AGE_72H"],
    ["stance REFUTES_CLAIM", "REFUTES_CLAIM"],
    ["stance EDUCATIONAL", "EDUCATIONAL"],
    ["stance SATIRE", "SATIRE"],
    ["context incomplete", "INSUFFICIENT_CONTEXT"],
    ["legitimate scholarly difference (ikhtilaf)", "IKHTILAFI_REVIEW"],
    ["high-sensitivity verdict", "HIGH_SENSITIVITY_REVIEW"],
    ["verdict not cleared for automatic replies", "NOT_CLEARED_REVIEW"],
    ["platform policy: platform paused", "PLATFORM_POLICY"],
    ["no matching verified claim", "NO_VERIFIED_MATCH"],
    ["match not strong enough or verdict not published", "NO_VERIFIED_MATCH"],
    ["stance unclear", "UNCLEAR_STANCE"],
    ["stance OPINION_OR_CRITICISM and verdict already published", "VERDICT_ALREADY_PUBLISHED"],
    ["stance QUOTING_WITHOUT_ENDORSEMENT, no published verdict", "NO_PUBLISHED_VERDICT"],
    ["verdict has no approved reply text", "NO_REPLY_TEXT"],
  ])("labels %j as %s", (reason, key) => {
    expect(reasonLabel(reason).key).toBe(key);
  });

  it("keeps the text of a reason it does not know", () => {
    expect(reasonLabel("a brand new rule")).toEqual({ key: "OTHER:a brand new rule", label: "a brand new rule" });
  });
});

describe("topReasons", () => {
  it("merges reasons under one label and orders by count", () => {
    const rows = [
      { decision: "SKIP_PUBLIC_REPLY", reason: "post is 72 hours old or older", count: 5 },
      { decision: "SKIP_PUBLIC_REPLY", reason: "post age unknown", count: 2 },
      { decision: "SKIP", reason: "stance REFUTES_CLAIM", count: 6 },
      { decision: "SCHOLAR_ALERT", reason: "context incomplete", count: 1 },
    ];
    expect(topReasons(rows).map((r) => [r.key, r.count])).toEqual([
      ["AGE_72H", 7],
      ["REFUTES_CLAIM", 6],
      ["INSUFFICIENT_CONTEXT", 1],
    ]);
  });
  it("limits the list", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ decision: "SKIP", reason: `rule ${i}`, count: i + 1 }));
    expect(topReasons(rows, 5)).toHaveLength(5);
    expect(topReasons(rows, 5)[0]?.count).toBe(12);
  });
});

describe("withAllKeys", () => {
  it("lists every known key in order, with zeros, then unexpected keys", () => {
    const rows = withAllKeys([{ key: "SATIRE", count: 2 }, { key: "NEW_STANCE", count: 1 }], STANCE_ORDER);
    expect(rows.map((r) => r.key)).toEqual([...STANCE_ORDER, "NEW_STANCE"]);
    expect(rows.find((r) => r.key === "SATIRE")?.count).toBe(2);
    expect(rows.find((r) => r.key === "ASSERTS_CLAIM")?.count).toBe(0);
  });
});

describe("numbers", () => {
  it("totals and rounds percentages without dividing by zero", () => {
    expect(total([{ count: 2 }, { count: 3 }])).toBe(5);
    expect(pct(1, 3)).toBe(33);
    expect(pct(5, 0)).toBe(0);
  });
});

describe("runMode", () => {
  const run = (shadow: boolean, dry: boolean) => ({ started_at: "2026-03-10T12:00:00Z", dry_run: dry, shadow_mode: shadow, status: "success" });
  it("reports shadow, dry run and live distinctly, shadow first", () => {
    expect(runMode(run(true, true)).mode).toBe("shadow");
    expect(runMode(run(true, false)).mode).toBe("shadow");
    expect(runMode(run(false, true)).mode).toBe("dry_run");
    expect(runMode(run(false, false)).mode).toBe("live");
    expect(runMode(null).mode).toBe("none");
  });
});

describe("quotaMeters", () => {
  it("shows usage against the caps the scanner reported", () => {
    const meters = quotaMeters({ search_calls: 20, search_units: 2000, read_calls: 1000, read_units: 1000, search_cap: 80, read_unit_cap: 4000 });
    expect(meters.map((m) => [m.used, m.cap, m.pct])).toEqual([[20, 80, 25], [1000, 4000, 25]]);
  });
  it("caps the bar at 100 and shows zero when nothing was recorded today", () => {
    expect(quotaMeters({ search_calls: 90, search_units: 9000, read_calls: 0, read_units: 0, search_cap: 80, read_unit_cap: 4000 })[0]?.pct).toBe(100);
    expect(quotaMeters(null).map((m) => [m.used, m.cap, m.pct])).toEqual([[0, null, 0], [0, null, 0]]);
  });
});

describe("feedback verdicts", () => {
  it("offers the four reviewer verdicts and rejects anything else", () => {
    expect(FEEDBACK_VERDICTS.map((v) => v.value)).toEqual(["correct", "false_positive", "wrong_claim", "missed_context"]);
    expect(FeedbackVerdictSchema.safeParse("false_positive").success).toBe(true);
    expect(FeedbackVerdictSchema.safeParse("wrong_stance").success).toBe(false);
  });
});

describe("parseDays", () => {
  it("accepts only the offered windows", () => {
    expect(parseDays("30")).toBe(30);
    expect(parseDays("1")).toBe(1);
    expect(parseDays("9999")).toBe(7);
    expect(parseDays(undefined)).toBe(7);
    expect(parseDays(["30", "1"])).toBe(30);
  });
});

describe("Summary", () => {
  it("parses the database summary, including an empty one", () => {
    const empty = { since: "2026-03-03T00:00:00Z", stances: [], safety: [], decisions: [], reasons: [], families: [], outbox: [], last_run: null, youtube_quota: null };
    expect(Summary.safeParse(empty).success).toBe(true);
    expect(Summary.safeParse({ ...empty, stances: [{ key: "SATIRE" }] }).success).toBe(false);
  });
});
