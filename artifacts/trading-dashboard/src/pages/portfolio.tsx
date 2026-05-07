import React, { useState } from "react";
import { useGetPortfolioPerformance, useListPositions } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Button } from "@/components/ui/button";
import { BarChart2, Inbox, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// Static forex reference rates to USD (approximate, used only for proportional allocation display).
// These are fixed reference rates — they do not affect P&L calculations, which use native currency prices.
// Update periodically or replace with a live FX feed in a future version.
const FX_TO_USD: Record<string, number> = {
  USD: 1,
  KES: 1 / 130,     // ~130 KES per USD
  ZAR: 1 / 18.5,    // ~18.5 ZAR per USD
  CNY: 1 / 7.25,    // ~7.25 CNY per USD
  HKD: 1 / 7.82,    // ~7.82 HKD per USD
  JPY: 1 / 155,     // ~155 JPY per USD
};

// Market → currency mapping (matches simulation engine UNIVERSE)
const MARKET_CURRENCY: Record<string, string> = {
  NSE: "KES",
  JSE: "ZAR",
  NYSE: "USD",
  NASDAQ: "USD",
  SSE: "CNY",
  HKEX: "HKD",
  TSE: "JPY",
};

export default function Portfolio() {
  const [period, setPeriod] = useState<"1d" | "7d" | "30d" | "90d" | "1y" | "all">("30d");
  const { data: performance, isLoading: perfLoading } = useGetPortfolioPerformance({ period });
  const { data: positions, isLoading: posLoading } = useListPositions();

  // Market allocation computed in USD-equivalent to allow cross-currency comparison.
  // Raw position values are in their native currency; each is converted to USD using fixed reference rates.
  const marketAllocation = React.useMemo(() => {
    if (!positions?.length) return [];
    const alloc: Record<string, number> = {};
    let total = 0;
    positions.forEach(p => {
      const currency = MARKET_CURRENCY[p.market] ?? "USD";
      const fxRate = FX_TO_USD[currency] ?? 1;
      const usdVal = p.quantity * p.currentPrice * fxRate;
      alloc[p.market] = (alloc[p.market] || 0) + usdVal;
      total += usdVal;
    });
    return Object.entries(alloc).map(([market, value]) => ({
      name: market,
      value: Math.round(value * 100) / 100,
      pct: total > 0 ? (value / total) * 100 : 0,
      currency: MARKET_CURRENCY[market] ?? "USD",
    }));
  }, [positions]);

  const COLORS = ['var(--color-primary)', 'var(--color-accent)', 'var(--color-chart-3)', 'var(--color-chart-4)', 'var(--color-chart-5)'];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold font-mono uppercase tracking-tight">Portfolio Analysis</h2>
        <div className="flex gap-1 bg-secondary rounded-md p-1">
          {["1d", "7d", "30d", "90d", "1y", "all"].map(p => (
            <Button
              key={p}
              variant={period === p ? "default" : "ghost"}
              size="sm"
              onClick={() => setPeriod(p as any)}
              className={`font-mono text-xs uppercase h-7 ${period === p ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
            >
              {p}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm font-mono text-muted-foreground uppercase tracking-wider">Performance History ({period})</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            {perfLoading ? <Skeleton className="w-full h-full" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={performance} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "var(--color-muted-foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "var(--color-muted-foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v.toLocaleString()}`} />
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", fontFamily: "monospace" }}
                    formatter={(value: number) => [`$${value.toLocaleString()}`, 'Value']}
                  />
                  <Area type="monotone" dataKey="portfolioValue" stroke="var(--color-primary)" fillOpacity={1} fill="url(#colorValue)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1">
              Market Allocation
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="w-3 h-3 text-muted-foreground/60 cursor-help shrink-0" />
                </TooltipTrigger>
                <TooltipContent className="max-w-60 font-mono text-xs">
                  Values converted to USD-equivalent using fixed reference rates (KES 130, ZAR 18.5, CNY 7.25, HKD 7.82, JPY 155) for proportional display only. P&L calculations use native currency prices.
                </TooltipContent>
              </Tooltip>
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[300px] flex flex-col">
            {posLoading ? <Skeleton className="w-full h-full" /> : !marketAllocation.length ? (
              <div className="flex-1 flex items-center justify-center text-center font-mono text-muted-foreground">
                <div>
                  <BarChart2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <div className="text-xs">No open positions.<br />Allocation will appear here.</div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={marketAllocation}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                      >
                        {marketAllocation.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", fontFamily: "monospace" }}
                        formatter={(value: number, name: string, props: any) => [
                          `~$${value.toLocaleString(undefined, { maximumFractionDigits: 0 })} USD equiv. (${props.payload.pct.toFixed(1)}%)`,
                          name
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-4">
                  {marketAllocation.map((m, i) => (
                    <div key={m.name} className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }}></div>
                      <span className="font-mono text-xs uppercase">
                        {m.name}
                        <span className="text-muted-foreground ml-1">{m.pct.toFixed(0)}%</span>
                        <span className="text-muted-foreground/50 ml-1 text-[10px]">{m.currency}</span>
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-[10px] font-mono text-muted-foreground/50 text-center">USD-equiv. at fixed reference rates</div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-mono text-muted-foreground uppercase tracking-wider">Current Positions</CardTitle>
        </CardHeader>
        <CardContent>
          {posLoading ? <Skeleton className="w-full h-64" /> : !positions?.length ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted-foreground font-mono border border-dashed border-border rounded-md">
              <Inbox className="w-10 h-10 mb-3 opacity-30" />
              <div className="text-sm font-bold uppercase tracking-wider mb-1">No open positions</div>
              <div className="text-xs text-muted-foreground/70">Positions opened by you or the simulation engine will appear here.</div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="font-mono text-xs">Symbol</TableHead>
                  <TableHead className="font-mono text-xs">Market</TableHead>
                  <TableHead className="font-mono text-xs">Side</TableHead>
                  <TableHead className="font-mono text-xs text-right">Qty</TableHead>
                  <TableHead className="font-mono text-xs text-right">Entry</TableHead>
                  <TableHead className="font-mono text-xs text-right">Current</TableHead>
                  <TableHead className="font-mono text-xs text-right">Value</TableHead>
                  <TableHead className="font-mono text-xs text-right">P&L</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions.map((pos) => (
                  <TableRow key={pos.id} className="border-border">
                    <TableCell className="font-bold font-mono">{pos.symbol}</TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">{pos.market}</TableCell>
                    <TableCell>
                      <Badge variant={pos.side === 'long' ? 'default' : 'destructive'} className="font-mono uppercase text-[10px]">
                        {pos.side}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">{pos.quantity.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-mono">{pos.entryPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</TableCell>
                    <TableCell className="text-right font-mono">{pos.currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</TableCell>
                    <TableCell className="text-right font-mono">{(pos.quantity * pos.currentPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className={`text-right font-mono font-bold ${pos.pnl >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                      {pos.pnl >= 0 ? '+' : ''}{pos.pnl.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({pos.pnlPct.toFixed(2)}%)
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
