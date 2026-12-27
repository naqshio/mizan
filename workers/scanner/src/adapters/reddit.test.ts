import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../config";
import { createLogger } from "../logger";
import { redditAdapter } from "./reddit";
import type { RawItem } from "./types";

vi.mock("./http", async (importOriginal) => {
  const mod = await importOriginal<Record<string, unknown>>();
  return { ...mod, jitter: async () => undefined };
});

const cfg = loadConfig({
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40),
  AUTHOR_HASH_SALT: "s".repeat(20),
  MIZAN_SITE_URL: "https://mizan.example",
  REDDIT_CLIENT_ID: "id",
  REDDIT_CLIENT_SECRET: "secret",
  REDDIT_USERNAME: "MizanVerified",
  REDDIT_PASSWORD: "pw",
});
if (!cfg.ok) throw new Error("config");
const ctx = { dryRun: true, log: createLogger({}, () => undefined), deadline: Date.now() + 60_000, signal: new AbortController().signal };
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
const thing = (name: string, extra: Record<string, unknown>) => ({
  kind: name.slice(0, 2),
  data: { name, id: name.slice(3), author: "user", author_fullname: "t2_u", created_utc: 1767225600, permalink: `/r/test/comments/${name}/`, subreddit: "test", ...extra },
});

describe("redditAdapter", () => {
  it("yields posts and their comments", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("access_token")) return json({ access_token: "tok", expires_in: 3600 });
      if (url.includes("/search?")) return json({ data: { children: [thing("t3_abc", { title: "Title", selftext: "Body" })] } });
      return json([{ data: { children: [] } }, { data: { children: [thing("t1_def", { body: "A comment" })] } }]);
    });
    const items: RawItem[] = [];
    for await (const i of redditAdapter(cfg.config, fetchImpl).search({ id: "t", platform: "reddit", query: "islam", isHashtag: false, categoryId: "c", maxItems: 5 }, ctx)) {
      items.push(i);
    }
    expect(items.map((i) => [i.kind, i.externalId])).toEqual([
      ["post", "t3_abc"],
      ["comment", "t1_def"],
    ]);
    expect(items[0]?.text).toBe("Title\nBody");
  });

  it("refuses to reply to locked threads", async () => {
    const adapter = redditAdapter(cfg.config, vi.fn());
    const item = { replyTarget: "readonly:t3_x" } as RawItem;
    await expect(adapter.reply(item, "text", ctx)).rejects.toThrow("locked");
  });
});
