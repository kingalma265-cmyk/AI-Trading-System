import { Router, type IRouter } from "express";
import { db, tradesTable, aiSignalsTable } from "@workspace/db";
import { getBaseCapital } from "../lib/settings-cache";
import {
  GetAnalyticsDashboardResponse,
  GetAnalyticsByMarketResponse,
  GetAiAgentPerformanceResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/analytics/dashboard", async (req, res): Promise<void> => {
  const [trades, signals, baseCapital] = await Promise.all([
    db.select().from(tradesTable),
    db.select().from(aiSignalsTable),
    getBaseCapital(),
  ]);

  const closed = trades
    .filter((t) => t.status === "closed")
    .sort((a, b) => new Date(a.closedAt ?? 0).getTime() - new Date(b.closedAt ?? 0).getTime());

  const wins = closed.filter((t) => Number(t.pnl ?? 0) > 0);
  const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
  const totalPnl = closed.reduce((s, t) => s + Number(t.pnl ?? 0), 0);

  const now = new Date();
  const monthAgo = new Date(now);
  monthAgo.setMonth(monthAgo.getMonth() - 1);
  const monthTrades = closed.filter((t) => t.closedAt && new Date(t.closedAt) >= monthAgo);
  const monthlyPnl = monthTrades.reduce((s, t) => s + Number(t.pnl ?? 0), 0);

  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekTrades = closed.filter((t) => t.closedAt && new Date(t.closedAt) >= weekAgo);
  const weeklyPnl = weekTrades.reduce((s, t) => s + Number(t.pnl ?? 0), 0);

  const losingTrades = closed.filter((t) => Number(t.pnl ?? 0) < 0);
  const grossProfit = wins.reduce((s, t) => s + Number(t.pnl ?? 0), 0);
  const grossLoss = Math.abs(losingTrades.reduce((s, t) => s + Number(t.pnl ?? 0), 0));

  // AI accuracy: only from auto-executed trades (from simulation engine).
  // Minimum sample of 5 closed auto-trades required for a statistically meaningful value.
  // When below threshold, aiAccuracy is 0 and aiAccuracySampleSize < 5 signals the UI to show "N/A".
  const AI_MIN_SAMPLE = 5;
  const autoTrades = closed.filter((t) => t.notes?.includes("Auto-executed"));
  const profitableAutoTrades = autoTrades.filter((t) => Number(t.pnl ?? 0) > 0);
  const aiAccuracy = autoTrades.length >= AI_MIN_SAMPLE
    ? (profitableAutoTrades.length / autoTrades.length) * 100
    : 0;

  // Sharpe ratio from daily return series
  const dailyMap: Record<string, number> = {};
  for (const t of closed) {
    if (!t.closedAt) continue;
    const day = new Date(t.closedAt).toISOString().split("T")[0];
    dailyMap[day] = (dailyMap[day] ?? 0) + Number(t.pnl ?? 0);
  }
  const dailyReturns = Object.values(dailyMap).map((p) => p / baseCapital);
  let sharpeRatio = 0;
  if (dailyReturns.length > 2) {
    const mean = dailyReturns.reduce((s, r) => s + r, 0) / dailyReturns.length;
    const variance = dailyReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / dailyReturns.length;
    const stdDev = Math.sqrt(variance);
    sharpeRatio = stdDev > 0
      ? Math.round(Math.min(Math.max((mean / stdDev) * Math.sqrt(252), -5), 10) * 100) / 100
      : 0;
  }

  // Max drawdown from running cumulative P&L
  let peak = baseCapital;
  let running = baseCapital;
  let maxDrawdown = 0;
  for (const t of closed) {
    running += Number(t.pnl ?? 0);
    if (running > peak) peak = running;
    const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
  }

  const dashboard = {
    totalReturnPct: (totalPnl / baseCapital) * 100,
    monthlyReturnPct: (monthlyPnl / baseCapital) * 100,
    weeklyReturnPct: (weeklyPnl / baseCapital) * 100,
    sharpeRatio,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    winRate,
    profitFactor: grossLoss > 0
      ? Math.round((grossProfit / grossLoss) * 100) / 100
      : grossProfit > 0 ? 99 : 1,
    totalTradesThisMonth: monthTrades.length,
    aiAccuracy: Math.round(aiAccuracy * 10) / 10,
    avgConfidence: closed.length > 0
      ? Math.round((closed.reduce((s, t) => s + Number(t.aiConfidence ?? 0), 0) / closed.length) * 10) / 10
      : 0,
    aiAccuracySampleSize: autoTrades.length,
  };

  res.json(GetAnalyticsDashboardResponse.parse(dashboard));
});

router.get("/analytics/by-market", async (req, res): Promise<void> => {
  const trades = await db.select().from(tradesTable);
  const closed = trades.filter((t) => t.status === "closed");

  const byMarket: Record<string, { trades: typeof closed; region: string }> = {};
  const regionMap: Record<string, string> = {
    NSE: "Africa", JSE: "Africa",
    NYSE: "Americas", NASDAQ: "Americas",
    SSE: "Asia", HKEX: "Asia", TSE: "Asia",
  };

  for (const t of closed) {
    if (!byMarket[t.market]) {
      byMarket[t.market] = { trades: [], region: regionMap[t.market] ?? "Global" };
    }
    byMarket[t.market].trades.push(t);
  }

  const totalClosed = Object.values(byMarket).reduce((s, { trades: mt }) => s + mt.length, 0);

  const result = Object.entries(byMarket).map(([market, { trades: mTrades, region }]) => {
    const wins = mTrades.filter((t) => Number(t.pnl ?? 0) > 0);
    const pnl = mTrades.reduce((s, t) => s + Number(t.pnl ?? 0), 0);
    const avgPnlPct = mTrades.length > 0
      ? mTrades.reduce((s, t) => s + Number(t.pnlPct ?? 0), 0) / mTrades.length
      : 0;

    return {
      market,
      region,
      totalTrades: mTrades.length,
      winRate: mTrades.length > 0 ? (wins.length / mTrades.length) * 100 : 0,
      totalPnl: Math.round(pnl * 100) / 100,
      avgPnlPct: Math.round(avgPnlPct * 100) / 100,
      allocation: totalClosed > 0 ? Math.round((mTrades.length / totalClosed) * 100) : 0,
    };
  });

  res.json(GetAnalyticsByMarketResponse.parse(result));
});

router.get("/analytics/ai-agents", async (req, res): Promise<void> => {
  const [trades, signals] = await Promise.all([
    db.select().from(tradesTable),
    db.select().from(aiSignalsTable),
  ]);

  const AI_MIN_SAMPLE = 5;
  const autoTrades = trades.filter((t) => t.notes?.includes("Auto-executed") && t.status === "closed");
  const autoWins = autoTrades.filter((t) => Number(t.pnl ?? 0) > 0);
  const baseAccuracy = autoTrades.length >= AI_MIN_SAMPLE
    ? (autoWins.length / autoTrades.length) * 100
    : 0;

  const agentScoreFields = {
    fundamental: "fundamentalScore",
    technical: "technicalScore",
    sentiment: "sentimentScore",
    risk: "riskScore",
  } as const;

  const agentTotals = { fundamental: 0, technical: 0, sentiment: 0, risk: 0 };
  for (const s of signals) {
    agentTotals.fundamental += Number(s.fundamentalScore);
    agentTotals.technical += Number(s.technicalScore);
    agentTotals.sentiment += Number(s.sentimentScore);
    agentTotals.risk += Number(s.riskScore);
  }
  const grandTotal = Object.values(agentTotals).reduce((s, v) => s + v, 0);

  const agents = (["fundamental", "technical", "sentiment", "risk"] as const).map((agent) => {
    const field = agentScoreFields[agent];
    const avgScore = signals.length > 0
      ? signals.reduce((s, sg) => s + Number(sg[field as keyof typeof sg] ?? 0), 0) / signals.length
      : 0;

    const scoreAccuracyBoost = signals.length > 0 ? (avgScore - 70) * 0.3 : 0;
    const accuracy = baseAccuracy > 0
      ? Math.min(Math.max(baseAccuracy + scoreAccuracyBoost, 0), 100)
      : avgScore;

    const contribution = grandTotal > 0
      ? Math.round((agentTotals[agent] / grandTotal) * 100)
      : 25;

    return {
      agent,
      accuracy: Math.round(accuracy * 10) / 10,
      signalsGenerated: signals.length,
      avgConfidence: Math.round(avgScore * 10) / 10,
      contribution,
    };
  });

  res.json(GetAiAgentPerformanceResponse.parse(agents));
});

export default router;
