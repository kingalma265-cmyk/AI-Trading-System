import { Router, type IRouter } from "express";
import { db, riskSettingsTable, positionsTable, tradesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getBaseCapital } from "../lib/settings-cache";
import {
  GetRiskSettingsResponse,
  UpdateRiskSettingsBody,
  UpdateRiskSettingsResponse,
  GetRiskMetricsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function ensureRiskSettings() {
  const rows = await db.select().from(riskSettingsTable);
  if (rows.length === 0) {
    const [r] = await db.insert(riskSettingsTable).values({}).returning();
    return r;
  }
  return rows[0];
}

router.get("/risk/settings", async (req, res): Promise<void> => {
  const settings = await ensureRiskSettings();
  const mapped = {
    id: settings.id,
    mode: settings.mode as "safe" | "balanced" | "aggressive" | "compound",
    maxPositionSizePct: Number(settings.maxPositionSizePct),
    dailyDrawdownLimit: Number(settings.dailyDrawdownLimit),
    maxOpenPositions: settings.maxOpenPositions,
    trailingStopEnabled: settings.trailingStopEnabled,
    autoHedgingEnabled: settings.autoHedgingEnabled,
    killSwitchActive: settings.killSwitchActive,
    sandboxMode: settings.sandboxMode,
    confidenceThreshold: Number(settings.confidenceThreshold),
  };
  res.json(GetRiskSettingsResponse.parse(mapped));
});

router.put("/risk/settings", async (req, res): Promise<void> => {
  const parsed = UpdateRiskSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const settings = await ensureRiskSettings();
  const updates: Record<string, unknown> = {};
  const d = parsed.data;

  if (d.mode !== undefined) updates.mode = d.mode;
  if (d.maxPositionSizePct !== undefined) updates.maxPositionSizePct = String(d.maxPositionSizePct);
  if (d.dailyDrawdownLimit !== undefined) updates.dailyDrawdownLimit = String(d.dailyDrawdownLimit);
  if (d.maxOpenPositions !== undefined) updates.maxOpenPositions = d.maxOpenPositions;
  if (d.trailingStopEnabled !== undefined) updates.trailingStopEnabled = d.trailingStopEnabled;
  if (d.autoHedgingEnabled !== undefined) updates.autoHedgingEnabled = d.autoHedgingEnabled;
  if (d.sandboxMode !== undefined) updates.sandboxMode = d.sandboxMode;
  if (d.confidenceThreshold !== undefined) updates.confidenceThreshold = String(d.confidenceThreshold);

  const [updated] = await db.update(riskSettingsTable).set(updates).where(eq(riskSettingsTable.id, settings.id)).returning();

  const mapped = {
    id: updated.id,
    mode: updated.mode as "safe" | "balanced" | "aggressive" | "compound",
    maxPositionSizePct: Number(updated.maxPositionSizePct),
    dailyDrawdownLimit: Number(updated.dailyDrawdownLimit),
    maxOpenPositions: updated.maxOpenPositions,
    trailingStopEnabled: updated.trailingStopEnabled,
    autoHedgingEnabled: updated.autoHedgingEnabled,
    killSwitchActive: updated.killSwitchActive,
    sandboxMode: updated.sandboxMode,
    confidenceThreshold: Number(updated.confidenceThreshold),
  };

  res.json(UpdateRiskSettingsResponse.parse(mapped));
});

router.get("/risk/metrics", async (req, res): Promise<void> => {
  const [positions, settings, allTrades, baseCapital] = await Promise.all([
    db.select().from(positionsTable),
    ensureRiskSettings(),
    db.select().from(tradesTable),
    getBaseCapital(),
  ]);

  const totalExposure = positions.reduce((s, p) => s + Number(p.quantity) * Number(p.currentPrice), 0);

  const marketGroups: Record<string, number> = {};
  for (const p of positions) {
    const val = Number(p.quantity) * Number(p.currentPrice);
    marketGroups[p.market] = (marketGroups[p.market] ?? 0) + val;
  }
  const marketExposure = Object.entries(marketGroups).map(([market, exposure]) => ({
    market,
    exposure,
    pct: totalExposure > 0 ? (exposure / totalExposure) * 100 : 0,
  }));

  // Kill switch halts NEW trade entries only (checked in simulation signalTick).
  // Position monitoring — stop-loss and take-profit — continues regardless of kill switch state
  // so that open positions are never left unprotected.
  const closedTrades = allTrades
    .filter((t) => t.status === "closed" && t.closedAt)
    .sort((a, b) => new Date(a.closedAt!).getTime() - new Date(b.closedAt!).getTime());

  let peak = baseCapital;
  let running = baseCapital;
  let maxDrawdown = 0;
  let currentDrawdown = 0;

  for (const t of closedTrades) {
    running += Number(t.pnl ?? 0);
    if (running > peak) peak = running;
    const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
    currentDrawdown = dd;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTrades = closedTrades.filter((t) => t.closedAt && new Date(t.closedAt) >= today);
  const todayPnl = todayTrades.reduce((s, t) => s + Number(t.pnl ?? 0), 0);
  const soD = running - todayPnl;
  const dailyDrawdown = soD > 0 && todayPnl < 0 ? (Math.abs(todayPnl) / soD) * 100 : 0;

  const volatilityShield = currentDrawdown >= Number(settings.dailyDrawdownLimit) * 0.6;

  const metrics = {
    currentDrawdown: Math.round(currentDrawdown * 100) / 100,
    dailyDrawdown: Math.round(dailyDrawdown * 100) / 100,
    drawdownLimit: Number(settings.dailyDrawdownLimit),
    totalExposure: Math.round(totalExposure * 100) / 100,
    marketExposure,
    volatilityShield,
    hedgeStatus: settings.autoHedgingEnabled && positions.length > 0 ? "partial" as const : "none" as const,
  };

  res.json(GetRiskMetricsResponse.parse(metrics));
});

export default router;
