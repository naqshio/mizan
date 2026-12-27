import { sha256Hex } from "../crypto";
import { matchKey } from "../normalize";

export type CacheTask = "embedding" | "translation" | "script" | "claim_split" | "counter_narrative";

/** ai_cache primary key shared by the web app and the scanner, so both reuse each other's entries. */
export async function cacheKey(task: CacheTask, model: string, input: string): Promise<string> {
  return sha256Hex(`${task}|${model}|${matchKey(input)}`);
}
