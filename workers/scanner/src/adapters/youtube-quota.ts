/** Quota cost of YouTube Data API calls, from the official quota table. */
export const SEARCH_UNITS = 100;
export const READ_UNITS = 1;

export interface QuotaCaps {
  /** search.list calls per Pacific day. */
  searchCalls: number;
  /** commentThreads.list units per Pacific day. */
  readUnits: number;
}

export interface QuotaUsage {
  searchCalls: number;
  readUnits: number;
}

export interface QuotaDelta {
  searchCalls: number;
  searchUnits: number;
  readCalls: number;
  readUnits: number;
}

/** Where the day's usage is kept. The database implementation shares it across runs. */
export interface QuotaStore {
  load(): Promise<QuotaUsage>;
  add(delta: QuotaDelta, caps: QuotaCaps): Promise<void>;
}

export function memoryQuotaStore(initial: QuotaUsage = { searchCalls: 0, readUnits: 0 }): QuotaStore & { usage: QuotaUsage } {
  const usage = { ...initial };
  return {
    usage,
    load: async () => ({ ...usage }),
    add: async (d) => {
      usage.searchCalls += d.searchCalls;
      usage.readUnits += d.readUnits;
    },
  };
}

/**
 * Daily YouTube budget. Usage is loaded once per run, counted locally from then on, and written
 * back after every call, so a crash never loses spend. Either cap being reached stops YouTube.
 */
export class YoutubeQuota {
  private usage: QuotaUsage | null = null;

  private readonly store: QuotaStore;
  readonly caps: QuotaCaps;

  constructor(store: QuotaStore, caps: QuotaCaps) {
    this.store = store;
    this.caps = caps;
  }

  private async current(): Promise<QuotaUsage> {
    this.usage ??= await this.store.load();
    return this.usage;
  }

  /** Why YouTube must stop for today, or null while both budgets have room. */
  async exhaustedReason(): Promise<string | null> {
    const u = await this.current();
    if (u.searchCalls >= this.caps.searchCalls) return `daily search cap reached (${u.searchCalls}/${this.caps.searchCalls} calls)`;
    if (u.readUnits >= this.caps.readUnits) return `daily read cap reached (${u.readUnits}/${this.caps.readUnits} units)`;
    return null;
  }

  async recordSearch(): Promise<void> {
    const u = await this.current();
    u.searchCalls += 1;
    await this.store.add({ searchCalls: 1, searchUnits: SEARCH_UNITS, readCalls: 0, readUnits: 0 }, this.caps);
  }

  async recordRead(): Promise<void> {
    const u = await this.current();
    u.readUnits += READ_UNITS;
    await this.store.add({ searchCalls: 0, searchUnits: 0, readCalls: 1, readUnits: READ_UNITS }, this.caps);
  }
}
