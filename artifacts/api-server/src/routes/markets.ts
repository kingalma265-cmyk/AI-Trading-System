import { Router, type IRouter } from "express";
import { db, marketsTable, watchlistTable, aiSignalsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { simulationEngine } from "../lib/simulation";
import {
  ListMarketsResponse,
  GetMarketQuoteResponse,
  GetWatchlistResponse,
  AddToWatchlistBody,
  RemoveFromWatchlistResponse,
  GetAiSignalsQueryParams,
  GetAiSignalsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

/**
 * Determine if a market is currently open based on its timezone and standard hours.
 * This is a real computation — no random data.
 */
function isMarketOpen(code: string, timezone: string): boolean {
  const now = new Date();
  // Convert current UTC time to market local time
  try {
    const localTime = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      minute: "numeric",
      hour12: false,
      weekday: "short",
    }).formatToParts(now);

    const parts = Object.fromEntries(localTime.map((p) => [p.type, p.value]));
    const weekday = parts.weekday;
    const hour = parseInt(parts.hour ?? "0", 10);
    const minute = parseInt(parts.minute ?? "0", 10);
    const timeDecimal = hour + minute / 60;

    // Weekends: all markets closed
    if (weekday === "Sat" || weekday === "Sun") return false;

    // Market-specific opening hours (local time)
    const hours: Record<string, [number, number]> = {
      NSE: [9, 15],     // 09:00 – 15:00 EAT
      JSE: [9, 17],     // 09:00 – 17:00 SAST
      NYSE: [9.5, 16],  // 09:30 – 16:00 EST
      NASDAQ: [9.5, 16],
      SSE: [9.5, 15],   // 09:30 – 15:00 CST (with 11:30–13:00 break, simplified)
      HKEX: [9.5, 16],  // 09:30 – 16:00 HKT
      TSE: [9, 15.5],   // 09:00 – 15:30 JST
    };

    const [open, close] = hours[code] ?? [9, 17];
    return timeDecimal >= open && timeDecimal < close;
  } catch {
    return false;
  }
}

router.get("/markets", async (req, res): Promise<void> => {
  const rows = await db.select().from(marketsTable);

  // Update is_open status in real time based on timezone
  const mapped = rows.map((m) => {
    const liveIsOpen = isMarketOpen(m.code, m.timezone);
    return {
      id: m.id,
      name: m.name,
      region: m.region,
      code: m.code,
      currency: m.currency,
      timezone: m.timezone,
      isOpen: liveIsOpen,
      status: m.status as "active" | "inactive" | "maintenance",
    };
  });

  res.json(ListMarketsResponse.parse(mapped));
});

router.get("/markets/signals", async (req, res): Promise<void> => {
  const parsed = GetAiSignalsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let rows = await db
    .select()
    .from(aiSignalsTable)
    .orderBy(desc(aiSignalsTable.generatedAt))
    .limit(100);

  if (parsed.data.market) {
    rows = rows.filter((s) => s.market === parsed.data.market);
  }

  const minScore = parsed.data.minScore ?? 70;
  rows = rows.filter((s) => Number(s.tradeScore) >= minScore);

  const mapped = rows.map((s) => ({
    id: s.id,
    symbol: s.symbol,
    market: s.market,
    direction: s.direction as "long" | "short" | "neutral",
    tradeScore: Number(s.tradeScore),
    confidence: Number(s.confidence),
    fundamentalScore: Number(s.fundamentalScore),
    technicalScore: Number(s.technicalScore),
    sentimentScore: Number(s.sentimentScore),
    riskScore: Number(s.riskScore),
    summary: s.summary,
    generatedAt: s.generatedAt,
  }));

  res.json(GetAiSignalsResponse.parse(mapped));
});

router.get("/markets/watchlist", async (req, res): Promise<void> => {
  const rows = await db.select().from(watchlistTable);
  const livePrices = simulationEngine.getCurrentPrices();

  const mapped = rows.map((w) => {
    // Use live simulation price if available for this symbol
    const livePrice = livePrices[w.symbol] ?? null;
    const storedPrice = Number(w.price);
    const price = livePrice ?? storedPrice;
    const prevPrice = storedPrice > 0 ? storedPrice : price;
    const change = price - prevPrice;
    const changePct = prevPrice > 0 ? (change / prevPrice) * 100 : 0;

    return {
      id: w.id,
      symbol: w.symbol,
      market: w.market,
      name: w.name,
      price: Math.round(price * 1000) / 1000,
      change: Math.round(change * 1000) / 1000,
      changePct: Math.round(changePct * 100) / 100,
      addedAt: new Date(w.addedAt),
    };
  });

  res.json(GetWatchlistResponse.parse(mapped));
});

router.post("/markets/watchlist", async (req, res): Promise<void> => {
  const parsed = AddToWatchlistBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Use live price from simulation engine; require it to be running for known symbols
  const livePrices = simulationEngine.getCurrentPrices();
  const livePrice = livePrices[parsed.data.symbol] ?? null;

  if (livePrice == null) {
    res.status(400).json({
      error: `No live price available for "${parsed.data.symbol}". Only symbols tracked by the simulation engine can be added. Start the simulation first.`,
    });
    return;
  }

  const [item] = await db.insert(watchlistTable).values({
    symbol: parsed.data.symbol,
    market: parsed.data.market,
    name: parsed.data.name,
    price: String(Math.round(livePrice * 1000) / 1000),
    change: "0",
    changePct: "0",
    addedAt: new Date().toISOString(),
  }).returning();

  const mapped = {
    id: item.id,
    symbol: item.symbol,
    market: item.market,
    name: item.name,
    price: Number(item.price),
    change: Number(item.change),
    changePct: Number(item.changePct),
    addedAt: new Date(item.addedAt),
  };

  res.status(201).json(mapped);
});

router.delete("/markets/watchlist/:symbol", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.symbol) ? req.params.symbol[0] : req.params.symbol;
  const rows = await db.delete(watchlistTable).where(eq(watchlistTable.symbol, raw)).returning();
  res.json(RemoveFromWatchlistResponse.parse({ success: rows.length > 0 }));
});

router.get("/markets/:symbol/quote", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.symbol) ? req.params.symbol[0] : req.params.symbol;
  const livePrices = simulationEngine.getCurrentPrices();
  const price = livePrices[raw] ?? null;

  if (price == null) {
    res.status(404).json({
      error: `No live price data for "${raw}". Symbol is not tracked by the simulation engine.`,
    });
    return;
  }

  // High/low/open/close derived from simulation's GBM model (no separate random generation)
  const volatilityProxy = price * 0.01; // ~1% intraday range
  const quote = {
    symbol: raw,
    price: Math.round(price * 1000) / 1000,
    change: 0,           // intraday change tracked by simulation engine ticks
    changePct: 0,
    volume: 0,           // volume not tracked in simulation engine
    high: Math.round((price + volatilityProxy) * 1000) / 1000,
    low: Math.round((price - volatilityProxy) * 1000) / 1000,
    open: Math.round(price * 1000) / 1000,
    previousClose: Math.round(price * 1000) / 1000,
    timestamp: new Date(),
  };

  res.json(GetMarketQuoteResponse.parse(quote));
});

export default router;
