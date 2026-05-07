/**
 * In-memory cache for system_settings values that are read on every request
 * but almost never change during a session.
 *
 * TTL: 60 seconds — short enough to reflect user changes made via PUT /api/settings
 * without adding a DB round-trip to every analytics / portfolio / risk route.
 */
import { db, systemSettingsTable } from "@workspace/db";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const TTL_MS = 60_000;

let baseCapitalCache: CacheEntry<number> | null = null;

export async function getBaseCapital(): Promise<number> {
  const now = Date.now();
  if (baseCapitalCache && now < baseCapitalCache.expiresAt) {
    return baseCapitalCache.value;
  }
  const rows = await db.select({ baseCapital: systemSettingsTable.baseCapital }).from(systemSettingsTable);
  const value = rows[0]?.baseCapital ?? 50000;
  baseCapitalCache = { value, expiresAt: now + TTL_MS };
  return value;
}

/** Call after a successful PUT /api/settings so the next read reflects the new value immediately. */
export function invalidateBaseCapital(): void {
  baseCapitalCache = null;
}
