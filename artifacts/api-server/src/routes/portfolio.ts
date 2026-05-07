import { Router, type IRouter } from "express";
import { db, tradesTable, positionsTable, aiSignalsTable } from "@workspace/db";
import { desc } from "drizzle-orm";
import { getBaseCapital } from "../lib/settings-cache";
import {
  GetPortfolioSummaryResponse,
  ListPositionsQueryParams,
  ListPositionsResponse,
  GetPortfolioPerformanceQueryParams,
  GetPortfolioPerformanceResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

/**
 * Opportunity Index — computed on the backend in this route and returned as part of
 * GET /api/portfolio/summary. It is NOT computed on the frontend, so raw signal inputs
 * are not exposed to the browser. The formula and weights are documented in the
 * Analytics page formula reference card.
 *
 * Formula: 4 weighted components
 *   35% — proportion of recent signals with confidence ≥ 75
 *   30% — average confidence normalised to 0–100 (60 = 0, 95 = 100)
 *   20% — market diversity (1 market = 20 pts, 5+ markets = 100 pts)
 *   15% — actionability: proportion of non-neutral signals
 *
 * The recent signal window defaults to the past 60 minutes.
 */
function computeOpportunityIndex(
  signals: { confidence: string; direction: string; market: string; generatedAt: Date }[],
  recentCutoffMs = 60 * 60 * 1000
): number {
  const cutoff = new Date(Date.now() - recentCutoffMs);
  const recent = signals.filter((s) => new Date(s.generatedAt) >= cutoff);
  if (recent.length === 0) return 50;

  const highConf = recent.filter((s) => Number(s.confidence) >= 75);
  const confScore = Math.min((highConf.length / Math.max(recent.length, 1)) * 100, 100);

  const avgConf = recent.reduce((sum, s) => sum + Number(s.confidence), 0) / recent.length;
  const confStrength = Math.min(Math.max(((avgConf - 60) / 35) * 100, 0), 100);

  const markets = new Set(recent.map((s) => s.market)).size;
  const diversityScore = Math.min((markets / 5) * 100, 100);

  const nonNeutral = recent.filter((s) => s.direction !== "neutral");
  const actionability = Math.min((nonNeutral.length / Math.max(recent.length, 1)) * 100, 100);

  const raw = confScore * 0.35 + confStrength * 0.30 + diversityScore * 0.20 + actionability * 0.15;
  return Math.round(Math.min(Math.max(raw, 0), 100));
}

router.get("/portfolio/summary", async (req, res): Promise<void> => {
  const [trades, positions, signals, baseCapital] = await Promise.all([
    db.select().from(tradesTable),
    db.select().from(positionsTable),
    db.select().from(aiSignalsTable).orderBy(desc(aiSignalsTable.generatedAt)).limit(50),
    getBaseCapital(),
  ]);

  const closedTrades = trades.filter((t) => t.status === "closed");
  const wins = closedTrades.filter((t) => t.pnl && Number(t.pnl) > 0);
  const winRate = closedTrades.length > 0 ? (wins.length / closedTrades.length) * 100 : 0;

  const totalPnl = closedTrades.reduce((sum, t) => sum + Number(t.pnl ?? 0), 0);
  const openPnl = positions.reduce((sum, p) => sum + Number(p.pnl ?? 0), 0);
  const totalValue = baseCapital + totalPnl + openPnl;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTrades = closedTrades.filter((t) => t.closedAt && new Date(t.closedAt) >= today);
  const dailyPnl = todayTrades.reduce((sum, t) => sum + Number(t.pnl ?? 0), 0);

  const opportunityIndex = computeOpportunityIndex(signals);

  const marketRegime: "bull" | "bear" | "sideways" =
    openPnl + totalPnl > 500 ? "bull" : openPnl + totalPnl < -500 ? "bear" : "sideways";

  const summary = {
    totalValue,
    totalPnl: totalPnl + openPnl,
    totalPnlPct: ((totalPnl + openPnl) / baseCapital) * 100,
    dailyPnl,
    dailyPnlPct: (dailyPnl / baseCapital) * 100,
    openPositions: positions.length,
    totalTrades: trades.length,
    winRate,
    mode: "balanced" as const,
    marketRegime,
    opportunityIndex,
    fearGreedIndex: Math.round(40 + opportunityIndex * 0.3),
  };

  res.json(GetPortfolioSummaryResponse.parse(summary));
});

router.get("/portfolio/positions", async (req, res): Promise<void> => {
  const parsed = ListPositionsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let rows = await db.select().from(positionsTable);

  if (parsed.data.market) {
    rows = rows.filter((p) => p.market === parsed.data.market);
  }

  const mapped = rows.map((p) => ({
    id: p.id,
    symbol: p.symbol,
    market: p.market,
    side: p.side as "long" | "short",
    quantity: Number(p.quantity),
    entryPrice: Number(p.entryPrice),
    currentPrice: Number(p.currentPrice),
    pnl: Number(p.pnl),
    pnlPct: Number(p.pnlPct),
    stopLoss: p.stopLoss != null ? Number(p.stopLoss) : null,
    takeProfit: p.takeProfit != null ? Number(p.takeProfit) : null,
    openedAt: p.openedAt,
  }));

  res.json(ListPositionsResponse.parse(mapped));
});

router.get("/portfolio/performance", async (req, res): Promise<void> => {
  const parsed = GetPortfolioPerformanceQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const period = parsed.data.period ?? "30d";
  const days =
    period === "1d" ? 1 :
    period === "7d" ? 7 :
    period === "30d" ? 30 :
    period === "90d" ? 90 :
    period === "1y" ? 365 : 730;

  const [allTrades, baseCapital] = await Promise.all([
    db.select().from(tradesTable),
    getBaseCapital(),
  ]);

  const closedTrades = allTrades
    .filter((t) => t.status === "closed" && t.closedAt)
    .sort((a, b) => new Date(a.closedAt!).getTime() - new Date(b.closedAt!).getTime());

  const dailyPnlMap: Record<string, number> = {};
  for (const t of closedTrades) {
    const day = new Date(t.closedAt!).toISOString().split("T")[0];
    dailyPnlMap[day] = (dailyPnlMap[day] ?? 0) + Number(t.pnl ?? 0);
  }

  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - days);

  let running = baseCapital;
  for (const t of closedTrades) {
    if (new Date(t.closedAt!) < cutoff) {
      running += Number(t.pnl ?? 0);
    }
  }

  const usedDays = new Set<string>();
  const points = [];

  for (let i = days; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dayKey = date.toISOString().split("T")[0];

    if (!usedDays.has(dayKey) && dayKey in dailyPnlMap) {
      running += dailyPnlMap[dayKey];
      usedDays.add(dayKey);
    }

    points.push({
      date: dayKey,
      portfolioValue: Math.round(running * 100) / 100,
      pnl: Math.round((running - baseCapital) * 100) / 100,
      pnlPct: Math.round(((running - baseCapital) / baseCapital) * 10000) / 100,
    });
  }

  res.json(GetPortfolioPerformanceResponse.parse(points));
});

export default router;
