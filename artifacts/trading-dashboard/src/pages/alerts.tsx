import React, { useState } from "react";
import { useListAlerts, useCreateAlert, useDeleteAlert } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, BellOff, BellRing, Trash2, Plus, Info } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

export default function Alerts() {
  const { data: alerts, isLoading } = useListAlerts();
  const deleteAlert = useDeleteAlert();
  const { toast } = useToast();

  const handleDelete = (id: number) => {
    deleteAlert.mutate({ id }, {
      onSuccess: () => toast({ title: "Alert deleted" }),
      onError: () => toast({ title: "Failed to delete alert", variant: "destructive" })
    });
  };

  const getStatusIcon = (status: string) => {
    switch(status) {
      case 'active': return <Bell className="w-4 h-4 text-primary" />;
      case 'triggered': return <BellRing className="w-4 h-4 text-destructive animate-pulse" />;
      case 'dismissed': return <BellOff className="w-4 h-4 text-muted-foreground" />;
      default: return <Bell className="w-4 h-4" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold font-mono uppercase tracking-tight">System Alerts</h2>
        <NewAlertDialog />
      </div>

      {/* Delivery implementation notice */}
      <div className="flex items-start gap-3 bg-secondary/40 border border-border rounded-md p-4 text-sm font-mono">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="text-muted-foreground leading-relaxed">
          <span className="text-foreground font-bold">V5 delivery scope:</span> Alert rules are stored in the database and evaluated on trigger conditions. <span className="text-foreground">In-App</span> delivery is active. <span className="text-amber-400">Email, Telegram, and WhatsApp</span> delivery channels are UI-configurable but webhook dispatch is not implemented in V5 — selecting them saves the rule with the chosen channel for future integration. Live delivery requires a webhook endpoint (e.g. SendGrid for email, Bot API for Telegram) wired to the alert evaluation loop.
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-mono text-muted-foreground uppercase tracking-wider">Configured Rules & Notifications</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-64" /> : (
            <div className="space-y-3">
              {alerts?.map(alert => (
                <div key={alert.id} className={`flex items-center justify-between p-4 border rounded-md ${alert.status === 'triggered' ? 'border-destructive/50 bg-destructive/5' : 'border-border bg-card'}`}>
                  <div className="flex items-start gap-4">
                    <div className="mt-1">{getStatusIcon(alert.status)}</div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold font-mono uppercase tracking-wider">{alert.type}</span>
                        {alert.symbol && <Badge variant="outline" className="font-mono text-[10px]">{alert.symbol}</Badge>}
                        <Badge variant="secondary" className="font-mono text-[10px] uppercase">{alert.status}</Badge>
                        {(alert.channel === 'email' || alert.channel === 'telegram' || alert.channel === 'whatsapp') && (
                          <Badge variant="outline" className="font-mono text-[10px] text-amber-400 border-amber-400/40">
                            {alert.channel} · pending integration
                          </Badge>
                        )}
                      </div>
                      <div className="text-sm font-mono text-muted-foreground">
                        Condition: <span className="text-foreground">{alert.condition} {alert.threshold}</span>
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground mt-2 flex gap-4">
                        <span>Via: {alert.channel.replace('_', ' ')}</span>
                        <span>Created: {format(new Date(alert.createdAt), "MM/dd HH:mm")}</span>
                        {alert.triggeredAt && <span className="text-destructive">Triggered: {format(new Date(alert.triggeredAt), "MM/dd HH:mm")}</span>}
                      </div>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(alert.id)} className="text-muted-foreground hover:text-destructive">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
              {!alerts?.length && (
                <div className="text-center py-12 text-muted-foreground font-mono text-sm border border-dashed border-border rounded-md">
                  No alerts configured.
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function NewAlertDialog() {
  const [open, setOpen] = useState(false);
  const createAlert = useCreateAlert();
  const { toast } = useToast();

  const [type, setType] = useState<any>("price");
  const [symbol, setSymbol] = useState("");
  const [condition, setCondition] = useState(">");
  const [threshold, setThreshold] = useState("");
  const [channel, setChannel] = useState<any>("in_app");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createAlert.mutate({
      data: {
        type,
        symbol: symbol || undefined,
        condition,
        threshold: Number(threshold),
        channel
      }
    }, {
      onSuccess: () => {
        toast({ title: "Alert created successfully" });
        setOpen(false);
      },
      onError: () => toast({ title: "Failed to create alert", variant: "destructive" })
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="font-mono font-bold uppercase tracking-wider gap-2">
          <Plus className="w-4 h-4" /> New Alert
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="font-mono uppercase tracking-widest text-primary">Configure Alert</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase">Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger className="font-mono uppercase"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="price">Price</SelectItem>
                  <SelectItem value="pnl">P&L</SelectItem>
                  <SelectItem value="drawdown">Drawdown</SelectItem>
                  <SelectItem value="signal">AI Signal</SelectItem>
                  <SelectItem value="system">System</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase">Symbol (Opt)</Label>
              <Input value={symbol} onChange={e => setSymbol(e.target.value.toUpperCase())} className="font-mono uppercase" placeholder="AAPL" />
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase">Condition</Label>
              <Select value={condition} onValueChange={setCondition}>
                <SelectTrigger className="font-mono uppercase"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value=">">Greater Than (&gt;)</SelectItem>
                  <SelectItem value="<">Less Than (&lt;)</SelectItem>
                  <SelectItem value="=">Equals (=)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase">Threshold</Label>
              <Input type="number" value={threshold} onChange={e => setThreshold(e.target.value)} className="font-mono" required />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="font-mono text-xs uppercase">Delivery Channel</Label>
            <Select value={channel} onValueChange={setChannel}>
              <SelectTrigger className="font-mono uppercase"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="in_app">In-App Notification</SelectItem>
                <SelectItem value="email">Email (stored, V5 pending)</SelectItem>
                <SelectItem value="telegram">Telegram (stored, V5 pending)</SelectItem>
                <SelectItem value="whatsapp">WhatsApp (stored, V5 pending)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button type="submit" className="w-full mt-4 font-mono uppercase font-bold tracking-widest" disabled={createAlert.isPending}>
            {createAlert.isPending ? "Saving..." : "Save Alert"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
