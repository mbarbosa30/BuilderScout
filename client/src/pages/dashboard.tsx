import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import {
  Activity,
  MessageSquare,
  Settings,
  ExternalLink,
  Menu,
  Loader2,
  User,
  LogOut,
  Radar,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeft,
  HelpCircle,
  Compass,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import type { Scout, Winner } from "@shared/schema";
import {
  WalletButton,
  ScoutFeedPanel,
  ChatPanel,
  MarketPanel,
  SettingsPanel,
  IntelligenceTab,
  EconomicsPanel,
} from "@/components/dashboard";

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("feed");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();

  const { data: scouts = [], isLoading: loadingScouts } = useQuery<Scout[]>({
    queryKey: ["/api/scouts"],
  });
  const { data: winnersData = [] } = useQuery<Winner[]>({
    queryKey: ["/api/winners"],
  });
  const { data: configData = {} } = useQuery<Record<string, string>>({
    queryKey: ["/api/config"],
  });

  const isPaused = configData.systemPaused === "true";

  const togglePause = useMutation({
    mutationFn: async () => {
      const newVal = isPaused ? "false" : "true";
      const res = await apiRequest("PUT", "/api/config", { systemPaused: newVal });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({
        title: isPaused ? "System Resumed" : "System Paused",
        description: isPaused ? "BuilderScout is now active and can take public actions." : "All public actions (tweets, replies, DMs) are now disabled.",
      });
    },
  });

  const { data: scoutStatus } = useQuery<{ isRunning: boolean; scanInProgress: boolean; lastScanTime: string | null }>({
    queryKey: ["/api/scout/status"],
    refetchInterval: 10000,
  });

  const launchCount = scouts.filter(s => s.type === "launch").length;

  const navItems = [
    { id: "feed", label: "Scout Feed", icon: Radar, count: scouts.length },
    { id: "market", label: "Market", icon: Activity, count: null },
    { id: "intelligence", label: "Intelligence", icon: Compass, count: null },
    { id: "economics", label: "Economics", icon: TrendingUp, count: null },
    { id: "chat", label: "Chat", icon: MessageSquare, count: null },
    { id: "settings", label: "Settings", icon: Settings, count: null },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex overflow-x-hidden">
      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden cursor-pointer" onClick={() => setIsMobileMenuOpen(false)} />
      )}

      <aside className={`fixed lg:sticky top-0 left-0 z-50 lg:z-30 h-screen flex flex-col bg-background border-r border-foreground/10 transition-all duration-200 ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${sidebarOpen ? 'w-56' : 'w-14'}`}>
        <div className={`flex items-center h-12 border-b border-foreground/10 shrink-0 ${sidebarOpen ? 'justify-between px-4' : 'justify-center px-0'}`}>
          {sidebarOpen && (
            <h1 className="font-mono text-[11px] uppercase tracking-[0.2em] font-bold" data-testid="text-app-title">BuilderScout</h1>
          )}
          <button
            onClick={() => { setSidebarOpen(!sidebarOpen); if (!sidebarOpen) setIsMobileMenuOpen(false); }}
            className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            data-testid="button-toggle-sidebar"
          >
            {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3" data-testid="nav-sidebar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }}
                className={`w-full flex items-center gap-3 transition-colors ${sidebarOpen ? 'px-4 py-2.5' : 'px-0 py-2.5 justify-center'} ${isActive ? 'text-foreground bg-foreground/[0.05] border-l-2 border-primary' : 'text-muted-foreground hover:text-foreground hover:bg-foreground/[0.02] border-l-2 border-transparent'}`}
                data-testid={`nav-${item.id}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {sidebarOpen && (
                  <>
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] flex-1 text-left">{item.label}</span>
                    {item.count != null && item.count > 0 && (
                      <span className="font-mono text-[10px] text-muted-foreground/50">{item.count}</span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>

        {sidebarOpen && (
          <div className="border-t border-foreground/10 px-4 py-3 shrink-0">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <div>
                <span className="text-muted-foreground" data-testid="text-scout-count">{scouts.length}</span>
                <span className="uppercase tracking-[0.1em] text-muted-foreground/50 ml-1">scouted</span>
              </div>
              <div>
                <span className="text-muted-foreground" data-testid="text-launch-count">{launchCount}</span>
                <span className="uppercase tracking-[0.1em] text-muted-foreground/50 ml-1">launched</span>
              </div>
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] mt-1">
              <div>
                <span className="text-foreground font-medium" data-testid="text-graduated-count">{winnersData.length}</span>
                <span className="uppercase tracking-[0.1em] text-muted-foreground/50 ml-1">graduated</span>
              </div>
              <span className={`uppercase tracking-[0.1em] ${isPaused ? 'text-amber-400' : 'text-emerald-400'}`} data-testid="status-system">
                {isPaused ? "Paused" : scoutStatus?.isRunning ? "Scouting" : "Active"}
              </span>
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] mt-2 pt-2 border-t border-foreground/5">
              <div className="flex items-center gap-1.5">
                <div className={`h-1.5 w-1.5 ${configData.builderCode ? 'bg-emerald-400' : 'bg-foreground/20'}`} />
                <span className="uppercase tracking-[0.1em] text-muted-foreground/50">
                  {configData.builderCode ? 'ERC-8021' : 'No code'}
                </span>
              </div>
              <a href="https://base.dev" target="_blank" rel="noopener noreferrer" className="text-muted-foreground/50 hover:text-foreground transition-colors" data-testid="link-base-dev">
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-background border-b border-foreground/10 h-12 flex items-center justify-between px-4 md:px-6 shrink-0">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="lg:hidden text-muted-foreground -ml-2" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} data-testid="button-open-menu" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
              {navItems.find(i => i.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <WalletButton />
            <div className="w-px h-4 bg-foreground/10" />
            <button
              onClick={() => togglePause.mutate()}
              disabled={togglePause.isPending}
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-toggle-pause"
            >
              {togglePause.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : isPaused ? "Resume" : "Pause"}
            </button>
            <a
              href="/#how-it-works"
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="How it works"
              data-testid="link-how-it-works"
            >
              <HelpCircle className="h-4 w-4" />
            </a>
            <button
              onClick={() => {
                const isDark = document.documentElement.classList.toggle('dark');
                try { localStorage.setItem('theme', isDark ? 'dark' : 'light'); } catch {}
              }}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Toggle theme"
              data-testid="button-toggle-theme"
            >
              <Sun className="h-4 w-4 hidden dark:block" />
              <Moon className="h-4 w-4 block dark:hidden" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0" data-testid="button-user-menu">
                  <User className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => logout()} data-testid="button-logout">
                  <LogOut className="h-3.5 w-3.5 mr-2" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 overflow-auto overflow-x-hidden">
          <div className="p-4 md:p-6 lg:p-8">
            <div className="max-w-6xl mx-auto h-full flex flex-col">
              {activeTab === "feed" && (
                <ScoutFeedPanel
                  scouts={scouts}
                  loadingScouts={loadingScouts}
                  isPaused={isPaused}
                  configData={configData}
                />
              )}
              {activeTab === "chat" && <ChatPanel />}
              {activeTab === "market" && <MarketPanel />}
              {activeTab === "intelligence" && <IntelligenceTab />}
              {activeTab === "economics" && <EconomicsPanel />}
              {activeTab === "settings" && <SettingsPanel isAdmin={user?.isAdmin} />}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
