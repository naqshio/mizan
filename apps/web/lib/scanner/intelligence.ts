import { z } from "zod";

/** Stances in the order reviewers read them: what the author is doing with the claim. */
export const STANCE_ORDER = [
  "ASSERTS_CLAIM",
  "ENDORSES_CLAIM",
  "REFUTES_CLAIM",
  "EDUCATIONAL",
  "GENUINE_QUESTION",
  "QUOTING_WITHOUT_ENDORSEMENT",
  "NEWS_REPORTING",
  "OPINION_OR_CRITICISM",
  "SATIRE",
  "UNCLEAR",
] as const;

export const SAFETY_ORDER = ["COLLECTIVE_BLAME", "IDENTITY_BASED_ABUSE", "DEHUMANIZATION", "THREAT", "UNCLEAR"] as const;

export const FAMILY_ORDER = ["direct_claim", "verse_reference", "collective_blame", "partial_quote", "broad_topic"] as const;

export const FeedbackVerdictSchema = z.enum(["correct", "false_positive", "wrong_claim", "missed_context"]);
export type FeedbackVerdict = z.infer<typeof FeedbackVerdictSchema>;

export const FEEDBACK_VERDICTS: readonly { value: FeedbackVerdict; label: string }[] = [
  { value: "correct", label: "Correct" },
  { value: "false_positive", label: "False positive" },
  { value: "wrong_claim", label: "Wrong claim" },
  { value: "missed_context", label: "Missed context" },
];

const Count = z.object({ key: z.string(), count: z.number() });
const Quota = z.object({
  search_calls: z.number(),
  search_units: z.number(),
  read_calls: z.number(),
  read_units: z.number(),
  search_cap: z.number().nullable(),
  read_unit_cap: z.number().nullable(),
});

/** Shape of public.scanner_intelligence_summary(). */
export const Summary = z.object({
  since: z.string(),
  stances: z.array(Count),
  safety: z.array(Count),
  decisions: z.array(Count),
  reasons: z.array(z.object({ decision: z.string(), reason: z.string(), count: z.number() })),
  families: z.array(
    z.object({ family: z.string(), classified: z.number(), assertions: z.number(), queued: z.number(), escalated: z.number(), safety: z.number() }),
  ),
  outbox: z.array(Count),
  last_run: z.object({ started_at: z.string(), dry_run: z.boolean(), shadow_mode: z.boolean(), status: z.string() }).nullable(),
  youtube_quota: Quota.nullable(),
});
export type Summary = z.infer<typeof Summary>;

export const RecentRow = z.object({
  id: z.string().uuid(),
  stance: z.string(),
  safety_category: z.string(),
  decision: z.string(),
  decision_reason: z.string(),
  created_at: z.string(),
  item: z.object({ excerpt: z.string().nullable(), url: z.string(), platform: z.string() }).nullable(),
  claim: z.object({ slug: z.string() }).nullable(),
  feedback: z.array(z.object({ verdict: z.string() })),
});
export type RecentRow = z.infer<typeof RecentRow>;

export interface CountRow {
  key: string;
  count: number;
}

/** One row per known key (zero when absent), in a fixed order, followed by any unexpected keys. */
export function withAllKeys(rows: readonly CountRow[], order: readonly string[]): CountRow[] {
  const byKey = new Map(rows.map((r) => [r.key, r.count]));
  const known = order.map((key) => ({ key, count: byKey.get(key) ?? 0 }));
  const extra = rows.filter((r) => !order.includes(r.key));
  return [...known, ...extra];
}

export const total = (rows: readonly { count: number }[]): number => rows.reduce((n, r) => n + r.count, 0);

/** Whole-number percentage, 0 when there is nothing to divide by. */
export function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export interface ReasonLabel {
  key: string;
  label: string;
}

/**
 * Groups the gate's free-text reasons (decisions/eligibility.ts) under stable labels. Unknown
 * reasons keep their own text, so a new gate rule shows up instead of being silently merged.
 */
export function reasonLabel(reason: string): ReasonLabel {
  const r = reason.toLowerCase();
  if (r.includes("72 hours") || r.includes("age unknown")) return { key: "AGE_72H", label: ">= 72h (or age unknown)" };
  const stance = /^stance ([A-Z_]+)(?:,| and|$)/.exec(reason);
  if (stance?.[1] && (r.includes("verdict already published") || r.includes("no published verdict"))) {
    return r.includes("already published")
      ? { key: "VERDICT_ALREADY_PUBLISHED", label: "Quote or opinion, verdict already published" }
      : { key: "NO_PUBLISHED_VERDICT", label: "Quote or opinion, no published verdict" };
  }
  if (r === "stance unclear") return { key: "UNCLEAR_STANCE", label: "UNCLEAR_STANCE" };
  const plain = /^stance ([A-Z_]+)$/.exec(reason);
  if (plain?.[1]) return { key: plain[1], label: plain[1] };
  if (r.includes("context incomplete")) return { key: "INSUFFICIENT_CONTEXT", label: "INSUFFICIENT_CONTEXT" };
  if (r.includes("ikhtilaf")) return { key: "IKHTILAFI_REVIEW", label: "IKHTILAFI_REVIEW" };
  if (r.includes("high-sensitivity")) return { key: "HIGH_SENSITIVITY_REVIEW", label: "High-sensitivity verdict" };
  if (r.includes("not cleared for automatic")) return { key: "NOT_CLEARED_REVIEW", label: "Verdict not cleared for auto-reply" };
  if (r.includes("platform policy")) return { key: "PLATFORM_POLICY", label: "Platform policy" };
  if (r.includes("no matching verified claim") || r.includes("match not strong")) return { key: "NO_VERIFIED_MATCH", label: "No verified match" };
  if (r.includes("no approved reply text")) return { key: "NO_REPLY_TEXT", label: "Verdict has no reply text" };
  return { key: `OTHER:${reason}`, label: reason };
}

export interface ReasonRow extends ReasonLabel {
  count: number;
}

/** Merges the gate's reasons under their labels and returns the most common. */
export function topReasons(rows: Summary["reasons"], limit = 8): ReasonRow[] {
  const merged = new Map<string, ReasonRow>();
  for (const row of rows) {
    const { key, label } = reasonLabel(row.reason);
    const existing = merged.get(key);
    if (existing) existing.count += row.count;
    else merged.set(key, { key, label, count: row.count });
  }
  return [...merged.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, limit);
}

export interface ModeView {
  mode: "shadow" | "dry_run" | "live" | "none";
  label: string;
  detail: string;
}

/** What the scanner did on its latest run, in words a reviewer can act on. Shadow wins over everything. */
export function runMode(lastRun: Summary["last_run"]): ModeView {
  if (!lastRun) return { mode: "none", label: "No runs yet", detail: "The scanner has not recorded a run." };
  if (lastRun.shadow_mode) return { mode: "shadow", label: "Shadow mode", detail: "Classifying and recording intended responses. Nothing is posted." };
  if (lastRun.dry_run) return { mode: "dry_run", label: "Dry run", detail: "Responses are checked and logged but not posted." };
  return { mode: "live", label: "Live replies", detail: "Approved responses are posted after re-checking the verdict." };
}

export interface Meter {
  label: string;
  used: number;
  cap: number | null;
  unit: string;
  pct: number;
}

/** Today's YouTube budget against the caps the scanner reported. */
export function quotaMeters(q: Summary["youtube_quota"]): Meter[] {
  const used = { search: q?.search_calls ?? 0, read: q?.read_units ?? 0 };
  const search = q?.search_cap ?? null;
  const read = q?.read_unit_cap ?? null;
  return [
    { label: "Searches (100 units each)", used: used.search, cap: search, unit: "calls", pct: search ? Math.min(100, pct(used.search, search)) : 0 },
    { label: "Comment reads (1 unit each)", used: used.read, cap: read, unit: "units", pct: read ? Math.min(100, pct(used.read, read)) : 0 },
  ];
}

export const DAY_OPTIONS = [1, 7, 30] as const;

/** Reads the ?days= parameter, accepting only the offered windows. */
export function parseDays(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return (DAY_OPTIONS as readonly number[]).includes(n) ? n : 7;
}
