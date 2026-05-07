import React, { useState } from "react";
import {
  useListTrades,
  useListPositions,
  useCreateTrade,
  useUpdateTrade,
  useCloseTrade,
  useGetTradeStats,
} from "@workspace/api-client-react";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ChevronLeft, ChevronRight, Plus, Inbox } from "lucide-react";

const PAGE_SIZE = 15;

export default function Trades() {
  const [activeTab, setActiveTab] = useState("positions");
  const [page, setPage] = useState(0);

  const { data: trades, isLoading: tradesLoading } = useListTrades({ limit: PAGE_SIZE, offset: page * PAGE_SIZE });
  const { data: positions, isLoading: positionsLoading } = useListPositions();
  const { data: stats, isLoading: statsLoading } = useGetTradeStats();
  const closeTrade = useCloseTrade();
  const { toast } = useToast();

  const handleCloseTrade = (id: number) => {
    closeTrade.mutate({ id }, {
      onSuccess: () => toast({ title: "Trade closed successfully" }),
      onError: () => toast({ title: "Failed to close trade", variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold font-mono uppercase tracking-tight">Trade Management</h2>
        <NewTradeDialog />
      </div>

      {/* Stats bar */}
      {!statsLoading && stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Total Trades", value: stats.totalTrades, color: "text-foreground" },
            { label: "Open", value: stats.openTrades, color: "text-primary" },
            { label: "Win Rate", value: `${stats.winRate.toFixed(1)}%`, color: "text-green-500" },
            { label: "Best Trade", value: `$${stats.bestTrade.toFixed(2)}`, color: "text-green-500" },
            { label: "Worst Trade", value: `$${stats.worstTrade.toFixed(2)}`, color: stats.worstTrade < 0 ? "text-red-500" : "text-muted-foreground" },
          ].map(({ label, value, color }) => (
            <Card key={label} className="border-border/50">
              <CardContent className="pt-3 pb-3">
                <div className={`text-xl font-mono font-bold ${color}`}>{value}</div>
                <div className="text-[10px] uppercase font-mono text-muted-foreground mt-0.5">{label}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-card border border-border">
          <TabsTrigger value="positions" className="font-mono text-xs uppercase tracking-wider data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Open Positions {positions?.length ? `(${positions.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="history" className="font-mono text-xs uppercase tracking-wider data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Trade History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="positions" className="mt-4">
          <Card className="border-border">
            <CardHeader>
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Active Positions</CardTitle>
            </CardHeader>
            <CardContent>
              {positionsLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : !positions?.length ? (
                <div className="py-16 flex flex-col items-center justify-center text-muted-foreground font-mono border border-dashed border-border rounded-md">
                  <Inbox className="w-10 h-10 mb-3 opacity-30" />
                  <div className="text-sm font-bold uppercase tracking-wider mb-1">No open positions</div>
                  <div className="text-xs text-muted-foreground/70">Place a trade or start the simulation to open positions automatically.</div>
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
                      <TableHead className="font-mono text-xs text-right">P&L</TableHead>
                      <TableHead className="font-mono text-xs text-right">SL / TP</TableHead>
                      <TableHead className="font-mono text-xs text-right">Actions</TableHead>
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
                        <TableCell className="text-right font-mono">${pos.entryPrice.toFixed(3)}</TableCell>
                        <TableCell className="text-right font-mono">${pos.currentPrice.toFixed(3)}</TableCell>
                        <TableCell className={`text-right font-mono font-bold ${pos.pnl >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {pos.pnl >= 0 ? '+' : ''}${pos.pnl.toFixed(2)} ({pos.pnlPct.toFixed(2)}%)
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground">
                          {pos.stopLoss ? `$${pos.stopLoss.toFixed(2)}` : '-'} / {pos.takeProfit ? `$${pos.takeProfit.toFixed(2)}` : '-'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" className="font-mono text-xs h-7 border-destructive/50 text-destructive hover:bg-destructive hover:text-destructive-foreground" onClick={() => handleCloseTrade(pos.id)}>
                            Close
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <Card className="border-border">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Trade History</CardTitle>
              <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                <span>Page {page + 1}</span>
                <Button variant="ghost" size="icon" className="h-7 w-7" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" disabled={(trades?.length ?? 0) < PAGE_SIZE} onClick={() => setPage(p => p + 1)}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {tradesLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : !trades?.length ? (
                <div className="py-16 flex flex-col items-center justify-center text-muted-foreground font-mono border border-dashed border-border rounded-md">
                  <Inbox className="w-10 h-10 mb-3 opacity-30" />
                  <div className="text-sm font-bold uppercase tracking-wider mb-1">No trade history</div>
                  <div className="text-xs text-muted-foreground/70">Completed trades will appear here.</div>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="font-mono text-xs">Date</TableHead>
                      <TableHead className="font-mono text-xs">Symbol</TableHead>
                      <TableHead className="font-mono text-xs">Type</TableHead>
                      <TableHead className="font-mono text-xs">Side</TableHead>
                      <TableHead className="font-mono text-xs text-right">Entry</TableHead>
                      <TableHead className="font-mono text-xs text-right">Exit</TableHead>
                      <TableHead className="font-mono text-xs text-right">P&L</TableHead>
                      <TableHead className="font-mono text-xs text-right">Score</TableHead>
                      <TableHead className="font-mono text-xs text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {trades.map((trade) => (
                      <TableRow key={trade.id} className="border-border">
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {format(new Date(trade.openedAt), "MM/dd HH:mm")}
                        </TableCell>
                        <TableCell className="font-bold font-mono">{trade.symbol}</TableCell>
                        <TableCell className="font-mono text-xs uppercase text-muted-foreground">{trade.type}</TableCell>
                        <TableCell>
                          <span className={`font-mono text-xs font-bold uppercase ${trade.side === 'long' ? 'text-green-500' : 'text-red-500'}`}>
                            {trade.side}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono">${trade.entryPrice.toFixed(3)}</TableCell>
                        <TableCell className="text-right font-mono">{trade.exitPrice ? `$${trade.exitPrice.toFixed(3)}` : '-'}</TableCell>
                        <TableCell className={`text-right font-mono font-bold ${trade.pnl == null ? '' : trade.pnl >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {trade.pnl != null ? `${trade.pnl >= 0 ? '+' : ''}$${trade.pnl.toFixed(2)}` : '-'}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-accent">
                          {trade.tradeScore ? trade.tradeScore.toFixed(0) : '-'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant="outline" className="font-mono text-[10px] uppercase">{trade.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function NewTradeDialog() {
  const [open, setOpen] = useState(false);
  const createTrade = useCreateTrade();
  const { toast } = useToast();
  const [symbol, setSymbol] = useState("AAPL");
  const [market, setMarket] = useState("NASDAQ");
  const [side, setSide] = useState<"long" | "short">("long");
  const [type, setType] = useState<"market" | "limit">("market");
  const [quantity, setQuantity] = useState("100");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createTrade.mutate({ data: { symbol, market, side, type, quantity: Number(quantity) } }, {
      onSuccess: () => { toast({ title: "Trade placed successfully" }); setOpen(false); },
      onError: () => toast({ title: "Error placing trade", variant: "destructive" }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="font-mono font-bold uppercase tracking-wider gap-2"><Plus className="w-4 h-4" />New Trade</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px] border-primary/20">
        <DialogHeader>
          <DialogTitle className="font-mono uppercase tracking-widest text-primary">Place Order</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase text-muted-foreground">Symbol</Label>
              <Input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} className="font-mono uppercase font-bold" />
            </div>
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase text-muted-foreground">Market</Label>
              <Select value={market} onValueChange={setMarket}>
                <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["NSE", "JSE", "NYSE", "NASDAQ", "SSE", "HKEX", "TSE"].map(m => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase text-muted-foreground">Side</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={side === 'long' ? 'default' : 'outline'} onClick={() => setSide('long')} className={`font-mono text-xs ${side === 'long' ? 'bg-green-600 hover:bg-green-700' : ''}`}>LONG</Button>
                <Button type="button" variant={side === 'short' ? 'default' : 'outline'} onClick={() => setSide('short')} className={`font-mono text-xs ${side === 'short' ? 'bg-red-600 hover:bg-red-700' : ''}`}>SHORT</Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase text-muted-foreground">Type</Label>
              <Select value={type} onValueChange={(v: any) => setType(v)}>
                <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="market">Market</SelectItem>
                  <SelectItem value="limit">Limit</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label className="font-mono text-xs uppercase text-muted-foreground">Quantity</Label>
            <Input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="font-mono text-xl" min="1" />
          </div>
          <Button type="submit" className="w-full mt-4 font-mono uppercase font-bold tracking-widest" disabled={createTrade.isPending}>
            {createTrade.isPending ? "Executing..." : "Execute Order"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
