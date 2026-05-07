import React from "react";
import { useGetSettings, useUpdateSettings, useTriggerKillSwitch, useGetRiskSettings, useUpdateRiskSettings } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { AlertTriangle, PowerOff, PlayCircle, Info } from "lucide-react";

export default function Settings() {
  const { data: settings, isLoading } = useGetSettings();
  const { data: riskSettings } = useGetRiskSettings();
  const updateSettings = useUpdateSettings();
  const updateRiskSettings = useUpdateRiskSettings();
  const triggerKillSwitch = useTriggerKillSwitch();
  const { toast } = useToast();

  const isHalted = riskSettings?.killSwitchActive;

  const handleUpdate = (key: string, value: any) => {
    updateSettings.mutate({ data: { [key]: value } }, {
      onSuccess: () => toast({ title: "Settings updated" }),
      onError: () => toast({ title: "Update failed", variant: "destructive" })
    });
  };

  const handleMarketToggle = (market: string, checked: boolean) => {
    if (!settings) return;
    const current = settings.enabledMarkets || [];
    const updated = checked ? [...current, market] : current.filter(m => m !== market);
    handleUpdate('enabledMarkets', updated);
  };

  const handleKillSwitch = () => {
    triggerKillSwitch.mutate(undefined, {
      onSuccess: () => toast({ title: "KILL SWITCH ACTIVATED", description: "Trading halted.", variant: "destructive" })
    });
  };

  const handleResumeTrading = () => {
    updateRiskSettings.mutate({ data: { killSwitchActive: false } }, {
      onSuccess: () => {
        updateSettings.mutate({ data: { tradingEnabled: true } }, {
          onSuccess: () => toast({ title: "Trading resumed", description: "System is back online. AI agents re-enabled." }),
        });
      },
      onError: () => toast({ title: "Failed to resume trading", variant: "destructive" })
    });
  };

  if (isLoading) return <div className="p-6"><Skeleton className="h-96 w-full" /></div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold font-mono uppercase tracking-tight">System Settings</h2>
        {isHalted && (
          <Badge variant="destructive" className="animate-pulse px-4 py-1 font-mono">⛔ SYSTEM HALTED</Badge>
        )}
      </div>

      {isHalted ? (
        <Card className="border-amber-500 bg-amber-500/5">
          <CardContent className="pt-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="font-mono font-bold text-amber-500 uppercase tracking-widest mb-1 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" /> Emergency Halt is Active
              </div>
              <div className="text-sm font-mono text-muted-foreground max-w-md">
                The kill switch was triggered. All automated trading is blocked. Review your positions, then click Resume to re-enable the system.
              </div>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button className="font-mono uppercase font-bold bg-amber-500 text-black hover:bg-amber-400 gap-2 shrink-0">
                  <PlayCircle className="w-5 h-5" /> Resume System
                </Button>
              </DialogTrigger>
              <DialogContent className="border-amber-500/50">
                <DialogHeader>
                  <DialogTitle className="text-amber-500 font-mono uppercase flex gap-2 items-center">
                    <PlayCircle className="w-5 h-5" /> Confirm System Resume
                  </DialogTitle>
                  <DialogDescription className="text-foreground text-base pt-4">
                    This will re-enable automated trading, allow new position entries, and activate all AI agents. Ensure you have reviewed the situation that caused the halt.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-6">
                  <Button variant="outline" className="font-mono uppercase">Cancel</Button>
                  <Button
                    onClick={handleResumeTrading}
                    className="font-mono uppercase font-bold tracking-widest bg-amber-500 text-black hover:bg-amber-400"
                  >
                    Yes, Resume Trading
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-destructive/30 overflow-hidden">
          <div className="bg-destructive/5 border-b border-destructive/20 p-6 flex items-center justify-between">
            <div>
              <h3 className="text-destructive font-mono font-bold uppercase flex items-center gap-2 text-base">
                <AlertTriangle className="w-5 h-5" /> Emergency Halt
              </h3>
              <p className="text-sm text-foreground/80 font-mono mt-1">Immediately stop all trading and close positions at market price.</p>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="destructive" size="lg" className="font-mono uppercase font-bold tracking-widest gap-2">
                  <PowerOff className="w-5 h-5" /> Kill Switch
                </Button>
              </DialogTrigger>
              <DialogContent className="border-destructive border-2">
                <DialogHeader>
                  <DialogTitle className="text-destructive font-mono uppercase">Confirm Emergency Halt</DialogTitle>
                  <DialogDescription className="pt-4 text-base">
                    Are you absolutely sure? This will dump all open positions at market price and stop all AI agents immediately.
                    You will need to manually re-enable trading afterwards.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-4">
                  <Button variant="outline" className="font-mono">Cancel</Button>
                  <Button variant="destructive" onClick={handleKillSwitch} className="font-mono uppercase tracking-widest font-bold">Yes, Halt System</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="font-mono text-sm text-muted-foreground uppercase tracking-wider">Execution Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between border-b border-border pb-6">
            <div className="space-y-0.5">
              <Label className="font-mono uppercase font-bold">Execution Mode</Label>
              <div className="text-sm text-muted-foreground font-mono">Switch between live trading and paper trading</div>
            </div>
            <div className="flex gap-2">
              <Button
                variant={settings?.executionMode === 'paper' ? 'default' : 'outline'}
                className={`font-mono uppercase ${settings?.executionMode === 'paper' ? 'bg-primary' : ''}`}
                onClick={() => handleUpdate('executionMode', 'paper')}
              >Paper</Button>
              <Button
                variant={settings?.executionMode === 'live' ? 'default' : 'outline'}
                className={`font-mono uppercase ${settings?.executionMode === 'live' ? 'bg-destructive hover:bg-destructive/90' : ''}`}
                onClick={() => handleUpdate('executionMode', 'live')}
              >Live</Button>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-border pb-6">
            <div className="space-y-0.5">
              <Label className="font-mono uppercase font-bold">Global Trading Switch</Label>
              <div className="text-sm text-muted-foreground font-mono">Allow new entries (exits still allowed if off)</div>
            </div>
            <Switch checked={settings?.tradingEnabled} onCheckedChange={(v) => handleUpdate('tradingEnabled', v)} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-b border-border pb-6">
            <div className="space-y-3">
              <Label className="font-mono uppercase font-bold">Primary Broker</Label>
              <Select value={settings?.brokerPrimary} onValueChange={(v) => handleUpdate('brokerPrimary', v)}>
                <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="interactive_brokers">Interactive Brokers</SelectItem>
                  <SelectItem value="td_ameritrade">TD Ameritrade</SelectItem>
                  <SelectItem value="binance">Binance</SelectItem>
                  <SelectItem value="saxo">Saxo Bank</SelectItem>
                  <SelectItem value="simulation">Simulation Only</SelectItem>
                </SelectContent>
              </Select>
              <BrokerNote />
            </div>
            <div className="space-y-3">
              <Label className="font-mono uppercase font-bold">Fallback Broker</Label>
              <Select value={settings?.brokerFallback || "none"} onValueChange={(v) => handleUpdate('brokerFallback', v === "none" ? null : v)}>
                <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="interactive_brokers">Interactive Brokers</SelectItem>
                  <SelectItem value="td_ameritrade">TD Ameritrade</SelectItem>
                  <SelectItem value="binance">Binance</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-4">
            <Label className="font-mono uppercase font-bold block mb-4">Enabled Markets</Label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {['USA', 'NSE', 'JSE', 'China', 'Japan', 'Europe', 'Crypto'].map(market => (
                <div key={market} className="flex items-center space-x-2 bg-secondary/50 p-3 rounded-md border border-border">
                  <Checkbox
                    id={`market-${market}`}
                    checked={settings?.enabledMarkets?.includes(market)}
                    onCheckedChange={(c) => handleMarketToggle(market, !!c)}
                  />
                  <label htmlFor={`market-${market}`} className="text-sm font-mono uppercase font-medium leading-none cursor-pointer">
                    {market}
                  </label>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-mono text-sm text-muted-foreground uppercase tracking-wider">AI & Data Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="font-mono uppercase font-bold text-accent">Continuous Model Retraining</Label>
              <div className="text-sm text-muted-foreground font-mono">Allow models to update weights based on new market data automatically</div>
            </div>
            <Switch checked={settings?.retrainingEnabled} onCheckedChange={(v) => handleUpdate('retrainingEnabled', v)} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function BrokerNote() {
  return (
    <div className="flex items-start gap-2 bg-secondary/50 border border-border/50 rounded-md p-3 text-xs font-mono text-muted-foreground">
      <Info className="w-3 h-3 mt-0.5 shrink-0 text-primary" />
      <span>
        The system currently operates in <strong className="text-foreground">simulation mode</strong>. Live broker APIs (IBKR, Saxo, etc.) connect via their REST/FIX APIs using credentials stored in environment secrets. No broker credentials have been added yet.
      </span>
    </div>
  );
}
