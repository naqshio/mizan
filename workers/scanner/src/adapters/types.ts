import type { ContentKind, Platform } from "@mizan/shared";
import type { QueryFamily, ScanLanguage } from "../classification/types";
import type { Logger } from "../logger";

/** A public post or comment found by an adapter. Author ids are hashed before storage. */
export interface RawItem {
  platform: Platform;
  kind: ContentKind;
  externalId: string;
  url: string;
  authorId: string;
  authorHandle: string | null;
  text: string;
  lang: string | null;
  regionCode: string | null;
  createdAt: Date | null;
  /** Platform-specific id the adapter needs in order to reply (comment id, post URI, ...). */
  replyTarget: string;
  /** Text of the post or comment this item replies to, when the adapter captured it. */
  parentText?: string | null;
}

export interface ScanTarget {
  id: string;
  platform: Platform;
  query: string;
  isHashtag: boolean;
  categoryId: string;
  maxItems: number;
}

/** A scan_targets row with its Scanner V2 scheduling fields. Adapters only need the ScanTarget part. */
export interface ScheduledTarget extends ScanTarget {
  family: QueryFamily;
  language: ScanLanguage;
  /** 1-10, 10 = most frequent. */
  priority: number;
  lastRunAt: Date | null;
  nextRunAt: Date;
  maxPages: number;
}

/** What an adapter is searched with: the plain target, plus the query family when the scheduler knows it. */
export type SearchTarget = ScanTarget & { family?: QueryFamily };

export interface RunContext {
  dryRun: boolean;
  log: Logger;
  /** Epoch ms after which adapters must stop starting new work. */
  deadline: number;
  signal: AbortSignal;
}

/** Thrown when a platform blocks us (429, CAPTCHA, login wall): the platform stops for this run (R5.4). */
export class PlatformBlockedError extends Error {
  constructor(
    readonly platform: Platform,
    readonly reason: string,
  ) {
    super(`${platform} blocked: ${reason}`);
    this.name = "PlatformBlockedError";
  }
}

export interface PlatformAdapter {
  readonly platform: Platform;
  /** False when credentials for this platform are not configured. */
  readonly enabled: boolean;
  search(target: SearchTarget, ctx: RunContext): AsyncIterable<RawItem>;
  reply(item: RawItem, text: string, ctx: RunContext): Promise<{ url: string }>;
  /**
   * Why this platform must stop for now (for example a daily quota cap), or null. Checked before
   * every target; a halted platform is not an error and its remaining targets stay due.
   */
  haltReason?(): Promise<string | null>;
  close?(): Promise<void>;
}
