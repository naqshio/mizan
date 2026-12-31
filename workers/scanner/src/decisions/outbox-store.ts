import { z } from "zod";
import { ContentKind, Platform } from "@mizan/shared";
import type { Db, PlatformLimit } from "../db";
import { guardState } from "../replies";
import { itemForJob, type JobUpdate, type OutboxJob, type OutboxStore } from "./outbox-sender";

const Claimed = z.object({
  id: z.string().uuid(),
  platform: Platform,
  reply_text: z.string(),
  claim_id: z.string().uuid(),
  attempts: z.number(),
  reply_target: z.string().nullable(),
  post_created_at: z.string().nullable(),
  scanned_item_id: z.string().uuid(),
});
const EventRow = z.object({ id: z.string().uuid(), kind: ContentKind, url: z.string(), external_id: z.string(), lang: z.string().nullable(), author_hash: z.string() });
const SlugRow = z.object({ id: z.string().uuid(), slug: z.string() });

export function dbOutboxStore(db: Db, siteUrl: string, limits: () => Promise<Map<string, PlatformLimit>>): OutboxStore {
  return {
    async markStale() {
      const { data, error } = await db.rpc("mark_stale_outbox");
      if (error) throw new Error(`mark_stale_outbox failed: ${error.message}`);
      return z.coerce.number().catch(0).parse(data);
    },

    async claim(limit) {
      const { data, error } = await db.rpc("claim_outbox", { p_limit: limit });
      if (error) throw new Error(`claim_outbox failed: ${error.message}`);
      const rows = z.array(Claimed).parse(data ?? []);
      if (rows.length === 0) return [];
      const [events, claims] = await Promise.all([
        db.from("scanned_events").select("id, kind, url, external_id, lang, author_hash").in("id", rows.map((r) => r.scanned_item_id)),
        db.from("verified_claims").select("id, slug").in("id", rows.map((r) => r.claim_id)),
      ]);
      if (events.error) throw new Error(`could not load events: ${events.error.message}`);
      const byEvent = new Map(z.array(EventRow).parse(events.data ?? []).map((e) => [e.id, e]));
      const slugs = new Map(z.array(SlugRow).parse(claims.data ?? []).map((c) => [c.id, c.slug]));
      const jobs: OutboxJob[] = [];
      for (const r of rows) {
        const e = byEvent.get(r.scanned_item_id);
        if (!e) {
          // No event to answer: put the row aside instead of leaving it in 'sending'.
          await this.finish(r.id, { status: "skipped", error: "scanned item no longer exists" });
          continue;
        }
        jobs.push({
          id: r.id,
          platform: r.platform,
          replyText: r.reply_text,
          claimId: r.claim_id,
          claimSlug: slugs.get(r.claim_id) ?? null,
          attempts: r.attempts,
          replyTarget: r.reply_target,
          postCreatedAt: r.post_created_at ? new Date(r.post_created_at) : null,
          eventId: e.id,
          kind: e.kind,
          url: e.url,
          externalId: e.external_id,
          lang: e.lang,
          authorHash: e.author_hash,
        });
      }
      return jobs;
    },

    async isCurrent(id) {
      const { data, error } = await db.rpc("outbox_is_current", { p_id: id });
      if (error) throw new Error(`outbox_is_current failed: ${error.message}`);
      return data === true;
    },

    async guardState(job) {
      return guardState(db, itemForJob(job), job.authorHash, (await limits()).get(job.platform));
    },

    async finish(id, update: JobUpdate) {
      const row: Record<string, unknown> =
        update.status === "sent"
          ? { status: "sent", sent_at: new Date().toISOString(), last_error: null }
          : update.status === "queued"
            ? { status: "queued", last_error: update.error.slice(0, 500), send_after: update.sendAfter.toISOString() }
            : { status: update.status, last_error: update.error.slice(0, 500) };
      if ("attempts" in update && update.attempts !== undefined) row.attempts = update.attempts;
      const { error } = await db.from("response_outbox").update(row).eq("id", id);
      if (error) throw new Error(`could not update outbox row: ${error.message}`);
    },

    async recordReply(job, record) {
      const base = {
        event_id: job.eventId,
        claim_id: job.claimId,
        platform: job.platform,
        reply_text: job.replyText,
        card_url: `${siteUrl}/api/og/card/${job.claimSlug ?? "unknown"}`,
      };
      const row =
        record.status === "posted"
          ? { ...base, status: "posted", reply_url: record.url, posted_at: new Date().toISOString() }
          : record.status === "failed"
            ? { ...base, status: "failed", error: record.error ?? "unknown" }
            : { ...base, status: "dry_run" };
      const { error } = await db.from("auto_replies").upsert(row, { onConflict: "event_id" });
      if (error) throw new Error(`could not record reply: ${error.message}`);
      if (record.status !== "failed") {
        await db.from("scanned_events").update({ outcome: record.status === "posted" ? "replied" : "dry_run" }).eq("id", job.eventId);
      }
    },
  };
}
