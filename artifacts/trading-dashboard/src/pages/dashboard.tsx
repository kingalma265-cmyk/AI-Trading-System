import React from "react";
import { useGetPortfolioSummary, useGetPortfolioPerformance, useListTrades } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Activity, Target } from "lucide-react";

export default function Dashboard() {
  const { data: summary, isLoading } = useGetPortfolioSummary();
  const { data: performance, isLoading: perfLoading } = useGetPortfolioPerformance({ period: "7d" });
  const { data: trades, isLoading: tradesLoading } = useListTrades({ limit: 5 });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="lg:col-span-2 h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  const pnlPositive = (summary?.totalPnl ?? 0) >= 0;
  const dailyPositive = (summary?.dailyPnl ?? 0) >= 0;
  const regime = summary?.marketRegime ?? "sideways";
  const regimeColor = regime === "bull" ? "text-green-400" : regime === "bear" ? "text-red-400" : "text-amber-400";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-widest">Total Value</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-mono text-primary font-bold">
              ${summary?.totalValue?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? "0.00"}
            </div>
            <div className={`text-xs font-mono mt-1 flex items-center gap-1 ${pnlPositive ? "text-green-500/80" : "text-red-500/80"}`}>
              {pnlPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {pnlPositive ? "+" : ""}{summary?.totalPnlPct?.toFixed(2)}% all time
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-widest">Total P&L</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-3xl font-mono font-bold ${pnlPositive ? "text-green-500" : "text-destructive"}`}>
              {pnlPositive ? "+" : ""}${summary?.totalPnl?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? "0.00"}
            </div>
            <div className={`text-xs font-mono mt-1 ${dailyPositive ? "text-green-500/80" : "text-red-500/80"}`}>
              Today: {dailyPositive ? "+" : ""}${summary?.dailyPnl?.toFixed(2) ?? "0.00"}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-widest">Win Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-mono font-bold">
              {(summary?.winRate ?? 0).toFixed(1)}%
            </div>
            <div className="text-xs font-mono mt-1 text-muted-foreground">
              {summary?.totalTrades ?? 0} trades · {summary?.openPositions ?? 0} open
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-widest">Opp. Index</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-mono font-bold text-accent">
              {summary?.opportunityIndex ?? 0}/100
            </div>
            <div className="text-xs font-mono mt-1 text-muted-foreground">
              Regime: <span className={`uppercase font-bold ${regimeColor}`}>{regime}</span>
              {" · "}F&G: {summary?.fearGreedIndex ?? 0}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 shadow-md border-border">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground">7-Day Performance</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            {perfLoading ? <Skeleton className="w-full h-full" /> : !performance?.length ? (
              <div className="h-full flex items-center justify-center text-muted-foreground font-mono text-sm">
                <div className="text-center">
                  <Activity className="w-8 h-8 mx-auto mb-3 opacity-30" />
                  No performance data yet. Start trading to see your curve.
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={performance} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorPnl" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "var(--color-muted-foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "var(--color-muted-foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v.toLocaleString()}`} />
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", fontFamily: "monospace" }}
                    formatter={(value: number) => [`$${value.toLocaleString()}`, 'P&L']}
                  />
                  <Area type="monotone" dataKey="pnl" stroke="var(--color-primary)" fillOpacity={1} fill="url(#colorPnl)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-md border-border flex flex-col">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground">Recent Trades</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto">
            {tradesLoading ? <Skeleton className="w-full h-full" /> : !trades?.length ? (
              <div className="h-32 flex items-center justify-center text-center font-mono text-sm text-muted-foreground">
                <div>
                  <Target className="w-6 h-6 mx-auto mb-2 opacity-30" />
                  No trades yet.<br />Place your first trade to get started.
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {trades.map(trade => (
                  <div key={trade.id} className="flex justify-between items-center border-b border-border/50 pb-2 last:border-0">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold font-mono text-sm">{trade.symbol}</span>
                        <Badge variant={trade.side === 'long' ? 'default' : 'destructive'} className="text-[9px] h-4 px-1 uppercase font-mono">{trade.side}</Badge>
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono mt-1">{trade.market} · {trade.type}</div>
                    </div>
                    <div className="text-right">
                      <div className={`font-bold font-mono text-sm ${trade.pnl && trade.pnl > 0 ? 'text-green-500' : trade.pnl && trade.pnl < 0 ? 'text-red-500' : 'text-muted-foreground'}`}>
                        {trade.pnl != null ? `${trade.pnl >= 0 ? '+' : ''}$${trade.pnl.toFixed(2)}` : 'OPEN'}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono mt-1">{new Date(trade.openedAt).toLocaleDateString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
