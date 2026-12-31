import { describe, expect, it } from "vitest";
import { PlatformBlockedError, type PlatformAdapter, type RunContext } from "../adapters/types";
import type { GuardState } from "../replies";
import { createLogger } from "../logger";
import { dispatchOutbox, type JobUpdate, type OutboxJob, type OutboxStore, type ReplyRecord } from "./outbox-sender";

const NOW = new Date("2026-03-10T12:00:00Z");
const HOUR = 3_600_000;

const job = (over: Partial<OutboxJob> = {}): OutboxJob => ({
  id: "job-1",
  platform: "bluesky",
  replyText: "Approved text",
  claimId: "claim-1",
  claimSlug: "verse-9-5",
  attempts: 0,
  replyTarget: "at://post/1|cid1",
  postCreatedAt: new Date(NOW.getTime() - HOUR),
  eventId: "event-1",
  kind: "post",
  url: "https://bsky.app/profile/x/post/1",
  externalId: "at://post/1",
  lang: "en",
  authorHash: "a".repeat(64),
  ...over,
});

interface Row {
  job: OutboxJob;
  status: "queued" | "sending" | "sent" | "skipped" | "skipped_stale" | "failed";
  sendAfter?: Date;
  error?: string;
  attempts: number;
}

/** In-memory outbox that behaves like the database: claim moves rows to 'sending', finish sets the final state. */
function fakeStore(jobs: OutboxJob[], opts: { current?: (id: string) => boolean; guard?: Partial<GuardState>; failRecord?: boolean } = {}) {
  const rows = new Map<string, Row>(jobs.map((j) => [j.id, { job: j, status: "queued", attempts: j.attempts }]));
  const records: { id: string; record: ReplyRecord }[] = [];
  const store: OutboxStore = {
    markStale: async () => 0,
    claim: async (limit) => {
      const due = [...rows.values()].filter((r) => r.status === "queued" && (!r.sendAfter || r.sendAfter <= NOW)).slice(0, limit);
      for (const r of due) r.status = "sending";
      return due.map((r) => ({ ...r.job, attempts: r.attempts }));
    },
    isCurrent: async (id) => opts.current?.(id) ?? true,
    guardState: async (j) => ({
      paused: false,
      repliesLastHour: 0,
      repliesPerHour: 5,
      authorRepliedLast24h: false,
      itemCreatedAt: j.postCreatedAt,
      now: NOW,
      ...opts.guard,
    }),
    finish: async (id, update: JobUpdate) => {
      const r = rows.get(id);
      if (!r) throw new Error("unknown row");
      r.status = update.status;
      if ("error" in update) r.error = update.error;
      if ("sendAfter" in update) r.sendAfter = update.sendAfter;
      if ("attempts" in update && update.attempts !== undefined) r.attempts = update.attempts;
    },
    recordReply: async (j, record) => {
      if (opts.failRecord && record.status === "posted") throw new Error("audit write failed");
      records.push({ id: j.id, record });
    },
  };
  return { store, rows, records };
}

function adapterWith(reply: PlatformAdapter["reply"], enabled = true) {
  const calls: { replyTarget: string; text: string }[] = [];
  const adapter: PlatformAdapter = {
    platform: "bluesky",
    enabled,
    async *search() {
      yield* [];
    },
    reply: async (item, text, ctx) => (calls.push({ replyTarget: item.replyTarget, text }), reply(item, text, ctx)),
  };
  return { adapter, calls };
}

const ok: PlatformAdapter["reply"] = async () => ({ url: "https://bsky.app/profile/mizan/post/9" });
const ctxWith = (dryRun = false): RunContext => ({ dryRun, log: createLogger({}, () => undefined), deadline: Date.now() + 60_000, signal: new AbortController().signal });
const base = (store: OutboxStore, adapters: PlatformAdapter[], extra: { shadowMode?: boolean; dryRun?: boolean } = {}) => ({
  store,
  adapters,
  ctx: ctxWith(extra.dryRun),
  shadowMode: extra.shadowMode ?? false,
  now: () => NOW,
});

describe("dispatchOutbox", () => {
  it("in shadow mode claims and posts nothing", async () => {
    const { store, rows } = fakeStore([job()]);
    const { adapter, calls } = adapterWith(ok);
    const s = await dispatchOutbox(base(store, [adapter], { shadowMode: true }));
    expect(s.skippedReason).toMatch(/shadow mode/);
    expect(s.claimed).toBe(0);
    expect(calls).toHaveLength(0);
    expect(rows.get("job-1")?.status).toBe("queued");
  });

  it("posts a current response and marks it sent, with an audit record", async () => {
    const { store, rows, records } = fakeStore([job()]);
    const { adapter, calls } = adapterWith(ok);
    const s = await dispatchOutbox(base(store, [adapter]));
    expect(calls).toEqual([{ replyTarget: "at://post/1|cid1", text: "Approved text" }]);
    expect(rows.get("job-1")?.status).toBe("sent");
    expect(records).toEqual([{ id: "job-1", record: { status: "posted", url: "https://bsky.app/profile/mizan/post/9" } }]);
    expect(s).toMatchObject({ claimed: 1, sent: 1, sentByPlatform: { bluesky: 1 } });
  });

  it("is idempotent: a sent response is never sent again, however many times it runs", async () => {
    const { store, rows } = fakeStore([job()]);
    const { adapter, calls } = adapterWith(ok);
    await dispatchOutbox(base(store, [adapter]));
    const second = await dispatchOutbox(base(store, [adapter]));
    const third = await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(1);
    expect(second.claimed + third.claimed).toBe(0);
    expect(rows.get("job-1")?.status).toBe("sent");
  });

  it("marks a response skipped_stale, and does not post, when the verdict changed", async () => {
    const { store, rows } = fakeStore([job()], { current: () => false });
    const { adapter, calls } = adapterWith(ok);
    const s = await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(0);
    expect(rows.get("job-1")).toMatchObject({ status: "skipped_stale", error: "verdict changed or withdrawn" });
    expect(s.stale).toBe(1);
  });

  it("skips a response with no reply target", async () => {
    const { store, rows } = fakeStore([job({ replyTarget: null })]);
    const { adapter, calls } = adapterWith(ok);
    await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(0);
    expect(rows.get("job-1")?.status).toBe("skipped");
  });

  it("never posts to a post that is 72 hours old or older", async () => {
    const { store, rows } = fakeStore([job({ postCreatedAt: new Date(NOW.getTime() - 73 * HOUR) })]);
    const { adapter, calls } = adapterWith(ok);
    await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(0);
    expect(rows.get("job-1")).toMatchObject({ status: "skipped", error: "post older than 72 hours" });
  });

  it("skips when the author was already answered in the last 24 hours", async () => {
    const { store, rows } = fakeStore([job()], { guard: { authorRepliedLast24h: true } });
    const { adapter, calls } = adapterWith(ok);
    await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(0);
    expect(rows.get("job-1")?.status).toBe("skipped");
  });

  it("holds a response for an hour when the hourly cap is reached or the platform is paused", async () => {
    for (const guard of [{ repliesLastHour: 5 }, { paused: true }]) {
      const { store, rows } = fakeStore([job()], { guard });
      const { adapter, calls } = adapterWith(ok);
      await dispatchOutbox(base(store, [adapter]));
      expect(calls).toHaveLength(0);
      expect(rows.get("job-1")).toMatchObject({ status: "queued" });
      expect(rows.get("job-1")?.sendAfter?.getTime()).toBe(NOW.getTime() + HOUR);
    }
  });

  it("holds a response when the adapter is not configured", async () => {
    const { store, rows } = fakeStore([job()]);
    const { adapter, calls } = adapterWith(ok, false);
    await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(0);
    expect(rows.get("job-1")?.status).toBe("queued");
  });

  it("in dry run records the response and does not post it", async () => {
    const { store, rows, records } = fakeStore([job()]);
    const { adapter, calls } = adapterWith(ok);
    const s = await dispatchOutbox(base(store, [adapter], { dryRun: true }));
    expect(calls).toHaveLength(0);
    expect(records[0]?.record.status).toBe("dry_run");
    expect(rows.get("job-1")).toMatchObject({ status: "skipped", error: "dry run" });
    expect(s.dryRun).toBe(1);
  });

  it("stops a blocked platform and holds its remaining responses for four hours", async () => {
    const { store, rows } = fakeStore([job({ id: "a" }), job({ id: "b" })]);
    const { adapter, calls } = adapterWith(async () => {
      throw new PlatformBlockedError("bluesky", "rate limited (429)");
    });
    await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(1);
    for (const id of ["a", "b"]) {
      expect(rows.get(id)?.status).toBe("queued");
      expect(rows.get(id)?.sendAfter?.getTime()).toBe(NOW.getTime() + 4 * HOUR);
      expect(rows.get(id)?.attempts).toBe(0);
    }
  });

  it("retries a failed send with backoff, then gives up after three attempts", async () => {
    const { store, rows, records } = fakeStore([job({ attempts: 1 })]);
    const failing = adapterWith(async () => {
      throw new Error("HTTP 500");
    });
    await dispatchOutbox(base(store, [failing.adapter]));
    expect(rows.get("job-1")).toMatchObject({ status: "queued", attempts: 2 });
    expect(rows.get("job-1")?.sendAfter?.getTime()).toBe(NOW.getTime() + 60 * 60_000);

    // The next attempt falls due and fails again: three strikes.
    const row = rows.get("job-1");
    if (row) row.sendAfter = undefined;
    await dispatchOutbox(base(store, [failing.adapter]));
    expect(rows.get("job-1")).toMatchObject({ status: "failed", attempts: 3 });
    expect(records[records.length - 1]?.record).toMatchObject({ status: "failed", error: "HTTP 500" });
  });

  it("never re-sends a response that was posted but could not be recorded", async () => {
    const { store, rows } = fakeStore([job()], { failRecord: true });
    const { adapter, calls } = adapterWith(ok);
    await dispatchOutbox(base(store, [adapter]));
    await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(1);
    expect(rows.get("job-1")?.status).toBe("sending");
  });

  it("returns a row to the queue when a step before posting fails", async () => {
    const { store, rows } = fakeStore([job()]);
    store.isCurrent = async () => {
      throw new Error("db timeout");
    };
    const { adapter, calls } = adapterWith(ok);
    await dispatchOutbox(base(store, [adapter]));
    expect(calls).toHaveLength(0);
    expect(rows.get("job-1")).toMatchObject({ status: "queued", error: "db timeout" });
  });
});
