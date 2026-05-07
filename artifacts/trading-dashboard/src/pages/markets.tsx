import React from "react";
import { useListMarkets, useGetWatchlist, useGetAiSignals } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Wifi, WifiOff, Radio } from "lucide-react";

export default function Markets() {
  const { data: markets, isLoading: marketsLoading, isError: marketsError } = useListMarkets();
  const { data: watchlist, isLoading: watchlistLoading, isError: watchlistError } = useGetWatchlist();
  const { data: signals, isLoading: signalsLoading } = useGetAiSignals({ limit: 10 });

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold font-mono uppercase tracking-tight">Markets & Signals</h2>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Radio className="w-4 h-4" /> Market Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              {marketsLoading ? (
                <Skeleton className="h-32" />
              ) : marketsError ? (
                <div className="flex items-center justify-center h-20 text-muted-foreground font-mono text-sm gap-2">
                  <WifiOff className="w-5 h-5" /> Market feed unavailable
                </div>
              ) : !markets?.length ? (
                <div className="flex items-center justify-center h-20 text-muted-foreground font-mono text-sm gap-2">
                  <Activity className="w-5 h-5 opacity-40" /> No markets configured
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  {markets.map(m => (
                    <div key={m.id} className="border border-border rounded-md p-3 flex flex-col items-center justify-center bg-card hover:bg-secondary/50 transition-colors">
                      <span className="font-bold font-mono text-lg">{m.code}</span>
                      <span className="text-xs text-muted-foreground font-mono mb-2">{m.region}</span>
                      <div className="flex items-center gap-1">
                        {m.isOpen ? (
                          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-muted-foreground" />
                        )}
                        <Badge variant={m.isOpen ? "outline" : "secondary"} className={`font-mono text-[10px] ${m.isOpen ? 'text-green-500 border-green-500/30' : ''}`}>
                          {m.isOpen ? 'OPEN' : 'CLOSED'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Activity className="w-4 h-4" /> AI Signal Feed
              </CardTitle>
            </CardHeader>
            <CardContent>
              {signalsLoading ? (
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28" />)}
                </div>
              ) : !signals?.length ? (
                <div className="py-16 flex flex-col items-center justify-center text-muted-foreground font-mono border border-dashed border-border rounded-md">
                  <Activity className="w-10 h-10 mb-3 opacity-20" />
                  <div className="text-sm font-bold uppercase tracking-wider mb-1">No signals yet</div>
                  <div className="text-xs text-muted-foreground/70">Start the simulation or wait for the AI agents to generate signals.</div>
                </div>
              ) : (
                <div className="space-y-3">
                  {signals.map(sig => (
                    <div key={sig.id} className="flex flex-col border border-border p-4 rounded-md bg-card/50 hover:bg-secondary/30 transition-colors">
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="font-bold font-mono text-lg text-primary">{sig.symbol}</span>
                          <Badge variant="outline" className="font-mono text-[10px] text-muted-foreground">{sig.market}</Badge>
                          <Badge
                            variant={sig.direction === 'long' ? 'default' : sig.direction === 'short' ? 'destructive' : 'secondary'}
                            className="font-mono uppercase text-[10px]"
                          >
                            {sig.direction}
                          </Badge>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-bold text-accent">Score: {sig.tradeScore}</div>
                          <div className="font-mono text-xs text-muted-foreground">Conf: {sig.confidence}%</div>
                        </div>
                      </div>
                      <p className="text-sm text-foreground/80 font-mono mt-1 leading-relaxed">{sig.summary}</p>
                      <div className="flex gap-4 mt-3 pt-3 border-t border-border/50 text-[10px] font-mono text-muted-foreground flex-wrap">
                        <span>Fund: <span className="text-foreground">{sig.fundamentalScore}</span></span>
                        <span>Tech: <span className="text-foreground">{sig.technicalScore}</span></span>
                        <span>Sent: <span className="text-foreground">{sig.sentimentScore}</span></span>
                        <span>Risk: <span className="text-foreground">{sig.riskScore}</span></span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="xl:col-span-1">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Wifi className="w-4 h-4" /> Live Watchlist
              </CardTitle>
            </CardHeader>
            <CardContent>
              {watchlistLoading ? (
                <Skeleton className="h-64" />
              ) : watchlistError ? (
                <div className="flex items-center justify-center h-32 text-muted-foreground font-mono text-sm gap-2">
                  <WifiOff className="w-5 h-5" /> Feed unavailable
                </div>
              ) : !watchlist?.length ? (
                <div className="py-8 flex flex-col items-center justify-center text-muted-foreground font-mono border border-dashed border-border rounded-md text-center">
                  <Wifi className="w-6 h-6 mb-2 opacity-30" />
                  <div className="text-xs">No watchlist items.<br />Add symbols to track.</div>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="font-mono text-xs">Symbol</TableHead>
                      <TableHead className="font-mono text-xs text-right">Price</TableHead>
                      <TableHead className="font-mono text-xs text-right">Chg%</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {watchlist.map(item => (
                      <TableRow key={item.id} className="border-border">
                        <TableCell className="font-bold font-mono py-2">
                          <div>{item.symbol}</div>
                          <div className="text-[10px] text-muted-foreground font-normal">{item.market}</div>
                        </TableCell>
                        <TableCell className="text-right font-mono py-2">${item.price.toFixed(2)}</TableCell>
                        <TableCell className={`text-right font-mono py-2 font-bold ${item.changePct >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {item.changePct > 0 ? '+' : ''}{item.changePct.toFixed(2)}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
