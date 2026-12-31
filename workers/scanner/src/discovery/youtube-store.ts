import { z } from "zod";
import type { Db } from "../db";
import type { QuotaStore } from "../adapters/youtube-quota";
import type { YoutubePool } from "../adapters/youtube";
import { dueSources, recordSourceCheck, recordSourceCheckById, registerSources } from "./source-store";

const UsageRow = z.object({ search_calls: z.number(), read_units: z.number() });

/** The day's YouTube usage, kept in platform_quota_usage (Pacific day, shared by every run). */
export function dbQuotaStore(db: Db): QuotaStore {
  return {
    async load() {
      const { data, error } = await db.rpc("quota_usage_today", { p_platform: "youtube" });
      if (error) throw new Error(`could not load YouTube quota: ${error.message}`);
      const row = z.array(UsageRow).parse(data ?? [])[0];
      return { searchCalls: row?.search_calls ?? 0, readUnits: row?.read_units ?? 0 };
    },
    async add(d, caps) {
      const { error } = await db.rpc("record_quota_usage", {
        p_platform: "youtube",
        p_search_calls: d.searchCalls,
        p_search_units: d.searchUnits,
        p_read_calls: d.readCalls,
        p_read_units: d.readUnits,
        p_search_cap: caps.searchCalls,
        p_read_cap: caps.readUnits,
      });
      if (error) throw new Error(`could not record YouTube quota: ${error.message}`);
    },
  };
}

/** Evergreen thread pool: videos found earlier, re-read on a schedule with their page-token checkpoints. */
export function dbYoutubePool(db: Db, now: () => Date = () => new Date()): YoutubePool {
  const due = new Map<string, Parameters<typeof recordSourceCheck>[1]>();
  return {
    async register(videoIds, categoryId) {
      return registerSources(
        db,
        videoIds.map((id) => ({ platform: "youtube", externalContentId: id, contentType: "video", topicCategoryId: categoryId })),
      );
    },
    async due(categoryId, limit) {
      const rows = await dueSources(db, "youtube", now(), limit, categoryId);
      for (const r of rows) due.set(r.external_content_id, r);
      return rows.map((r) => ({ videoId: r.external_content_id, tokens: r.page_tokens }));
    },
    async checked(videoId, tokens) {
      const known = due.get(videoId);
      if (known) await recordSourceCheck(db, known, now(), tokens);
      else await recordSourceCheckById(db, "youtube", videoId, now(), tokens);
    },
  };
}
