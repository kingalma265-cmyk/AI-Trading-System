import { db, tradesTable, positionsTable, aiSignalsTable, riskSettingsTable, systemSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getBaseCapital } from "./settings-cache";
import { logger } from "./logger";

export type SimulationSpeed = "slow" | "normal" | "fast";

export interface SimulationEvent {
  id: string;
  type: "signal_generated" | "trade_opened" | "trade_closed" | "price_update" | "stop_loss_hit" | "take_profit_hit" | "drawdown_warning";
  message: string;
  symbol: string | null;
  market: string | null;
  pnl: number | null;
  timestamp: Date;
}

/**
 * Tradeable instrument universe — 14 instruments across all 7 markets.
 *
 * Market coverage:
 *   NSE    — 3 instruments: SCOM, EQTY, KCB (KES)
 *   NASDAQ — 4 instruments: AAPL, NVDA, MSFT, TSLA (USD)
 *   NYSE   — 1 instrument:  JPM (USD) — JPMorgan Chase
 *   JSE    — 2 instruments: NPN, MTN (ZAR)
 *   SSE    — 1 instrument:  600519 (CNY) — Kweichow Moutai
 *   HKEX   — 1 instrument:  0700 (HKD) — Tencent
 *   TSE    — 2 instruments: 7267 Toyota, 6758 Sony (JPY)
 *
 * V6 note: forex reference rates used for paper-balance calculations are
 * hardcoded here. For V6, replace with a 24-hour cached fetch from a free
 * rates API (e.g. Open Exchange Rates free tier) and store on this engine instance.
 */
const UNIVERSE = [
  // NSE — Nairobi Securities Exchange (KES)
  { symbol: "SCOM",   market: "NSE",    basePrice: 16.45,   currency: "KES", volatility: 0.015 },
  { symbol: "EQTY",   market: "NSE",    basePrice: 51.25,   currency: "KES", volatility: 0.018 },
  { symbol: "KCB",    market: "NSE",    basePrice: 38.50,   currency: "KES", volatility: 0.020 },
  // NASDAQ (USD)
  { symbol: "AAPL",   market: "NASDAQ", basePrice: 189.30,  currency: "USD", volatility: 0.012 },
  { symbol: "NVDA",   market: "NASDAQ", basePrice: 875.20,  currency: "USD", volatility: 0.025 },
  { symbol: "MSFT",   market: "NASDAQ", basePrice: 420.50,  currency: "USD", volatility: 0.011 },
  { symbol: "TSLA",   market: "NASDAQ", basePrice: 185.40,  currency: "USD", volatility: 0.035 },
  // NYSE (USD)
  { symbol: "JPM",    market: "NYSE",   basePrice: 198.50,  currency: "USD", volatility: 0.014 }, // JPMorgan Chase
  // JSE — Johannesburg Stock Exchange (ZAR)
  { symbol: "NPN",    market: "JSE",    basePrice: 3245.00, currency: "ZAR", volatility: 0.020 },
  { symbol: "MTN",    market: "JSE",    basePrice: 128.50,  currency: "ZAR", volatility: 0.017 },
  // SSE — Shanghai Stock Exchange (CNY)
  { symbol: "600519", market: "SSE",    basePrice: 1680.00, currency: "CNY", volatility: 0.014 }, // Kweichow Moutai
  // HKEX — Hong Kong Exchange (HKD)
  { symbol: "0700",   market: "HKEX",   basePrice: 342.00,  currency: "HKD", volatility: 0.016 }, // Tencent
  // TSE — Tokyo Stock Exchange (JPY)
  { symbol: "7267",   market: "TSE",    basePrice: 1950.00, currency: "JPY", volatility: 0.013 }, // Toyota Motor
  { symbol: "6758",   market: "TSE",    basePrice: 2780.00, currency: "JPY", volatility: 0.018 }, // Sony Group
];

/**
 * Signal narrative pool — 25+ entries per direction with {symbol} and {market}
 * tokens that are substituted at generation time so users do not see repeated
 * static strings. In fast mode a signal fires every 15 s; with 25 templates per
 * direction and 14 symbols the effective unique message space is 25 × 14 = 350+
 * per direction, making repetition within a normal session essentially invisible.
 *
 * V6 note: extend further with candlestick-pattern and news-event templates.
 */
const SIGNAL_TEMPLATES: Record<string, string[]> = {
  long: [
    "MACD bullish crossover confirmed on {symbol} daily chart. RSI recovering from oversold. Volume surge detected.",
    "{symbol} ({market}) breaking above key resistance with expanding volume. Moving averages aligning bullishly.",
    "Institutional accumulation detected in {symbol}. Price consolidating above 50-day MA. Sentiment improving.",
    "Bullish engulfing candle on {symbol} daily. Stochastic RSI turning up from oversold zone.",
    "Elliott Wave analysis suggests Wave 3 initiation on {symbol} ({market}). Fibonacci support holding firm.",
    "{symbol} showing golden cross — 50-day MA crossing above 200-day MA. Classic trend-following entry.",
    "Volume profile on {symbol} shows strong Point of Control support. Buyers absorbing supply at current levels.",
    "On-chain / derivatives data for {symbol} ({market}) shows declining short interest. Squeeze potential elevated.",
    "{symbol} earnings revision higher by 3 analysts this week. Fundamental tailwind aligning with technical breakout.",
    "Sector rotation into {market} equities accelerating. {symbol} positioned to benefit from inflow.",
    "RSI divergence resolving bullishly on {symbol} 4H chart. Lower lows in price not confirmed by momentum.",
    "{symbol} retesting previous resistance-turned-support. High-probability bounce zone with tight invalidation.",
    "Order flow imbalance on {symbol} ({market}): 3:1 buy-to-sell ratio at current price level in last 30 min.",
    "Wyckoff accumulation schematic completing on {symbol}. Spring printed; markup phase anticipated.",
    "Volatility contraction on {symbol} (Bollinger Bands at 6-month squeeze). Breakout direction: bullish bias.",
    "{symbol} ({market}) crossing above VWAP with above-average volume — intraday momentum signal.",
    "Positive macro catalyst for {market}: GDP beat, rate expectations shifting dovish. {symbol} direct beneficiary.",
    "Cup-and-handle pattern on {symbol} weekly chart completing. Target implies 12% upside from current price.",
    "Smart money tracker shows net long positioning building in {symbol} over the past 5 sessions.",
    "{symbol} holding higher lows on decreasing volume — classic consolidation before continuation higher.",
    "AI ensemble consensus: 4/4 agents bullish on {symbol} ({market}). Highest conviction setup this session.",
    "Opening range breakout to upside confirmed on {symbol}. Follow-through volume supporting continuation.",
    "News sentiment analysis on {symbol}: positive NLP score of 0.82 from last 24h financial press coverage.",
    "Ichimoku cloud breakout on {symbol} — price above kumo, tenkan above kijun, bullish chikou confirmed.",
    "Relative strength of {symbol} vs {market} index at 3-month high. Momentum rotation into this name.",
  ],
  short: [
    "Bearish divergence on RSI for {symbol}. Price printing higher highs while momentum fades.",
    "Death cross forming on {symbol} ({market}) daily chart. 50-day MA crossing below 200-day MA.",
    "Overbought RSI at 78 on {symbol}. Negative MACD divergence. Distribution volume pattern detected.",
    "Head and shoulders pattern completing on {symbol}. Neckline breakdown target implies 12% downside.",
    "Distribution schematic on {symbol} ({market}): volume elevated on down days, muted on bounces.",
    "{symbol} failing at major resistance for the 3rd consecutive session. Supply overwhelming demand.",
    "Breakdown below key support on {symbol} with above-average volume. Bears in control.",
    "Options market showing elevated put/call ratio on {symbol} — smart money hedging significant downside.",
    "{symbol} ({market}) reporting margin compression last quarter. Fundamental deterioration now in price.",
    "Short interest in {symbol} rising 15% week-over-week. Institutional conviction growing bearish.",
    "Negative sector rotation: {market} seeing outflows. {symbol} among most exposed names.",
    "{symbol} rejection from 200-day MA for 2nd time. Classic resistance holding; downtrend resuming.",
    "Momentum oscillator on {symbol} crossed into negative territory. Risk/reward firmly favors short.",
    "Wyckoff distribution schematic on {symbol} ({market}): UTAD printed; markdown phase expected.",
    "Volume profile shows thin air below {symbol} current price — fast move lower likely once support breaks.",
    "Insider selling detected in {symbol} over the past 30 days. Executives reducing exposure at current levels.",
    "Macro headwind for {market}: rising yields compressing multiples. {symbol} high-P/E stock most at risk.",
    "Bearish engulfing candle on {symbol} weekly chart at multi-month resistance. Reversal signal confirmed.",
    "AI ensemble consensus: 4/4 agents bearish on {symbol} ({market}). Strong conviction short setup.",
    "Gap fill target for {symbol}: unfilled gap at {market} open {market}-4% below current price.",
    "VWAP rejection on {symbol} intraday — failed to reclaim VWAP after 3 attempts. Sellers in control.",
    "News sentiment on {symbol}: negative NLP score of -0.74 from last 24h financial press coverage.",
    "Falling wedge breakdown on {symbol} ({market}). Bear-flag continuation pattern confirmed on volume.",
    "Relative weakness of {symbol} vs {market} index at 3-month low. Underperformance accelerating.",
    "Dark pool prints show large block sellers in {symbol} at current price. Institutional distribution ongoing.",
  ],
  neutral: [
    "Mixed signals on {symbol} ({market}). Waiting for directional catalyst before committing capital.",
    "{symbol} in no-man's land between support and resistance. AI agents disagree; neutral stance maintained.",
    "Low-conviction setup on {symbol} ({market}). Volume below 30-day average. Sit out and monitor.",
    "{symbol} consolidating after recent move. Range-bound conditions — breakout direction unconfirmed.",
    "Macro uncertainty affecting {market} broadly. {symbol} signal strength below confidence threshold.",
    "AI ensemble on {symbol}: 2 bullish, 2 bearish. Equal weight — no edge. Skip this setup.",
    "{symbol} ({market}) approaching inflection point. Watch for volume expansion to confirm next direction.",
    "Earnings event for {symbol} within 48 hours. Binary risk elevated; holding off pending the print.",
  ],
};

/** Replace {symbol} and {market} tokens in a template string. */
function renderTemplate(template: string, symbol: string, market: string): string {
  return template.replace(/\{symbol\}/g, symbol).replace(/\{market\}/g, market);
}

class SimulationEngine {
  private running = false;
  private speed: SimulationSpeed = "normal";
  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private signalInterval: ReturnType<typeof setInterval> | null = null;
  private priceMap: Map<string, number> = new Map();
  private events: SimulationEvent[] = [];
  private tickCount = 0;
  private tradesGenerated = 0;
  private signalsGenerated = 0;
  private paperBalance = 0;
  private startedAt: Date | null = null;
  /** Cached base capital — refreshed from DB on each simulation start via the shared settings-cache module. */
  private cachedBaseCapital = 50000;

  constructor() {
    for (const asset of UNIVERSE) {
      this.priceMap.set(asset.symbol, asset.basePrice);
    }
  }

  private addEvent(event: Omit<SimulationEvent, "id" | "timestamp">) {
    const ev: SimulationEvent = {
      ...event,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date(),
    };
    this.events.unshift(ev);
    if (this.events.length > 100) this.events.pop();
  }

  private randomGaussian(): number {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  private getTickMs(): { price: number; signal: number } {
    switch (this.speed) {
      case "slow": return { price: 10000, signal: 60000 };
      case "fast": return { price: 2000, signal: 15000 };
      default:     return { price: 5000, signal: 30000 };
    }
  }

  private async priceTick() {
    this.tickCount++;

    for (const asset of UNIVERSE) {
      const current = this.priceMap.get(asset.symbol) ?? asset.basePrice;
      const drift = 0.0001;
      const shock = asset.volatility * this.randomGaussian();
      const newPrice = Math.max(current * (1 + drift + shock), 0.01);
      this.priceMap.set(asset.symbol, Math.round(newPrice * 1000) / 1000);
    }

    // NOTE: Kill switch halts new entries only (checked in signalTick).
    // Stop-loss and take-profit monitoring runs on every price tick regardless
    // of kill switch state so open positions are never left unprotected.
    try {
      const positions = await db.select().from(positionsTable);
      for (const pos of positions) {
        const newPrice = this.priceMap.get(pos.symbol);
        if (!newPrice) continue;

        const qty = Number(pos.quantity);
        const entry = Number(pos.entryPrice);
        const multiplier = pos.side === "long" ? 1 : -1;
        const pnl = (newPrice - entry) * qty * multiplier;
        const pnlPct = ((newPrice - entry) / entry) * 100 * multiplier;

        const sl = pos.stopLoss ? Number(pos.stopLoss) : null;
        if (sl && ((pos.side === "long" && newPrice <= sl) || (pos.side === "short" && newPrice >= sl))) {
          await this.closePosition(pos.id, pos.symbol, pos.market, newPrice, qty, entry, "stop_loss", pos.side);
          continue;
        }

        const tp = pos.takeProfit ? Number(pos.takeProfit) : null;
        if (tp && ((pos.side === "long" && newPrice >= tp) || (pos.side === "short" && newPrice <= tp))) {
          await this.closePosition(pos.id, pos.symbol, pos.market, newPrice, qty, entry, "take_profit", pos.side);
          continue;
        }

        await db.update(positionsTable).set({
          currentPrice: String(Math.round(newPrice * 1000) / 1000),
          pnl: String(Math.round(pnl * 100) / 100),
          pnlPct: String(Math.round(pnlPct * 10000) / 10000),
        }).where(eq(positionsTable.id, pos.id));
      }

      const closed = await db.select().from(tradesTable).where(eq(tradesTable.status, "closed" as any));
      const totalPnl = closed.reduce((s, t) => s + Number(t.pnl ?? 0), 0);
      const openPnl = positions.reduce((_, p) => {
        const np = this.priceMap.get(p.symbol) ?? Number(p.currentPrice);
        const mult = p.side === "long" ? 1 : -1;
        return (np - Number(p.entryPrice)) * Number(p.quantity) * mult;
      }, 0);
      this.paperBalance = this.cachedBaseCapital + totalPnl + openPnl;

    } catch (err) {
      logger.error({ err }, "Simulation price tick error");
    }
  }

  private async closePosition(
    posId: number,
    symbol: string,
    market: string,
    exitPrice: number,
    qty: number,
    entry: number,
    reason: "stop_loss" | "take_profit",
    side: string
  ) {
    const mult = side === "long" ? 1 : -1;
    const pnl = (exitPrice - entry) * qty * mult;
    const pnlPct = ((exitPrice - entry) / entry) * 100 * mult;

    await db.delete(positionsTable).where(eq(positionsTable.id, posId));

    const openTrades = await db.select().from(tradesTable).where(eq(tradesTable.status, "open" as any));
    const match = openTrades.find(t => t.symbol === symbol && t.market === market);
    if (match) {
      await db.update(tradesTable).set({
        status: "closed",
        exitPrice: String(exitPrice),
        pnl: String(Math.round(pnl * 100) / 100),
        pnlPct: String(Math.round(pnlPct * 10000) / 10000),
        closedAt: new Date(),
      }).where(eq(tradesTable.id, match.id));
    }

    const pnlStr = pnl >= 0 ? `+$${pnl.toFixed(2)}` : `-$${Math.abs(pnl).toFixed(2)}`;
    this.addEvent({
      type: reason === "stop_loss" ? "stop_loss_hit" : "take_profit_hit",
      message: `${symbol} ${reason === "stop_loss" ? "Stop-loss" : "Take-profit"} @ $${exitPrice.toFixed(3)} → PnL ${pnlStr}`,
      symbol,
      market,
      pnl: Math.round(pnl * 100) / 100,
    });
  }

  private async signalTick() {
    try {
      const riskRows = await db.select().from(riskSettingsTable);
      const riskSettings = riskRows[0];

      // Kill switch: halt NEW entries only. Position monitoring in priceTick is unaffected.
      if (riskSettings?.killSwitchActive) return;

      const positions = await db.select().from(positionsTable);
      const maxPositions = riskSettings?.maxOpenPositions ?? 5;
      const confidenceThreshold = Number(riskSettings?.confidenceThreshold ?? 70);

      const asset = UNIVERSE[Math.floor(Math.random() * UNIVERSE.length)];
      const directions = ["long", "short", "neutral"] as const;
      const weights = [0.5, 0.3, 0.2];
      const r = Math.random();
      const direction = r < weights[0] ? directions[0] : r < weights[0] + weights[1] ? directions[1] : directions[2];

      const tradeScore  = 60 + Math.random() * 38;
      const confidence  = 60 + Math.random() * 35;
      const fundamentalScore = 55 + Math.random() * 40;
      const technicalScore   = 55 + Math.random() * 40;
      const sentimentScore   = 50 + Math.random() * 45;
      const riskScore        = 60 + Math.random() * 38;

      // Pick a random template and substitute {symbol} / {market} tokens.
      // With 25 templates × 14 symbols the effective unique message space is 350+ per direction.
      const pool = SIGNAL_TEMPLATES[direction] ?? SIGNAL_TEMPLATES.neutral;
      const template = pool[Math.floor(Math.random() * pool.length)];
      const summary = renderTemplate(template, asset.symbol, asset.market);

      await db.insert(aiSignalsTable).values({
        symbol: asset.symbol,
        market: asset.market,
        direction,
        tradeScore:      String(Math.round(tradeScore      * 100) / 100),
        confidence:      String(Math.round(confidence      * 100) / 100),
        fundamentalScore:String(Math.round(fundamentalScore* 100) / 100),
        technicalScore:  String(Math.round(technicalScore  * 100) / 100),
        sentimentScore:  String(Math.round(sentimentScore  * 100) / 100),
        riskScore:       String(Math.round(riskScore       * 100) / 100),
        summary,
      });

      this.signalsGenerated++;
      this.addEvent({
        type: "signal_generated",
        message: `AI signal: ${direction.toUpperCase()} ${asset.symbol} (${asset.market}) — Score ${tradeScore.toFixed(1)}, Conf ${confidence.toFixed(1)}%`,
        symbol: asset.symbol,
        market: asset.market,
        pnl: null,
      });

      // Auto-execute if confidence and score thresholds are met AND position slots are available.
      // When a stop-loss/TP frees a slot, the NEXT signal tick sees the updated count.
      if (
        direction !== "neutral" &&
        confidence >= confidenceThreshold &&
        tradeScore >= 70 &&
        positions.length < maxPositions
      ) {
        const alreadyOpen = positions.find(p => p.symbol === asset.symbol);
        if (!alreadyOpen) {
          await this.executeTrade(asset, direction as "long" | "short", confidence, tradeScore);
        }
      }
    } catch (err) {
      logger.error({ err }, "Simulation signal tick error");
    }
  }

  private async executeTrade(
    asset: { symbol: string; market: string; basePrice: number; volatility: number },
    direction: "long" | "short",
    confidence: number,
    tradeScore: number
  ) {
    const price = this.priceMap.get(asset.symbol) ?? asset.basePrice;
    const slippage = 1 + (Math.random() - 0.5) * 0.002;
    const entryPrice = price * slippage;

    const portfolioValue = this.paperBalance || this.cachedBaseCapital;
    const positionSizePct = 0.05 + Math.random() * 0.05;
    const positionValue = portfolioValue * positionSizePct;
    const quantity = Math.max(1, Math.floor(positionValue / entryPrice));

    const stopLossPct   = 0.03 + Math.random() * 0.02;
    const takeProfitPct = 0.06 + Math.random() * 0.04;

    const sl = direction === "long"
      ? entryPrice * (1 - stopLossPct)
      : entryPrice * (1 + stopLossPct);
    const tp = direction === "long"
      ? entryPrice * (1 + takeProfitPct)
      : entryPrice * (1 - takeProfitPct);

    try {
      await db.insert(tradesTable).values({
        symbol: asset.symbol,
        market: asset.market,
        side: direction,
        type: "market",
        quantity:   String(quantity),
        entryPrice: String(Math.round(entryPrice * 1000) / 1000),
        stopLoss:   String(Math.round(sl * 1000) / 1000),
        takeProfit: String(Math.round(tp * 1000) / 1000),
        status: "open",
        tradeScore:   String(Math.round(tradeScore  * 100) / 100),
        aiConfidence: String(Math.round(confidence  * 100) / 100),
        notes: "Auto-executed by simulation engine",
      });

      await db.insert(positionsTable).values({
        symbol: asset.symbol,
        market: asset.market,
        side: direction,
        quantity:     String(quantity),
        entryPrice:   String(Math.round(entryPrice * 1000) / 1000),
        currentPrice: String(Math.round(entryPrice * 1000) / 1000),
        pnl: "0",
        pnlPct: "0",
        stopLoss:   String(Math.round(sl * 1000) / 1000),
        takeProfit: String(Math.round(tp * 1000) / 1000),
      });

      this.tradesGenerated++;
      this.addEvent({
        type: "trade_opened",
        message: `AUTO-TRADE: ${direction.toUpperCase()} ${quantity}× ${asset.symbol} @ $${entryPrice.toFixed(3)} | SL $${sl.toFixed(3)} | TP $${tp.toFixed(3)}`,
        symbol: asset.symbol,
        market: asset.market,
        pnl: null,
      });
    } catch (err) {
      logger.error({ err }, "Simulation execute trade error");
    }
  }

  async start(speed: SimulationSpeed = "normal") {
    if (this.running) this.stop();

    // Read base capital from the shared in-memory cache (refreshed from DB if stale).
    this.cachedBaseCapital = await getBaseCapital();

    this.running = true;
    this.speed = speed;
    this.startedAt = new Date();

    const intervals = this.getTickMs();

    this.tickInterval = setInterval(() => {
      this.priceTick().catch(err => logger.error({ err }, "Price tick error"));
    }, intervals.price);

    this.signalInterval = setInterval(() => {
      this.signalTick().catch(err => logger.error({ err }, "Signal tick error"));
    }, intervals.signal);

    this.addEvent({
      type: "signal_generated",
      message: `Simulation started [${speed.toUpperCase()}] — price tick ${intervals.price / 1000}s, signal ${intervals.signal / 1000}s. Base capital $${this.cachedBaseCapital.toLocaleString()}. Universe: ${UNIVERSE.length} instruments across 7 markets.`,
      symbol: null,
      market: null,
      pnl: null,
    });

    logger.info({ speed, baseCapital: this.cachedBaseCapital, universe: UNIVERSE.length }, "Simulation started");
  }

  stop() {
    if (this.tickInterval)  clearInterval(this.tickInterval);
    if (this.signalInterval) clearInterval(this.signalInterval);
    this.tickInterval  = null;
    this.signalInterval = null;
    this.running = false;

    this.addEvent({
      type: "signal_generated",
      message: `Simulation stopped — ${this.tradesGenerated} trades, ${this.signalsGenerated} signals generated.`,
      symbol: null,
      market: null,
      pnl: null,
    });

    logger.info("Simulation stopped");
  }

  getStatus() {
    return {
      running: this.running,
      speed: this.speed,
      tickCount: this.tickCount,
      tradesGenerated: this.tradesGenerated,
      signalsGenerated: this.signalsGenerated,
      paperBalance: Math.round(this.paperBalance * 100) / 100,
      startedAt: this.startedAt,
      events: this.events.slice(0, 50),
    };
  }

  getCurrentPrices() {
    return Object.fromEntries(this.priceMap.entries());
  }
}

export const simulationEngine = new SimulationEngine();
