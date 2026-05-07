import React from "react";
import { useGetRiskSettings, useUpdateRiskSettings, useGetRiskMetrics, useTriggerKillSwitch, useUpdateSettings } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, ShieldCheck, Skull, PlayCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";

export default function Risk() {
  const { data: settings, isLoading: settingsLoading } = useGetRiskSettings();
  const { data: metrics, isLoading: metricsLoading } = useGetRiskMetrics();
  const updateSettings = useUpdateRiskSettings();
  const updateSystemSettings = useUpdateSettings();
  const triggerKillSwitch = useTriggerKillSwitch();
  const { toast } = useToast();

  const handleUpdateSetting = (key: string, value: any) => {
    updateSettings.mutate({ data: { [key]: value } }, {
      onSuccess: () => toast({ title: "Risk settings updated" }),
      onError: () => toast({ title: "Failed to update settings", variant: "destructive" })
    });
  };

  const handleKillSwitch = () => {
    triggerKillSwitch.mutate(undefined, {
      onSuccess: () => toast({ title: "KILL SWITCH ACTIVATED", description: "All trading halted. Open positions closing.", variant: "destructive" }),
      onError: () => toast({ title: "Failed to trigger kill switch", variant: "destructive" })
    });
  };

  const handleResumeTrading = () => {
    updateSettings.mutate({ data: { killSwitchActive: false } }, {
      onSuccess: () => {
        updateSystemSettings.mutate({ data: { tradingEnabled: true } }, {
          onSuccess: () => toast({ title: "Trading resumed", description: "All AI agents and automated trading re-enabled." }),
          onError: () => toast({ title: "Partially resumed — risk settings restored, check system settings", variant: "destructive" })
        });
      },
      onError: () => toast({ title: "Failed to resume trading", variant: "destructive" })
    });
  };

  if (settingsLoading || metricsLoading) {
    return <div className="animate-pulse space-y-4"><div className="bg-muted h-64 rounded-md" /></div>;
  }

  const isHalted = settings?.killSwitchActive;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold font-mono uppercase tracking-tight">Risk Management</h2>
        {isHalted ? (
          <Badge variant="destructive" className="animate-pulse px-4 py-1 text-sm font-mono">⛔ SYSTEM HALTED</Badge>
        ) : (
          <Badge variant="outline" className="text-green-500 border-green-500 px-4 py-1 text-sm font-mono flex gap-2 items-center">
            <ShieldCheck className="w-4 h-4" /> TRADING ACTIVE
          </Badge>
        )}
      </div>

      {isHalted && (
        <Card className="border-amber-500/50 bg-amber-500/5">
          <CardContent className="pt-6 flex items-center justify-between">
            <div>
              <div className="font-mono font-bold text-amber-500 uppercase tracking-widest mb-1">System Halt Active</div>
              <div className="text-sm font-mono text-muted-foreground">
                The kill switch was triggered. New entries are blocked. Review your positions before resuming.
              </div>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="font-mono uppercase font-bold border-amber-500/50 text-amber-500 hover:bg-amber-500 hover:text-black gap-2 ml-6">
                  <PlayCircle className="w-5 h-5" /> Resume Trading
                </Button>
              </DialogTrigger>
              <DialogContent className="border-amber-500/50">
                <DialogHeader>
                  <DialogTitle className="text-amber-500 font-mono uppercase flex gap-2 items-center">
                    <PlayCircle className="w-5 h-5" /> Confirm Resume
                  </DialogTitle>
                  <DialogDescription className="text-foreground text-base pt-4">
                    This will re-enable automated trading and allow new position entries. Ensure the market condition that triggered the halt has been resolved.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-6">
                  <Button variant="outline" className="font-mono uppercase font-bold">Cancel</Button>
                  <Button
                    onClick={handleResumeTrading}
                    className="font-mono uppercase font-bold tracking-widest bg-amber-500 text-black hover:bg-amber-400"
                    disabled={updateSettings.isPending}
                  >
                    {updateSettings.isPending ? "Resuming..." : "Yes, Resume"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className={`col-span-1 ${isHalted ? 'opacity-50 pointer-events-none' : 'border-destructive/20 bg-destructive/5'}`}>
          <CardHeader>
            <CardTitle className="text-destructive font-mono uppercase tracking-widest flex items-center gap-2">
              <Skull className="w-5 h-5" /> Emergency
            </CardTitle>
            <CardDescription className="font-mono text-xs">Immediate system halt</CardDescription>
          </CardHeader>
          <CardContent>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="destructive" className="w-full h-16 text-lg font-bold font-mono tracking-widest" disabled={!!isHalted}>
                  KILL SWITCH
                </Button>
              </DialogTrigger>
              <DialogContent className="border-destructive border-2 bg-background">
                <DialogHeader>
                  <DialogTitle className="text-destructive text-xl font-mono uppercase flex gap-2 items-center">
                    <AlertTriangle /> Confirm Kill Switch
                  </DialogTitle>
                  <DialogDescription className="text-foreground text-base pt-4">
                    This will immediately halt all automated trading and attempt to close all open positions at market price.
                    This action cannot be easily undone — you will need to manually re-enable trading afterwards.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-6">
                  <Button variant="outline" className="font-mono uppercase font-bold">Cancel</Button>
                  <Button variant="destructive" onClick={handleKillSwitch} className="font-mono uppercase font-bold tracking-widest">Execute Halt</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card className="col-span-1 md:col-span-2">
          <CardHeader>
            <CardTitle className="font-mono text-sm text-muted-foreground uppercase tracking-wider">Current Metrics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-1">
                <span className="text-xs font-mono uppercase text-muted-foreground block">Current Drawdown</span>
                <span className={`text-2xl font-mono font-bold ${metrics?.currentDrawdown && metrics.currentDrawdown > 5 ? 'text-orange-500' : 'text-primary'}`}>
                  {metrics?.currentDrawdown?.toFixed(2)}%
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-mono uppercase text-muted-foreground block">Total Exposure</span>
                <span className="text-2xl font-mono font-bold">${metrics?.totalExposure?.toLocaleString()}</span>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-mono uppercase text-muted-foreground block">Vol Shield</span>
                <span className={`text-2xl font-mono font-bold ${metrics?.volatilityShield ? 'text-green-500' : 'text-muted-foreground'}`}>
                  {metrics?.volatilityShield ? 'ACTIVE' : 'OFF'}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-mono uppercase text-muted-foreground block">Hedge Status</span>
                <span className="text-2xl font-mono font-bold uppercase">{metrics?.hedgeStatus}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className={isHalted ? 'opacity-60' : ''}>
        <CardHeader>
          <CardTitle className="font-mono uppercase tracking-widest">Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-8">
          <div className="space-y-4">
            <Label className="font-mono text-xs uppercase text-muted-foreground">Operating Mode</Label>
            <div className="flex flex-wrap gap-2">
              {['safe', 'balanced', 'aggressive', 'compound'].map(mode => (
                <Button
                  key={mode}
                  variant={settings?.mode === mode ? 'default' : 'outline'}
                  onClick={() => handleUpdateSetting('mode', mode)}
                  className="font-mono uppercase text-xs tracking-wider"
                  disabled={!!isHalted}
                >
                  {mode}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-4 max-w-xl">
            <div className="flex justify-between">
              <Label className="font-mono text-xs uppercase text-muted-foreground">Max Position Size</Label>
              <span className="font-mono text-primary font-bold">{settings?.maxPositionSizePct}%</span>
            </div>
            <Slider
              value={[settings?.maxPositionSizePct || 0]}
              min={1} max={25} step={1}
              onValueCommit={(v) => handleUpdateSetting('maxPositionSizePct', v[0])}
              disabled={!!isHalted}
            />
          </div>

          <div className="space-y-4 max-w-xl">
            <div className="flex justify-between">
              <Label className="font-mono text-xs uppercase text-muted-foreground">Daily Drawdown Limit</Label>
              <span className="font-mono text-destructive font-bold">{settings?.dailyDrawdownLimit}%</span>
            </div>
            <Slider
              value={[settings?.dailyDrawdownLimit || 0]}
              min={1} max={10} step={0.5}
              onValueCommit={(v) => handleUpdateSetting('dailyDrawdownLimit', v[0])}
              disabled={!!isHalted}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-border">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="font-mono text-sm uppercase">Trailing Stops</Label>
                <div className="text-xs text-muted-foreground">Auto-adjust stops to lock profits</div>
              </div>
              <Switch
                checked={settings?.trailingStopEnabled}
                onCheckedChange={(v) => handleUpdateSetting('trailingStopEnabled', v)}
                disabled={!!isHalted}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="font-mono text-sm uppercase">Auto Hedging</Label>
                <div className="text-xs text-muted-foreground">Open inverse positions on volatility</div>
              </div>
              <Switch
                checked={settings?.autoHedgingEnabled}
                onCheckedChange={(v) => handleUpdateSetting('autoHedgingEnabled', v)}
                disabled={!!isHalted}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="font-mono text-sm uppercase text-orange-500">Sandbox Mode</Label>
                <div className="text-xs text-muted-foreground">Paper trade new strategies</div>
              </div>
              <Switch
                checked={settings?.sandboxMode}
                onCheckedChange={(v) => handleUpdateSetting('sandboxMode', v)}
                disabled={!!isHalted}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
