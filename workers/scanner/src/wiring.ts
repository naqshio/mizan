import type { PlatformAdapter } from "./adapters/types";
import type { Config } from "./config";
import { loadLimits, type Db, type PlatformLimit } from "./db";
import type { Logger } from "./logger";
import { createEmbedder, scannerMatchDeps } from "./matching";
import { createProcessor } from "./processor";
import { createReplier } from "./replies";
import { blueskyAdapter } from "./adapters/bluesky";
import { instagramAdapter } from "./adapters/instagram";
import { redditAdapter } from "./adapters/reddit";
import { tiktokAdapter } from "./adapters/tiktok";
import { xAdapter } from "./adapters/x";
import { youtubeAdapter } from "./adapters/youtube";
import type { ItemProcessor } from "./run";

/** Platform adapters in scan order. Each adapter reports `enabled: false` without credentials. */
export function buildAdapters(config: Config, _log: Logger): PlatformAdapter[] {
  return [youtubeAdapter(config), redditAdapter(config), blueskyAdapter(config), xAdapter(config), instagramAdapter(config), tiktokAdapter(config)];
}

export function buildProcessor(config: Config, db: Db, _log: Logger): ItemProcessor {
  let limits: Promise<Map<string, PlatformLimit>> | null = null;
  const cachedLimits = () => (limits ??= loadLimits(db));
  return createProcessor(config, db, scannerMatchDeps(db, createEmbedder(db, config)), createReplier(config, db, cachedLimits));
}
