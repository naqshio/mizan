import type { PlatformAdapter } from "./adapters/types";
import { createStanceGenerator } from "./classification/ai";
import type { Config } from "./config";
import { deleteEvent, insertEvent, loadActivePatterns, loadGateClaim, loadLimits, saveClassification, type Db, type PlatformLimit } from "./db";
import { escalate } from "./decisions/escalation";
import { enqueueApprovedResponse } from "./decisions/outbox";
import { dbOutboxStore } from "./decisions/outbox-store";
import { dispatchOutbox } from "./decisions/outbox-sender";
import { dbQuotaStore, dbYoutubePool } from "./discovery/youtube-store";
import type { Logger } from "./logger";
import { createEmbedder, scannerMatchDeps } from "./matching";
import { createProcessor } from "./processor";
import { loadReplySource } from "./replies";
import { blueskyAdapter } from "./adapters/bluesky";
import { instagramAdapter } from "./adapters/instagram";
import { redditAdapter } from "./adapters/reddit";
import { tiktokAdapter } from "./adapters/tiktok";
import { xAdapter } from "./adapters/x";
import { youtubeAdapter } from "./adapters/youtube";
import type { ItemProcessor, OutboxDispatcher } from "./run";

/** Platform adapters in scan order. Each adapter reports `enabled: false` without credentials. */
export function buildAdapters(config: Config, db: Db, _log: Logger): PlatformAdapter[] {
  return [
    youtubeAdapter(config, undefined, { quota: dbQuotaStore(db), pool: dbYoutubePool(db) }),
    redditAdapter(config),
    blueskyAdapter(config),
    xAdapter(config),
    instagramAdapter(config),
    tiktokAdapter(config),
  ];
}

/** Platform limits are read once per run and shared by the processor and the outbox sender. */
function cachedLimits(db: Db): () => Promise<Map<string, PlatformLimit>> {
  let limits: Promise<Map<string, PlatformLimit>> | null = null;
  return () => (limits ??= loadLimits(db));
}

export function buildRuntime(config: Config, db: Db, _log: Logger): { processor: ItemProcessor; outbox: OutboxDispatcher } {
  const limits = cachedLimits(db);
  let patterns: ReturnType<typeof loadActivePatterns> | null = null;

  const processor = createProcessor(config, {
    store: {
      insertEvent: (row) => insertEvent(db, row),
      deleteEvent: (id) => deleteEvent(db, id),
      saveClassification: (row) => saveClassification(db, row),
      escalate: (plan) => escalate(db, plan),
      enqueue: (input) => enqueueApprovedResponse(db, input),
    },
    patterns: () => (patterns ??= loadActivePatterns(db)),
    generate: createStanceGenerator(db, config),
    matchDeps: scannerMatchDeps(db, createEmbedder(db, config)),
    loadClaim: (claimId) => loadGateClaim(db, claimId),
    limits,
    replySource: (claimId, lang) => loadReplySource(db, claimId, lang, config.MIZAN_SITE_URL),
  });

  const store = dbOutboxStore(db, config.MIZAN_SITE_URL, limits);
  const outbox: OutboxDispatcher = {
    dispatch: (adapters, ctx) => dispatchOutbox({ store, adapters, ctx, shadowMode: config.SCANNER_SHADOW_MODE }),
  };
  return { processor, outbox };
}
