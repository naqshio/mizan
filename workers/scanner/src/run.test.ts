import { describe, expect, it } from "vitest";
import type { PlatformAdapter, RunContext, ScheduledTarget } from "./adapters/types";
import { loadConfig } from "./config";
import type { Db } from "./db";
import type { DispatchSummary } from "./decisions/outbox-sender";
import { createLogger } from "./logger";
import { runScanner, type ItemProcessor, type OutboxDispatcher } from "./run";

const RUN_ID = "11111111-1111-4111-8111-111111111111";
const NOW = Date.parse("2026-03-10T12:00:00Z");
const tid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

const target = (n: number, platform: string) => ({
  id: tid(n),
  platform,
  query: `query ${n}`,
  is_hashtag: false,
  category_id: tid(9),
  max_items_per_run: 10,
  query_family: "direct_claim",
  language: "en",
  priority: 5,
  last_run_at: null,
  next_run_at: "2020-01-01T00:00:00Z",
  max_pages: 1,
});

/** Just enough of the Supabase client for runScanner: records inserts and updates, returns canned reads. */
function fakeDb(tables: Record<string, unknown[]>) {
  const inserts: { table: string; row: Record<string, unknown> }[] = [];
  const updates: { table: string; row: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    let mode: "select" | "write" = "select";
    const q = {
      select: () => q,
      eq: () => q,
      insert: (row: Record<string, unknown>) => {
        inserts.push({ table, row });
        mode = "write";
        return q;
      },
      update: (row: Record<string, unknown>) => {
        updates.push({ table, row });
        mode = "write";
        return q;
      },
      single: async () => ({ data: { id: RUN_ID }, error: null }),
      then: (resolve: (v: unknown) => unknown) => resolve({ data: mode === "select" ? (tables[table] ?? []) : null, error: null }),
    };
    return q;
  };
  const db = { from, rpc: async () => ({ data: 0, error: null }) } as unknown as Db;
  return { db, inserts, updates };
}

const cfg = (extra: Record<string, string> = {}) => {
  const c = loadConfig({
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40),
    AUTHOR_HASH_SALT: "s".repeat(20),
    MIZAN_SITE_URL: "https://mizan.example",
    ...extra,
  });
  if (!c.ok) throw new Error("config");
  return c.config;
};

const adapter = (platform: PlatformAdapter["platform"], over: Partial<PlatformAdapter> = {}): PlatformAdapter & { readonly closed: boolean } => {
  let closed = false;
  return {
    platform,
    enabled: true,
    get closed() {
      return closed;
    },
    async *search() {
      yield* [];
    },
    reply: async () => ({ url: "https://example.com/r" }),
    close: async () => {
      closed = true;
    },
    ...over,
  };
};

const summary = (over: Partial<DispatchSummary> = {}): DispatchSummary => ({
  skippedReason: null, claimed: 0, sent: 0, sentByPlatform: {}, skipped: 0, stale: 0, requeued: 0, failed: 0, dryRun: 0, ...over,
});

function setup(adapters: PlatformAdapter[], extraTables: Record<string, unknown[]> = {}, outbox?: OutboxDispatcher, config = cfg()) {
  const processed: string[] = [];
  const processor: ItemProcessor = {
    process: async (_a, t: ScheduledTarget, _ctx, stats) => {
      processed.push(t.id);
      stats.scanned += 1;
    },
  };
  const f = fakeDb({
    scan_targets: [target(1, "youtube"), target(2, "youtube"), target(3, "reddit")],
    platform_limits: [
      { platform: "youtube", replies_per_hour: 5, paused: false },
      { platform: "reddit", replies_per_hour: 5, paused: false },
    ],
    ...extraTables,
  });
  const log = createLogger({}, () => undefined);
  return { ...f, processed, run: () => runScanner({ db: f.db, config, log, adapters, processor, ...(outbox ? { outbox } : {}), now: () => NOW }) };
}

describe("runScanner", () => {
  it("checkpoints each target it runs and records shadow mode on the run", async () => {
    const yt = adapter("youtube");
    const s = setup([yt]);
    const result = await s.run();
    expect(result.status).toBe("success");
    expect(s.processed).toHaveLength(1); // YouTube's default budget is one search per run
    expect(s.updates.filter((u) => u.table === "scan_targets")).toHaveLength(1);
    expect(s.inserts.find((i) => i.table === "worker_runs")?.row).toMatchObject({ shadow_mode: true, dry_run: false });
  });

  it("runs live when shadow mode is switched off", async () => {
    const s = setup([adapter("youtube")], {}, undefined, cfg({ SCANNER_SHADOW_MODE: "false" }));
    await s.run();
    expect(s.inserts.find((i) => i.table === "worker_runs")?.row).toMatchObject({ shadow_mode: false });
  });

  it("stops a platform quietly when its daily quota is used up, leaving its targets due", async () => {
    const yt = adapter("youtube", { haltReason: async () => "daily read cap reached (4000/4000 units)" });
    const reddit = adapter("reddit");
    const s = setup([yt, reddit]);
    const result = await s.run();
    expect(result.status).toBe("success");
    expect(result.stats.youtube?.blocked).toMatch(/daily read cap reached/);
    expect(result.stats.youtube?.errors).toBe(0);
    expect(s.processed).toEqual([tid(3)]); // only reddit ran
    expect(s.updates.filter((u) => u.table === "scan_targets")).toHaveLength(1); // no checkpoint for the halted YouTube targets
  });

  it("dispatches the outbox after scanning and counts what was sent", async () => {
    const order: string[] = [];
    const yt = adapter("youtube");
    const outbox: OutboxDispatcher = {
      dispatch: async (adapters: readonly PlatformAdapter[], _ctx: RunContext) => {
        order.push(`dispatch (adapters closed: ${adapters.some((a) => (a as { closed?: boolean }).closed)})`);
        return summary({ sent: 2, sentByPlatform: { youtube: 2 } });
      },
    };
    const s = setup([yt], {}, outbox);
    const result = await s.run();
    expect(order).toEqual(["dispatch (adapters closed: false)"]);
    expect(result.stats.youtube?.replied).toBe(2);
    expect(yt.closed).toBe(true);
  });

  it("reports an outbox failure without losing the scan", async () => {
    const outbox: OutboxDispatcher = {
      dispatch: async () => {
        throw new Error("claim_outbox failed");
      },
    };
    const s = setup([adapter("youtube")], {}, outbox);
    const result = await s.run();
    expect(result.status).toBe("partial");
  });
});
