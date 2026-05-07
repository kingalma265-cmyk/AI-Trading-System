import { Router, type IRouter } from "express";
import { db, tradesTable, positionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { simulationEngine } from "../lib/simulation";
import {
  ListTradesQueryParams,
  ListTradesResponse,
  CreateTradeBody,
  GetTradeParams,
  GetTradeResponse,
  UpdateTradeParams,
  UpdateTradeBody,
  UpdateTradeResponse,
  CloseTradeParams,
  CloseTradeResponse,
  GetTradeStatsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

const BASE_CAPITAL = 50000;

function computeTradeStats(trades: typeof tradesTable.$inferSelect[]) {
  const closed = trades.filter((t) => t.status === "closed");
  const open = trades.filter((t) => t.status === "open");
  const wins = closed.filter((t) => Number(t.pnl ?? 0) > 0);

  const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
  const totalPnl = closed.reduce((s, t) => s + Number(t.pnl ?? 0), 0);
  const avgPnlPct = closed.length > 0
    ? closed.reduce((s, t) => s + Number(t.pnlPct ?? 0), 0) / closed.length
    : 0;
  const pnls = closed.map((t) => Number(t.pnl ?? 0));
  const bestTrade = pnls.length > 0 ? Math.max(...pnls) : 0;
  const worstTrade = pnls.length > 0 ? Math.min(...pnls) : 0;

  // Average hold time in hours from real open→close timestamps
  const holdTimes = closed
    .filter((t) => t.openedAt && t.closedAt)
    .map((t) => (new Date(t.closedAt!).getTime() - new Date(t.openedAt).getTime()) / 3600000);
  const avgHoldTime = holdTimes.length > 0
    ? Math.round((holdTimes.reduce((s, h) => s + h, 0) / holdTimes.length) * 10) / 10
    : 0;

  // Sharpe ratio: annualised (mean daily return / std daily return) * sqrt(252)
  // Build daily P&L series
  const dailyMap: Record<string, number> = {};
  for (const t of closed) {
    if (!t.closedAt) continue;
    const day = new Date(t.closedAt).toISOString().split("T")[0];
    dailyMap[day] = (dailyMap[day] ?? 0) + Number(t.pnl ?? 0);
  }
  const dailyReturns = Object.values(dailyMap).map((p) => p / BASE_CAPITAL);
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
  let peak = BASE_CAPITAL;
  let running = BASE_CAPITAL;
  let maxDrawdown = 0;
  const sortedClosed = [...closed].sort(
    (a, b) => new Date(a.closedAt ?? 0).getTime() - new Date(b.closedAt ?? 0).getTime()
  );
  for (const t of sortedClosed) {
    running += Number(t.pnl ?? 0);
    if (running > peak) peak = running;
    const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
  }

  return {
    totalTrades: trades.length,
    openTrades: open.length,
    winRate,
    avgPnlPct,
    totalPnl,
    bestTrade,
    worstTrade,
    avgHoldTime,
    sharpeRatio,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
  };
}

router.get("/trades/stats", async (req, res): Promise<void> => {
  const trades = await db.select().from(tradesTable);
  res.json(GetTradeStatsResponse.parse(computeTradeStats(trades)));
});

router.get("/trades", async (req, res): Promise<void> => {
  const parsed = ListTradesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let rows = await db.select().from(tradesTable).orderBy(tradesTable.openedAt);

  if (parsed.data.status) {
    rows = rows.filter((t) => t.status === parsed.data.status);
  }
  if (parsed.data.market) {
    rows = rows.filter((t) => t.market === parsed.data.market);
  }

  const limit = parsed.data.limit ?? 50;
  const offset = parsed.data.offset ?? 0;
  rows = rows.slice(offset, offset + limit);

  const mapped = rows.map((t) => ({
    id: t.id,
    symbol: t.symbol,
    market: t.market,
    side: t.side as "long" | "short",
    type: t.type as "market" | "limit" | "stop" | "oco",
    quantity: Number(t.quantity),
    entryPrice: Number(t.entryPrice),
    exitPrice: t.exitPrice != null ? Number(t.exitPrice) : null,
    pnl: t.pnl != null ? Number(t.pnl) : null,
    pnlPct: t.pnlPct != null ? Number(t.pnlPct) : null,
    stopLoss: t.stopLoss != null ? Number(t.stopLoss) : null,
    takeProfit: t.takeProfit != null ? Number(t.takeProfit) : null,
    status: t.status as "open" | "closed" | "pending" | "cancelled",
    tradeScore: t.tradeScore != null ? Number(t.tradeScore) : null,
    aiConfidence: t.aiConfidence != null ? Number(t.aiConfidence) : null,
    openedAt: t.openedAt,
    closedAt: t.closedAt ?? null,
    notes: t.notes ?? null,
  }));

  res.json(ListTradesResponse.parse(mapped));
});

router.post("/trades", async (req, res): Promise<void> => {
  const parsed = CreateTradeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const d = parsed.data;

  // Use live simulation engine price; fall back to limit price if provided
  const livePrices = simulationEngine.getCurrentPrices();
  const marketPrice = livePrices[d.symbol] ?? null;
  const entryPrice = d.limitPrice ?? marketPrice;

  if (entryPrice == null) {
    res.status(400).json({
      error: `No live price available for symbol "${d.symbol}". Please provide a limitPrice or start the simulation engine first.`,
    });
    return;
  }

  // Compute AI score from latest signals for this symbol (if any)
  const { db: dbConn, aiSignalsTable } = await import("@workspace/db");
  const { desc: descOrd } = await import("drizzle-orm");
  const recentSignals = await dbConn
    .select()
    .from(aiSignalsTable)
    .orderBy(descOrd(aiSignalsTable.generatedAt))
    .limit(20);
  const symbolSignals = recentSignals.filter((s) => s.symbol === d.symbol);
  const tradeScore = symbolSignals.length > 0
    ? symbolSignals.reduce((s, sg) => s + Number(sg.tradeScore), 0) / symbolSignals.length
    : 75;
  const aiConfidence = symbolSignals.length > 0
    ? symbolSignals.reduce((s, sg) => s + Number(sg.confidence), 0) / symbolSignals.length
    : 75;

  const [trade] = await db.insert(tradesTable).values({
    symbol: d.symbol,
    market: d.market,
    side: d.side,
    type: d.type,
    quantity: String(d.quantity),
    entryPrice: String(Math.round(entryPrice * 1000) / 1000),
    stopLoss: d.stopLoss != null ? String(d.stopLoss) : null,
    takeProfit: d.takeProfit != null ? String(d.takeProfit) : null,
    status: "open",
    tradeScore: String(Math.round(tradeScore * 100) / 100),
    aiConfidence: String(Math.round(aiConfidence * 100) / 100),
    notes: d.notes ?? null,
  }).returning();

  // Also create a position entry
  await db.insert(positionsTable).values({
    symbol: trade.symbol,
    market: trade.market,
    side: trade.side,
    quantity: trade.quantity,
    entryPrice: trade.entryPrice,
    currentPrice: trade.entryPrice,
    pnl: "0",
    pnlPct: "0",
    stopLoss: trade.stopLoss,
    takeProfit: trade.takeProfit,
  });

  const mapped = {
    id: trade.id,
    symbol: trade.symbol,
    market: trade.market,
    side: trade.side as "long" | "short",
    type: trade.type as "market" | "limit" | "stop" | "oco",
    quantity: Number(trade.quantity),
    entryPrice: Number(trade.entryPrice),
    exitPrice: null,
    pnl: null,
    pnlPct: null,
    stopLoss: trade.stopLoss != null ? Number(trade.stopLoss) : null,
    takeProfit: trade.takeProfit != null ? Number(trade.takeProfit) : null,
    status: trade.status as "open",
    tradeScore: trade.tradeScore != null ? Number(trade.tradeScore) : null,
    aiConfidence: trade.aiConfidence != null ? Number(trade.aiConfidence) : null,
    openedAt: trade.openedAt,
    closedAt: null,
    notes: trade.notes ?? null,
  };

  res.status(201).json(GetTradeResponse.parse(mapped));
});

router.get("/trades/:id", async (req, res): Promise<void> => {
  const params = GetTradeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [trade] = await db.select().from(tradesTable).where(eq(tradesTable.id, params.data.id));
  if (!trade) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }

  const mapped = {
    id: trade.id,
    symbol: trade.symbol,
    market: trade.market,
    side: trade.side as "long" | "short",
    type: trade.type as "market" | "limit" | "stop" | "oco",
    quantity: Number(trade.quantity),
    entryPrice: Number(trade.entryPrice),
    exitPrice: trade.exitPrice != null ? Number(trade.exitPrice) : null,
    pnl: trade.pnl != null ? Number(trade.pnl) : null,
    pnlPct: trade.pnlPct != null ? Number(trade.pnlPct) : null,
    stopLoss: trade.stopLoss != null ? Number(trade.stopLoss) : null,
    takeProfit: trade.takeProfit != null ? Number(trade.takeProfit) : null,
    status: trade.status as "open" | "closed" | "pending" | "cancelled",
    tradeScore: trade.tradeScore != null ? Number(trade.tradeScore) : null,
    aiConfidence: trade.aiConfidence != null ? Number(trade.aiConfidence) : null,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt ?? null,
    notes: trade.notes ?? null,
  };

  res.json(GetTradeResponse.parse(mapped));
});

router.patch("/trades/:id", async (req, res): Promise<void> => {
  const params = UpdateTradeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateTradeBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const updates: Record<string, unknown> = {};
  if (body.data.stopLoss !== undefined) updates.stopLoss = body.data.stopLoss != null ? String(body.data.stopLoss) : null;
  if (body.data.takeProfit !== undefined) updates.takeProfit = body.data.takeProfit != null ? String(body.data.takeProfit) : null;
  if (body.data.notes !== undefined) updates.notes = body.data.notes;

  const [trade] = await db.update(tradesTable).set(updates).where(eq(tradesTable.id, params.data.id)).returning();
  if (!trade) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }

  // Sync stop/take-profit on matching position too
  if (body.data.stopLoss !== undefined || body.data.takeProfit !== undefined) {
    const posUpdates: Record<string, unknown> = {};
    if (body.data.stopLoss !== undefined) posUpdates.stopLoss = updates.stopLoss;
    if (body.data.takeProfit !== undefined) posUpdates.takeProfit = updates.takeProfit;
    await db.update(positionsTable).set(posUpdates).where(eq(positionsTable.symbol, trade.symbol));
  }

  const mapped = {
    id: trade.id,
    symbol: trade.symbol,
    market: trade.market,
    side: trade.side as "long" | "short",
    type: trade.type as "market" | "limit" | "stop" | "oco",
    quantity: Number(trade.quantity),
    entryPrice: Number(trade.entryPrice),
    exitPrice: trade.exitPrice != null ? Number(trade.exitPrice) : null,
    pnl: trade.pnl != null ? Number(trade.pnl) : null,
    pnlPct: trade.pnlPct != null ? Number(trade.pnlPct) : null,
    stopLoss: trade.stopLoss != null ? Number(trade.stopLoss) : null,
    takeProfit: trade.takeProfit != null ? Number(trade.takeProfit) : null,
    status: trade.status as "open" | "closed" | "pending" | "cancelled",
    tradeScore: trade.tradeScore != null ? Number(trade.tradeScore) : null,
    aiConfidence: trade.aiConfidence != null ? Number(trade.aiConfidence) : null,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt ?? null,
    notes: trade.notes ?? null,
  };

  res.json(UpdateTradeResponse.parse(mapped));
});

router.delete("/trades/:id", async (req, res): Promise<void> => {
  const params = CloseTradeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db.select().from(tradesTable).where(eq(tradesTable.id, params.data.id));
  if (!existing) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }

  // Use the live simulation engine price as exit price; fall back to last known entry price
  const livePrices = simulationEngine.getCurrentPrices();
  const exitPrice = livePrices[existing.symbol] ?? Number(existing.entryPrice);

  const entryPrice = Number(existing.entryPrice);
  const qty = Number(existing.quantity);
  const mult = existing.side === "long" ? 1 : -1;
  const pnl = (exitPrice - entryPrice) * qty * mult;
  const pnlPct = ((exitPrice - entryPrice) / entryPrice) * 100 * mult;

  const [trade] = await db.update(tradesTable).set({
    status: "closed",
    exitPrice: String(Math.round(exitPrice * 1000) / 1000),
    pnl: String(Math.round(pnl * 100) / 100),
    pnlPct: String(Math.round(pnlPct * 10000) / 10000),
    closedAt: new Date(),
  }).where(eq(tradesTable.id, params.data.id)).returning();

  // Remove position entry
  await db.delete(positionsTable).where(eq(positionsTable.symbol, existing.symbol));

  const mapped = {
    id: trade.id,
    symbol: trade.symbol,
    market: trade.market,
    side: trade.side as "long" | "short",
    type: trade.type as "market" | "limit" | "stop" | "oco",
    quantity: Number(trade.quantity),
    entryPrice: Number(trade.entryPrice),
    exitPrice: trade.exitPrice != null ? Number(trade.exitPrice) : null,
    pnl: trade.pnl != null ? Number(trade.pnl) : null,
    pnlPct: trade.pnlPct != null ? Number(trade.pnlPct) : null,
    stopLoss: trade.stopLoss != null ? Number(trade.stopLoss) : null,
    takeProfit: trade.takeProfit != null ? Number(trade.takeProfit) : null,
    status: trade.status as "open" | "closed" | "pending" | "cancelled",
    tradeScore: trade.tradeScore != null ? Number(trade.tradeScore) : null,
    aiConfidence: trade.aiConfidence != null ? Number(trade.aiConfidence) : null,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt ?? null,
    notes: trade.notes ?? null,
  };

  res.json(CloseTradeResponse.parse(mapped));
});

export default router;
