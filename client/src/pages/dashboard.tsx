import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import {
  Activity,
  MessageSquare,
  Settings,
  History,
  Search,
  ArrowUpRight,
  ExternalLink,
  Menu,
  Plus,
  Loader2,
  Pause,
  Play,
  User,
  LogOut,
  Radar,
  RefreshCw,
  Pencil,
  Trash2,
  Rocket,
  Award,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeft,
  HelpCircle,
  ChevronRight,
  Compass,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import type { Scout, Winner, Message, HistoryLog } from "@shared/schema";
import { timeAgo, formatTimestamp } from "@/lib/dashboard-utils";
import { WalletButton } from "@/components/dashboard/wallet-button";
import { LaunchTokenDialog } from "@/components/dashboard/launch-token-dialog";
import { EditScoutForm } from "@/components/dashboard/edit-scout-form";
import { GraduatedCard, AddWinnerCard } from "@/components/dashboard/graduated-card";
import { ConfigPanel } from "@/components/dashboard/config-panel";
import { AddProjectForm } from "@/components/dashboard/add-project-form";
import { TokenDashboard } from "@/components/dashboard/token-dashboard";
import { DiscoverBuildersPanel } from "@/components/dashboard/intelligence-panel";
import { AnalyticsIntelligencePanel } from "@/components/dashboard/analytics-panel";
import { BankrAgentPanel } from "@/components/dashboard/bankr-panel";
import { SkeletonRow } from "@/components/dashboard/shared";

export default function Dashboard() {
  const [chatInput, setChatInput] = useState("");
  const [activeTab, setActiveTab] = useState("feed");
  const [chatMode, setChatMode] = useState<"scout" | "bankr">("scout");
  const [marketSubTab, setMarketSubTab] = useState<"launches" | "graduated">("launches");
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [historyCollapsed, setHistoryCollapsed] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [scoutUrl, setScoutUrl] = useState("");
  const [showAddProject, setShowAddProject] = useState(false);
  const [feedFilter, setFeedFilter] = useState<"all" | "launch-ready" | "launched" | "discovery">("all");
  const [feedSort, setFeedSort] = useState<"date" | "score" | "status">("date");
  const chatEndRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();

  const { data: scouts = [], isLoading: loadingScouts } = useQuery<Scout[]>({
    queryKey: ["/api/scouts"],
  });
  const { data: winnersData = [], isLoading: loadingWinners } = useQuery<Winner[]>({
    queryKey: ["/api/winners"],
  });
  const { data: messagesData = [], isLoading: loadingMessages } = useQuery<Message[]>({
    queryKey: ["/api/messages"],
  });
  const { data: historyData = [], isLoading: loadingHistory } = useQuery<HistoryLog[]>({
    queryKey: ["/api/history"],
  });
  const { data: configData = {} } = useQuery<Record<string, string>>({
    queryKey: ["/api/config"],
  });

  const isPaused = configData.systemPaused === "true";

  const sendMessage = useMutation({
    mutationFn: async (text: string) => {
      const res = await apiRequest("POST", "/api/messages", { role: "user", text });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
    },
  });

  const createScout = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await apiRequest("POST", "/api/scouts", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Scout created", description: "New project has been added to the feed." });
    },
  });

  const updateScout = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Scout> }) => {
      const res = await apiRequest("PATCH", `/api/scouts/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dex/tokens-bulk"] });
      toast({ title: "Updated", description: "Project has been updated." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update project.", variant: "destructive" });
    },
  });

  const deleteScout = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/scouts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dex/tokens-bulk"] });
      toast({ title: "Removed", description: "Project has been removed from the feed." });
    },
    onError: () => {
      setDeletingScout(null);
      toast({ title: "Error", description: "Failed to remove project.", variant: "destructive" });
    },
  });

  const [editingScoutId, setEditingScoutId] = useState<number | null>(null);
  const [deletingScout, setDeletingScout] = useState<Scout | null>(null);
  const [launchingScout, setLaunchingScout] = useState<Scout | null>(null);

  const createWinner = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await apiRequest("POST", "/api/winners", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/winners"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Winner added", description: "BuilderScout will learn from this example." });
    },
  });

  const toggleWinnerRef = useMutation({
    mutationFn: async ({ id, isReference }: { id: number; isReference: boolean }) => {
      const res = await apiRequest("PATCH", `/api/winners/${id}`, { isReference });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/winners"] });
    },
  });

  const updateConfig = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      const res = await apiRequest("PUT", "/api/config", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Settings saved", description: "Changes will apply on the next cycle." });
    },
  });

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

  const { data: scoutStatus, refetch: refetchScoutStatus } = useQuery<{ isRunning: boolean; scanInProgress: boolean; lastScanTime: string | null }>({
    queryKey: ["/api/scout/status"],
    refetchInterval: 10000,
  });

  const startScouting = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/scout/start");
      return res.json();
    },
    onSuccess: () => {
      refetchScoutStatus();
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Scouting started", description: "BuilderScout is now monitoring X for promising projects." });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to start scouting";
      toast({ title: "Error", description: message, variant: "destructive" });
    },
  });

  const stopScouting = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/scout/stop");
      return res.json();
    },
    onSuccess: () => {
      refetchScoutStatus();
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Scouting stopped", description: "X monitoring has been paused." });
    },
  });

  const triggerScan = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/scout/scan");
      return res.json();
    },
    onSuccess: () => {
      refetchScoutStatus();
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Scan complete", description: "Check the feed for new results." });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to run scan";
      toast({ title: "Scan error", description: message, variant: "destructive" });
    },
  });

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || sendMessage.isPending) return;
    sendMessage.mutate(chatInput);
    setChatInput("");
  };

  const evaluateUrl = useMutation({
    mutationFn: async (url: string) => {
      const res = await apiRequest("POST", "/api/scout/evaluate-url", { url });
      return res.json();
    },
    onSuccess: (data: { score?: number; project?: string }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      const scoreMsg = (data.score ?? 0) > 0 ? `Score: ${data.score}/100` : "Below threshold — added for manual review";
      toast({ title: `Scouted: ${data.project || "Tweet evaluated"}`, description: scoreMsg });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Could not evaluate tweet";
      toast({ title: "Scout failed", description: message, variant: "destructive" });
    },
  });

  const handleManualScout = () => {
    if (!scoutUrl.trim()) return;
    evaluateUrl.mutate(scoutUrl);
    setScoutUrl("");
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messagesData, sendMessage.isPending]);

  const filteredScouts = useMemo(() => {
    const threshold = parseInt(configData.minThreshold || "85");
    let filtered = [...scouts];
    if (feedFilter === "launch-ready") {
      filtered = filtered.filter(s => s.score >= threshold && s.type !== "launch");
    } else if (feedFilter === "launched") {
      filtered = filtered.filter(s => s.type === "launch");
    } else if (feedFilter === "discovery") {
      filtered = filtered.filter(s => s.type !== "launch" && s.score < threshold);
    }
    if (feedSort === "score") {
      filtered.sort((a, b) => b.score - a.score);
    } else if (feedSort === "date") {
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (feedSort === "status") {
      filtered.sort((a, b) => a.status.localeCompare(b.status));
    }
    return filtered;
  }, [scouts, feedFilter, feedSort, configData.minThreshold]);

  const launchReadyCount = scouts.filter(s => s.score >= parseInt(configData.minThreshold || "85") && s.type !== "launch").length;
  const launchedCount = scouts.filter(s => s.type === "launch").length;

  const navItems = [
    { id: "feed", label: "Scout Feed", icon: Radar, count: scouts.length },
    { id: "market", label: "Market", icon: Activity, count: null },
    { id: "intelligence", label: "Intelligence", icon: Compass, count: null },
    { id: "chat", label: "Chat", icon: MessageSquare, count: null },
    { id: "settings", label: "Settings", icon: Settings, count: null },
  ];

  const launchCount = scouts.filter(s => s.type === "launch").length;
  const maxLaunches = parseInt(configData.maxDailyLaunches || "5");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setIsMobileMenuOpen(false)} />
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

        <main className="flex-1 overflow-auto">
          <div className="p-4 md:p-6 lg:p-8">
            <div className="max-w-6xl mx-auto h-full flex flex-col">

            {activeTab === "feed" && (
              <div className="space-y-0">
                <div className="mb-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 mb-4">
                    <div className="relative flex-1 w-full sm:max-w-md">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        value={scoutUrl}
                        onChange={(e) => setScoutUrl(e.target.value)}
                        placeholder="Paste X URL to scout..."
                        className="pl-8 h-9 text-xs font-mono bg-background border-foreground/10"
                        data-testid="input-scout-url"
                        onKeyDown={(e) => { if (e.key === "Enter") handleManualScout(); }}
                      />
                    </div>
                    <Button size="sm" className="h-9 text-xs px-4 font-mono uppercase tracking-[0.05em]" onClick={handleManualScout} disabled={evaluateUrl.isPending} data-testid="button-scout-now">
                      {evaluateUrl.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Search className="h-3.5 w-3.5 mr-1.5" />}
                      Scout
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs font-mono uppercase tracking-[0.05em] gap-1.5"
                      onClick={() => triggerScan.mutate()}
                      disabled={triggerScan.isPending || scoutStatus?.scanInProgress}
                      data-testid="button-manual-scan"
                    >
                      {triggerScan.isPending || scoutStatus?.scanInProgress ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      {scoutStatus?.scanInProgress ? "Scanning..." : "Scan Now"}
                    </Button>
                    {scoutStatus?.isRunning ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs font-mono uppercase tracking-[0.05em] gap-1.5"
                        onClick={() => stopScouting.mutate()}
                        disabled={stopScouting.isPending}
                        data-testid="button-stop-scouting"
                      >
                        <Pause className="h-3 w-3" />
                        Stop Auto-Scout
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs font-mono uppercase tracking-[0.05em] gap-1.5"
                        onClick={() => startScouting.mutate()}
                        disabled={startScouting.isPending}
                        data-testid="button-start-scouting"
                      >
                        {startScouting.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                        Start Auto-Scout
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs font-mono uppercase tracking-[0.05em] gap-1.5"
                      onClick={() => setShowAddProject(!showAddProject)}
                      data-testid="button-add-project"
                    >
                      <Plus className="h-3 w-3" />
                      Add Project
                    </Button>
                    {scoutStatus?.lastScanTime && (
                      <span className="font-mono text-[10px] text-muted-foreground/60 ml-auto">Last scan: {timeAgo(scoutStatus.lastScanTime)}</span>
                    )}
                    {isPaused && (
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-amber-400 ml-2" data-testid="badge-paused">System paused</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-foreground/10 py-3 mb-2" data-testid="feed-filter-bar">
                  <div className="flex items-center gap-0">
                    {([
                      { key: "all" as const, label: "All", count: scouts.length },
                      { key: "launch-ready" as const, label: "Launch Ready", count: launchReadyCount },
                      { key: "launched" as const, label: "Launched", count: launchedCount },
                      { key: "discovery" as const, label: "Discovery", count: scouts.length - launchReadyCount - launchedCount },
                    ]).map((f) => (
                      <button
                        key={f.key}
                        onClick={() => setFeedFilter(f.key)}
                        className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] border border-foreground/10 -ml-px first:ml-0 transition-colors ${
                          feedFilter === f.key
                            ? 'bg-foreground text-background font-medium'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                        data-testid={`filter-${f.key}`}
                      >
                        {f.label} <span className="opacity-60">{f.count}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Sort:</span>
                    <select
                      value={feedSort}
                      onChange={(e) => setFeedSort(e.target.value as "date" | "score" | "status")}
                      className="font-mono text-[10px] bg-transparent border border-foreground/10 px-1.5 py-1 text-foreground"
                      data-testid="select-feed-sort"
                    >
                      <option value="date">Newest</option>
                      <option value="score">Score</option>
                      <option value="status">Status</option>
                    </select>
                  </div>
                </div>

                {showAddProject && (
                  <AddProjectForm
                    onAdd={(data) => {
                      createScout.mutate(data, {
                        onSuccess: () => {
                          setShowAddProject(false);
                          toast({ title: "Project added", description: "The project has been added to the feed." });
                        },
                      });
                    }}
                    isPending={createScout.isPending}
                    onCancel={() => setShowAddProject(false)}
                  />
                )}

                {isPaused && (
                  <div className="flex items-center gap-3 p-3 border border-amber-400/20 bg-amber-400/5 text-sm font-mono text-xs mb-2" data-testid="banner-paused-feed">
                    <Pause className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span className="text-[11px] text-muted-foreground">System paused — no public actions. You can still scout manually and chat.</span>
                  </div>
                )}

                {loadingScouts ? (
                  <div className="space-y-0" data-testid="feed-skeleton">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="border-t border-foreground/10 py-5 animate-pulse">
                        <div className="flex justify-between items-start gap-4">
                          <div className="flex-1 min-w-0 space-y-3">
                            <div className="flex items-center gap-3">
                              <div className="h-4 w-32 bg-foreground/[0.06] rounded-none" />
                              <div className="h-3 w-16 bg-foreground/[0.04] rounded-none" />
                            </div>
                            <div className="h-3 w-24 bg-foreground/[0.04] rounded-none" />
                            <div className="space-y-1.5">
                              <div className="h-3 w-full bg-foreground/[0.04] rounded-none" />
                              <div className="h-3 w-3/4 bg-foreground/[0.04] rounded-none" />
                            </div>
                          </div>
                          <div className="h-7 w-10 bg-foreground/[0.06] rounded-none" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredScouts.length === 0 ? (
                  <div className="py-16 text-center border-t border-foreground/10">
                    <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-2">
                      {scouts.length === 0 ? "No Activity" : "No Matches"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {scouts.length === 0
                        ? "Paste a tweet URL above and hit Scout to get started."
                        : "No projects match the current filter. Try a different view."}
                    </p>
                  </div>
                ) : (
                  <div>
                    {filteredScouts.map((item) => (
                      editingScoutId === item.id ? (
                        <EditScoutForm
                          key={item.id}
                          scout={item}
                          onSave={(data) => {
                            updateScout.mutate({ id: item.id, data }, {
                              onSuccess: () => setEditingScoutId(null),
                            });
                          }}
                          isPending={updateScout.isPending}
                          onCancel={() => setEditingScoutId(null)}
                        />
                      ) : (
                        <div key={item.id} className="border-t border-foreground/10 py-5 group hover:bg-foreground/[0.02] transition-colors" data-testid={`card-scout-${item.id}`}>
                          <div className="flex justify-between items-start gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-3 flex-wrap mb-1">
                                <h3 className="font-semibold text-foreground" data-testid={`text-project-${item.id}`}>{item.project}</h3>
                                {item.ticker && (
                                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary">{item.ticker}</span>
                                )}
                                {item.score >= parseInt(configData.minThreshold || "85") && item.type !== 'launch' ? (
                                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] bg-primary text-primary-foreground px-2 py-0.5 font-medium" data-testid={`badge-launch-ready-${item.id}`}>Launch Ready</span>
                                ) : (
                                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                                    {item.type === 'launch' ? 'Launched' : item.status}
                                  </span>
                                )}
                              </div>
                              <p className="font-mono text-[10px] text-muted-foreground mb-3">
                                {item.author} · {timeAgo(item.createdAt)}
                              </p>
                              <p className="text-sm text-foreground/80 mb-3 leading-relaxed break-words">{item.description}</p>
                              {item.agentNote && (
                                <div className="border-l-2 border-foreground/10 pl-4 mb-3">
                                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Reasoning</p>
                                  <p className="text-xs text-muted-foreground leading-relaxed">{item.agentNote}</p>
                                </div>
                              )}
                              {(item.type === 'launch' || item.tweetUrl) && (
                                <div className="flex items-center gap-6 text-xs">
                                  {item.type === 'launch' && (
                                    <>
                                      <span className="font-mono text-[10px]">
                                        <span className="uppercase tracking-[0.1em] text-muted-foreground mr-1">Status</span>
                                        {item.status}
                                      </span>
                                      {item.volume && (
                                        <span className="font-mono text-[10px]">
                                          <span className="uppercase tracking-[0.1em] text-muted-foreground mr-1">Vol</span>
                                          {item.volume}
                                        </span>
                                      )}
                                    </>
                                  )}
                                  {item.tweetUrl && (
                                    <a href={item.tweetUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline" data-testid={`link-tweet-${item.id}`}>
                                      View Post
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className="font-mono text-xl font-bold tracking-tight">{item.score}</span>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground md:opacity-0 md:group-hover:opacity-100 transition-opacity" data-testid={`button-actions-${item.id}`}>
                                    Edit
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => setEditingScoutId(item.id)} data-testid={`button-edit-${item.id}`}>
                                    <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
                                  </DropdownMenuItem>
                                  {!item.tokenAddress && (
                                    <DropdownMenuItem onClick={() => setLaunchingScout(item)} data-testid={`button-launch-${item.id}`}>
                                      <Rocket className="h-3.5 w-3.5 mr-2" /> Launch Token
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem onClick={() => setDeletingScout(item)} className="text-destructive focus:text-destructive" data-testid={`button-delete-${item.id}`}>
                                    <Trash2 className="h-3.5 w-3.5 mr-2" /> Remove
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        </div>
                      )
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "chat" && (
              <div className="h-full flex flex-col">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Chat</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                      {chatMode === "scout" ? "Talk to BuilderScout — ask about builders, evaluate projects, or adjust strategy." : "Talk to Bankr — manage wallets, deploy tokens, and execute transactions."}
                    </p>
                  </div>
                  <div className="flex items-center gap-0 border border-foreground/10">
                    <button
                      onClick={() => setChatMode("scout")}
                      aria-pressed={chatMode === "scout"}
                      className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
                        chatMode === "scout" ? 'bg-foreground text-background font-medium' : 'text-muted-foreground hover:text-foreground'
                      }`}
                      data-testid="chat-mode-scout"
                    >
                      Scout AI
                    </button>
                    <button
                      onClick={() => setChatMode("bankr")}
                      aria-pressed={chatMode === "bankr"}
                      className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors border-l border-foreground/10 ${
                        chatMode === "bankr" ? 'bg-foreground text-background font-medium' : 'text-muted-foreground hover:text-foreground'
                      }`}
                      data-testid="chat-mode-bankr"
                    >
                      Bankr Agent
                    </button>
                  </div>
                </div>

                {chatMode === "scout" ? (
                <div className="border border-foreground/10 flex flex-col overflow-hidden h-[calc(100vh-200px)]">
                  <div className="flex-1 overflow-auto p-6 space-y-4">
                    {loadingMessages ? (
                      <div className="space-y-4 animate-pulse">
                        <div className="flex justify-start"><div className="h-10 w-48 bg-foreground/[0.04]" /></div>
                        <div className="flex justify-end"><div className="h-10 w-36 bg-foreground/[0.06]" /></div>
                        <div className="flex justify-start"><div className="h-16 w-64 bg-foreground/[0.04]" /></div>
                      </div>
                    ) : messagesData.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground space-y-2">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em]">No Messages</p>
                        <p className="text-sm">Start a conversation with BuilderScout</p>
                      </div>
                    ) : (
                      messagesData.map((msg) => (
                        <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`} data-testid={`msg-${msg.id}`}>
                          <div className="max-w-[80%]">
                            <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-muted-foreground mb-1 block">
                              {msg.role === 'agent' ? 'BuilderScout' : 'You'}
                            </span>
                            <div className={`px-4 py-2.5 ${
                              msg.role === 'user' 
                                ? 'bg-foreground text-background' 
                                : 'border-l-2 border-foreground/10'
                            }`}>
                              <p className="text-sm leading-relaxed">{msg.text}</p>
                            </div>
                            <span className="font-mono text-[9px] text-muted-foreground/40 mt-1 block">
                              {msg.createdAt ? formatTimestamp(msg.createdAt) : ''}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                    {sendMessage.isPending && (
                      <div className="flex justify-start">
                        <div>
                          <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-muted-foreground mb-1 block">BuilderScout</span>
                          <div className="px-4 py-2.5 border-l-2 border-foreground/10">
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                  
                  <div className="p-4 border-t border-foreground/10">
                    <form onSubmit={handleSendMessage} className="relative flex items-center">
                      <Input 
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Instruct BuilderScout..." 
                        className="pr-12 h-10 font-mono text-sm border-foreground/10"
                        data-testid="input-chat"
                        disabled={sendMessage.isPending}
                      />
                      <Button type="submit" size="icon" className="absolute right-1 h-8 w-8" disabled={sendMessage.isPending} data-testid="button-send-chat" aria-label="Send message">
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                    </form>
                    <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                      {["Show top builders ready for launch", "What's the graduation rate?", "Find builders with high traction", "Evaluate this project for launch", "Run a full scan now"].map(suggestion => (
                        <button
                          key={suggestion} 
                          className="font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap underline" 
                          onClick={() => setChatInput(suggestion)}
                          data-testid={`chip-${suggestion.substring(0, 10)}`}
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                ) : (
                  <BankrAgentPanel />
                )}
              </div>
            )}

            {activeTab === "market" && (
              <div className="space-y-0">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Market</h2>
                    <p className="text-sm text-muted-foreground mt-1">Active launches and graduated projects.</p>
                  </div>
                  <div className="flex items-center gap-0 border border-foreground/10">
                    {([
                      { id: "launches" as const, label: "Launches" },
                      { id: "graduated" as const, label: "Graduated" },
                    ]).map((tab, idx) => (
                      <button
                        key={tab.id}
                        onClick={() => setMarketSubTab(tab.id)}
                        className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
                          idx > 0 ? 'border-l border-foreground/10' : ''
                        } ${
                          marketSubTab === tab.id ? 'bg-foreground text-background font-medium' : 'text-muted-foreground hover:text-foreground'
                        }`}
                        data-testid={`market-tab-${tab.id}`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {marketSubTab === "launches" && <TokenDashboard />}
                {marketSubTab === "graduated" && (
                  <div>
                    {winnersData.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px border border-foreground/10 mb-6" data-testid="graduated-stats">
                        <div className="p-3 bg-foreground/[0.02]">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Total</p>
                          <p className="font-mono text-lg font-bold mt-1" data-testid="stat-total-graduated">{winnersData.length}</p>
                        </div>
                        <div className="p-3 bg-foreground/[0.02]">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Vesting Active</p>
                          <p className="font-mono text-lg font-bold mt-1 text-emerald-400" data-testid="stat-vesting-active">{winnersData.filter(w => w.vestingStatus === "active").length}</p>
                        </div>
                        <div className="p-3 bg-foreground/[0.02]">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Airdrops Done</p>
                          <p className="font-mono text-lg font-bold mt-1 text-blue-400" data-testid="stat-airdrops-done">{winnersData.filter(w => w.airdropStatus === "distributed").length}</p>
                        </div>
                        <div className="p-3 bg-foreground/[0.02]">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">References</p>
                          <p className="font-mono text-lg font-bold mt-1" data-testid="stat-references">{winnersData.filter(w => w.isReference).length}</p>
                        </div>
                      </div>
                    )}

                    {loadingWinners ? (
                      <div data-testid="skeleton-graduated">
                        <SkeletonRow />
                        <SkeletonRow />
                        <SkeletonRow />
                      </div>
                    ) : winnersData.length === 0 ? (
                      <div className="py-16 text-center border-t border-foreground/10">
                        <Award className="h-8 w-8 text-muted-foreground/20 mx-auto mb-3" />
                        <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-2">No Graduated Projects</p>
                        <p className="text-sm text-muted-foreground">Projects that hit volume targets will appear here after graduating to $SCOUT LP pairing.</p>
                      </div>
                    ) : (
                      <div>
                        {winnersData.map(winner => (
                          <GraduatedCard key={winner.id} winner={winner} onToggleRef={(id, isRef) => toggleWinnerRef.mutate({ id, isReference: isRef })} />
                        ))}
                      </div>
                    )}
                    <div className="border-t border-foreground/10 py-4">
                      <AddWinnerCard onAdd={(data) => createWinner.mutate(data)} isPending={createWinner.isPending} />
                    </div>
                    <div className="border-t border-foreground/10 pt-4 mt-2">
                      <a
                        href="https://tokenmanager.coinbase.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground transition-colors underline"
                        data-testid="link-token-manager"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open Coinbase Token Manager
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "intelligence" && (
              <div className="space-y-0">
                <div className="mb-6">
                  <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Builder Intelligence</h2>
                  <p className="text-sm text-muted-foreground mt-1">Discover, evaluate, and analyze builders across platforms.</p>
                </div>
                <DiscoverBuildersPanel />
                <div className="mt-8 border-t border-foreground/10 pt-6">
                  <AnalyticsIntelligencePanel />
                </div>
              </div>
            )}

            {activeTab === "settings" && (
              <div className="space-y-6">
                <ConfigPanel configData={configData} updateConfig={updateConfig} isAdmin={user?.isAdmin} />

                <div className="border-t border-foreground/10 pt-6">
                  <button
                    onClick={() => setHistoryCollapsed(!historyCollapsed)}
                    className="w-full flex items-center justify-between mb-4 group"
                    aria-expanded={!historyCollapsed}
                    data-testid="button-collapse-activity-log"
                  >
                    <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                      <History className="h-4 w-4" />
                      Activity Log
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">{historyData.length} entries</span>
                      <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${historyCollapsed ? '' : 'rotate-90'}`} />
                    </div>
                  </button>

                  {!historyCollapsed && (
                    <>
                      {loadingHistory ? (
                        <div data-testid="skeleton-history">
                          <SkeletonRow lines={2} />
                          <SkeletonRow lines={2} />
                        </div>
                      ) : historyData.length === 0 ? (
                        <div className="py-8 text-center">
                          <History className="h-6 w-6 text-muted-foreground/20 mx-auto mb-2" />
                          <p className="text-sm text-muted-foreground">No activity logged yet.</p>
                        </div>
                      ) : (
                        <div className={showAllHistory ? '' : 'max-h-[400px] overflow-y-auto'}>
                          {(showAllHistory ? historyData : historyData.slice(0, 20)).map((log, index) => (
                            <div key={log.id} className={`border-t border-foreground/10 py-3 hover:bg-foreground/[0.02] transition-colors ${index % 2 === 1 ? 'bg-foreground/[0.01]' : ''}`} data-testid={`log-${log.id}`}>
                              <div className="flex justify-between items-start mb-1">
                                <p className="text-sm font-medium text-foreground">{log.action}</p>
                                <span className="font-mono text-[10px] text-muted-foreground shrink-0 ml-4">{timeAgo(log.createdAt)}</span>
                              </div>
                              <p className="text-sm text-muted-foreground leading-relaxed break-words">{log.reason}</p>
                            </div>
                          ))}
                          {historyData.length > 20 && (
                            <button
                              onClick={() => setShowAllHistory(!showAllHistory)}
                              className="w-full text-center py-3 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors underline"
                              data-testid="button-toggle-history"
                            >
                              {showAllHistory ? 'Show less' : `Show all ${historyData.length} entries`}
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      </main>
      </div>

      <AlertDialog open={!!deletingScout} onOpenChange={(open) => !open && setDeletingScout(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove <strong>{deletingScout?.project}</strong> by {deletingScout?.author} from the feed. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingScout) {
                  deleteScout.mutate(deletingScout.id, {
                    onSuccess: () => setDeletingScout(null),
                  });
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
              data-testid="button-confirm-delete"
            >
              {deleteScout.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LaunchTokenDialog
        scout={launchingScout}
        onClose={() => setLaunchingScout(null)}
      />
    </div>
  );
}
