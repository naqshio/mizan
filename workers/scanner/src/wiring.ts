import type { PlatformAdapter } from "./adapters/types";
import type { Config } from "./config";
import type { Db } from "./db";
import type { Logger } from "./logger";
import type { ItemProcessor } from "./run";

/** Platform adapters in scan order. Each adapter reports `enabled: false` without credentials. */
export function buildAdapters(_config: Config, _log: Logger): PlatformAdapter[] {
  return [];
}

export function buildProcessor(_config: Config, _db: Db, log: Logger): ItemProcessor {
  return {
    async process(adapter, target) {
      log.warn("no processor configured", { platform: adapter.platform, target: target.id });
    },
  };
}
