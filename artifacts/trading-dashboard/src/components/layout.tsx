import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity, BarChart2, Bell, LayoutDashboard, LineChart,
  Settings, ShieldAlert, TrendingUp, Cpu, ChevronRight,
  ChevronLeft, LogIn, LogOut, User, Menu, X
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useGetSimulationStatus } from "@workspace/api-client-react";
import { useAuth } from "@workspace/replit-auth-web";
import { SimulationPanel } from "./simulation-panel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/trades", label: "Trades", icon: Activity },
  { href: "/markets", label: "Markets", icon: TrendingUp },
  { href: "/portfolio", label: "Portfolio", icon: LineChart },
  { href: "/risk", label: "Risk", icon: ShieldAlert },
  { href: "/analytics", label: "Analytics", icon: BarChart2 },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

function UserMenu() {
  const { user, isAuthenticated, isLoading, login, logout } = useAuth();

  if (isLoading) return <div className="w-8 h-8 rounded-full bg-muted animate-pulse" />;

  if (!isAuthenticated) {
    return (
      <Button variant="outline" size="sm" onClick={login} className="font-mono text-xs uppercase gap-1 h-7">
        <LogIn className="w-3 h-3" /> Login
      </Button>
    );
  }

  const initials = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .map(n => n![0])
    .join("")
    .toUpperCase() || user?.email?.[0]?.toUpperCase() || "U";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary">
          <Avatar className="w-8 h-8">
            {user?.profileImageUrl && <AvatarImage src={user.profileImageUrl} />}
            <AvatarFallback className="bg-primary/20 text-primary text-xs font-mono font-bold">
              {initials}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="font-mono w-48">
        <div className="px-2 py-1.5 text-xs text-muted-foreground">
          {user?.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : user?.email ?? "Trader"}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={logout} className="text-xs uppercase gap-2 cursor-pointer text-muted-foreground">
          <LogOut className="w-3 h-3" /> Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [simOpen, setSimOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { data: simStatus } = useGetSimulationStatus({
    query: { refetchInterval: 4000 },
  });

  const simRunning = simStatus?.running ?? false;
  const currentLabel = NAV_ITEMS.find(
    (item) => item.href === location || (item.href !== "/" && location.startsWith(item.href))
  )?.label || "Dashboard";

  return (
    <div className="flex min-h-screen bg-background dark text-foreground">
      {/* Mobile nav overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "fixed md:relative z-50 md:z-auto inset-y-0 left-0 w-64 border-r border-border bg-card flex flex-col transition-transform duration-200 md:transform-none shrink-0",
        mobileNavOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}>
        <div className="h-14 flex items-center px-6 border-b border-border">
          <div className="w-6 h-6 rounded bg-primary mr-3 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-bold text-lg tracking-tight font-mono text-primary">AITrade V5</span>
          <button
            className="ml-auto md:hidden text-muted-foreground hover:text-foreground"
            onClick={() => setMobileNavOpen(false)}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href}>
                <div
                  onClick={() => setMobileNavOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Simulation quick-open */}
        <button
          onClick={() => { setSimOpen(true); setMobileNavOpen(false); }}
          className={cn(
            "mx-3 mb-3 flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer border",
            simRunning
              ? "border-green-500/50 bg-green-500/10 text-green-400 hover:bg-green-500/20"
              : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
          )}
        >
          <Cpu className={cn("w-4 h-4 shrink-0", simRunning && "animate-pulse")} />
          <span className="font-mono text-xs uppercase tracking-wider">Simulation</span>
          {simRunning && (
            <span className="ml-auto text-[9px] font-mono bg-green-500/20 text-green-400 px-1 py-0.5 rounded uppercase">Live</span>
          )}
        </button>

        <div className="p-4 border-t border-border">
          <div className="text-xs text-muted-foreground font-mono flex items-center justify-between">
            <span>SYS_STATUS</span>
            <span className="text-green-500">ONLINE</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 border-b border-border bg-card flex items-center justify-between px-4 md:px-6 shrink-0 gap-3">
          {/* Mobile hamburger */}
          <button
            className="md:hidden text-muted-foreground hover:text-foreground shrink-0"
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu className="w-5 h-5" />
          </button>

          <h1 className="text-base md:text-lg font-semibold font-mono truncate">{currentLabel}</h1>

          <div className="flex items-center gap-2 md:gap-4 text-sm font-mono shrink-0">
            {simRunning && (
              <button
                onClick={() => setSimOpen(true)}
                className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-md bg-green-500/10 border border-green-500/30 hover:bg-green-500/20 transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                <span className="text-green-400 text-xs uppercase tracking-wider">SIM RUNNING</span>
                <span className="text-green-400/60 text-xs">{simStatus?.tickCount ?? 0} ticks</span>
              </button>
            )}
            <span className="text-muted-foreground hidden md:inline text-xs">LATENCY:</span>
            <span className="text-primary hidden md:inline text-xs">12ms</span>
            <button
              onClick={() => setSimOpen(v => !v)}
              className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors"
              title="Toggle simulation panel"
            >
              <Cpu className={cn("w-4 h-4", simRunning && "text-green-400 animate-pulse")} />
              {simOpen ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
            </button>
            <UserMenu />
          </div>
        </header>

        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 overflow-auto p-4 md:p-6">
            <div className="max-w-7xl mx-auto">
              {children}
            </div>
          </div>

          {/* Simulation side panel */}
          <div className={cn(
            "border-l border-border bg-card flex flex-col transition-all duration-300 shrink-0",
            simOpen ? "w-80 md:w-96" : "w-0 overflow-hidden"
          )}>
            {simOpen && (
              <div className="flex flex-col h-full">
                <div className="h-14 flex items-center justify-between px-4 border-b border-border shrink-0">
                  <span className="font-mono text-xs uppercase tracking-widest font-bold text-muted-foreground flex items-center gap-2">
                    <Cpu className="w-3.5 h-3.5" /> Paper Trading Engine
                  </span>
                  <button onClick={() => setSimOpen(false)} className="text-muted-foreground hover:text-foreground">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-hidden">
                  <SimulationPanel />
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
