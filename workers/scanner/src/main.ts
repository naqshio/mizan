import { loadConfig } from "./config";
import { createDb } from "./db";
import { createLogger } from "./logger";
import { buildAdapters, buildRuntime } from "./wiring";
import { runScanner } from "./run";

const log = createLogger({ service: "mizan-scanner" });

async function main(): Promise<number> {
  const cfg = loadConfig();
  if (!cfg.ok) {
    // Graceful guard: without secrets (forks, first deploy) the scheduled job skips instead of failing.
    log.warn("scanner not configured; skipping run", { missing: cfg.missing });
    return 0;
  }
  const db = createDb(cfg.config);
  const { processor, outbox } = buildRuntime(cfg.config, db, log);
  const summary = await runScanner({ db, config: cfg.config, log, adapters: buildAdapters(cfg.config, db, log), processor, outbox });
  // Fail the workflow on unexpected errors so they are visible in Actions (R5.10).
  return summary.status === "failed" ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    log.error("fatal", { error: error instanceof Error ? error.message : String(error) });
    process.exit(1);
  });
