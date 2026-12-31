import type { QueryFamily } from "../classification/types";

/** Content found by a broad query is looked at again at these ages, then forgotten. */
const RECHECK_AFTER_HOURS = [1, 3, 12, 48, 96] as const;
const LIFETIME_DAYS = 7;

/** Collective-blame hits are acted on at once and are not worth re-reading later. */
export function shouldPool(family: QueryFamily): boolean {
  return family !== "collective_blame";
}

export interface SourceSchedule {
  nextCheckAt: Date;
  expired: boolean;
}

/** When to look at pooled content next, given how many checks it has had. */
export function scheduleNextCheck(firstSeenAt: Date, now: Date, checkCount: number): SourceSchedule {
  const expiresAt = new Date(firstSeenAt.getTime() + LIFETIME_DAYS * 86_400_000);
  const hours = RECHECK_AFTER_HOURS[checkCount];
  // Out of scheduled checks, or past the end of its life: stop looking at it.
  if (hours === undefined || now.getTime() >= expiresAt.getTime()) return { nextCheckAt: expiresAt, expired: true };
  const nextCheckAt = new Date(Math.max(firstSeenAt.getTime() + hours * 3_600_000, now.getTime()));
  return { nextCheckAt, expired: nextCheckAt.getTime() >= expiresAt.getTime() };
}
