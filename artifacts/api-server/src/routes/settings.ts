import { Router, type IRouter } from "express";
import { db, systemSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { invalidateBaseCapital } from "../lib/settings-cache";
import {
  GetSettingsResponse,
  UpdateSettingsBody,
  UpdateSettingsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function ensureSettings() {
  const rows = await db.select().from(systemSettingsTable);
  if (rows.length === 0) {
    const [r] = await db.insert(systemSettingsTable).values({}).returning();
    return r;
  }
  return rows[0];
}

router.get("/settings", async (req, res): Promise<void> => {
  const settings = await ensureSettings();
  const mapped = {
    id: settings.id,
    executionMode: settings.executionMode as "live" | "paper",
    tradingEnabled: settings.tradingEnabled,
    brokerPrimary: settings.brokerPrimary,
    brokerFallback: settings.brokerFallback ?? null,
    enabledMarkets: settings.enabledMarkets as string[],
    retrainingEnabled: settings.retrainingEnabled,
    timezone: settings.timezone,
    currency: settings.currency,
    baseCapital: settings.baseCapital,
  };
  res.json(GetSettingsResponse.parse(mapped));
});

router.put("/settings", async (req, res): Promise<void> => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const settings = await ensureSettings();
  const updates: Record<string, unknown> = {};
  const d = parsed.data;

  if (d.executionMode !== undefined) updates.executionMode = d.executionMode;
  if (d.tradingEnabled !== undefined) updates.tradingEnabled = d.tradingEnabled;
  if (d.brokerPrimary !== undefined) updates.brokerPrimary = d.brokerPrimary;
  if (d.brokerFallback !== undefined) updates.brokerFallback = d.brokerFallback;
  if (d.enabledMarkets !== undefined) updates.enabledMarkets = d.enabledMarkets;
  if (d.retrainingEnabled !== undefined) updates.retrainingEnabled = d.retrainingEnabled;
  if (d.timezone !== undefined) updates.timezone = d.timezone;
  if (d.currency !== undefined) updates.currency = d.currency;
  if (d.baseCapital !== undefined) {
    updates.baseCapital = d.baseCapital;
    // Flush the in-memory cache so the next analytics/portfolio/risk request reads the new value
    invalidateBaseCapital();
  }

  const [updated] = await db.update(systemSettingsTable).set(updates).where(eq(systemSettingsTable.id, settings.id)).returning();

  const mapped = {
    id: updated.id,
    executionMode: updated.executionMode as "live" | "paper",
    tradingEnabled: updated.tradingEnabled,
    brokerPrimary: updated.brokerPrimary,
    brokerFallback: updated.brokerFallback ?? null,
    enabledMarkets: updated.enabledMarkets as string[],
    retrainingEnabled: updated.retrainingEnabled,
    timezone: updated.timezone,
    currency: updated.currency,
    baseCapital: updated.baseCapital,
  };

  res.json(UpdateSettingsResponse.parse(mapped));
});

export default router;
