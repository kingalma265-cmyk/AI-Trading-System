import React from "react";
import { useGetAnalyticsDashboard, useGetAiAgentPerformance, useGetAnalyticsByMarket } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Legend } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const AI_MIN_SAMPLE = 5;

const FORMULA_TIPS: Record<string, string> = {
  "Sharpe Ratio": "Annualised (Return – Risk-free rate) / Std Dev of returns. Measures risk-adjusted return. ≥1.5 is good, ≥2 is excellent.",
  "Profit Factor": "Gross winning P&L ÷ Gross losing P&L. >1.5 = profitable edge. <1 = losing system.",
  "Win Rate": "Closed trades with PnL > 0 ÷ Total closed trades × 100. Alone it doesn't show profitability — pair with Profit Factor.",
  "AI Accuracy": `AI-generated signals that resulted in profitable auto-trades ÷ Total auto-executed signals × 100. Measures signal quality, not manual trades. Requires at least ${AI_MIN_SAMPLE} closed auto-trades to display.`,
  "Opportunity Index": "Composite score (0–100) from 4 components: % of recent signals with confidence ≥75 (35%), avg confidence normalised to 0–100 (30%), market diversity across 5 exchanges (20%), proportion of non-neutral signals (15%).",
};

export default function Analytics() {
  const { data: dashboard, isLoading: dashLoading } = useGetAnalyticsDashboard();
  const { data: agents, isLoading: agentsLoading } = useGetAiAgentPerformance();
  const { data: byMarket, isLoading: marketLoading } = useGetAnalyticsByMarket();

  if (dashLoading || agentsLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  const sampleSize = dashboard?.aiAccuracySampleSize ?? 0;
  const aiAccuracyReliable = sampleSize >= AI_MIN_SAMPLE;
  const aiAccuracyValue = aiAccuracyReliable
    ? `${(dashboard?.aiAccuracy ?? 0).toFixed(1)}%`
    : `N/A`;
  const aiAccuracySubtitle = aiAccuracyReliable
    ? `${sampleSize} auto-trades (min ${AI_MIN_SAMPLE})`
    : `${sampleSize}/${AI_MIN_SAMPLE} auto-trades needed`;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold font-mono uppercase tracking-tight">Analytics & Intelligence</h2>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard title="Sharpe Ratio" value={dashboard?.sharpeRatio?.toFixed(2)} subtitle="Risk-adjusted return" color="text-primary" />
        <MetricCard title="Profit Factor" value={dashboard?.profitFactor?.toFixed(2)} subtitle="Gross profit / gross loss" color="text-green-500" />
        <MetricCard title="Win Rate" value={`${(dashboard?.winRate ?? 0).toFixed(1)}%`} subtitle="Winning trades %" color="text-primary" />
        <MetricCard
          title="AI Accuracy"
          value={aiAccuracyValue}
          subtitle={aiAccuracySubtitle}
          color={aiAccuracyReliable ? "text-accent" : "text-muted-foreground"}
          dimmed={!aiAccuracyReliable}
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard title="Total Return" value={`${(dashboard?.totalReturnPct ?? 0) >= 0 ? '+' : ''}${(dashboard?.totalReturnPct ?? 0).toFixed(2)}%`} subtitle="All-time portfolio return" color={(dashboard?.totalReturnPct ?? 0) >= 0 ? "text-green-500" : "text-red-500"} />
        <MetricCard title="Monthly Return" value={`${(dashboard?.monthlyReturnPct ?? 0) >= 0 ? '+' : ''}${(dashboard?.monthlyReturnPct ?? 0).toFixed(2)}%`} subtitle="Last 30 days" color={(dashboard?.monthlyReturnPct ?? 0) >= 0 ? "text-green-500" : "text-red-500"} />
        <MetricCard title="Max Drawdown" value={`${(dashboard?.maxDrawdown ?? 0).toFixed(2)}%`} subtitle="Largest peak-to-trough drop" color="text-destructive" />
        <MetricCard title="Trades / Month" value={dashboard?.totalTradesThisMonth ?? 0} subtitle="Closed this calendar month" color="text-muted-foreground" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="h-96">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase text-muted-foreground tracking-wider">Agent Performance Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            {agents && (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={agents}>
                  <PolarGrid stroke="var(--color-border)" />
                  <PolarAngleAxis dataKey="agent" tick={{ fill: "var(--color-muted-foreground)", fontSize: 11, fontFamily: "monospace", textTransform: "uppercase" }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar name="Accuracy %" dataKey="accuracy" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.3} />
                  <Radar name="Contribution %" dataKey="contribution" stroke="var(--color-accent)" fill="var(--color-accent)" fillOpacity={0.3} />
                  <Legend wrapperStyle={{ fontFamily: "monospace", fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", fontFamily: "monospace" }} />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="h-96">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase text-muted-foreground tracking-wider">Signals Generated per Agent</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            {agents && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={agents} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="agent" tick={{ fill: "var(--color-muted-foreground)", fontSize: 10, fontFamily: "monospace", textTransform: "uppercase" }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fill: "var(--color-muted-foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: "var(--color-muted-foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                  <RechartsTooltip contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", fontFamily: "monospace" }} cursor={{ fill: "var(--color-muted)" }} />
                  <Legend wrapperStyle={{ fontFamily: "monospace", fontSize: 11 }} />
                  <Bar yAxisId="left" dataKey="signalsGenerated" name="Signals" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="right" dataKey="avgConfidence" name="Avg Confidence %" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {!marketLoading && byMarket && byMarket.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase text-muted-foreground tracking-wider">Performance by Market</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm font-mono">
                <thead>
                  <tr className="border-b border-border text-muted-foreground text-xs uppercase">
                    <th className="text-left py-2">Market</th>
                    <th className="text-left py-2">Region</th>
                    <th className="text-right py-2">Trades</th>
                    <th className="text-right py-2">Win Rate</th>
                    <th className="text-right py-2">Total P&L</th>
                    <th className="text-right py-2">Avg P&L%</th>
                  </tr>
                </thead>
                <tbody>
                  {byMarket.map((row) => (
                    <tr key={row.market} className="border-b border-border/50 hover:bg-secondary/30">
                      <td className="py-2 font-bold">{row.market}</td>
                      <td className="py-2 text-muted-foreground">{row.region}</td>
                      <td className="py-2 text-right">{row.totalTrades}</td>
                      <td className="py-2 text-right">{row.winRate.toFixed(1)}%</td>
                      <td className={`py-2 text-right font-bold ${row.totalPnl >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                        {row.totalPnl >= 0 ? '+' : ''}${row.totalPnl.toFixed(2)}
                      </td>
                      <td className={`py-2 text-right ${row.avgPnlPct >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                        {row.avgPnlPct >= 0 ? '+' : ''}{row.avgPnlPct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-border/50 bg-secondary/20">
        <CardHeader>
          <CardTitle className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Formula Reference</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(FORMULA_TIPS).map(([metric, formula]) => (
              <div key={metric} className="space-y-1">
                <div className="text-xs font-mono font-bold uppercase text-primary">{metric}</div>
                <div className="text-xs font-mono text-muted-foreground">{formula}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({ title, value, subtitle, color, dimmed }: { title: string; value: any; subtitle: string; color: string; dimmed?: boolean }) {
  const tip = FORMULA_TIPS[title];
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1">
          {title}
          {tip && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="w-3 h-3 text-muted-foreground/60 cursor-help shrink-0" />
              </TooltipTrigger>
              <TooltipContent className="max-w-56 font-mono text-xs">{tip}</TooltipContent>
            </Tooltip>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className={`text-3xl font-mono font-bold ${color} ${dimmed ? "opacity-40" : ""}`}>{value ?? "-"}</div>
        <p className="text-[10px] uppercase font-mono text-muted-foreground mt-1 tracking-wider">{subtitle}</p>
      </CardContent>
    </Card>
  );
}
