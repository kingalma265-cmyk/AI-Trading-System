import React, { useEffect, useRef } from "react";
import { useGetSimulationStatus, useStartSimulation, useStopSimulation } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";

const EVENT_COLORS: Record<string, string> = {
  signal_generated: "text-cyan-400",
  trade_opened: "text-green-400",
  trade_closed: "text-blue-400",
  price_update: "text-muted-foreground",
  stop_loss_hit: "text-red-400",
  take_profit_hit: "text-emerald-400",
  drawdown_warning: "text-amber-400",
};

const EVENT_ICONS: Record<string, string> = {
  signal_generated: "◈",
  trade_opened: "▲",
  trade_closed: "■",
  price_update: "·",
  stop_loss_hit: "✕",
  take_profit_hit: "★",
  drawdown_warning: "⚠",
};

export function SimulationPanel() {
  const queryClient = useQueryClient();
  const logRef = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = React.useState<"slow" | "normal" | "fast">("normal");
  const sseRef = useRef<EventSource | null>(null);

  const { data: status, isLoading } = useGetSimulationStatus({
    query: {
      // Poll simulation status at a modest rate for panel display (start/stop state, event log).
      // All OTHER query invalidations (portfolio, trades, positions, signals) are driven exclusively
      // by the SSE stream below so there is no duplicate polling conflict.
      refetchInterval: 3000,
    },
  });

  const startSim = useStartSimulation();
  const stopSim = useStopSimulation();

  const running = status?.running ?? false;

  // SSE-driven cache invalidation: open a persistent connection to the simulation stream and
  // invalidate the dashboard queries whenever a status event arrives. This replaces the old
  // setInterval polling approach, eliminating the double-render conflict.
  useEffect(() => {
    if (!running) {
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }
      return;
    }

    const basePath = (import.meta as any).env?.BASE_URL?.replace(/\/+$/, "") ?? "";
    const es = new EventSource(`${basePath}/api/simulation/stream`);
    sseRef.current = es;

    es.onmessage = () => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolio/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolio/positions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/markets/signals"] });
    };

    es.onerror = () => {
      es.close();
      sseRef.current = null;
    };

    return () => {
      es.close();
      sseRef.current = null;
    };
  }, [running, queryClient]);

  const handleStart = () => {
    startSim.mutate({ data: { speed } }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/simulation/status"] }),
    });
  };

  const handleStop = () => {
    stopSim.mutate(undefined, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/simulation/status"] }),
    });
  };

  const prevEventCount = useRef(0);
  useEffect(() => {
    const count = status?.events?.length ?? 0;
    if (count !== prevEventCount.current && logRef.current) {
      logRef.current.scrollTop = 0;
    }
    prevEventCount.current = count;
  }, [status?.events?.length]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card/50">
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-2 h-2 rounded-full transition-colors",
            running ? "bg-green-400 animate-pulse" : "bg-muted-foreground/40"
          )} />
          <span className="text-xs font-mono font-bold uppercase tracking-widest">
            {running ? "SIMULATION LIVE" : "SIMULATION IDLE"}
          </span>
        </div>

        {!running && (
          <Select value={speed} onValueChange={(v: any) => setSpeed(v)}>
            <SelectTrigger className="h-7 w-24 text-xs font-mono border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="slow" className="font-mono text-xs">SLOW</SelectItem>
              <SelectItem value="normal" className="font-mono text-xs">NORMAL</SelectItem>
              <SelectItem value="fast" className="font-mono text-xs">FAST</SelectItem>
            </SelectContent>
          </Select>
        )}

        <div className="flex-1" />

        {running ? (
          <Button
            size="sm"
            variant="destructive"
            className="h-7 font-mono text-xs uppercase font-bold gap-1 px-3"
            onClick={handleStop}
            disabled={stopSim.isPending}
          >
            <Square className="w-3 h-3" /> Stop
          </Button>
        ) : (
          <Button
            size="sm"
            className="h-7 font-mono text-xs uppercase font-bold gap-1 px-3 bg-primary hover:bg-primary/90"
            onClick={handleStart}
            disabled={startSim.isPending}
          >
            <Play className="w-3 h-3" /> Start
          </Button>
        )}
      </div>

      {status && (
        <div className="grid grid-cols-4 border-b border-border divide-x divide-border">
          {[
            { label: "Balance", value: `$${(status.paperBalance || 50000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: "text-primary" },
            { label: "Trades", value: status.tradesGenerated, color: "text-green-400" },
            { label: "Signals", value: status.signalsGenerated, color: "text-cyan-400" },
            { label: "Ticks", value: status.tickCount, color: "text-muted-foreground" },
          ].map(({ label, value, color }) => (
            <div key={label} className="px-3 py-2 text-center">
              <div className={`text-sm font-mono font-bold ${color}`}>{value}</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">{label}</div>
            </div>
          ))}
        </div>
      )}

      <div ref={logRef} className="flex-1 overflow-y-auto font-mono text-[11px] p-2 space-y-0.5 bg-background/40">
        {isLoading ? (
          <div className="text-muted-foreground text-center py-8">Loading...</div>
        ) : !status?.events?.length ? (
          <div className="text-muted-foreground text-center py-8">
            {running ? "Waiting for events..." : "Start simulation to see live events"}
          </div>
        ) : (
          status.events.map((ev) => (
            <div key={ev.id} className="flex gap-2 py-0.5 px-1 hover:bg-secondary/30 rounded leading-relaxed">
              <span className={cn("shrink-0 w-3 text-center", EVENT_COLORS[ev.type] ?? "text-muted-foreground")}>
                {EVENT_ICONS[ev.type] ?? "·"}
              </span>
              <span className="text-muted-foreground shrink-0">
                {new Date(ev.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
              <span className={cn("flex-1 break-words", EVENT_COLORS[ev.type] ?? "text-foreground/80")}>
                {ev.message}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
