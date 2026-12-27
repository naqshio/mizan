import { chromium, type Browser, type BrowserContext, type BrowserContextOptions, type Locator, type Page } from "playwright";
import { z } from "zod";
import type { Platform } from "@mizan/shared";
import { jitter } from "./http";
import { PlatformBlockedError } from "./types";

/**
 * Shared Playwright base for platforms without a usable free API (X, Instagram, TikTok).
 * - Sessions come only from encrypted GitHub secrets (Playwright storageState JSON, R5.13).
 * - Every action is paced with randomized delays and counted against a per-run budget.
 * - Any login wall, CAPTCHA, challenge page or HTTP 429 stops the platform for the run (R5.4).
 */

const StorageState = z.object({
  cookies: z.array(z.record(z.string(), z.unknown())),
  origins: z.array(z.record(z.string(), z.unknown())).default([]),
});

export interface BlockSignals {
  url: string;
  status: number | null;
  bodyText: string;
}

const BLOCK_URL = /\/(login|signin|accounts\/login|challenge|checkpoint|captcha|consent)\b/i;
const BLOCK_TEXT = /(unusual traffic|verify you are human|are you a robot|captcha|suspicious activity|log in to continue|sign in to continue|rate limit exceeded|try again later)/i;

/** Pure classification so it can be unit tested without a browser. */
export function classifyBlock(s: BlockSignals): string | null {
  if (s.status === 429) return "rate limited (429)";
  if (BLOCK_URL.test(new URL(s.url).pathname)) return "login wall or challenge page";
  if (BLOCK_TEXT.test(s.bodyText.slice(0, 5000))) return "captcha or automated-traffic warning";
  return null;
}

export interface BrowserSessionOptions {
  platform: Platform;
  storageStateJson: string;
  maxActions: number;
  locale?: string;
}

export class BrowserSession {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private actions = 0;
  private last429 = false;

  constructor(private readonly options: BrowserSessionOptions) {}

  async page(): Promise<Page> {
    if (!this.context) {
      const parsed = StorageState.safeParse(JSON.parse(this.options.storageStateJson));
      if (!parsed.success) throw new Error(`${this.options.platform}: storage state secret is not valid Playwright JSON`);
      this.browser = await chromium.launch({ headless: true });
      this.context = await this.browser.newContext({
        // Shape validated above; Playwright validates cookie fields itself.
        storageState: parsed.data as NonNullable<BrowserContextOptions["storageState"]>,
        viewport: { width: 1280 + Math.floor(Math.random() * 160), height: 800 + Math.floor(Math.random() * 120) },
        locale: this.options.locale ?? "en-US",
        timezoneId: "UTC",
      });
      this.context.on("response", (res) => {
        if (res.status() === 429) this.last429 = true;
      });
    }
    return this.context.pages()[0] ?? (await this.context.newPage());
  }

  /** Counts an action against the run budget and waits a human-like interval first. */
  async step(minMs = 4000, maxMs = 12000): Promise<void> {
    this.actions += 1;
    if (this.actions > this.options.maxActions) throw new PlatformBlockedError(this.options.platform, "per-run action budget reached");
    await jitter(minMs, maxMs);
  }

  async goto(url: string): Promise<Page> {
    const page = await this.page();
    await this.step();
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await this.assertNotBlocked(page, res?.status() ?? null);
    return page;
  }

  async assertNotBlocked(page: Page, status: number | null = null): Promise<void> {
    const bodyText = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
    const reason = classifyBlock({ url: page.url(), status: this.last429 ? 429 : status, bodyText });
    if (reason) throw new PlatformBlockedError(this.options.platform, reason);
  }

  /** Types with per-character delays instead of pasting instantly. */
  async humanType(locator: Locator, text: string): Promise<void> {
    await locator.click();
    await jitter(300, 900);
    await locator.pressSequentially(text, { delay: 35 + Math.floor(Math.random() * 45) });
  }

  async close(): Promise<void> {
    await this.context?.close().catch(() => undefined);
    await this.browser?.close().catch(() => undefined);
    this.context = null;
    this.browser = null;
  }
}

export function maxActionsFor(platform: Platform): number {
  const raw = Number(process.env[`${platform.toUpperCase()}_MAX_ACTIONS`] ?? 40);
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 200) : 40;
}
