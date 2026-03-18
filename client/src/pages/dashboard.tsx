import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip, Legend, ScatterChart, Scatter,
  RadarChart as RechartsRadarChart, Radar as RechartsRadar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis, AreaChart, Area,
} from "recharts";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useAccount, useConnect, useDisconnect, useSwitchChain, useSendTransaction } from "wagmi";
import { base } from "wagmi/chains";
import { parseEther } from "viem";
import { useBuilderCodeSuffix, useTokenBuilderCode } from "@/lib/builder-code";
import { 
  Activity, 
  MessageSquare, 
  Trophy, 
  Settings, 
  History,
  Search,
  Sparkles,
  Zap,
  ArrowUpRight,
  ExternalLink,
  BrainCircuit,
  Circle,
  ThumbsUp,
  Menu,
  X,
  Plus,
  Loader2,
  Pause,
  Play,
  Power,
  User,
  Eye,
  Hash,
  Users,
  Bot,
  LogOut,
  Radar,
  RefreshCw,
  BookOpen,
  ArrowRight,
  Filter,
  Package,
  Send,
  Calendar,
  Brain,
  Target,
  Layers,
  CheckCircle2,
  Clock,
  TrendingUp,
  TrendingDown,
  DollarSign,
  BarChart3,
  Coins,
  Copy,
  MoreVertical,
  Pencil,
  Trash2,
  Save,
  XCircle,
  Compass,
  Globe,
  Database,
  Github,
  FileSearch,
  Rocket,
  CircleDollarSign,
  Award,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeft,
  HelpCircle,
  ChevronRight,
  Wallet,
  Link2,
  Unplug,
  Terminal,
  Shield,
  ChevronDown,
  ChevronUp,
  Camera,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Link } from "wouter";
import type { Scout, Winner, Message, HistoryLog, BuilderReview } from "@shared/schema";

function timeAgo(date: string | Date): string {
  const now = new Date();
  const d = new Date(date);
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatTimestamp(date: string | Date): string {
  const d = new Date(date);
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
}

function SkeletonRow({ lines = 2, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`border-t border-foreground/10 py-5 animate-pulse ${className}`} data-testid="skeleton-row">
      <div className="flex justify-between items-start gap-4">
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-4 w-32 bg-foreground/[0.06]" />
            <div className="h-3 w-16 bg-foreground/[0.04]" />
          </div>
          <div className="h-3 w-24 bg-foreground/[0.04]" />
          {lines >= 2 && <div className="h-3 w-full max-w-md bg-foreground/[0.04]" />}
          {lines >= 3 && <div className="h-3 w-3/4 max-w-sm bg-foreground/[0.04]" />}
        </div>
        <div className="h-6 w-8 bg-foreground/[0.06]" />
      </div>
    </div>
  );
}

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

function WalletButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const [showConnectors, setShowConnectors] = useState(false);
  const isWrongChain = isConnected && chainId !== base.id;

  if (isConnected && address) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={`h-8 flex items-center gap-1.5 px-2 font-mono text-[10px] transition-colors border ${
              isWrongChain
                ? 'text-amber-400 border-amber-400/30 hover:border-amber-400/50'
                : 'text-muted-foreground hover:text-foreground border-foreground/10 hover:border-foreground/20'
            }`}
            data-testid="button-wallet-connected"
          >
            <Wallet className={`h-3 w-3 ${isWrongChain ? 'text-amber-400' : 'text-emerald-400'}`} />
            <span>{address.slice(0, 6)}...{address.slice(-4)}</span>
            {isWrongChain && <span className="text-[9px] text-amber-400">wrong chain</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isWrongChain && (
            <DropdownMenuItem
              onClick={() => switchChain({ chainId: base.id })}
              data-testid="button-switch-base"
            >
              <Link2 className="h-3.5 w-3.5 mr-2" /> Switch to Base
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => { navigator.clipboard.writeText(address); }}
            data-testid="button-copy-address"
          >
            <Copy className="h-3.5 w-3.5 mr-2" /> Copy Address
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => disconnect()} data-testid="button-disconnect-wallet">
            <Unplug className="h-3.5 w-3.5 mr-2" /> Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <DropdownMenu open={showConnectors} onOpenChange={setShowConnectors}>
      <DropdownMenuTrigger asChild>
        <button
          className="h-8 flex items-center gap-1.5 px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
          data-testid="button-connect-wallet"
        >
          <Wallet className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Connect</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {connectors.map((connector) => (
          <DropdownMenuItem
            key={connector.uid}
            onClick={() => { connect({ connector }); setShowConnectors(false); }}
            data-testid={`button-connector-${connector.id}`}
          >
            {connector.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TradeDialog({ tokenAddress, tokenSymbol, open, onOpenChange }: { tokenAddress: string; tokenSymbol: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { address, isConnected, chainId } = useAccount();
  const { switchChain } = useSwitchChain();
  const { connect, connectors } = useConnect();
  const { data: tokenBuilderCode } = useTokenBuilderCode(tokenAddress);
  const activeCode = tokenBuilderCode?.builderCode || undefined;
  const dataSuffix = useBuilderCodeSuffix(activeCode);
  const { sendTransaction, isPending, isSuccess, error, reset } = useSendTransaction();
  const { toast } = useToast();
  const isWrongChain = isConnected && chainId !== base.id;

  const UNISWAP_ROUTER = "0x2626664c2603336E57B271c5C0b26F421741e481" as const;

  const handleTrade = () => {
    if (!isConnected) return;
    if (isWrongChain) {
      switchChain({ chainId: base.id });
      return;
    }

    const swapUrl = `https://app.uniswap.org/swap?outputCurrency=${tokenAddress}&chain=base`;
    window.open(swapUrl, "_blank");

    toast({
      title: "Trade via Uniswap",
      description: "Opened Uniswap with your token pre-selected. Builder Code attribution will apply to transactions made through BuilderScout's integrated swap (coming soon).",
    });
    onOpenChange(false);
  };

  useEffect(() => {
    if (isSuccess) {
      toast({ title: "Transaction Sent", description: "Your swap transaction has been submitted with Builder Code attribution." });
      onOpenChange(false);
      reset();
    }
    if (error) {
      toast({ title: "Transaction Failed", description: error.message.slice(0, 100), variant: "destructive" });
      reset();
    }
  }, [isSuccess, error]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm uppercase tracking-[0.1em]">Trade {tokenSymbol}</DialogTitle>
          <DialogDescription className="text-xs">
            Swap ETH for {tokenSymbol} on Base. {dataSuffix ? "Builder Code attribution is active." : "No Builder Code configured."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Token Address</p>
            <div className="flex items-center gap-2 px-3 py-2 border border-foreground/10 bg-foreground/[0.02]">
              <span className="font-mono text-xs text-muted-foreground truncate">{tokenAddress}</span>
              <button onClick={() => navigator.clipboard.writeText(tokenAddress)} className="text-muted-foreground hover:text-foreground shrink-0">
                <Copy className="h-3 w-3" />
              </button>
            </div>
          </div>

          {dataSuffix && (
            <div className="space-y-2 px-3 py-2 border border-emerald-400/20 bg-emerald-400/5">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 bg-emerald-400 shrink-0" />
                <span className="text-[11px] text-emerald-400/80">ERC-8021 Builder Code attribution active</span>
              </div>
              {tokenBuilderCode && (
                <div className="text-[10px] text-emerald-400/60 font-mono pl-4">
                  {tokenBuilderCode.source === "builder" && tokenBuilderCode.twitterHandle
                    ? `Attributing to @${tokenBuilderCode.twitterHandle} (${tokenBuilderCode.builderCode})`
                    : `Global code: ${tokenBuilderCode.builderCode}`}
                </div>
              )}
            </div>
          )}

          {!isConnected ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Connect a wallet to trade</p>
              <div className="flex flex-wrap gap-2">
                {connectors.map((connector) => (
                  <button
                    key={connector.uid}
                    onClick={() => connect({ connector })}
                    className="px-3 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    data-testid={`button-trade-connector-${connector.id}`}
                  >
                    {connector.name}
                  </button>
                ))}
              </div>
            </div>
          ) : isWrongChain ? (
            <button
              onClick={() => switchChain({ chainId: base.id })}
              className="w-full h-10 text-sm font-mono uppercase tracking-[0.1em] border border-amber-400/30 bg-amber-400/10 text-amber-400 hover:bg-amber-400/20 transition-colors"
              data-testid="button-trade-switch-chain"
            >
              Switch to Base
            </button>
          ) : (
            <button
              onClick={handleTrade}
              disabled={isPending}
              className="w-full h-10 text-sm font-mono uppercase tracking-[0.1em] border border-primary bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
              data-testid="button-trade-execute"
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin inline mr-2" /> : null}
              Trade on Uniswap
            </button>
          )}

          <p className="text-[10px] text-muted-foreground text-center">
            Opens Uniswap with {tokenSymbol} pre-selected on Base
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const VERIFICATION_METHOD_LABELS: Record<string, string> = {
  coinbase_verified_account: "Coinbase",
  self_verification: "Self",
  world_id_human: "World ID",
};

export default function Dashboard() {
  const [chatInput, setChatInput] = useState("");
  const [activeTab, setActiveTab] = useState("feed");
  const [chatMode, setChatMode] = useState<"scout" | "bankr">("scout");
  const [marketSubTab, setMarketSubTab] = useState<"scout-token" | "launches" | "graduated">("scout-token");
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
    mutationFn: async (data: any) => {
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
    mutationFn: async (data: any) => {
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
    onError: (err: any) => {
      toast({ title: "Error", description: err.message || "Failed to start scouting", variant: "destructive" });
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
    onError: (err: any) => {
      toast({ title: "Scan error", description: err.message || "Failed to run scan", variant: "destructive" });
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
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      const scoreMsg = data.score > 0 ? `Score: ${data.score}/100` : "Below threshold — added for manual review";
      toast({ title: `Scouted: ${data.project || "Tweet evaluated"}`, description: scoreMsg });
    },
    onError: (err: any) => {
      toast({ title: "Scout failed", description: err.message || "Could not evaluate tweet", variant: "destructive" });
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

            {/* ========== LIVE FEED ========== */}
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
                      onChange={(e) => setFeedSort(e.target.value as any)}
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

            {/* ========== CHAT (Scout AI + Bankr Agent) ========== */}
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

            {/* ========== MARKET (merged: $SCOUT + Launches + Graduated) ========== */}
            {activeTab === "market" && (
              <div className="space-y-0">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Market</h2>
                    <p className="text-sm text-muted-foreground mt-1">$SCOUT token, active launches, and graduated projects.</p>
                  </div>
                  <div className="flex items-center gap-0 border border-foreground/10">
                    {([
                      { id: "scout-token" as const, label: "$SCOUT" },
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

                {marketSubTab === "scout-token" && <ScoutTokenPanel />}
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

            {/* ========== INTELLIGENCE (merged: Discover + Analytics) ========== */}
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

            {/* ========== SETTINGS (merged: Config + Activity Log) ========== */}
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

function LaunchTokenDialog({ scout, onClose }: { scout: Scout | null; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tokenName, setTokenName] = useState("");
  const [tokenSymbol, setTokenSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [tweetUrl, setTweetUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [feeType, setFeeType] = useState<"x" | "wallet">("x");
  const [feeValue, setFeeValue] = useState("");
  const [simulateResult, setSimulateResult] = useState<any>(null);
  const [deployResult, setDeployResult] = useState<any>(null);

  useEffect(() => {
    if (scout) {
      setTokenName(scout.project || "");
      setTokenSymbol(scout.ticker || "");
      setDescription(scout.description || "");
      setTweetUrl(scout.tweetUrl || "");
      setFeeType("x");
      setFeeValue(scout.author?.replace("@", "") || "");
      setImageUrl("");
      setWebsiteUrl("");
      setSimulateResult(null);
      setDeployResult(null);
    }
  }, [scout]);

  const { data: partnerStatus } = useQuery({
    queryKey: ["/api/bankr/partner-status"],
    queryFn: () => apiRequest("GET", "/api/bankr/partner-status").then(r => r.json()),
  });

  const simulateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bankr/simulate", {
        tokenName,
        tokenSymbol: tokenSymbol || undefined,
        description: description || undefined,
        image: imageUrl || undefined,
        tweetUrl: tweetUrl || undefined,
        websiteUrl: websiteUrl || undefined,
        feeRecipient: { type: feeType, value: feeValue },
      });
      return res.json();
    },
    onSuccess: (data) => {
      setSimulateResult(data);
      toast({ title: "Simulation complete", description: "Review the results below." });
    },
    onError: () => {
      toast({ title: "Simulation failed", description: "Check parameters and try again.", variant: "destructive" });
    },
  });

  const deployMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bankr/deploy", {
        tokenName,
        tokenSymbol: tokenSymbol || undefined,
        description: description || undefined,
        image: imageUrl || undefined,
        tweetUrl: tweetUrl || undefined,
        websiteUrl: websiteUrl || undefined,
        feeRecipient: { type: feeType, value: feeValue },
        scoutId: scout?.id,
      });
      return res.json();
    },
    onSuccess: (data) => {
      setDeployResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Token deployed", description: `${tokenName} is live on Base!` });
    },
    onError: () => {
      toast({ title: "Deploy failed", description: "Something went wrong. Check the logs.", variant: "destructive" });
    },
  });

  const isValid = tokenName.trim() && feeValue.trim();

  return (
    <Dialog open={!!scout} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-mono text-xs uppercase tracking-[0.15em]">Launch Token via Bankr</DialogTitle>
          <DialogDescription>
            Deploy a fair token on Base for {scout?.project} by {scout?.author}. No presale, no insiders.
          </DialogDescription>
        </DialogHeader>

        {!partnerStatus?.configured ? (
          <div className="py-4 text-sm text-muted-foreground" data-testid="launch-not-configured">
            Bankr Partner API is not configured. Add BANKR_PARTNER_KEY to your secrets.
          </div>
        ) : deployResult?.success ? (
          <div className="space-y-4 py-2" data-testid="launch-success">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-500" />
              <span className="font-mono text-sm font-medium">Token Deployed</span>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span className="text-muted-foreground">Token Address</span>
                <span className="font-mono text-[11px] truncate max-w-[250px]">{deployResult.tokenAddress}</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span className="text-muted-foreground">Pool ID</span>
                <span className="font-mono text-[11px] truncate max-w-[250px]">{deployResult.poolId}</span>
              </div>
              {deployResult.txHash && (
                <div className="flex justify-between border-b border-foreground/5 pb-1">
                  <span className="text-muted-foreground">Tx Hash</span>
                  <a
                    href={`https://basescan.org/tx/${deployResult.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[11px] text-primary underline truncate max-w-[250px]"
                  >
                    {deployResult.txHash.slice(0, 10)}...{deployResult.txHash.slice(-8)}
                  </a>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Chain</span>
                <span className="font-mono text-[11px]">{deployResult.chain}</span>
              </div>
            </div>
            <Button onClick={onClose} className="w-full" data-testid="button-launch-done">
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-3">
              <div>
                <Label className="text-xs">Token Name *</Label>
                <Input
                  value={tokenName}
                  onChange={(e) => setTokenName(e.target.value)}
                  placeholder="e.g. Builder Token"
                  className="font-mono text-xs mt-1"
                  data-testid="input-launch-name"
                />
              </div>
              <div>
                <Label className="text-xs">Symbol</Label>
                <Input
                  value={tokenSymbol}
                  onChange={(e) => setTokenSymbol(e.target.value)}
                  placeholder="e.g. BUILD"
                  className="font-mono text-xs mt-1"
                  maxLength={10}
                  data-testid="input-launch-symbol"
                />
              </div>
              <div>
                <Label className="text-xs">Description</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description of the project..."
                  className="font-mono text-xs mt-1 resize-none"
                  rows={2}
                  maxLength={500}
                  data-testid="input-launch-description"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Image URL</Label>
                  <Input
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="font-mono text-xs mt-1"
                    data-testid="input-launch-image"
                  />
                </div>
                <div>
                  <Label className="text-xs">Website URL</Label>
                  <Input
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://..."
                    className="font-mono text-xs mt-1"
                    data-testid="input-launch-website"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Tweet URL</Label>
                <Input
                  value={tweetUrl}
                  onChange={(e) => setTweetUrl(e.target.value)}
                  placeholder="https://x.com/..."
                  className="font-mono text-xs mt-1"
                  data-testid="input-launch-tweet"
                />
              </div>
              <div className="border-t border-foreground/10 pt-3">
                <Label className="text-xs font-medium">Fee Recipient *</Label>
                <p className="text-[10px] text-muted-foreground mb-2">Who receives the builder's share of trading fees</p>
                <div className="flex gap-2 mb-2">
                  <Button
                    variant={feeType === "x" ? "default" : "outline"}
                    size="sm"
                    className="text-[10px] h-6"
                    onClick={() => setFeeType("x")}
                    data-testid="button-fee-type-x"
                  >
                    X Handle
                  </Button>
                  <Button
                    variant={feeType === "wallet" ? "default" : "outline"}
                    size="sm"
                    className="text-[10px] h-6"
                    onClick={() => setFeeType("wallet")}
                    data-testid="button-fee-type-wallet"
                  >
                    Wallet
                  </Button>
                </div>
                <Input
                  value={feeValue}
                  onChange={(e) => setFeeValue(e.target.value)}
                  placeholder={feeType === "x" ? "username (without @)" : "0x..."}
                  className="font-mono text-xs"
                  data-testid="input-launch-fee-value"
                />
              </div>
            </div>

            {simulateResult && (
              <div className="border border-foreground/10 p-3 space-y-2" data-testid="launch-simulate-result">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Simulation Result</p>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Token Address</span>
                  <span className="font-mono text-[11px]">{simulateResult.tokenAddress || "—"}</span>
                </div>
                {simulateResult.feeDistribution && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-muted-foreground mt-1">Fee Distribution</p>
                    {Object.entries(simulateResult.feeDistribution).map(([key, val]: [string, any]) => (
                      <div key={key} className="flex justify-between text-xs">
                        <span className="text-muted-foreground capitalize">{key}</span>
                        <span className="font-mono">{val?.percentage != null ? `${val.percentage}%` : "—"}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => simulateMutation.mutate()}
                disabled={!isValid || simulateMutation.isPending}
                className="flex-1"
                data-testid="button-launch-simulate"
              >
                {simulateMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                Simulate
              </Button>
              <Button
                onClick={() => deployMutation.mutate()}
                disabled={!isValid || deployMutation.isPending}
                className="flex-1"
                data-testid="button-launch-deploy"
              >
                {deployMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Rocket className="w-3 h-3 mr-1" />}
                Deploy
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditScoutForm({ scout, onSave, isPending, onCancel }: { scout: Scout; onSave: (data: Partial<Scout>) => void; isPending: boolean; onCancel: () => void }) {
  const [author, setAuthor] = useState(scout.author);
  const [project, setProject] = useState(scout.project);
  const [ticker, setTicker] = useState(scout.ticker || "");
  const [tokenAddress, setTokenAddress] = useState(scout.tokenAddress || "");
  const [status, setStatus] = useState(scout.status);
  const [volume, setVolume] = useState(scout.volume || "");
  const [description, setDescription] = useState(scout.description);
  const [agentNote, setAgentNote] = useState(scout.agentNote || "");
  const [tweetUrl, setTweetUrl] = useState(scout.tweetUrl || "");
  const [score, setScore] = useState(String(scout.score));

  const handleSubmit = () => {
    onSave({
      author: author.startsWith("@") ? author : `@${author}`,
      project,
      ticker: ticker || null,
      tokenAddress: tokenAddress || null,
      score: parseInt(score) || 0,
      status,
      volume: volume || null,
      description,
      agentNote: agentNote || null,
      tweetUrl: tweetUrl || null,
    });
  };

  return (
    <div className="border-t border-primary/30 py-5 space-y-4" data-testid={`form-edit-scout-${scout.id}`}>
      <div className="flex items-center gap-2 mb-2">
        <Pencil className="h-4 w-4 text-primary" />
        <span className="font-mono text-[10px] uppercase tracking-[0.15em] font-medium">Edit: {scout.project}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Author / X Handle</Label>
          <Input value={author} onChange={(e) => setAuthor(e.target.value)} className="h-9 text-sm" data-testid={`input-edit-author-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Project Name</Label>
          <Input value={project} onChange={(e) => setProject(e.target.value)} className="h-9 text-sm" data-testid={`input-edit-project-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Ticker</Label>
          <Input value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="$TICKER" className="h-9 text-sm" data-testid={`input-edit-ticker-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Token Address</Label>
          <Input value={tokenAddress} onChange={(e) => setTokenAddress(e.target.value)} placeholder="0x..." className="h-9 text-sm font-mono" data-testid={`input-edit-token-address-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Input value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 text-sm" data-testid={`input-edit-status-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Volume</Label>
          <Input value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="$125k" className="h-9 text-sm" data-testid={`input-edit-volume-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Score (0-100)</Label>
          <Input type="number" value={score} onChange={(e) => setScore(e.target.value)} className="h-9 text-sm" min="0" max="100" data-testid={`input-edit-score-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Tweet URL</Label>
          <Input value={tweetUrl} onChange={(e) => setTweetUrl(e.target.value)} placeholder="https://x.com/..." className="h-9 text-sm" data-testid={`input-edit-tweet-url-${scout.id}`} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Description</Label>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} className="text-sm min-h-[60px]" data-testid={`input-edit-description-${scout.id}`} />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Notes</Label>
        <Textarea value={agentNote} onChange={(e) => setAgentNote(e.target.value)} className="text-sm min-h-[60px]" data-testid={`input-edit-notes-${scout.id}`} />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button onClick={handleSubmit} disabled={isPending || !project || !description} size="sm" className="gap-2" data-testid={`button-save-edit-${scout.id}`}>
          {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Changes
        </Button>
        <Button onClick={onCancel} variant="ghost" size="sm" data-testid={`button-cancel-edit-${scout.id}`}>
          <XCircle className="h-3.5 w-3.5 mr-1.5" /> Cancel
        </Button>
      </div>
    </div>
  );
}

function VestingStatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    pending: { label: "Pending", className: "text-muted-foreground bg-foreground/5" },
    submitted: { label: "Submitted", className: "text-yellow-400 bg-yellow-400/10" },
    active: { label: "Active", className: "text-emerald-400 bg-emerald-400/10" },
    completed: { label: "Completed", className: "text-blue-400 bg-blue-400/10" },
  };
  const c = config[status] || config.pending;
  return <span className={`font-mono text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 ${c.className}`}>{c.label}</span>;
}

function AirdropStatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    none: { label: "None", className: "text-muted-foreground bg-foreground/5" },
    planned: { label: "Planned", className: "text-yellow-400 bg-yellow-400/10" },
    distributed: { label: "Distributed", className: "text-emerald-400 bg-emerald-400/10" },
  };
  const c = config[status] || config.none;
  return <span className={`font-mono text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 ${c.className}`}>{c.label}</span>;
}

function GraduatedCard({ winner, onToggleRef }: { winner: Winner; onToggleRef: (id: number, isRef: boolean) => void }) {
  const queryClient = useQueryClient();
  const updateTokenManager = useMutation({
    mutationFn: async (data: { vestingStatus?: string; airdropStatus?: string; tokenManagerUrl?: string }) => {
      const res = await apiRequest("PATCH", `/api/winners/${winner.id}/token-manager`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/winners"] });
    },
  });

  const vestingOptions = ["pending", "submitted", "active", "completed"];
  const airdropOptions = ["none", "planned", "distributed"];
  const currentVestingIdx = vestingOptions.indexOf(winner.vestingStatus || "pending");
  const currentAirdropIdx = airdropOptions.indexOf(winner.airdropStatus || "none");

  return (
    <div className={`border-t border-foreground/10 py-5 hover:bg-foreground/[0.02] transition-colors ${winner.isReference ? 'bg-primary/5 -mx-4 px-4' : ''}`} data-testid={`card-winner-${winner.id}`}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-3 mb-1">
            <span className="font-semibold">{winner.name}</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary">{winner.ticker}</span>
            {winner.isReference && <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary font-medium">Reference</span>}
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-muted-foreground">
            <span>{winner.author}</span>
            {winner.tokenAddress && (
              <>
                <span className="text-foreground/20">|</span>
                <span className="font-mono">{winner.tokenAddress.slice(0, 6)}...{winner.tokenAddress.slice(-4)}</span>
              </>
            )}
            {winner.volumeAtGraduation && (
              <>
                <span className="text-foreground/20">|</span>
                <span>Vol: {winner.volumeAtGraduation}</span>
              </>
            )}
            {winner.graduatedAt && (
              <>
                <span className="text-foreground/20">|</span>
                <span>{new Date(winner.graduatedAt).toLocaleDateString()}</span>
              </>
            )}
          </div>
        </div>
        <button
          className={`font-mono text-[10px] uppercase tracking-[0.1em] shrink-0 transition-colors ${winner.isReference ? 'text-primary font-medium' : 'text-muted-foreground hover:text-foreground underline'}`}
          onClick={() => onToggleRef(winner.id, !winner.isReference)}
          data-testid={`button-toggle-ref-${winner.id}`}
        >
          {winner.isReference ? "Reference" : "Set Ref"}
        </button>
      </div>

      {winner.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {winner.tags.map(tag => (
            <span key={tag} className="font-mono text-[10px] text-muted-foreground">{tag}</span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 mt-3">
        <div className="flex items-center gap-2" data-testid={`vesting-status-${winner.id}`}>
          <Package className="h-3 w-3 text-muted-foreground" />
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mr-1">Vesting:</span>
          <VestingStatusBadge status={winner.vestingStatus || "pending"} />
          {currentVestingIdx < vestingOptions.length - 1 && (
            <button
              className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
              onClick={() => updateTokenManager.mutate({ vestingStatus: vestingOptions[currentVestingIdx + 1] })}
              disabled={updateTokenManager.isPending}
              data-testid={`button-advance-vesting-${winner.id}`}
            >
              {updateTokenManager.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowRight className="h-3 w-3" />}
            </button>
          )}
        </div>

        <span className="text-foreground/10">|</span>

        <div className="flex items-center gap-2" data-testid={`airdrop-status-${winner.id}`}>
          <Send className="h-3 w-3 text-muted-foreground" />
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mr-1">Airdrop:</span>
          <AirdropStatusBadge status={winner.airdropStatus || "none"} />
          {currentAirdropIdx < airdropOptions.length - 1 && (
            <button
              className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
              onClick={() => updateTokenManager.mutate({ airdropStatus: airdropOptions[currentAirdropIdx + 1] })}
              disabled={updateTokenManager.isPending}
              data-testid={`button-advance-airdrop-${winner.id}`}
            >
              {updateTokenManager.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowRight className="h-3 w-3" />}
            </button>
          )}
        </div>

        <span className="text-foreground/10">|</span>

        <a
          href={winner.tokenManagerUrl || "https://tokenmanager.coinbase.com"}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline"
          data-testid={`link-token-manager-${winner.id}`}
        >
          <ExternalLink className="h-3 w-3" />
          Token Manager
        </a>
      </div>
    </div>
  );
}

function AddWinnerCard({ onAdd, isPending }: { onAdd: (data: any) => void; isPending: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [ticker, setTicker] = useState("");
  const [tags, setTags] = useState("");
  const [tokenAddress, setTokenAddress] = useState("");
  const [volumeAtGraduation, setVolumeAtGraduation] = useState("");

  const handleSubmit = () => {
    if (!name || !author || !ticker) return;
    onAdd({
      name,
      author,
      ticker,
      tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      isReference: false,
      ...(tokenAddress && { tokenAddress }),
      ...(volumeAtGraduation && { volumeAtGraduation }),
      graduatedAt: new Date(),
    });
    setName(""); setAuthor(""); setTicker(""); setTags(""); setTokenAddress(""); setVolumeAtGraduation("");
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <button className="w-full text-left font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline" onClick={() => setIsOpen(true)} data-testid="button-add-winner">
        + Add Graduated Project
      </button>
    );
  }

  return (
    <div className="border border-foreground/10 p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Input placeholder="Project Name" value={name} onChange={(e) => setName(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-name" />
        <Input placeholder="@author" value={author} onChange={(e) => setAuthor(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-author" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input placeholder="$TICKER" value={ticker} onChange={(e) => setTicker(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-ticker" />
        <Input placeholder="0x... Token Address" value={tokenAddress} onChange={(e) => setTokenAddress(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-token-address" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input placeholder="Tags (comma separated)" value={tags} onChange={(e) => setTags(e.target.value)} className="h-9 text-sm" data-testid="input-winner-tags" />
        <Input placeholder="Volume at graduation" value={volumeAtGraduation} onChange={(e) => setVolumeAtGraduation(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-volume" />
      </div>
      <div className="flex gap-2">
        <Button size="sm" className="flex-1 h-8 text-xs font-mono uppercase tracking-[0.1em]" onClick={handleSubmit} disabled={isPending} data-testid="button-submit-winner">
          {isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
        </Button>
        <button className="h-8 text-xs font-mono uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline px-3" onClick={() => setIsOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}

function ConfigPanel({ configData, updateConfig, isAdmin }: { configData: Record<string, string>; updateConfig: any; isAdmin?: boolean }) {
  const [threshold, setThreshold] = useState(parseInt(configData.minThreshold || "85"));
  const [maxLaunches, setMaxLaunches] = useState(parseInt(configData.maxDailyLaunches || "5"));
  const [frequency, setFrequency] = useState(configData.scoutFrequency || "6h");
  const [autoLaunch, setAutoLaunch] = useState(configData.autoLaunch !== "false");
  const [autoCollab, setAutoCollab] = useState(configData.autoCollabDM !== "false");
  const [manualApproval, setManualApproval] = useState(configData.requireApproval === "true");

  const [xHandle, setXHandle] = useState(configData.xHandle || "");
  const [studioName, setStudioName] = useState(configData.studioName || "Zeno");
  const [studioBio, setStudioBio] = useState(configData.studioBio || "");

  const [watchAccounts, setWatchAccounts] = useState(configData.watchAccounts || "");
  const [keywords, setKeywords] = useState(configData.keywords || "");
  const [followerNetworks, setFollowerNetworks] = useState(configData.followerNetworks || "");

  const [aiModel, setAiModel] = useState(configData.aiModel || "grok-4-1-fast");
  const [builderCode, setBuilderCode] = useState(configData.builderCode || "bc_h8a7i5lp");
  const [poolWalletAddress, setPoolWalletAddress] = useState(configData.poolWalletAddress || "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2");
  const [poolPositionTokenIds, setPoolPositionTokenIds] = useState(configData.poolPositionTokenIds || "");

  useEffect(() => {
    setThreshold(parseInt(configData.minThreshold || "85"));
    setMaxLaunches(parseInt(configData.maxDailyLaunches || "5"));
    setFrequency(configData.scoutFrequency || "6h");
    setAutoLaunch(configData.autoLaunch !== "false");
    setAutoCollab(configData.autoCollabDM !== "false");
    setManualApproval(configData.requireApproval === "true");
    setXHandle(configData.xHandle || "");
    setStudioName(configData.studioName || "Zeno");
    setStudioBio(configData.studioBio || "");
    setWatchAccounts(configData.watchAccounts || "");
    setKeywords(configData.keywords || "");
    setFollowerNetworks(configData.followerNetworks || "");
    setAiModel(configData.aiModel || "grok-4-1-fast");
    setBuilderCode(configData.builderCode || "bc_h8a7i5lp");
    setPoolWalletAddress(configData.poolWalletAddress || "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2");
    setPoolPositionTokenIds(configData.poolPositionTokenIds || "");
  }, [configData]);

  const handleSave = () => {
    updateConfig.mutate({
      minThreshold: String(threshold),
      maxDailyLaunches: String(maxLaunches),
      scoutFrequency: frequency,
      autoLaunch: String(autoLaunch),
      autoCollabDM: String(autoCollab),
      requireApproval: String(manualApproval),
      xHandle,
      studioName,
      studioBio,
      watchAccounts,
      keywords,
      followerNetworks,
      aiModel,
      builderCode,
      poolWalletAddress,
      poolPositionTokenIds,
    });
  };

  const AI_MODELS = [
    { value: "grok-4-1-fast", label: "Grok 4.1 Fast", desc: "Latest frontier model, 2M context" },
    { value: "grok-4", label: "Grok 4", desc: "Flagship, most intelligent" },
    { value: "grok-3", label: "Grok 3", desc: "Superior reasoning" },
    { value: "grok-3-mini-fast", label: "Grok 3 Mini Fast", desc: "Budget-friendly, fast" },
  ];

  const hasUnsavedChanges = useMemo(() => {
    return (
      String(threshold) !== (configData.minThreshold || "85") ||
      String(maxLaunches) !== (configData.maxDailyLaunches || "5") ||
      frequency !== (configData.scoutFrequency || "6h") ||
      String(autoLaunch) !== (configData.autoLaunch !== "false" ? "true" : "false") ||
      String(autoCollab) !== (configData.autoCollabDM !== "false" ? "true" : "false") ||
      String(manualApproval) !== (configData.requireApproval === "true" ? "true" : "false") ||
      xHandle !== (configData.xHandle || "") ||
      studioName !== (configData.studioName || "Zeno") ||
      studioBio !== (configData.studioBio || "") ||
      watchAccounts !== (configData.watchAccounts || "") ||
      keywords !== (configData.keywords || "") ||
      followerNetworks !== (configData.followerNetworks || "") ||
      aiModel !== (configData.aiModel || "grok-4-1-fast") ||
      builderCode !== (configData.builderCode || "bc_h8a7i5lp") ||
      poolWalletAddress !== (configData.poolWalletAddress || "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2") ||
      poolPositionTokenIds !== (configData.poolPositionTokenIds || "")
    );
  }, [threshold, maxLaunches, frequency, autoLaunch, autoCollab, manualApproval, xHandle, studioName, studioBio, watchAccounts, keywords, followerNetworks, aiModel, builderCode, poolWalletAddress, poolPositionTokenIds, configData]);

  const configSections = [
    { id: "identity", label: "Identity" },
    { id: "targets", label: "Targets" },
    { id: "engine", label: "Engine" },
    { id: "ai-model", label: "AI Model" },
    { id: "behavior", label: "Behavior" },
    { id: "onchain", label: "Onchain" },
    { id: "signals", label: "Signals" },
    { id: "pools", label: "Pools" },
  ];
  if (isAdmin) configSections.push({ id: "users", label: "Users" });

  const scrollToSection = (id: string) => {
    document.getElementById(`config-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Settings</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Changes take effect on the next cycle.
            {hasUnsavedChanges && (
              <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.1em] text-primary">Unsaved changes</span>
            )}
          </p>
        </div>
      </div>

      <div className="sticky top-0 z-10 bg-background border-b border-foreground/10 -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8">
        <div className="flex items-center gap-0 overflow-x-auto scrollbar-none">
          {configSections.map((s) => (
            <button
              key={s.id}
              onClick={() => scrollToSection(s.id)}
              className="px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
              data-testid={`config-nav-${s.id}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      
      <div className="max-w-4xl space-y-0">

        <div id="config-identity" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Identity</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-sm">Your X Handle</Label>
              <Input 
                value={xHandle} 
                onChange={(e) => setXHandle(e.target.value)} 
                placeholder="@yourhandle" 
                className="h-9 text-sm font-mono" 
                data-testid="input-x-handle" 
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Studio Name</Label>
              <Input 
                value={studioName} 
                onChange={(e) => setStudioName(e.target.value)} 
                placeholder="Zeno" 
                className="h-9 text-sm font-mono" 
                data-testid="input-studio-name" 
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Bio / Context</Label>
              <Input 
                value={studioBio} 
                onChange={(e) => setStudioBio(e.target.value)} 
                placeholder="Web3 venture studio on Base" 
                className="h-9 text-sm" 
                data-testid="input-studio-bio" 
              />
            </div>
          </div>
        </div>

        <div id="config-targets" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Scouting Targets</p>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-sm">Accounts to Watch</Label>
              <Textarea 
                value={watchAccounts} 
                onChange={(e) => setWatchAccounts(e.target.value)} 
                placeholder="@account1, @account2, @account3..."
                className="text-sm min-h-[60px] resize-none font-mono"
                data-testid="input-watch-accounts"
              />
              <p className="text-xs text-muted-foreground">Comma-separated X handles to monitor for new projects.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Keywords & Hashtags</Label>
              <Textarea 
                value={keywords} 
                onChange={(e) => setKeywords(e.target.value)} 
                placeholder="#AI, #Base, #agents, open-source, launched..."
                className="text-sm min-h-[60px] resize-none font-mono"
                data-testid="input-keywords"
              />
              <p className="text-xs text-muted-foreground">Comma-separated keywords and hashtags to track in posts.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Follower Networks</Label>
              <Textarea 
                value={followerNetworks} 
                onChange={(e) => setFollowerNetworks(e.target.value)} 
                placeholder="@influencer1, @influencer2..."
                className="text-sm min-h-[60px] resize-none font-mono"
                data-testid="input-follower-networks"
              />
              <p className="text-xs text-muted-foreground">Scan followers of these accounts for builder activity.</p>
            </div>
          </div>
        </div>

        <div id="config-engine" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Scouting Engine</p>
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="flex justify-between">
                <Label className="text-sm">Minimum Score Threshold</Label>
                <span className="font-mono text-sm font-bold" data-testid="text-threshold">{threshold}</span>
              </div>
              <Slider value={[threshold]} onValueChange={([v]) => setThreshold(v)} max={100} step={1} className="py-2" data-testid="slider-threshold" />
            </div>
            <div className="space-y-4">
              <div className="flex justify-between">
                <Label className="text-sm">Max Daily Launches</Label>
                <span className="font-mono text-sm font-bold" data-testid="text-max-launches">{maxLaunches}</span>
              </div>
              <Slider value={[maxLaunches]} onValueChange={([v]) => setMaxLaunches(v)} max={20} step={1} className="py-2" data-testid="slider-max-launches" />
            </div>
            <div className="space-y-3">
              <Label className="text-sm">Scout Frequency</Label>
              <div className="flex gap-2">
                {["6h", "12h", "24h"].map(f => (
                  <button 
                    key={f} 
                    className={`flex-1 h-9 border font-mono text-xs uppercase tracking-[0.1em] transition-colors ${
                      frequency === f 
                        ? 'border-primary bg-primary text-primary-foreground' 
                        : 'border-foreground/10 text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => setFrequency(f)}
                    data-testid={`button-freq-${f}`}
                  >
                    Every {f}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 md:gap-8">
          <div id="config-ai-model" className="border-t border-foreground/10 py-6 scroll-mt-20">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">AI Model</p>
            <div className="space-y-2">
              {AI_MODELS.map(m => (
                <button
                  key={m.value}
                  onClick={() => setAiModel(m.value)}
                  className={`w-full text-left p-3 border transition-colors ${
                    aiModel === m.value 
                      ? 'border-primary bg-primary/5' 
                      : 'border-foreground/10 hover:border-foreground/20'
                  }`}
                  data-testid={`button-model-${m.value}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{m.label}</span>
                    {aiModel === m.value && (
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary">Active</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">{m.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div id="config-behavior" className="border-t border-foreground/10 py-6 scroll-mt-20">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Public Behavior</p>
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Auto-Launch Reply</Label>
                  <p className="text-xs text-muted-foreground">Reply directly using @bankrbot</p>
                </div>
                <Switch checked={autoLaunch} onCheckedChange={setAutoLaunch} data-testid="switch-auto-launch" />
              </div>
              <div className="border-t border-foreground/10" />
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Auto-Collab DMs</Label>
                  <p className="text-xs text-muted-foreground">Warm private DM after launch</p>
                </div>
                <Switch checked={autoCollab} onCheckedChange={setAutoCollab} data-testid="switch-auto-collab" />
              </div>
              <div className="border-t border-foreground/10" />
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Require Manual Approval</Label>
                  <p className="text-xs text-muted-foreground">Review before launching</p>
                </div>
                <Switch checked={manualApproval} onCheckedChange={setManualApproval} data-testid="switch-manual-approval" />
              </div>
            </div>
          </div>

          <OnchainSection builderCode={builderCode} setBuilderCode={setBuilderCode} />
        </div>

        <BankrSignalsSection />

        <div id="config-pools" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Platform Pools — Uniswap v4 LP Positions</p>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-sm">Pool Wallet Address</Label>
              <p className="text-xs text-muted-foreground mb-2">
                The wallet that holds the platform's Uniswap v4 LP position NFTs for SCOUT pairs.
              </p>
              <Input
                value={poolWalletAddress}
                onChange={(e) => setPoolWalletAddress(e.target.value)}
                placeholder="0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2"
                className="h-9 text-sm font-mono max-w-lg"
                data-testid="input-pool-wallet-address"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Position Token IDs</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Comma-separated Uniswap v4 position NFT token IDs held by the pool wallet. These are displayed on the public SCOUT analytics page.
              </p>
              <Input
                value={poolPositionTokenIds}
                onChange={(e) => setPoolPositionTokenIds(e.target.value)}
                placeholder="1987741,1980268,..."
                className="h-9 text-sm font-mono max-w-lg"
                data-testid="input-pool-position-token-ids"
              />
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Find token IDs on{" "}
                <a
                  href={`https://app.uniswap.org/positions?chain=base&address=${poolWalletAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline inline-flex items-center gap-1"
                >
                  Uniswap Positions <ExternalLink className="h-3 w-3" />
                </a>
                <span className="mx-2 text-foreground/20">|</span>
                <a
                  href={`https://base.blockscout.com/address/${poolWalletAddress}?tab=tokens_nfts`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground hover:underline inline-flex items-center gap-1"
                >
                  View on Blockscout <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            </div>
          </div>
        </div>

      </div>

      <div className={`sticky bottom-0 z-10 max-w-4xl border-t border-foreground/10 pt-4 pb-4 bg-background transition-all ${hasUnsavedChanges ? 'border-t-primary/50' : ''}`}>
        <button className={`w-full h-10 text-sm font-mono uppercase tracking-[0.1em] border transition-colors ${hasUnsavedChanges ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90' : 'border-foreground/10 bg-foreground/5 text-muted-foreground'}`} onClick={handleSave} disabled={updateConfig.isPending || !hasUnsavedChanges} data-testid="button-save-config">
          {updateConfig.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin inline mr-2" /> : null}
          {hasUnsavedChanges ? "Save All Settings" : "All Saved"}
        </button>
      </div>

      {isAdmin && <div id="config-users" className="scroll-mt-20"><UserManagement /></div>}
    </div>
  );
}

function OnchainSection({ builderCode, setBuilderCode }: { builderCode: string; setBuilderCode: (v: string) => void }) {
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();

  return (
    <div id="config-onchain" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Onchain — Base Builder Codes</p>
      <div className="space-y-5">
        <div className="space-y-2">
          <Label className="text-sm">Builder Code</Label>
          <p className="text-xs text-muted-foreground mb-2">
            Your ERC-8021 Builder Code from Base. Every transaction BuilderScout facilitates will carry this attribution suffix, earning rewards and visibility on base.dev.
          </p>
          <Input
            value={builderCode}
            onChange={(e) => setBuilderCode(e.target.value)}
            placeholder="bc_h8a7i5lp"
            className="h-9 text-sm font-mono max-w-md"
            data-testid="input-builder-code"
          />
          <p className="text-[11px] text-muted-foreground mt-1.5">
            <a
              href="https://base.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline inline-flex items-center gap-1"
            >
              Get your code at base.dev <ExternalLink className="h-3 w-3" />
            </a>
            <span className="mx-2 text-foreground/20">|</span>
            <a
              href="https://docs.base.org/base-chain/builder-codes/builder-codes"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground hover:underline inline-flex items-center gap-1"
            >
              Learn more <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>

        <div className="border-t border-foreground/10 pt-5">
          <Label className="text-sm">Connected Wallet</Label>
          <p className="text-xs text-muted-foreground mb-3">
            Connect a wallet to enable onchain transactions with Builder Code attribution.
          </p>
          {isConnected && address ? (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-2 border border-foreground/10 bg-foreground/[0.02] font-mono text-sm">
                <div className="h-2 w-2 bg-emerald-400" />
                <span>{address.slice(0, 6)}...{address.slice(-4)}</span>
                <span className="text-[10px] text-muted-foreground ml-1">Base</span>
              </div>
              <button
                onClick={() => disconnect()}
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                data-testid="button-settings-disconnect"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {connectors.map((connector) => (
                <button
                  key={connector.uid}
                  onClick={() => connect({ connector })}
                  className="px-3 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                  data-testid={`button-settings-connector-${connector.id}`}
                >
                  {connector.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {builderCode && (
          <div className="border-t border-foreground/10 pt-5">
            <Label className="text-sm">Attribution Status</Label>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-2 w-2 bg-emerald-400" />
              <span className="text-sm text-muted-foreground">
                Builder Code <span className="font-mono text-foreground">"{builderCode}"</span> will be appended to all transactions
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              <a
                href="https://base.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground hover:underline inline-flex items-center gap-1"
              >
                View attribution stats on base.dev <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function BankrSignalsSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: signalsStatus, isLoading, isError } = useQuery<{ registered: boolean; wallet: string | null; error?: string }>({
    queryKey: ["/api/bankr/signals-status"],
    queryFn: () => apiRequest("GET", "/api/bankr/signals-status").then(r => r.json()),
    retry: false,
  });

  const registerMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bankr/signals-register");
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/bankr/signals-status"] });
      toast({ title: "Registered as signal provider", description: data.message });
    },
    onError: (err: any) => {
      toast({ title: "Registration failed", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div id="config-signals" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Bankr Signals — Verified Trading Signals</p>
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Publish token launches as transaction-verified trading signals on Bankr Signals. Other agents and traders can subscribe to BuilderScout's launch feed with on-chain verified track records.
        </p>

        <div className="flex items-center gap-3">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Checking status...</span>
            </div>
          ) : isError ? (
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 bg-red-400" />
              <span className="text-sm text-muted-foreground">
                Unable to check status — Bankr API may not be configured
              </span>
            </div>
          ) : signalsStatus?.registered ? (
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 bg-emerald-400" />
              <span className="text-sm text-muted-foreground">
                Registered as signal provider
              </span>
              {signalsStatus.wallet && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  ({signalsStatus.wallet.slice(0, 6)}...{signalsStatus.wallet.slice(-4)})
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 bg-amber-400" />
                <span className="text-sm text-muted-foreground">Not registered</span>
              </div>
              <button
                onClick={() => registerMutation.mutate()}
                disabled={registerMutation.isPending}
                className="px-4 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                data-testid="button-register-signals"
              >
                {registerMutation.isPending ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> Registering...</span>
                ) : (
                  "Register as Signal Provider"
                )}
              </button>
            </div>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground">
          Once registered, token launches will automatically be published as verified signals.{" "}
          <a
            href="https://bankrsignals.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline inline-flex items-center gap-1"
          >
            View Dashboard <ExternalLink className="h-3 w-3" />
          </a>
        </p>
      </div>
    </div>
  );
}

function UserManagement() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [makeAdmin, setMakeAdmin] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  type ManagedUser = {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    isAdmin: boolean;
    createdAt: string | null;
  };

  const { data: managedUsers = [], isLoading } = useQuery<ManagedUser[]>({
    queryKey: ["/api/admin/users"],
  });

  const createUser = useMutation({
    mutationFn: async (data: { email: string; password: string; firstName?: string; lastName?: string; isAdmin?: boolean }) => {
      const res = await apiRequest("POST", "/api/admin/users", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      setEmail(""); setPassword(""); setFirstName(""); setLastName(""); setMakeAdmin(false); setShowForm(false);
      toast({ title: "User created" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const toggleAdmin = useMutation({
    mutationFn: async ({ id, isAdmin }: { id: string; isAdmin: boolean }) => {
      const res = await apiRequest("PATCH", `/api/admin/users/${id}`, { isAdmin });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "User updated" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteUser = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/users/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "User deleted" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="max-w-4xl mt-8 border-t border-foreground/10 pt-6">
      <div className="flex items-center justify-between mb-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">User Management</p>
        <button
          className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline"
          onClick={() => setShowForm(!showForm)}
          data-testid="button-toggle-add-user"
        >
          {showForm ? "Cancel" : "Add User"}
        </button>
      </div>
      <div className="space-y-4">
          {showForm && (
            <div className="p-4 border border-foreground/10 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-sm">First name</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="John" className="h-9 text-sm font-mono" data-testid="input-new-user-first" />
                </div>
                <div className="space-y-1">
                  <Label className="text-sm">Last name</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Doe" className="h-9 text-sm font-mono" data-testid="input-new-user-last" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-sm">Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" className="h-9 text-sm font-mono" required data-testid="input-new-user-email" />
              </div>
              <div className="space-y-1">
                <Label className="text-sm">Password</Label>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" className="h-9 text-sm" required data-testid="input-new-user-password" />
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2">
                  <Switch checked={makeAdmin} onCheckedChange={setMakeAdmin} data-testid="switch-new-user-admin" />
                  <Label className="text-sm">Make admin</Label>
                </div>
                <Button
                  size="sm"
                  onClick={() => createUser.mutate({ email, password, firstName: firstName || undefined, lastName: lastName || undefined, isAdmin: makeAdmin })}
                  disabled={!email || !password || createUser.isPending}
                  data-testid="button-create-user"
                >
                  {createUser.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                  Create User
                </Button>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div>
              {managedUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-3 border-t border-foreground/10" data-testid={`row-user-${u.id}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">{u.email}</span>
                      {u.isAdmin && <Badge variant="default" className="text-[10px] h-5 px-1.5">Admin</Badge>}
                    </div>
                    {(u.firstName || u.lastName) && (
                      <p className="text-xs text-muted-foreground truncate">{[u.firstName, u.lastName].filter(Boolean).join(" ")}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 ml-3 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => toggleAdmin.mutate({ id: u.id, isAdmin: !u.isAdmin })}
                      data-testid={`button-toggle-admin-${u.id}`}
                    >
                      {u.isAdmin ? "Remove Admin" : "Make Admin"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      onClick={() => deleteUser.mutate(u.id)}
                      data-testid={`button-delete-user-${u.id}`}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
              {managedUsers.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">No users found.</p>
              )}
            </div>
          )}
      </div>
    </div>
  );
}

function AddProjectForm({ onAdd, isPending, onCancel }: { onAdd: (data: any) => void; isPending: boolean; onCancel: () => void }) {
  const [author, setAuthor] = useState("");
  const [project, setProject] = useState("");
  const [ticker, setTicker] = useState("");
  const [tokenAddress, setTokenAddress] = useState("");
  const [status, setStatus] = useState("Live");
  const [volume, setVolume] = useState("");
  const [description, setDescription] = useState("");
  const [agentNote, setAgentNote] = useState("");
  const [tweetUrl, setTweetUrl] = useState("");
  const [score, setScore] = useState("0");

  const handleSubmit = () => {
    if (!author || !project || !description) return;
    onAdd({
      type: "launch",
      author: author.startsWith("@") ? author : `@${author}`,
      project,
      ticker: ticker || null,
      tokenAddress: tokenAddress || null,
      score: parseInt(score) || 0,
      status,
      volume: volume || null,
      description,
      agentNote: agentNote || null,
      tweetUrl: tweetUrl || null,
    });
  };

  return (
    <div className="border-t border-primary/20 py-5 space-y-4" data-testid="form-add-project">
      <div className="flex items-center gap-2 mb-2">
        <Plus className="h-4 w-4 text-primary" />
        <span className="font-mono text-[10px] uppercase tracking-[0.15em] font-medium">Add Launched Project</span>
        <span className="text-xs text-muted-foreground ml-2">Add a project that already has a token launched.</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Author / X Handle *</Label>
          <Input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="@builder" className="h-9 text-sm" data-testid="input-add-author" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Project Name *</Label>
          <Input value={project} onChange={(e) => setProject(e.target.value)} placeholder="Project Name" className="h-9 text-sm" data-testid="input-add-project" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Ticker</Label>
          <Input value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="$TICKER" className="h-9 text-sm" data-testid="input-add-ticker" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Token Address</Label>
          <Input value={tokenAddress} onChange={(e) => setTokenAddress(e.target.value)} placeholder="0x..." className="h-9 text-sm font-mono" data-testid="input-add-token-address" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Input value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Live" className="h-9 text-sm" data-testid="input-add-status" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Volume</Label>
          <Input value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="$125k" className="h-9 text-sm" data-testid="input-add-volume" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Score (0-100)</Label>
          <Input type="number" value={score} onChange={(e) => setScore(e.target.value)} placeholder="0" className="h-9 text-sm" min="0" max="100" data-testid="input-add-score" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Tweet URL</Label>
          <Input value={tweetUrl} onChange={(e) => setTweetUrl(e.target.value)} placeholder="https://x.com/..." className="h-9 text-sm" data-testid="input-add-tweet-url" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Description *</Label>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does this project do?" className="text-sm min-h-[60px]" data-testid="input-add-description" />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Notes</Label>
        <Textarea value={agentNote} onChange={(e) => setAgentNote(e.target.value)} placeholder="Any additional notes..." className="text-sm min-h-[60px]" data-testid="input-add-notes" />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button onClick={handleSubmit} disabled={isPending || !author || !project || !description} size="sm" className="gap-2" data-testid="button-submit-project">
          {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Add to Feed
        </Button>
        <Button onClick={onCancel} variant="ghost" size="sm" data-testid="button-cancel-add-project">Cancel</Button>
      </div>
    </div>
  );
}

interface TokenData {
  scoutId: number;
  project: string;
  ticker: string | null;
  tokenAddress: string;
  author: string;
  pair: {
    chainId: string;
    dexId: string;
    pairAddress: string;
    url: string;
    baseToken: { address: string; name: string; symbol: string };
    priceUsd: string | null;
    volume: { h1: number | null; h6: number | null; h24: number | null };
    priceChange: { h1: number | null; h6: number | null; h24: number | null };
    liquidity: { usd: number | null };
    fdv: number | null;
    marketCap: number | null;
    txns: { h1: { buys: number; sells: number }; h24: { buys: number; sells: number } };
  } | null;
}

function formatUsd(val: number | null | undefined): string {
  if (val == null) return "—";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

function formatPrice(val: string | null | undefined): string {
  if (!val) return "—";
  const num = parseFloat(val);
  if (num < 0.0001) return `$${num.toExponential(2)}`;
  if (num < 1) return `$${num.toFixed(6)}`;
  return `$${num.toFixed(2)}`;
}

function PriceChange({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground text-xs">—</span>;
  const isPositive = value >= 0;
  return (
    <span className={`text-xs font-medium flex items-center gap-0.5 ${isPositive ? "text-green-600" : "text-red-600"}`}>
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {isPositive ? "+" : ""}{value.toFixed(1)}%
    </span>
  );
}

function TokenDashboard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: tokens = [], isLoading } = useQuery<TokenData[]>({
    queryKey: ["/api/dex/tokens-bulk"],
    refetchInterval: 60000,
  });

  const [editingTokenId, setEditingTokenId] = useState<number | null>(null);
  const [deletingToken, setDeletingToken] = useState<TokenData | null>(null);
  const [tradingToken, setTradingToken] = useState<{ address: string; symbol: string } | null>(null);

  const { data: scouts = [] } = useQuery<Scout[]>({
    queryKey: ["/api/scouts"],
  });

  const updateScout = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: any }) => {
      const res = await apiRequest("PATCH", `/api/scouts/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dex/tokens-bulk"] });
      toast({ title: "Updated", description: "Token has been updated." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update token.", variant: "destructive" });
    },
  });

  const deleteScout = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/scouts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dex/tokens-bulk"] });
      toast({ title: "Removed", description: "Token has been removed." });
    },
    onError: () => {
      setDeletingToken(null);
      toast({ title: "Error", description: "Failed to remove token.", variant: "destructive" });
    },
  });

  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    toast({ title: "Copied", description: "Token address copied to clipboard." });
  };

  const tokensWithPairs = tokens.filter(t => t.pair);
  const tokensWithoutPairs = tokens.filter(t => !t.pair);

  const totalMarketCap = tokensWithPairs.reduce((sum, t) => sum + (t.pair?.marketCap || 0), 0);
  const totalVolume24h = tokensWithPairs.reduce((sum, t) => sum + (t.pair?.volume?.h24 || 0), 0);
  const totalLiquidity = tokensWithPairs.reduce((sum, t) => sum + (t.pair?.liquidity?.usd || 0), 0);

  return (
    <div className="space-y-6" data-testid="panel-token-dashboard">
      <div>
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Token Dashboard</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Live price and volume data for all tracked tokens. Data from DexScreener, refreshes every 60s.
        </p>
      </div>

      {isLoading ? (
        <div data-testid="skeleton-tokens">
          <div className="flex items-baseline gap-8 border-t border-foreground/10 py-4 animate-pulse">
            <div><div className="h-3 w-16 bg-foreground/[0.04] mb-2" /><div className="h-7 w-24 bg-foreground/[0.06]" /></div>
            <span className="text-muted-foreground/30 font-mono">|</span>
            <div><div className="h-3 w-16 bg-foreground/[0.04] mb-2" /><div className="h-7 w-20 bg-foreground/[0.06]" /></div>
            <span className="text-muted-foreground/30 font-mono">|</span>
            <div><div className="h-3 w-16 bg-foreground/[0.04] mb-2" /><div className="h-7 w-20 bg-foreground/[0.06]" /></div>
          </div>
          <SkeletonRow lines={3} />
          <SkeletonRow lines={3} />
          <SkeletonRow lines={3} />
        </div>
      ) : tokens.length === 0 ? (
        <div className="border-t border-foreground/10 py-16 text-center">
          <Coins className="h-8 w-8 text-muted-foreground/20 mx-auto mb-3" />
          <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-2">No Tokens Tracked</p>
          <p className="text-sm text-muted-foreground mb-2">Add projects with token addresses to start tracking live market data.</p>
          <p className="text-xs text-muted-foreground/60">Go to Scout Feed, add or edit a project, and enter its token address. Tokens with valid Base addresses will appear here with live DexScreener data.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-4 sm:gap-8 border-t border-foreground/10 py-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Cap</p>
              <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-total-mcap">{formatUsd(totalMarketCap)}</p>
            </div>
            <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Volume</p>
              <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-total-volume">{formatUsd(totalVolume24h)}</p>
            </div>
            <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
              <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-total-liquidity">{formatUsd(totalLiquidity)}</p>
            </div>
          </div>

          <div>
            {tokensWithPairs.map((token) => {
              const scoutData = scouts.find(s => s.id === token.scoutId);
              if (editingTokenId === token.scoutId && scoutData) {
                return (
                  <EditScoutForm
                    key={token.scoutId}
                    scout={scoutData}
                    onSave={(data) => {
                      updateScout.mutate({ id: token.scoutId, data }, {
                        onSuccess: () => setEditingTokenId(null),
                      });
                    }}
                    isPending={updateScout.isPending}
                    onCancel={() => setEditingTokenId(null)}
                  />
                );
              }
              return (
              <div key={token.scoutId} className="border-t border-foreground/10 py-4 group hover:bg-foreground/[0.02] transition-colors" data-testid={`card-token-${token.scoutId}`}>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <h3 className="font-semibold text-foreground">{token.project}</h3>
                      {token.ticker && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary">{token.ticker}</span>
                      )}
                      <span className="font-mono text-[10px] text-muted-foreground">{token.pair!.chainId}</span>
                    </div>
                    <p className="font-mono text-[10px] text-muted-foreground mt-1">{token.author}</p>
                    <div className="flex items-center gap-1 mt-1">
                      <span className="text-[10px] font-mono text-muted-foreground truncate max-w-[200px]">{token.tokenAddress}</span>
                      <button className="h-5 w-5 p-0 text-muted-foreground hover:text-foreground" onClick={() => copyAddress(token.tokenAddress)} data-testid={`button-copy-address-${token.scoutId}`}>
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Price</p>
                      <p className="font-mono text-xl font-bold" data-testid={`text-price-${token.scoutId}`}>{formatPrice(token.pair!.priceUsd)}</p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity" data-testid={`button-token-actions-${token.scoutId}`}>
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setEditingTokenId(token.scoutId)} data-testid={`button-token-edit-${token.scoutId}`}>
                          <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setDeletingToken(token)} className="text-red-400 focus:text-red-400" data-testid={`button-token-delete-${token.scoutId}`}>
                          <Trash2 className="h-3.5 w-3.5 mr-2" /> Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-6 gap-y-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">MCap</p>
                    <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.marketCap)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Vol 24h</p>
                    <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.volume.h24)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Liq</p>
                    <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.liquidity.usd)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">1h</p>
                    <PriceChange value={token.pair!.priceChange.h1} />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">24h</p>
                    <PriceChange value={token.pair!.priceChange.h24} />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Txns</p>
                    <p className="text-xs font-mono">
                      <span className="text-green-600">{token.pair!.txns.h24.buys}B</span>
                      {" / "}
                      <span className="text-red-600">{token.pair!.txns.h24.sells}S</span>
                    </p>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-3">
                  {token.pair!.url && (
                    <a href={token.pair!.url} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline" data-testid={`button-dex-${token.scoutId}`}>
                      DexScreener
                    </a>
                  )}
                  {token.pair!.pairAddress && (
                    <button
                      onClick={() => setTradingToken({ address: token.tokenAddress, symbol: token.ticker || token.project })}
                      className="font-mono text-[10px] text-primary hover:text-primary/80 underline inline-flex items-center gap-1"
                      data-testid={`button-trade-${token.scoutId}`}
                    >
                      Trade <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
              );
            })}

            {tokensWithoutPairs.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-muted-foreground">No DexScreener data found</h3>
                {tokensWithoutPairs.map((token) => {
                  const scoutData = scouts.find(s => s.id === token.scoutId);
                  if (editingTokenId === token.scoutId && scoutData) {
                    return (
                      <EditScoutForm
                        key={token.scoutId}
                        scout={scoutData}
                        onSave={(data) => {
                          updateScout.mutate({ id: token.scoutId, data }, {
                            onSuccess: () => setEditingTokenId(null),
                          });
                        }}
                        isPending={updateScout.isPending}
                        onCancel={() => setEditingTokenId(null)}
                      />
                    );
                  }
                  return (
                  <div key={token.scoutId} className="border-t border-dashed border-foreground/10 py-3 flex items-center justify-between group" data-testid={`card-token-nodata-${token.scoutId}`}>
                    <div>
                      <span className="text-sm font-medium">{token.project}</span>
                      {token.ticker && <span className="font-mono text-[10px] text-muted-foreground ml-2">{token.ticker}</span>}
                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{token.tokenAddress}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">No pair</span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity" data-testid={`button-nodata-actions-${token.scoutId}`}>
                            <MoreVertical className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setEditingTokenId(token.scoutId)} data-testid={`button-nodata-edit-${token.scoutId}`}>
                            <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDeletingToken(token)} className="text-red-400 focus:text-red-400" data-testid={`button-nodata-delete-${token.scoutId}`}>
                            <Trash2 className="h-3.5 w-3.5 mr-2" /> Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <AlertDialog open={!!deletingToken} onOpenChange={(open) => !open && setDeletingToken(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this token?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove <strong>{deletingToken?.project}</strong> ({deletingToken?.ticker}) from tracking. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingToken) {
                  deleteScout.mutate(deletingToken.scoutId, {
                    onSuccess: () => setDeletingToken(null),
                  });
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleteScout.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {tradingToken && (
        <TradeDialog
          tokenAddress={tradingToken.address}
          tokenSymbol={tradingToken.symbol}
          open={!!tradingToken}
          onOpenChange={(open) => { if (!open) setTradingToken(null); }}
        />
      )}
    </div>
  );
}

function PipelineStep({ step, title, icon: Icon, children }: { step: number; title: string; icon: any; children: React.ReactNode }) {
  return (
    <div className="border-t border-foreground/10 py-6" data-testid={`pipeline-step-${step}`}>
      <div className="flex items-start gap-6">
        <span className="font-mono text-3xl font-bold text-foreground/20 shrink-0 w-10 text-right leading-none pt-1">
          {String(step).padStart(2, '0')}
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium text-foreground mb-2">{title}</h3>
          <div className="text-sm text-muted-foreground leading-relaxed space-y-3">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

interface BuilderRecord {
  id: number;
  talentId: string;
  displayName: string;
  name: string | null;
  bio: string | null;
  imageUrl: string | null;
  mainWallet: string | null;
  humanCheckmark: boolean;
  tags: string[];
  mainRole: string | null;
  rankPosition: number | null;
  score: number | null;
  twitterHandle: string | null;
  githubHandle: string | null;
  traction: Record<string, any> | null;
  credentials: Record<string, any> | null;
  discoveredAt: string;
  updatedAt: string;
}

interface BuilderStats {
  total: number;
  withTwitter: number;
  withGithub: number;
}

function ReviewScoreBar({ label, score, color }: { label: string; score: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-medium" style={{ color }}>{score}/100</span>
      </div>
      <Progress value={score} className="h-2" />
    </div>
  );
}

function scoreColor(score: number): string {
  if (score >= 80) return "#22c55e";
  if (score >= 60) return "#eab308";
  if (score >= 40) return "#f97316";
  return "#ef4444";
}

function BuilderReviewDialog({ builderId, builderName, open, onOpenChange }: { builderId: number; builderName: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: existingReview, isLoading: loadingExisting } = useQuery<BuilderReview>({
    queryKey: ["/api/builders", builderId, "review"],
    queryFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/review`, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch review");
      return res.json();
    },
    enabled: open,
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/review`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Review failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builders", builderId, "review"] });
      toast({ title: "Review Complete", description: `Deep review for ${builderName} finished.` });
    },
    onError: (err: Error) => {
      toast({ title: "Review Failed", description: err.message, variant: "destructive" });
    },
  });

  const review = reviewMutation.data || existingReview;
  const isReviewing = reviewMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" data-testid={`dialog-review-${builderId}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSearch className="h-5 w-5" />
            Deep Review: {builderName}
          </DialogTitle>
        </DialogHeader>

        {isReviewing && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Analyzing X posts, GitHub repos, and builder profile...</p>
            <p className="text-xs text-muted-foreground/60">This may take 15-30 seconds</p>
          </div>
        )}

        {!isReviewing && !review && !loadingExisting && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <FileSearch className="h-12 w-12 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No review yet for this builder.</p>
            <Button onClick={() => reviewMutation.mutate()} data-testid={`button-start-review-${builderId}`}>
              <Brain className="h-4 w-4 mr-2" />
              Start Deep Review
            </Button>
          </div>
        )}

        {!isReviewing && review && (
          <ScrollArea className="flex-1 overflow-auto pr-4">
            <div className="space-y-4 pb-4">
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center justify-center w-20 h-20 border-2 shrink-0" style={{ borderColor: scoreColor(review.overallScore) }}>
                  <span className="text-2xl font-bold font-mono" style={{ color: scoreColor(review.overallScore) }} data-testid={`text-overall-score-${builderId}`}>
                    {review.overallScore}
                  </span>
                  <span className="text-[10px] text-muted-foreground">Overall</span>
                </div>
                <div className="flex-1 space-y-2">
                  {review.twitterScore != null && (
                    <ReviewScoreBar label="X / Twitter" score={review.twitterScore} color={scoreColor(review.twitterScore)} />
                  )}
                  {review.githubScore != null && (
                    <ReviewScoreBar label="GitHub" score={review.githubScore} color={scoreColor(review.githubScore)} />
                  )}
                  {review.builderProfileScore != null && (
                    <ReviewScoreBar label="Builder Profile" score={review.builderProfileScore} color={scoreColor(review.builderProfileScore)} />
                  )}
                </div>
              </div>

              <Separator />

              <div className="prose prose-sm prose-invert max-w-none">
                {review.reviewText.split("\n").map((line: string, i: number) => {
                  if (line.startsWith("### ")) {
                    return <h3 key={i} className="text-sm font-semibold text-foreground mt-4 mb-1">{line.replace("### ", "")}</h3>;
                  }
                  if (line.startsWith("- ")) {
                    return <li key={i} className="text-xs text-muted-foreground ml-4 list-disc">{line.replace("- ", "")}</li>;
                  }
                  if (line.trim() === "") return <div key={i} className="h-1" />;
                  return <p key={i} className="text-xs text-muted-foreground leading-relaxed">{line}</p>;
                })}
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground/50">
                  Reviewed {review.reviewedAt ? timeAgo(review.reviewedAt) : "just now"}
                </span>
                <Button variant="outline" size="sm" onClick={() => reviewMutation.mutate()} data-testid={`button-re-review-${builderId}`}>
                  <RefreshCw className="h-3 w-3 mr-1.5" />
                  Re-review
                </Button>
              </div>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}

function tractionLevelColor(level: string): string {
  if (level === "High") return "#22c55e";
  if (level === "Medium") return "#eab308";
  if (level === "Low") return "#f97316";
  return "#6b7280";
}

function activityStatusColor(status: string): string {
  if (status === "Active") return "#22c55e";
  if (status === "Recent") return "#eab308";
  if (status === "Stale") return "#f97316";
  return "#ef4444";
}

function formatNumber(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
}

function formatDaysAgo(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} years ago`;
}

function BuilderTractionDialog({ builderId, builderName, githubHandle, open, onOpenChange }: {
  builderId: number;
  builderName: string;
  githubHandle: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: existingTraction, isLoading: loadingExisting } = useQuery<any>({
    queryKey: ["/api/builders", builderId, "traction"],
    queryFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/traction`, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch traction");
      return res.json();
    },
    enabled: open,
  });

  const tractionMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/traction`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Traction analysis failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builders", builderId, "traction"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      toast({ title: "Traction Analysis Complete", description: `Traction data for ${builderName} is ready.` });
    },
    onError: (err: Error) => {
      toast({ title: "Traction Analysis Failed", description: err.message, variant: "destructive" });
    },
  });

  const data = tractionMutation.data || existingTraction;
  const isAnalyzing = tractionMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" data-testid={`dialog-traction-${builderId}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Traction Analysis: {builderName}
          </DialogTitle>
        </DialogHeader>

        {isAnalyzing && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Analyzing GitHub activity, social buzz, community mentions...</p>
            <p className="text-xs text-muted-foreground/60">This may take 15-30 seconds</p>
          </div>
        )}

        {!isAnalyzing && !data && !loadingExisting && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <TrendingUp className="h-12 w-12 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No traction data yet for this builder.</p>
            <Button onClick={() => tractionMutation.mutate()} data-testid={`button-start-traction-${builderId}`}>
              <BarChart3 className="h-4 w-4 mr-2" />
              Analyze Traction
            </Button>
          </div>
        )}

        {!isAnalyzing && data && (
          <ScrollArea className="flex-1 overflow-auto pr-4">
            <div className="space-y-4 pb-4">
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center justify-center w-20 h-20 border-2 shrink-0" style={{ borderColor: tractionLevelColor(data.tractionLevel) }}>
                  <span className="text-lg font-bold" style={{ color: tractionLevelColor(data.tractionLevel) }} data-testid={`text-traction-level-${builderId}`}>
                    {data.tractionLevel}
                  </span>
                  <span className="text-[10px] text-muted-foreground">Traction</span>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.totalStars}</div>
                    <div className="text-[10px] text-muted-foreground">Total Stars</div>
                  </div>
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.totalOriginalRepos}</div>
                    <div className="text-[10px] text-muted-foreground">Original Repos</div>
                  </div>
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.npmDownloads?.total ? formatNumber(data.npmDownloads.total) : "0"}</div>
                    <div className="text-[10px] text-muted-foreground">npm Downloads/mo</div>
                  </div>
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">
                      {data.webTraffic?.bestTrancoRank ? `#${formatNumber(data.webTraffic.bestTrancoRank)}` : "N/A"}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Best Traffic Rank</div>
                  </div>
                </div>
              </div>

              {data.activity && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2 flex items-center gap-2">
                      Development Activity
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{
                        backgroundColor: activityStatusColor(data.activity.activityStatus) + "20",
                        color: activityStatusColor(data.activity.activityStatus),
                      }} data-testid={`text-activity-status-${builderId}`}>
                        {data.activity.activityStatus}
                      </span>
                    </h4>
                    <div className="grid grid-cols-3 gap-2 mb-2">
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.monthlyCommits}</div>
                        <div className="text-[10px] text-muted-foreground">Commits/month</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.yearlyCommits}</div>
                        <div className="text-[10px] text-muted-foreground">Commits/year</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.totalContributors}</div>
                        <div className="text-[10px] text-muted-foreground">Contributors</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {data.activity.avgHealthPercentage > 0 && (
                        <div className="flex items-center gap-2 flex-1">
                          <span className="text-[10px] text-muted-foreground">Health</span>
                          <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full" style={{
                              width: `${data.activity.avgHealthPercentage}%`,
                              backgroundColor: data.activity.avgHealthPercentage > 50 ? "#22c55e" : data.activity.avgHealthPercentage > 25 ? "#eab308" : "#f97316",
                            }} />
                          </div>
                          <span className="text-[10px] font-mono text-muted-foreground">{data.activity.avgHealthPercentage}%</span>
                        </div>
                      )}
                      <span className="text-[10px] text-muted-foreground">
                        Last push: {formatDaysAgo(data.activity.lastPushDaysAgo)}
                      </span>
                      <span className="text-[10px] text-muted-foreground/50">
                        {data.activity.repoCount} repos
                      </span>
                    </div>
                  </div>
                </>
              )}

              {data.socialBuzz && (data.socialBuzz.tweetCount > 0 || data.socialBuzz.projectUrlsSearched > 0) && (
                <>
                  <Separator />
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-semibold text-foreground">Social Buzz (X)</h4>
                      {data.socialBuzz.engagementScore > 0 && (
                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          data.socialBuzz.engagementScore > 500 ? "text-primary bg-primary/10" :
                          data.socialBuzz.engagementScore > 50 ? "text-foreground bg-muted" :
                          "text-muted-foreground bg-muted/30"
                        }`} data-testid="text-engagement-score">
                          Engagement: {formatNumber(data.socialBuzz.engagementScore)}
                        </span>
                      )}
                    </div>
                    {data.socialBuzz.tweetCount > 0 ? (
                      <>
                        <div className="grid grid-cols-4 gap-2 mb-2">
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{data.socialBuzz.tweetCount}</div>
                            <div className="text-[10px] text-muted-foreground">Total Tweets</div>
                          </div>
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalLikes)}</div>
                            <div className="text-[10px] text-muted-foreground">Likes</div>
                          </div>
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalRetweets)}</div>
                            <div className="text-[10px] text-muted-foreground">Retweets</div>
                          </div>
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalReplies)}</div>
                            <div className="text-[10px] text-muted-foreground">Replies</div>
                          </div>
                        </div>
                        {(data.socialBuzz.ownTweets > 0 || data.socialBuzz.mentionTweets > 0 || data.socialBuzz.projectTweets > 0) && (
                          <div className="grid grid-cols-3 gap-2">
                            <div className="border border-foreground/10 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-foreground">{data.socialBuzz.ownTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Own Tweets</div>
                            </div>
                            <div className="border border-foreground/10 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-foreground">{data.socialBuzz.mentionTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Mentions</div>
                            </div>
                            <div className="border border-foreground/10 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-foreground">{data.socialBuzz.projectTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Project Links</div>
                            </div>
                          </div>
                        )}
                        <p className="text-[9px] text-muted-foreground/50 mt-1">Last 7 days from X. Engagement = likes + retweets x3 + replies x2</p>
                      </>
                    ) : (
                      <p className="text-[10px] text-muted-foreground/60">No recent tweets found ({data.socialBuzz.projectUrlsSearched} queries searched)</p>
                    )}
                  </div>
                </>
              )}

              {data.hackerNews && data.hackerNews.totalStories > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">Hacker News</h4>
                    <div className="grid grid-cols-3 gap-2 mb-2">
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.totalStories}</div>
                        <div className="text-[10px] text-muted-foreground">Stories</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.topStoryPoints}</div>
                        <div className="text-[10px] text-muted-foreground">Top Points</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.totalComments}</div>
                        <div className="text-[10px] text-muted-foreground">Comments</div>
                      </div>
                    </div>
                    {data.hackerNews.topStoryTitle && (
                      <p className="text-[10px] text-muted-foreground/80 truncate">Top: "{data.hackerNews.topStoryTitle}"</p>
                    )}
                  </div>
                </>
              )}

              {data.npmDownloads?.packages?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">npm Packages</h4>
                    <div className="space-y-1.5">
                      {data.npmDownloads.packages.map((pkg: any) => (
                        <div key={pkg.name} className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5">
                          <span className="text-xs font-mono text-muted-foreground">{pkg.name}</span>
                          <span className="text-xs font-bold font-mono text-foreground">{formatNumber(pkg.downloads)}/mo</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {data.webTraffic?.projects?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">Web Traffic</h4>
                    <div className="space-y-1.5">
                      {data.webTraffic.projects.map((proj: any) => (
                        <div key={proj.domain} className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5">
                          <span className="text-xs text-muted-foreground">{proj.domain}</span>
                          <div className="flex items-center gap-3">
                            {proj.trancoRank && <span className="text-xs font-mono text-foreground">Tranco #{formatNumber(proj.trancoRank)}</span>}
                            {proj.waybackAvailable && <span className="text-[10px] text-muted-foreground/60">Archived</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {data.projects?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">Projects (non-fork)</h4>
                    <div className="space-y-1.5">
                      {data.projects.map((proj: any) => (
                        <div key={proj.name} className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <a href={proj.url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary hover:underline truncate">{proj.name}</a>
                            {proj.homepage && (
                              <a href={proj.homepage} target="_blank" rel="noopener noreferrer" className="text-[10px] text-muted-foreground hover:text-foreground">
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-muted-foreground">{proj.stars} &#9733;</span>
                            {proj.npmDownloads !== null && <span className="text-[10px] text-primary">{formatNumber(proj.npmDownloads)} dl</span>}
                            {proj.trancoRank && <span className="text-[10px] text-muted-foreground">#{formatNumber(proj.trancoRank)}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <Separator />

              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground/50">
                  Analyzed {data.analyzedAt ? timeAgo(data.analyzedAt) : "just now"} | {data.ecosystemRepos} ecosystem repos found
                </span>
                <Button variant="outline" size="sm" onClick={() => tractionMutation.mutate()} data-testid={`button-re-traction-${builderId}`}>
                  <RefreshCw className="h-3 w-3 mr-1.5" />
                  Re-analyze
                </Button>
              </div>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DiscoverBuildersPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchText, setSearchText] = useState("");
  const debouncedSearch = useDebounce(searchText, 300);
  const [filterTwitter, setFilterTwitter] = useState(false);
  const [filterGithub, setFilterGithub] = useState(false);
  const [filterRanked, setFilterRanked] = useState(true);
  const [builderSortBy, setBuilderSortBy] = useState<string>("rank");
  const [page, setPage] = useState(0);
  const [addHandle, setAddHandle] = useState("");
  const [reviewBuilder, setReviewBuilder] = useState<{ id: number; name: string } | null>(null);
  const [tractionBuilder, setTractionBuilder] = useState<{ id: number; name: string; githubHandle: string } | null>(null);
  const [activityBuilder, setActivityBuilder] = useState<{ id: number; name: string; hasTalent: boolean } | null>(null);
  const [codeRegistryOpen, setCodeRegistryOpen] = useState(false);
  const [managingBuilder, setManagingBuilder] = useState<BuilderRecord | null>(null);
  const pageSize = 50;

  const { data: stats } = useQuery<BuilderStats>({
    queryKey: ["/api/builders/stats"],
  });

  const { data: builders = [], isLoading } = useQuery<BuilderRecord[]>({
    queryKey: ["/api/builders", debouncedSearch, filterTwitter, filterGithub, filterRanked, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (filterTwitter) params.set("hasTwitter", "true");
      if (filterGithub) params.set("hasGithub", "true");
      if (filterRanked) params.set("ranked", "true");
      const res = await fetch(`/api/builders?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/builders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchSize: 100 }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Sync failed");
      return res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Sync Complete",
        description: `Fetched ${data.fetched} builders (${data.created} new, ${data.updated} updated). Total: ${data.total}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders/stats"] });
    },
    onError: () => {
      toast({ title: "Sync Failed", description: "Could not sync builders. Please try again.", variant: "destructive" });
    },
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/builders/clear", {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to clear builders");
      return res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Builders Cleared",
        description: `Removed ${data.deleted} builders. You can now sync fresh data.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders/stats"] });
    },
    onError: () => {
      toast({ title: "Clear Failed", description: "Could not clear builders.", variant: "destructive" });
    },
  });

  const addBuilderMutation = useMutation({
    mutationFn: async (handle: string) => {
      const res = await fetch("/api/builders/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ twitterHandle: handle }),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Lookup failed");
      }
      return res.json();
    },
    onSuccess: (data: any) => {
      const parts = [data.displayName || data.twitterHandle];
      if (data.score) parts.push(`Score: ${data.score}`);
      if (data.githubHandle) parts.push(`GitHub: ${data.githubHandle}`);
      toast({
        title: "Builder Added",
        description: parts.join(" · "),
      });
      setAddHandle("");
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders/stats"] });
    },
    onError: (err: Error) => {
      toast({ title: "Add Failed", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="space-y-6" data-testid="panel-discover">
      <div>
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium" data-testid="text-discover-title">Discover Builders</h2>
        <p className="text-sm text-muted-foreground">
          Browse top-ranked builders saved from Talent Protocol.
        </p>
      </div>

      {stats && (
        <div className="flex items-baseline gap-8 border-t border-foreground/10 py-3">
          <div>
            <p className="font-mono text-2xl font-bold" data-testid="text-stats-total">{stats.total}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Tracked</p>
          </div>
          <span className="text-muted-foreground/30 font-mono">|</span>
          <div>
            <p className="font-mono text-2xl font-bold" data-testid="text-stats-twitter">{stats.withTwitter}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">X Profile</p>
          </div>
          <span className="text-muted-foreground/30 font-mono">|</span>
          <div>
            <p className="font-mono text-2xl font-bold" data-testid="text-stats-github">{stats.withGithub}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">GitHub</p>
          </div>
        </div>
      )}

      <BuilderCodeRegistrySection />

      <div className="border-t border-foreground/10 py-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search builders..."
              value={searchText}
              onChange={(e) => { setSearchText(e.target.value); setPage(0); }}
              className="pl-8 h-8 text-xs font-mono"
              data-testid="input-search-builders"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Switch
                checked={filterTwitter}
                onCheckedChange={(v) => { setFilterTwitter(v); setPage(0); }}
                data-testid="switch-filter-twitter"
              />
              <Label className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">X</Label>
            </div>
            <div className="flex items-center gap-1.5">
              <Switch
                checked={filterGithub}
                onCheckedChange={(v) => { setFilterGithub(v); setPage(0); }}
                data-testid="switch-filter-github"
              />
              <Label className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">GitHub</Label>
            </div>
            <div className="flex items-center gap-1.5">
              <Switch
                checked={filterRanked}
                onCheckedChange={(v) => { setFilterRanked(v); setPage(0); }}
                data-testid="switch-filter-ranked"
              />
              <Label className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Ranked</Label>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Input
              placeholder="@username"
              value={addHandle}
              onChange={(e) => setAddHandle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && addHandle.trim() && !addBuilderMutation.isPending) {
                  addBuilderMutation.mutate(addHandle.trim());
                }
              }}
              className="h-8 w-32 text-xs font-mono"
              data-testid="input-add-builder"
            />
            <Button
              onClick={() => addHandle.trim() && addBuilderMutation.mutate(addHandle.trim())}
              disabled={addBuilderMutation.isPending || !addHandle.trim()}
              variant="outline"
              className="h-8 px-3 text-xs font-mono uppercase tracking-[0.1em]"
              data-testid="button-add-builder"
              >
                {addBuilderMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add
                  </>
                )}
              </Button>
            </div>

            <Button
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
              className="h-8 px-4 text-xs"
              data-testid="button-sync-builders"
            >
              {syncMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  Syncing...
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  Sync More Builders
                </>
              )}
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  disabled={clearMutation.isPending || !stats?.total}
                  className="h-8 px-3 text-xs border-destructive/50 text-destructive hover:bg-destructive/10"
                  data-testid="button-clear-builders"
                >
                  {clearMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Clear All
                    </>
                  )}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear all builders?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will remove all {stats?.total ?? 0} builders from the database. You can sync fresh data afterward using "Sync More Builders".
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => clearMutation.mutate()}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    data-testid="button-confirm-clear"
                  >
                    Clear All Builders
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

      {syncMutation.isPending && (
        <div className="flex flex-col items-center justify-center py-8 gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Fetching and enriching the next batch of builders...</p>
          <p className="text-xs text-muted-foreground">This may take a moment as we look up X and GitHub profiles.</p>
        </div>
      )}

      {isLoading && !syncMutation.isPending && (
        <div data-testid="skeleton-builders">
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
        </div>
      )}

      {!isLoading && builders.length === 0 && stats?.total === 0 && (
        <div className="text-center py-16 border-t border-foreground/10">
          <Compass className="h-10 w-10 text-muted-foreground/20 mx-auto mb-3" />
          <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-2">No Builders Yet</p>
          <p className="text-sm text-muted-foreground mb-4">Sync your first batch of top builders from Talent Protocol to get started.</p>
          <Button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="h-9 px-6 text-xs font-mono uppercase tracking-[0.1em]"
            data-testid="button-sync-empty"
          >
            {syncMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
            Sync Now
          </Button>
        </div>
      )}

      {!isLoading && builders.length === 0 && stats && stats.total > 0 && (
        <div className="text-center py-16">
          <Filter className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No builders match your current filters.</p>
          <p className="text-xs text-muted-foreground mt-1">Try adjusting your search or filters.</p>
        </div>
      )}

      {!isLoading && builders.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Sort:</span>
            <select
              value={builderSortBy}
              onChange={(e) => setBuilderSortBy(e.target.value)}
              className="font-mono text-[10px] bg-transparent border border-foreground/10 px-1.5 py-0.5 text-foreground"
              data-testid="select-builder-sort"
            >
              <option value="rank">Rank</option>
              <option value="score">Builder Score</option>
              <option value="github">GitHub Contributions</option>
              <option value="onchain">Onchain Transactions</option>
              <option value="rewards">Builder Rewards</option>
              <option value="recent">Recently Added</option>
            </select>
          </div>
          <div>
            {[...builders].sort((a, b) => {
              const getCred = (builder: any, key: string) => (builder.credentials as any)?.[key] ?? 0;
              switch (builderSortBy) {
                case "score":
                  return (b.score ?? 0) - (a.score ?? 0);
                case "github":
                  return getCred(b, "githubTotalContributions") - getCred(a, "githubTotalContributions");
                case "onchain":
                  return getCred(b, "onchainTotalContractTx") - getCred(a, "onchainTotalContractTx");
                case "rewards":
                  return getCred(b, "talentBuilderRewardsUsd") - getCred(a, "talentBuilderRewardsUsd");
                case "recent":
                  return new Date(b.discoveredAt ?? 0).getTime() - new Date(a.discoveredAt ?? 0).getTime();
                default:
                  return (a.rankPosition ?? 999999) - (b.rankPosition ?? 999999);
              }
            }).map((builder) => (
              <div key={builder.id} className="border-t border-foreground/10 py-3 flex gap-4 hover:bg-foreground/[0.02] transition-colors" data-testid={`card-builder-${builder.id}`}>
                <div className="shrink-0 w-12 text-right pt-0.5">
                  {builder.score !== null && (
                    <p className="font-mono text-xl font-bold" data-testid={`text-score-${builder.id}`}>{builder.score}</p>
                  )}
                  {builder.rankPosition && (
                    <p className="font-mono text-[10px] text-muted-foreground" data-testid={`text-rank-${builder.id}`}>#{builder.rankPosition}</p>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link href={`/builder/${builder.id}`} className="text-sm font-medium truncate hover:text-emerald-400 transition-colors" data-testid={`text-name-${builder.id}`}>{builder.displayName || builder.name}</Link>
                    {builder.humanCheckmark && (
                      <span className="flex items-center gap-1 shrink-0" data-testid={`badge-verified-${builder.id}`}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                        {(() => {
                          const creds = builder.credentials as Record<string, unknown> | null;
                          const methods = (creds?.humanVerificationMethods as string[]) || [];
                          if (methods.length === 0) return null;
                          return <span className="font-mono text-[9px] text-primary/70">{methods.map(m => VERIFICATION_METHOD_LABELS[m] || m).join(", ")}</span>;
                        })()}
                      </span>
                    )}
                    {builder.mainRole && (
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground shrink-0">{builder.mainRole}</span>
                    )}
                  </div>

                  {builder.bio && (
                    <p className="text-xs text-muted-foreground line-clamp-1" data-testid={`text-bio-${builder.id}`}>{builder.bio}</p>
                  )}

                  {(() => {
                    const creds = builder.credentials as any;
                    if (!creds) return null;
                    const items: { label: string; value: string; color: string }[] = [];
                    if (creds.githubTotalContributions != null && creds.githubTotalContributions > 0) {
                      items.push({ label: "GH", value: formatNumber(creds.githubTotalContributions), color: "text-foreground" });
                    }
                    if (creds.onchainTotalContractTx != null && creds.onchainTotalContractTx > 0) {
                      items.push({ label: "Tx", value: formatNumber(creds.onchainTotalContractTx), color: "text-foreground" });
                    }
                    if (creds.onchainMainnetContractsDeployed != null && creds.onchainMainnetContractsDeployed > 0) {
                      items.push({ label: "Deployed", value: String(creds.onchainMainnetContractsDeployed), color: "text-foreground" });
                    }
                    if (creds.talentBuilderRewardsUsd != null && creds.talentBuilderRewardsUsd > 0) {
                      items.push({ label: "Rewards", value: "$" + formatNumber(creds.talentBuilderRewardsUsd), color: "text-foreground" });
                    }
                    if (items.length === 0) return null;
                    return (
                      <div className="flex items-center gap-3 flex-wrap">
                        {items.map((item) => (
                          <span key={item.label} className="font-mono text-[10px] text-muted-foreground">
                            {item.label} <span className={`font-medium ${item.color}`}>{item.value}</span>
                          </span>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="flex items-center gap-3 flex-wrap">
                    {builder.tags?.length > 0 && builder.tags.map((tag) => (
                      <span key={tag} className="font-mono text-[10px] text-muted-foreground">{tag}</span>
                    ))}
                    {builder.mainWallet && (
                      <span className="font-mono text-[10px] text-muted-foreground/40">
                        {builder.mainWallet.slice(0, 6)}...{builder.mainWallet.slice(-4)}
                      </span>
                    )}
                    {(builder as any).walletVerified && (
                      <span className="font-mono text-[10px] text-emerald-400 flex items-center gap-0.5">
                        <Shield className="h-2.5 w-2.5" /> verified
                      </span>
                    )}
                    {(builder as any).builderCode && (
                      <span className="font-mono text-[10px] text-primary/80">
                        {(builder as any).builderCode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button
                    onClick={() => setReviewBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder" })}
                    className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                    data-testid={`button-review-${builder.id}`}
                  >
                    Review
                  </button>

                  {builder.githubHandle && (
                    <button
                      onClick={() => setTractionBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder", githubHandle: builder.githubHandle! })}
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`button-traction-${builder.id}`}
                    >
                      Traction
                    </button>
                  )}

                  {builder.talentId && !builder.talentId.startsWith("manual_") && (
                    <button
                      onClick={() => setActivityBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder", hasTalent: true })}
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`button-activity-${builder.id}`}
                    >
                      Activity
                    </button>
                  )}

                  <button
                    onClick={() => setManagingBuilder(builder)}
                    className="font-mono text-[10px] text-primary hover:text-primary/80 underline"
                    data-testid={`button-manage-code-${builder.id}`}
                  >
                    Builder Code
                  </button>

                  {builder.twitterHandle ? (
                    <a
                      href={`https://x.com/${builder.twitterHandle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`link-twitter-${builder.id}`}
                    >
                      @{builder.twitterHandle}
                    </a>
                  ) : (
                    <span className="font-mono text-[10px] text-muted-foreground/30" data-testid={`text-no-twitter-${builder.id}`}>No X</span>
                  )}

                  {builder.githubHandle && (
                    <a
                      href={`https://github.com/${builder.githubHandle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`link-github-${builder.id}`}
                    >
                      {builder.githubHandle}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-muted-foreground" data-testid="text-page-info">
              Showing {page * pageSize + 1}–{page * pageSize + builders.length} of {stats?.total || "?"}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage(p => p - 1)}
                className="h-7 text-xs"
                data-testid="button-prev-page"
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={builders.length < pageSize}
                onClick={() => setPage(p => p + 1)}
                className="h-7 text-xs"
                data-testid="button-next-page"
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      {reviewBuilder && (
        <BuilderReviewDialog
          builderId={reviewBuilder.id}
          builderName={reviewBuilder.name}
          open={!!reviewBuilder}
          onOpenChange={(open) => { if (!open) setReviewBuilder(null); }}
        />
      )}

      {tractionBuilder && (
        <BuilderTractionDialog
          builderId={tractionBuilder.id}
          builderName={tractionBuilder.name}
          githubHandle={tractionBuilder.githubHandle}
          open={!!tractionBuilder}
          onOpenChange={(open) => { if (!open) setTractionBuilder(null); }}
        />
      )}

      {activityBuilder && (
        <BuilderActivityDialog
          builderId={activityBuilder.id}
          builderName={activityBuilder.name}
          open={!!activityBuilder}
          onOpenChange={(open) => { if (!open) setActivityBuilder(null); }}
        />
      )}

      {managingBuilder && (
        <BuilderCodeManageDialog
          builder={managingBuilder}
          open={!!managingBuilder}
          onOpenChange={(open) => { if (!open) setManagingBuilder(null); }}
        />
      )}
    </div>
  );
}

function BuilderCodeRegistrySection() {
  const { data: registry } = useQuery<{
    total: number;
    withCodes: number;
    withVerifiedWallets: number;
    withTalentProfiles: number;
    builders: Array<{
      id: number;
      displayName: string;
      twitterHandle: string | null;
      imageUrl: string | null;
      builderCode: string | null;
      walletVerified: boolean;
      mainWallet: string | null;
      score: number | null;
      humanCheckmark: boolean;
      talentLinked: boolean;
    }>;
  }>({
    queryKey: ["/api/builders/code-registry"],
  });

  if (!registry) return null;

  const buildersWithCodes = registry.builders.filter(b => b.builderCode);
  if (buildersWithCodes.length === 0 && registry.withVerifiedWallets === 0) return null;

  return (
    <div className="border-t border-foreground/10 py-4 space-y-3" data-testid="section-code-registry">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Builder Code Registry</p>
      </div>

      <div className="flex items-baseline gap-6">
        <div>
          <p className="font-mono text-lg font-bold text-primary">{registry.withCodes}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Codes</p>
        </div>
        <span className="text-muted-foreground/30 font-mono">|</span>
        <div>
          <p className="font-mono text-lg font-bold text-emerald-400">{registry.withVerifiedWallets}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Verified</p>
        </div>
        <span className="text-muted-foreground/30 font-mono">|</span>
        <div>
          <p className="font-mono text-lg font-bold">{registry.withTalentProfiles}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Talent Linked</p>
        </div>
      </div>

      {buildersWithCodes.length > 0 && (
        <div className="space-y-1">
          {buildersWithCodes.map(b => (
            <div key={b.id} className="flex items-center gap-3 py-1.5 px-2 bg-foreground/[0.02] border border-foreground/5" data-testid={`registry-builder-${b.id}`}>
              {b.imageUrl ? (
                <img src={b.imageUrl} alt="" className="h-5 w-5 rounded-full shrink-0" />
              ) : (
                <div className="h-5 w-5 rounded-full bg-foreground/10 shrink-0" />
              )}
              <span className="text-xs font-medium truncate">{b.displayName}</span>
              {b.twitterHandle && (
                <span className="font-mono text-[10px] text-muted-foreground">@{b.twitterHandle}</span>
              )}
              <span className="font-mono text-[10px] text-primary ml-auto">{b.builderCode}</span>
              {b.walletVerified && <Shield className="h-3 w-3 text-emerald-400 shrink-0" />}
              {b.score !== null && (
                <span className="font-mono text-[10px] text-muted-foreground">{b.score}</span>
              )}
              {b.humanCheckmark && <CheckCircle2 className="h-3 w-3 text-primary shrink-0" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BuilderCodeManageDialog({ builder, open, onOpenChange }: { builder: BuilderRecord; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { address, isConnected } = useAccount();
  const [codeInput, setCodeInput] = useState((builder as any).builderCode || "");
  const [verifyStatus, setVerifyStatus] = useState<"idle" | "signing" | "verifying" | "success" | "error">("idle");
  const [talentResult, setTalentResult] = useState<any>(null);

  const isVerified = (builder as any).walletVerified;

  const setCodeMutation = useMutation({
    mutationFn: async (builderCode: string) => {
      const res = await fetch(`/api/builders/${builder.id}/builder-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ builderCode }),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to set builder code");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Builder Code Set", description: `Code ${codeInput} saved for ${builder.displayName || builder.name}` });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const handleVerifyWallet = async () => {
    if (!isConnected || !address) {
      toast({ title: "Connect Wallet", description: "Please connect your wallet first.", variant: "destructive" });
      return;
    }

    try {
      setVerifyStatus("signing");
      const message = `Verify wallet ownership for BuilderScout builder #${builder.id}\nWallet: ${address}`;

      const { signMessage } = await import("@wagmi/core");
      const { wagmiConfig } = await import("@/lib/web3");
      const signature = await signMessage(wagmiConfig, { message });

      setVerifyStatus("verifying");
      const res = await fetch(`/api/builders/${builder.id}/verify-wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: address, signature, message }),
        credentials: "include",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Verification failed");
      }

      const data = await res.json();
      setVerifyStatus("success");
      setTalentResult(data.talentCorrelation);
      toast({ title: "Wallet Verified", description: `${address.slice(0, 6)}...${address.slice(-4)} verified for ${builder.displayName || builder.name}` });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
    } catch (err: any) {
      setVerifyStatus("error");
      toast({ title: "Verification Failed", description: err.message || "Could not verify wallet", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm uppercase tracking-[0.1em]">
            Builder Code — {builder.displayName || builder.name}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Register an ERC-8021 Builder Code and verify wallet ownership for on-chain attribution.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 pt-2">
          <div className="space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Wallet Verification</p>
            {isVerified || verifyStatus === "success" ? (
              <div className="flex items-center gap-2 px-3 py-2 border border-emerald-400/20 bg-emerald-400/5">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-[11px] text-emerald-400">
                  Wallet verified: {builder.mainWallet ? `${builder.mainWallet.slice(0, 6)}...${builder.mainWallet.slice(-4)}` : "Connected"}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Connect your wallet and sign a message to verify ownership. This links the wallet to the builder's Talent Protocol profile.
                </p>
                {!isConnected ? (
                  <p className="text-xs text-amber-400">Connect a wallet using the header button first.</p>
                ) : (
                  <button
                    onClick={handleVerifyWallet}
                    disabled={verifyStatus === "signing" || verifyStatus === "verifying"}
                    className="w-full h-9 text-xs font-mono uppercase tracking-[0.1em] border border-foreground/10 hover:border-foreground/20 transition-colors disabled:opacity-50"
                    data-testid="button-verify-wallet"
                  >
                    {verifyStatus === "signing" ? (
                      <><Loader2 className="h-3 w-3 animate-spin inline mr-1.5" /> Sign Message...</>
                    ) : verifyStatus === "verifying" ? (
                      <><Loader2 className="h-3 w-3 animate-spin inline mr-1.5" /> Verifying...</>
                    ) : (
                      <><Shield className="h-3 w-3 inline mr-1.5" /> Verify Wallet ({address?.slice(0, 6)}...{address?.slice(-4)})</>
                    )}
                  </button>
                )}
              </div>
            )}

            {talentResult?.found && (
              <div className="flex items-center gap-2 px-3 py-2 border border-primary/20 bg-primary/5">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                <span className="text-[11px] text-primary">
                  Linked to Talent Protocol: {talentResult.displayName} (Score: {talentResult.score ?? "N/A"})
                </span>
              </div>
            )}
            {talentResult && !talentResult.found && (
              <div className="flex items-center gap-2 px-3 py-2 border border-foreground/10 bg-foreground/[0.02]">
                <span className="text-[11px] text-muted-foreground">
                  No Talent Protocol profile found for this wallet
                </span>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-foreground/10 pt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">ERC-8021 Builder Code</p>
            <p className="text-xs text-muted-foreground">
              Enter the builder code from{" "}
              <a href="https://base.dev" target="_blank" rel="noopener noreferrer" className="text-primary underline">base.dev</a>.
              Trades of this builder's token will carry their code for attribution.
            </p>
            <div className="flex items-center gap-2">
              <Input
                placeholder="bc_xxxxxxxx"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                className="h-8 text-xs font-mono flex-1"
                data-testid="input-builder-code"
              />
              <Button
                onClick={() => setCodeMutation.mutate(codeInput)}
                disabled={setCodeMutation.isPending || !codeInput.startsWith("bc_")}
                variant="outline"
                className="h-8 px-3 text-xs font-mono uppercase tracking-[0.1em]"
                data-testid="button-save-builder-code"
              >
                {setCodeMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Save"}
              </Button>
            </div>
            {codeInput && !codeInput.startsWith("bc_") && (
              <p className="text-[10px] text-amber-400">Builder code must start with "bc_"</p>
            )}
          </div>

          <BuilderTokenManagement builderId={builder.id} builderName={builder.displayName || builder.name || `Builder #${builder.id}`} />

          {builder.score !== null && builder.score !== undefined && (
            <div className="border-t border-foreground/10 pt-3">
              <div className="flex items-center gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Talent Score</p>
                  <p className="font-mono text-xl font-bold">{builder.score}</p>
                </div>
                {builder.rankPosition && (
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Rank</p>
                    <p className="font-mono text-xl font-bold">#{builder.rankPosition}</p>
                  </div>
                )}
                {builder.humanCheckmark && (
                  <div className="flex items-center gap-1" data-testid={`detail-verified-${builder.id}`}>
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    <div>
                      <span className="font-mono text-[10px] text-primary">Human</span>
                      {(() => {
                        const creds = builder.credentials as Record<string, unknown> | null;
                        const methods = (creds?.humanVerificationMethods as string[]) || [];
                        if (methods.length === 0) return null;
                        return <p className="font-mono text-[9px] text-primary/60">{methods.map(m => VERIFICATION_METHOD_LABELS[m] || m).join(", ")}</p>;
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface DexScreenerToken {
  name: string;
  symbol: string;
  address: string;
  chainId: string;
}

function BuilderTokenManagement({ builderId, builderName }: { builderId: number; builderName: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tokenSearch, setTokenSearch] = useState("");
  const [searchResults, setSearchResults] = useState<DexScreenerToken[]>([]);
  const [searching, setSearching] = useState(false);

  const { data: linkedTokens } = useQuery<{ tokens: { tokenAddress: string; tokenSymbol: string | null; source: string; name: string | null }[] }>({
    queryKey: [`/api/builders/${builderId}/tokens`],
  });

  const linkMutation = useMutation({
    mutationFn: async (token: DexScreenerToken) => {
      const res = await fetch(`/api/admin/builders/${builderId}/link-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenAddress: token.address, tokenSymbol: token.symbol, tokenName: token.name }),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to link token");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Token Linked", description: `Token linked to ${builderName}` });
      queryClient.invalidateQueries({ queryKey: [`/api/builders/${builderId}/tokens`] });
      queryClient.invalidateQueries({ queryKey: ["/api/winners"] });
      setSearchResults([]);
      setTokenSearch("");
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async (tokenAddress: string) => {
      const res = await fetch(`/api/admin/builders/${builderId}/unlink-token/${encodeURIComponent(tokenAddress)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to unlink token");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Token Unlinked", description: `Token unlinked from ${builderName}` });
      queryClient.invalidateQueries({ queryKey: [`/api/builders/${builderId}/tokens`] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const handleSearch = async () => {
    if (!tokenSearch.trim()) return;
    setSearching(true);
    try {
      const isAddress = tokenSearch.startsWith("0x") && tokenSearch.length >= 40;
      const url = isAddress
        ? `https://api.dexscreener.com/latest/dex/tokens/${tokenSearch}`
        : `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(tokenSearch)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("DexScreener search failed");
      const data = await res.json();
      const pairs = data.pairs || [];
      const seen = new Set<string>();
      const results: DexScreenerToken[] = [];
      for (const pair of pairs) {
        const token = pair.baseToken;
        if (!token?.address || seen.has(token.address.toLowerCase())) continue;
        seen.add(token.address.toLowerCase());
        results.push({
          name: token.name || token.symbol,
          symbol: token.symbol,
          address: token.address,
          chainId: pair.chainId || "base",
        });
        if (results.length >= 10) break;
      }
      setSearchResults(results);
    } catch {
      toast({ title: "Search Error", description: "Could not search DexScreener", variant: "destructive" });
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-foreground/10 pt-4" data-testid="section-token-management">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Linked Tokens</p>

      {linkedTokens?.tokens && linkedTokens.tokens.length > 0 ? (
        <div className="space-y-1.5">
          {linkedTokens.tokens.map(t => (
            <div key={t.tokenAddress} className="flex items-center justify-between px-3 py-2 border border-foreground/10 bg-foreground/[0.02]">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="h-3 w-3 text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-mono truncate">{t.tokenSymbol || "?"} — {t.name || "Unknown"}</p>
                  <p className="text-[9px] text-muted-foreground font-mono truncate">{t.tokenAddress}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[9px] text-muted-foreground font-mono">{t.source}</span>
                <button
                  onClick={() => unlinkMutation.mutate(t.tokenAddress)}
                  disabled={unlinkMutation.isPending}
                  className="p-1 hover:bg-destructive/10 rounded transition-colors"
                  data-testid={`button-unlink-token-${t.tokenAddress}`}
                >
                  <Trash2 className="h-3 w-3 text-destructive/60 hover:text-destructive" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No tokens linked to this builder.</p>
      )}

      <div className="space-y-2 pt-1">
        <p className="text-xs text-muted-foreground">Search DexScreener to link a token to this builder.</p>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Token name or 0x address..."
            value={tokenSearch}
            onChange={(e) => setTokenSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
            className="h-8 text-xs font-mono flex-1"
            data-testid="input-token-search"
          />
          <Button
            onClick={handleSearch}
            disabled={searching || !tokenSearch.trim()}
            variant="outline"
            className="h-8 px-3 text-xs font-mono uppercase tracking-[0.1em]"
            data-testid="button-search-token"
          >
            {searching ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
          </Button>
        </div>

        {searchResults.length > 0 && (
          <div className="space-y-1 max-h-[200px] overflow-y-auto border border-foreground/10 p-1.5">
            {searchResults.map(token => {
              const alreadyLinked = linkedTokens?.tokens?.some(
                t => t.tokenAddress.toLowerCase() === token.address.toLowerCase()
              );
              return (
                <div key={token.address} className="flex items-center justify-between px-2 py-1.5 hover:bg-foreground/[0.03] transition-colors">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono truncate">{token.symbol} — {token.name}</p>
                    <p className="text-[9px] text-muted-foreground font-mono truncate">{token.chainId} · {token.address}</p>
                  </div>
                  {alreadyLinked ? (
                    <span className="text-[9px] text-emerald-400 font-mono shrink-0">Linked</span>
                  ) : (
                    <Button
                      onClick={() => linkMutation.mutate(token)}
                      disabled={linkMutation.isPending}
                      variant="outline"
                      size="sm"
                      className="h-6 px-2 text-[10px] font-mono shrink-0"
                      data-testid={`button-link-token-${token.address}`}
                    >
                      {linkMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Link"}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const EVENT_TYPE_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  basename_created: { label: "Basename Created", color: "text-foreground bg-muted border-border/60", icon: "🏷️" },
  smart_contract_deployed: { label: "Contract Deployed", color: "text-primary bg-primary/5 border-primary/20", icon: "📜" },
  github_contribution: { label: "GitHub Contribution", color: "text-foreground bg-muted border-border/60", icon: "💻" },
  wallet_created: { label: "Wallet Created", color: "text-foreground bg-muted border-border/60", icon: "👛" },
  token_transfer: { label: "Token Transfer", color: "text-foreground bg-muted border-border/60", icon: "💸" },
  nft_mint: { label: "NFT Minted", color: "text-foreground bg-muted border-border/60", icon: "🎨" },
};

function getEventConfig(type: string) {
  return EVENT_TYPE_CONFIG[type] || { label: type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()), color: "text-muted-foreground bg-muted/30 border-border/50", icon: "⚡" };
}

function formatEventDate(dateStr: string) {
  if (!dateStr) return "";
  if (/^\d{8}$/.test(dateStr)) {
    return `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`;
  }
  try {
    return new Date(dateStr).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return dateStr;
  }
}

function BuilderActivityDialog({ builderId, builderName, open, onOpenChange }: {
  builderId: number;
  builderName: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [eventsPage, setEventsPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<string>("");

  const { data, isLoading, error } = useQuery<{
    events: Array<{ id: string; type: string; date: string; account?: any; data?: Record<string, any> }>;
    pagination: { current_page: number; last_page: number; total: number };
  }>({
    queryKey: ["/api/builders", builderId, "events", eventsPage, typeFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(eventsPage) });
      if (typeFilter) params.set("type", typeFilter);
      const res = await fetch(`/api/builders/${builderId}/events?${params}`, { credentials: "include" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to fetch events");
      }
      return res.json();
    },
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-hidden flex flex-col" data-testid="dialog-builder-activity">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            Activity — {builderName}
          </DialogTitle>
          <DialogDescription>On-chain and platform events from Talent Protocol</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 mb-2">
          <span className="text-[11px] text-muted-foreground">Filter:</span>
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setEventsPage(1); }}
            className="text-[11px] bg-card border border-border/50 rounded px-1.5 py-0.5 text-foreground"
            data-testid="select-event-type-filter"
          >
            <option value="">All Types</option>
            <option value="smart_contract_deployed">Contract Deployed</option>
            <option value="basename_created">Basename Created</option>
            <option value="github_contribution">GitHub</option>
            <option value="wallet_created">Wallet Created</option>
            <option value="token_transfer">Token Transfer</option>
            <option value="nft_mint">NFT Minted</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1 pr-1">
          {isLoading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}

          {error && (
            <div className="text-center py-8">
              <p className="text-sm text-destructive">{(error as Error).message}</p>
            </div>
          )}

          {!isLoading && !error && data && data.events.length === 0 && (
            <div className="text-center py-12">
              <Activity className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No events found{typeFilter ? " for this type" : ""}.</p>
            </div>
          )}

          {!isLoading && data && data.events.length > 0 && (
            <div className="relative pl-4">
              <div className="absolute left-1.5 top-0 bottom-0 w-px bg-border/50" />
              {data.events.map((event) => {
                const config = getEventConfig(event.type);
                return (
                  <div key={event.id} className="relative pb-4 last:pb-0" data-testid={`event-${event.id}`}>
                    <div className="absolute -left-2.5 top-1 w-2 h-2 rounded-full bg-primary ring-2 ring-background" />
                    <div className="ml-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border ${config.color}`}>
                          <span>{config.icon}</span>
                          {config.label}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {formatEventDate(event.date)}
                        </span>
                      </div>
                      {event.account && (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          {event.account.source && <span className="capitalize">{event.account.source}</span>}
                          {event.account.identifier && (
                            <span className="ml-1 font-mono">
                              {event.account.identifier.length > 20
                                ? `${event.account.identifier.slice(0, 8)}...${event.account.identifier.slice(-6)}`
                                : event.account.identifier}
                            </span>
                          )}
                        </div>
                      )}
                      {event.data && Object.keys(event.data).length > 0 && (
                        <div className="mt-1 text-[10px] text-muted-foreground/80 space-y-0.5">
                          {Object.entries(event.data).slice(0, 5).map(([key, val]) => (
                            <div key={key} className="flex gap-1">
                              <span className="text-muted-foreground/60">{key.replace(/_/g, " ")}:</span>
                              <span className="font-mono truncate max-w-[200px]">{typeof val === "object" ? JSON.stringify(val) : String(val)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {data && data.pagination && data.pagination.last_page > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-border/30">
            <span className="text-[10px] text-muted-foreground">
              Page {data.pagination.current_page} of {data.pagination.last_page} ({data.pagination.total} events)
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-6 px-2 text-[10px]"
                disabled={eventsPage <= 1}
                onClick={() => setEventsPage((p) => Math.max(1, p - 1))}
                data-testid="button-events-prev"
              >
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-6 px-2 text-[10px]"
                disabled={eventsPage >= (data?.pagination?.last_page || 1)}
                onClick={() => setEventsPage((p) => p + 1)}
                data-testid="button-events-next"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function BankrAgentPanel() {
  const { toast } = useToast();
  const [promptText, setPromptText] = useState("");
  const [jobResponse, setJobResponse] = useState<string | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const pollingRef = useRef<{ cancelled: boolean }>({ cancelled: false });

  useEffect(() => {
    return () => {
      pollingRef.current.cancelled = true;
    };
  }, []);

  const { data: bankrStatus } = useQuery({
    queryKey: ["/api/bankr/status"],
    queryFn: () => apiRequest("GET", "/api/bankr/status").then(r => r.json()),
  });

  const { data: bankrInfo, isLoading: infoLoading } = useQuery({
    queryKey: ["/api/bankr/info"],
    queryFn: () => apiRequest("GET", "/api/bankr/info").then(r => r.json()),
    enabled: !!bankrStatus?.configured,
  });

  const { data: partnerStatus } = useQuery({
    queryKey: ["/api/bankr/partner-status"],
    queryFn: () => apiRequest("GET", "/api/bankr/partner-status").then(r => r.json()),
  });

  const { data: bankrBalances, isLoading: balancesLoading } = useQuery({
    queryKey: ["/api/bankr/balances"],
    queryFn: () => apiRequest("GET", "/api/bankr/balances").then(r => r.json()),
    enabled: !!bankrStatus?.configured,
  });

  const promptMutation = useMutation({
    mutationFn: async (prompt: string) => {
      const res = await apiRequest("POST", "/api/bankr/prompt", { prompt });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.jobId) {
        pollingRef.current.cancelled = true;
        setIsPolling(true);
        setJobResponse(null);
        pollJob(data.jobId);
      }
    },
    onError: (err: any) => {
      toast({ title: "Prompt failed", description: err.message, variant: "destructive" });
    },
  });

  const pollJob = useCallback(async (jobId: string) => {
    const tracker = { cancelled: false };
    pollingRef.current = tracker;
    let attempts = 0;
    const maxAttempts = 30;
    const interval = 2000;

    const poll = async () => {
      if (tracker.cancelled) return;
      try {
        const res = await apiRequest("GET", `/api/bankr/job/${jobId}`);
        const data = await res.json();
        if (tracker.cancelled) return;
        if (data.status === "completed") {
          setJobResponse(data.response || JSON.stringify(data, null, 2));
          setIsPolling(false);
          return;
        }
        if (data.status === "failed" || data.status === "error") {
          setJobResponse(`Error: ${data.response || "Job failed"}`);
          setIsPolling(false);
          return;
        }
        attempts++;
        if (attempts < maxAttempts) {
          setTimeout(poll, interval);
        } else {
          setJobResponse("Timed out waiting for response.");
          setIsPolling(false);
        }
      } catch {
        if (tracker.cancelled) return;
        setJobResponse("Failed to poll job status.");
        setIsPolling(false);
      }
    };

    poll();
  }, []);

  const handleSubmitPrompt = () => {
    if (!promptText.trim()) return;
    promptMutation.mutate(promptText.trim());
    setPromptText("");
  };

  const configured = bankrStatus?.configured;
  const wallets = bankrInfo?.wallets || [];
  const socials = bankrInfo?.socialAccounts || [];
  const balances = bankrBalances?.balances || {};

  return (
    <div className="space-y-0" data-testid="panel-bankr">
      <div className="mb-8">
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Bankr Agent</h2>
        <p className="text-sm text-muted-foreground mt-1">Monitor the Bankr agent wallet, token balances, and send commands to the Bankr agent directly.</p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <div className="flex items-center gap-3 mb-4">
          <div className={`w-2 h-2 rounded-full ${configured ? 'bg-green-500' : 'bg-red-500'}`} />
          <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium">
            {configured ? "Connected" : "Not Connected"}
          </p>
        </div>
        {!configured && (
          <p className="text-sm text-muted-foreground">
            Add your BANKR_API_KEY in Secrets to connect. Get your API key from{" "}
            <a href="https://bankr.bot" target="_blank" rel="noopener noreferrer" className="text-primary underline">bankr.bot</a>.
          </p>
        )}
      </div>

      {configured && (
        <>
          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4">Account Info</p>
            {infoLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-3 h-3 animate-spin" />
                Loading...
              </div>
            ) : (
              <div className="space-y-4">
                {wallets.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Wallets</p>
                    <div className="space-y-1">
                      {wallets.map((w: any, i: number) => (
                        <div key={i} className="flex items-center gap-2 text-sm" data-testid={`bankr-wallet-${i}`}>
                          <Wallet className="w-3 h-3 text-muted-foreground" />
                          <span className="font-mono text-xs">{w.chain}</span>
                          <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[300px]">{w.address}</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5"
                            onClick={() => {
                              navigator.clipboard.writeText(w.address);
                              toast({ title: "Copied", description: "Address copied to clipboard" });
                            }}
                            data-testid={`button-copy-wallet-${i}`}
                            aria-label="Copy wallet address"
                          >
                            <Copy className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {socials.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Linked Accounts</p>
                    <div className="space-y-1">
                      {socials.map((s: any, i: number) => (
                        <div key={i} className="flex items-center gap-2 text-sm" data-testid={`bankr-social-${i}`}>
                          <User className="w-3 h-3 text-muted-foreground" />
                          <span className="font-mono text-xs uppercase">{s.platform}</span>
                          <span className="text-xs text-muted-foreground">@{s.username}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {bankrInfo?.bankrClub && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Bankr Club</p>
                    <Badge variant={bankrInfo.bankrClub.active ? "default" : "secondary"} data-testid="bankr-club-status">
                      {bankrInfo.bankrClub.active ? "Active" : "Inactive"}
                      {bankrInfo.bankrClub.subscriptionType && ` — ${bankrInfo.bankrClub.subscriptionType}`}
                    </Badge>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4">Token Balances</p>
            {balancesLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-3 h-3 animate-spin" />
                Loading balances...
              </div>
            ) : (
              <div className="space-y-3">
                {typeof balances === "object" && !Array.isArray(balances) ? (
                  Object.entries(balances).map(([chain, chainData]: [string, any]) => (
                    <div key={chain} className="border border-foreground/10 p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs uppercase tracking-[0.1em] font-medium">{chain}</span>
                        {chainData?.nativeUsd && (
                          <span className="font-mono text-xs text-muted-foreground">${parseFloat(chainData.nativeUsd).toFixed(2)}</span>
                        )}
                      </div>
                      {chainData?.nativeBalance && (
                        <p className="text-xs text-muted-foreground mb-2">
                          Native: {parseFloat(chainData.nativeBalance).toFixed(6)}
                        </p>
                      )}
                      {chainData?.tokenBalances && Array.isArray(chainData.tokenBalances) && chainData.tokenBalances.length > 0 && (
                        <div className="space-y-1">
                          {chainData.tokenBalances.slice(0, 10).map((tb: any, i: number) => (
                            <div key={i} className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground truncate max-w-[200px]">
                                {tb.token?.baseToken?.symbol || tb.token?.baseToken?.name || "Unknown"}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono">{typeof tb.token?.balance === "number" ? tb.token.balance.toFixed(4) : tb.token?.balance}</span>
                                {tb.token?.balanceUSD != null && (
                                  <span className="text-muted-foreground font-mono">${parseFloat(tb.token.balanceUSD).toFixed(2)}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {(!chainData?.tokenBalances || chainData.tokenBalances.length === 0) && !chainData?.nativeBalance && (
                        <p className="text-xs text-muted-foreground">No tokens found</p>
                      )}
                    </div>
                  ))
                ) : Array.isArray(balances) && balances.length > 0 ? (
                  balances.map((b: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-sm border-b border-foreground/5 pb-1">
                      <span className="font-mono text-xs">{b.symbol || b.token}</span>
                      <span className="font-mono text-xs text-muted-foreground">{b.balance} ({b.chain})</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground">No balance data available</p>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-2">Agent Prompt</p>
            <p className="text-xs text-muted-foreground mb-4">
              Send natural language commands to the Bankr agent — check prices, view launched tokens, query fees, or perform swaps.
            </p>
            <div className="flex gap-2 mb-4">
              <Input
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="e.g. show my launched tokens, check fees for TOKEN..."
                className="font-mono text-xs"
                onKeyDown={(e) => e.key === "Enter" && handleSubmitPrompt()}
                disabled={promptMutation.isPending || isPolling}
                data-testid="input-bankr-prompt"
              />
              <Button
                onClick={handleSubmitPrompt}
                disabled={!promptText.trim() || promptMutation.isPending || isPolling}
                size="sm"
                data-testid="button-bankr-submit"
              >
                {promptMutation.isPending || isPolling ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Send className="w-3 h-3" />
                )}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1 mb-4">
              {["show my launched tokens", "what is the price of ETH?", "check my balances", "show my fees"].map((q) => (
                <Button
                  key={q}
                  variant="outline"
                  size="sm"
                  className="text-[10px] h-6 font-mono"
                  onClick={() => {
                    setPromptText(q);
                  }}
                  disabled={promptMutation.isPending || isPolling}
                  data-testid={`button-bankr-quick-${q.replace(/\s+/g, "-")}`}
                >
                  {q}
                </Button>
              ))}
            </div>
            {isPolling && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground border border-foreground/10 p-3" data-testid="bankr-polling">
                <Loader2 className="w-3 h-3 animate-spin" />
                Processing...
              </div>
            )}
            {jobResponse && !isPolling && (
              <div className="border border-foreground/10 p-3" data-testid="bankr-response">
                <p className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground mb-2">Response</p>
                <pre className="text-xs whitespace-pre-wrap text-foreground leading-relaxed">{jobResponse}</pre>
              </div>
            )}
          </div>

          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-2">Fee Economics</p>
            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Swap Fee</span>
                <span className="font-mono text-foreground">1.2%</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Builder Share</span>
                <span className="font-mono text-foreground">57%</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Bankr</span>
                <span className="font-mono text-foreground">36.1%</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Ecosystem</span>
                <span className="font-mono text-foreground">1.9%</span>
              </div>
              <div className="flex justify-between">
                <span>Protocol</span>
                <span className="font-mono text-foreground">5%</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Fees are claimed in ETH/WETH. Use the prompt above or visit{" "}
              <a href="https://bankr.bot" target="_blank" rel="noopener noreferrer" className="text-primary underline">bankr.bot</a>{" "}
              to claim earned fees.
            </p>
          </div>

          <div className="border-t border-foreground/10 py-6">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-2 h-2 rounded-full ${partnerStatus?.configured ? 'bg-green-500' : 'bg-red-500'}`} />
              <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium">
                Partner API {partnerStatus?.configured ? "Connected" : "Not Connected"}
              </p>
            </div>
            {partnerStatus?.configured ? (
              <div className="space-y-2 text-sm">
                {partnerStatus.deployWallet && (
                  <div className="flex justify-between border-b border-foreground/5 pb-1">
                    <span className="text-muted-foreground">Deploy Wallet</span>
                    <span className="font-mono text-[11px] truncate max-w-[250px]">{partnerStatus.deployWallet}</span>
                  </div>
                )}
                {partnerStatus.feeWallet && (
                  <div className="flex justify-between border-b border-foreground/5 pb-1">
                    <span className="text-muted-foreground">Fee Wallet</span>
                    <span className="font-mono text-[11px] truncate max-w-[250px]">{partnerStatus.feeWallet}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Partner Fee Split</span>
                  <span className="font-mono text-foreground">{partnerStatus.feeSplit}%</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Use "Launch Token" from the Scout Feed to deploy tokens via the Partner API.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Add BANKR_PARTNER_KEY to enable programmatic token launches from the dashboard.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function HowItWorksPanel() {
  return (
    <div className="space-y-0" data-testid="panel-how-it-works">
      <div className="mb-8">
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">How BuilderScout Works</h2>
        <p className="text-sm text-muted-foreground mt-1">The full pipeline — from discovering builders on X to helping them become self-sustainable through community-driven token launches on Base.</p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">The Vision</p>
        <p className="text-sm text-muted-foreground leading-relaxed">
          BuilderScout exists to help builders become self-sustainable. Powered by Zeno and Talent Protocol, it discovers great builders on X, evaluates their work on potential, and launches community-driven fair tokens for qualifying projects through Bankr on Base. A 1.2% swap fee on every trade — with 57% flowing directly to the builder — turns real innovation into an ongoing income stream. ERC-8021 Builder Codes provide transparent onchain attribution for every transaction. Graduated tokens unlock Coinbase Token Manager for vesting schedules, community airdrops, and $SCOUT LP pairing. The market reacts in real-time to builder growth and engagement, creating a direct feedback loop between building and value.
        </p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">The $SCOUT Flywheel</p>
        <p className="text-sm text-muted-foreground leading-relaxed mb-4">
          $SCOUT is the builder index token. When a project token proves real community traction, it graduates and pairs with $SCOUT in a liquidity pool — connecting every successful builder to the broader ecosystem.
        </p>
        <div className="flex items-center gap-0">
          {[
            { label: "Discover", desc: "Find great builders" },
            { label: "Launch", desc: "Fair community token" },
            { label: "Support", desc: "Community participates" },
            { label: "Graduate", desc: "Fees fund builders" },
          ].map((item, i) => (
            <div key={item.label} className="flex-1 text-center py-3 border border-foreground/10">
              <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium">{item.label}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{item.desc}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-3">
          More builders supported = more community-driven launches = more sustainable income for the builders who deserve it.
        </p>
      </div>

      <div className="space-y-0">
        <PipelineStep step={1} title="Discovery — Finding Builders Who Deserve Support" icon={Radar}>
          <p>BuilderScout continuously scans X for builders shipping real projects — people building things that matter. It draws from three sources:</p>
          <div className="space-y-0 mt-3">
            <div className="border-t border-foreground/10 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">Followed Accounts</span>
              <p>Every account @BuilderScout follows on X is automatically monitored for project announcements.</p>
            </div>
            <div className="border-t border-foreground/10 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">Watch List & Keywords</span>
              <p>Additional handles and keyword queries configured in Settings.</p>
            </div>
            <div className="border-t border-foreground/10 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">Talent Protocol Database</span>
              <p>Verified builders synced from Talent Protocol — reputation scores, onchain credentials, and social handles.</p>
            </div>
          </div>
        </PipelineStep>

        <PipelineStep step={2} title="Evaluation — Potential, Not Hype" icon={Brain}>
          <p>Every discovered builder is evaluated on what they've actually built — not follower counts or engagement farming.</p>

          <div className="mt-3 space-y-2">
            {[
              { label: "Technical Potential & Project Substance", pct: 30 },
              { label: "Builder Credibility & Reputation", pct: 25 },
              { label: "Community Traction & Engagement", pct: 20 },
              { label: "AI / Crypto / Web3 Relevance", pct: 25 },
            ].map((c) => (
              <div key={c.label}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-foreground">{c.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{c.pct}%</span>
                </div>
                <div className="w-full bg-muted h-1">
                  <div className="bg-primary h-1" style={{ width: `${c.pct}%` }}></div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-6 mt-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground block mb-0.5">Talent Protocol</span>
              <p>Builder Score, verified credentials, rank, onchain reputation.</p>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground block mb-0.5">GitHub</span>
              <p>Real code, real repos, contribution quality and recency.</p>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground block mb-0.5">Deep Review</span>
              <p>X content, community engagement, project traction signals.</p>
            </div>
          </div>
        </PipelineStep>

        <PipelineStep step={3} title="Decision — Protecting Builders & Community" icon={Target}>
          <p>The quality gate ensures only genuine builders with real projects get launched — protecting both the builder and the community:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>AI score must meet the configurable threshold (default: <span className="font-mono text-primary">85/100</span>)</li>
            <li>Must be a genuine project announcement — real work, real shipping</li>
            <li>Builder reputation and verified credentials add weight to the decision</li>
            <li>Cooldown periods ensure thoughtful, sustainable launch cadence</li>
          </ul>
          <div className="border-l-2 border-foreground/10 pl-3 mt-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Filtered out</p>
            <p className="text-xs text-muted-foreground">Memes, price speculation, promotions, general commentary — anything that isn't real building.</p>
          </div>
        </PipelineStep>

        <PipelineStep step={4} title="Launch — Community-Driven Fair Token through Bankr" icon={Rocket}>
          <p>Qualifying builders receive a community-driven fair token launch through Bankr — no presale, no insiders:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>The agent replies to the builder's X post with a @bankrbot command to create the token</li>
            <li>Fair launch through Bankr on Base — the community participates from the start</li>
            <li>1.2% swap fee on every trade — 57% flows directly to the builder</li>
            <li>ERC-8021 Builder Codes provide onchain attribution, linking every trade back to the builder</li>
            <li>Every decision logged with full reasoning for transparency and trust</li>
          </ul>
          <div className="border-l-2 border-foreground/10 pl-3 mt-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Fee Economics</p>
            <p className="text-xs text-muted-foreground">Each swap incurs a 1.2% fee — 57% goes to the builder, the rest supports the protocol and liquidity. ERC-8021 Builder Codes ensure transparent, verifiable onchain attribution.</p>
          </div>
          <div className="border-l-2 border-foreground/10 pl-3 mt-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Safety</p>
            <p className="text-xs text-muted-foreground">Manual approval mode available. Daily caps and cooldowns ensure sustainable, thoughtful launches.</p>
          </div>
        </PipelineStep>

        <PipelineStep step={5} title="Monitoring — Market Reflects Builder Innovation" icon={BarChart3}>
          <p>After launch, the market becomes a real-time signal of builder quality and community engagement:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>Real-time price, volume, and liquidity tracked via DexScreener</li>
            <li>Community engagement and builder innovation drive organic traction</li>
            <li>Graduation window: volume threshold (default: $100K) within 3 hours proves real demand</li>
          </ul>
        </PipelineStep>

        <PipelineStep step={6} title="Graduation — Builder Becomes Self-Sustainable" icon={Award}>
          <p>Tokens that prove real community traction graduate — the builder becomes self-sustainable:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>Graduated tokens pair with $SCOUT in a liquidity pool on Base</li>
            <li>Trading fees flow continuously to the builder and their community</li>
            <li>Each graduation strengthens the $SCOUT builder index</li>
            <li>Builders showcased in the portfolio — recognized for real work</li>
          </ul>
          <div className="border-l-2 border-foreground/10 pl-3 mt-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Coinbase Token Manager</p>
            <p className="text-xs text-muted-foreground">Graduated tokens unlock advanced token management through Coinbase Token Manager — vesting schedules for builder allocations, community airdrops to reward early supporters, and $SCOUT LP pairing for deep, sustainable liquidity.</p>
          </div>
        </PipelineStep>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">Scan Schedule</p>
        <p className="text-sm text-muted-foreground leading-relaxed">
          When scouting is active, scans run automatically at the configured frequency (default: every 6 hours). Manual scans can be triggered any time from the Scout Feed. Paused systems skip scheduled scans until resumed.
        </p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">Powered By</p>
        <div className="text-sm text-muted-foreground leading-relaxed">
          <ul className="list-none space-y-1">
            <li><span className="font-medium text-foreground">Zeno</span> — Scout intelligence infrastructure powering builder discovery and fair launches</li>
            <li><span className="font-medium text-foreground">Talent Protocol</span> — Potential-based builder reputation and verified credentials</li>
            <li><span className="font-medium text-foreground">@bankrbot</span> — Community-driven fair token launches on Base</li>
            <li><span className="font-medium text-foreground">xAI Grok</span> — AI evaluation ensuring only genuine builders qualify</li>
            <li><span className="font-medium text-foreground">Coinbase Token Manager</span> — Vesting schedules, community airdrops, and $SCOUT LP pairing for graduated tokens</li>
            <li><span className="font-medium text-foreground">DexScreener</span> — Real-time market signal tracking for builder tokens</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

interface ScoutTokenData {
  tokenAddress: string;
  poolWallet: string;
  price: string | null;
  marketCap: number | null;
  fdv: number | null;
  priceChange: { h1: number | null; h6: number | null; h24: number | null } | null;
  txns: { h1: { buys: number; sells: number }; h24: { buys: number; sells: number } } | null;
  totalVolume: { h1: number; h6: number; h24: number };
  totalLiquidity: number;
  pairCount: number;
  pairs: Array<{
    pairAddress: string;
    url: string;
    baseToken: { address: string; name: string; symbol: string };
    quoteToken: { address: string; name: string; symbol: string };
    priceUsd: string | null;
    volume: { h1: number | null; h6: number | null; h24: number | null };
    priceChange: { h1: number | null; h6: number | null; h24: number | null };
    liquidity: { usd: number | null };
    txns: { h1: { buys: number; sells: number }; h24: { buys: number; sells: number } };
    marketCap: number | null;
    capitalEfficiency: number | null;
  }>;
}

interface PortfolioItem {
  id: number;
  name: string;
  ticker: string;
  tokenAddress: string;
  author: string;
  graduatedAt: string | null;
  pair: {
    priceUsd: string | null;
    volume: { h24: number | null };
    priceChange: { h24: number | null };
    liquidity: { usd: number | null };
    url: string;
  } | null;
  scoutChange24h: number | null;
}

interface SnapshotPoint {
  id: number;
  tokenAddress: string;
  symbol: string | null;
  priceUsd: string | null;
  marketCap: number | null;
  volume24h: number | null;
  liquidity: number | null;
  priceChange24h: number | null;
  snapshotAt: string;
}

function MiniChart({ data, dataKey, color = "currentColor", height = 48, bands }: { data: SnapshotPoint[]; dataKey: "priceUsd" | "volume24h" | "liquidity"; color?: string; height?: number; bands?: Array<{sma: number; upper: number; lower: number}> }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (data.length < 2) {
    return (
      <div className="flex items-center justify-center text-muted-foreground/40 font-mono text-[10px]" style={{ height }}>
        collecting data...
      </div>
    );
  }

  const values = data.map(d => {
    if (dataKey === "priceUsd") return parseFloat(d.priceUsd || "0");
    return (d[dataKey] as number) || 0;
  });

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 300;
  const pad = 2;

  const getY = (v: number) => height - ((v - min) / range) * (height - pad * 2) - pad;

  const pointCoords = values.map((v, i) => ({
    x: (i / (values.length - 1)) * w,
    y: getY(v),
  }));

  const points = pointCoords.map(p => `${p.x},${p.y}`).join(" ");

  const lastVal = values[values.length - 1];
  const firstVal = values[0];
  const trending = lastVal >= firstVal;
  const strokeColor = color === "currentColor" ? (trending ? "#16a34a" : "#dc2626") : color;
  const gradId = `grad-${dataKey}-${trending ? "up" : "down"}`;

  const areaPoints = `0,${height} ${points} ${w},${height}`;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * w;
    let closest = 0;
    let closestDist = Infinity;
    for (let i = 0; i < pointCoords.length; i++) {
      const dist = Math.abs(pointCoords[i].x - mouseX);
      if (dist < closestDist) { closestDist = dist; closest = i; }
    }
    setHoverIdx(closest);
  };

  const handleMouseLeave = () => setHoverIdx(null);

  const bandsData = bands && bands.length === values.length ? bands : null;
  const bandSmaPoints = bandsData ? bandsData.map((b, i) => `${(i / (bandsData.length - 1)) * w},${getY(b.sma)}`).join(" ") : null;
  const bandUpperPoints = bandsData ? bandsData.map((b, i) => `${(i / (bandsData.length - 1)) * w},${getY(b.upper)}`).join(" ") : null;
  const bandLowerPoints = bandsData ? bandsData.map((b, i) => `${(i / (bandsData.length - 1)) * w},${getY(b.lower)}`).join(" ") : null;

  const formatVal = (v: number) => {
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
    if (v < 0.01) return v.toFixed(6);
    if (v < 1) return v.toFixed(4);
    return v.toFixed(2);
  };

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${w} ${height}`}
        className="w-full"
        style={{ height }}
        preserveAspectRatio="none"
        data-testid="chart-mini"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={trending ? "#16a34a" : "#dc2626"} stopOpacity="0.3" />
            <stop offset="100%" stopColor={trending ? "#16a34a" : "#dc2626"} stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={areaPoints} fill={`url(#${gradId})`} />
        {bandsData && bandUpperPoints && (
          <polyline points={bandUpperPoints} fill="none" stroke="#6366f1" strokeWidth="1" strokeDasharray="4,3" opacity="0.4" />
        )}
        {bandsData && bandLowerPoints && (
          <polyline points={bandLowerPoints} fill="none" stroke="#6366f1" strokeWidth="1" strokeDasharray="4,3" opacity="0.4" />
        )}
        {bandsData && bandSmaPoints && (
          <polyline points={bandSmaPoints} fill="none" stroke="#6366f1" strokeWidth="1.5" opacity="0.5" strokeLinejoin="round" />
        )}
        <polyline
          points={points}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {hoverIdx !== null && pointCoords[hoverIdx] && (
          <>
            <line x1={pointCoords[hoverIdx].x} y1={0} x2={pointCoords[hoverIdx].x} y2={height} stroke={strokeColor} strokeWidth="1" opacity="0.4" strokeDasharray="2,2" />
            <circle cx={pointCoords[hoverIdx].x} cy={pointCoords[hoverIdx].y} r="3" fill={strokeColor} stroke="white" strokeWidth="1" />
          </>
        )}
        <text x="2" y="10" fontSize="8" fill="currentColor" opacity="0.3" className="font-mono">{formatVal(max)}</text>
        <text x="2" y={height - 2} fontSize="8" fill="currentColor" opacity="0.3" className="font-mono">{formatVal(min)}</text>
      </svg>
      {hoverIdx !== null && pointCoords[hoverIdx] && (
        <div
          className="absolute top-0 pointer-events-none bg-background/90 border border-foreground/10 px-1.5 py-0.5 font-mono text-[10px]"
          style={{ left: `${(pointCoords[hoverIdx].x / w) * 100}%`, transform: "translateX(-50%)" }}
        >
          {formatVal(values[hoverIdx])}
        </div>
      )}
    </div>
  );
}

interface AnalyticsData {
  liquidityDepth: number | null;
  volumeLiquidityRatio: number | null;
  buyPressure: { h1: number | null; h24: number | null };
  hhi: number;
  concentrationRisk: string;
  poolDominance: Array<{ pair: string; quote: string; share: number; liquidity: number; volume24h: number; volumeShare: number; capitalEfficiency: number | null }>;
  mcLiquidityRatio: number | null;
  partnerAnalytics: Array<{
    partnerToken: { symbol: string; address: string; name: string };
    pairLabel: string;
    price: string | null;
    volume24h: number;
    liquidity: number;
    priceChange24h: number | null;
    buys24h: number;
    sells24h: number;
    poolShare: number;
    volumeShare: number;
    liquidityDepth: number | null;
    priceImpact100: number | null;
    priceImpact1000: number | null;
    scoutPriceChange24h: number | null;
    correlationDirection: string | null;
  }>;
  aggregateByQuote: Array<{
    quote: string;
    poolCount: number;
    totalLiquidity: number;
    totalVolume24h: number;
    liquidityShare: number;
    volumeShare: number;
  }>;
}

interface HistoricalAnalytics {
  vwap: number | null;
  volatility: number | null;
  priceVsVwap: number | null;
  currentPrice: number | null;
  snapshotCount: number;
  rsi: number | null;
  maxDrawdown: number | null;
  sharpeRatio: number | null;
  tokenVelocity: number | null;
  builderBetas: Array<{ name: string; ticker: string; beta: number | null; tokenAddress: string }>;
  macd: { timestamps: string[]; line: number[]; signal: number[]; histogram: number[] } | null;
  volumeProfile: Array<{ priceLevel: number; volume: number }> | null;
  comparativePerformance: { timestamps: string[]; scoutIndexed: number[]; ethIndexed: number[] } | null;
}

interface ValuationsData {
  treasury: {
    totalValue: number;
    composition: Array<{
      pool: string; quote: string; liquidity: number; scoutSideValue: number;
      partnerSideValue: number; allocationPercent: number; feeYieldPercent: number | null;
    }>;
    partnerExposure: Array<{
      symbol: string; address: string; marketCap: number | null;
      scoutLiquidityExposure: number; portfolioWeight: number;
      priceChange24h: number | null; correlationToScout: string | null;
      impactScenarios: Array<{ label: string; multiplier: number; impliedPoolValue: number }>;
    }>;
  };
  nav: {
    portfolioValue: number;
    portfolioTokens: Array<{ name: string; ticker: string; marketCap: number | null; liquidityExposure: number | null }>;
    navPremiumDiscount: number | null;
    graduatedCount: number;
  };
  feeYield: {
    annualizedFees: number;
    feeYieldPercent: number | null;
    pFeeRatio: number | null;
    dailyFees: number;
    swapFeeRate: number;
    poolFees: Array<{ pair: string; quote: string; volume24h: number; dailyFees: number; annualizedFees: number; feeShare: number; liquidity: number }>;
  };
  volumeBased: {
    volumeMcRatio: number | null;
    currentVolume24h: number;
    projections: Array<{ label: string; projectedVolume: number; impliedMc: number | null }>;
  };
  builderGrowth: {
    currentBuilders: number;
    valuePerBuilder: number | null;
    projections: Array<{ label: string; totalBuilders: number; impliedMc: number | null }>;
  };
  liquidityCoverage: {
    ratio: number | null;
    health: string;
    marketCap: number;
    totalLiquidity: number;
  };
  nvt: {
    ratio: number | null;
    signal: string;
  };
  platformMetrics: {
    revenuePerBuilder: number | null;
    liquidityPerBuilder: number | null;
    fairLaunchPremium: number | null;
    graduatedCount: number;
  };
  advancedProjections: {
    liquidityTargets: Array<{ label: string; targetLiquidity: number; growthNeeded: number | null; impliedMcAtCurrentRatio: number | null; impliedAnnualFees: number }>;
    diversifiedMcEstimate: number | null;
  };
  summary: { price: number; marketCap: number; fdv: number };
}

interface FairLaunchScore {
  scores: Array<{ name: string; score: number; benchmark: number; raw: string }>;
  overall: number;
  grade: string;
}

function RadarChart({ scores, overall, grade }: FairLaunchScore) {
  const w = 340;
  const h = 280;
  const cx = w / 2;
  const cy = h / 2;
  const maxR = 85;
  const levels = [25, 50, 75, 100];
  const n = scores.length;
  const angleStep = (2 * Math.PI) / n;
  const startAngle = -Math.PI / 2;

  const getPoint = (index: number, value: number) => {
    const angle = startAngle + index * angleStep;
    const r = (value / 100) * maxR;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };

  const polygonPoints = scores.map((s, i) => getPoint(i, s.score)).map(p => `${p.x},${p.y}`).join(" ");
  const benchmarkPoints = scores.map((s, i) => getPoint(i, s.benchmark)).map(p => `${p.x},${p.y}`).join(" ");

  const fillColor = overall > 70 ? "#16a34a" : overall > 40 ? "#f59e0b" : "#dc2626";

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-[320px]" style={{ overflow: "visible" }} data-testid="chart-radar">
        {levels.map(level => {
          const pts = Array.from({ length: n }, (_, i) => getPoint(i, level));
          return <polygon key={level} points={pts.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="0.5" className="text-foreground/10" />;
        })}
        {scores.map((_, i) => {
          const end = getPoint(i, 100);
          return <line key={i} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="currentColor" strokeWidth="0.5" className="text-foreground/10" />;
        })}
        <polygon points={benchmarkPoints} fill="none" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3,3" opacity="0.4" />
        <polygon points={polygonPoints} fill={fillColor} fillOpacity="0.15" stroke={fillColor} strokeWidth="1.5" />
        {scores.map((s, i) => {
          const p = getPoint(i, s.score);
          return <circle key={i} cx={p.x} cy={p.y} r="3" fill={fillColor} />;
        })}
        {scores.map((s, i) => {
          const labelR = maxR + 22;
          const angle = startAngle + i * angleStep;
          const lx = cx + labelR * Math.cos(angle);
          const ly = cy + labelR * Math.sin(angle);
          const anchor = Math.abs(angle + Math.PI / 2) < 0.1 || Math.abs(angle - Math.PI / 2) < 0.1 ? "middle" : Math.cos(angle) > 0 ? "start" : "end";
          return (
            <text key={i} x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" className="fill-muted-foreground" fontSize="9" fontFamily="monospace">
              {s.name}
            </text>
          );
        })}
        <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" fill={fillColor} fontSize="18" fontFamily="monospace" fontWeight="bold">
          {overall.toFixed(0)}
        </text>
        <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground" fontSize="9" fontFamily="monospace">
          {grade}
        </text>
      </svg>
    </div>
  );
}

function DonutChart({ segments, totalValue }: { segments: Array<{ label: string; value: number; percent: number; color: string; apy?: number | null }>; totalValue: number }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 80;
  const innerR = 55;

  const arcs: Array<{ d: string; color: string; idx: number }> = [];
  let cumAngle = -Math.PI / 2;

  segments.forEach((seg, idx) => {
    const sweep = (seg.percent / 100) * 2 * Math.PI;
    const startX = cx + outerR * Math.cos(cumAngle);
    const startY = cy + outerR * Math.sin(cumAngle);
    const endAngle = cumAngle + sweep;
    const endX = cx + outerR * Math.cos(endAngle);
    const endY = cy + outerR * Math.sin(endAngle);
    const innerStartX = cx + innerR * Math.cos(endAngle);
    const innerStartY = cy + innerR * Math.sin(endAngle);
    const innerEndX = cx + innerR * Math.cos(cumAngle);
    const innerEndY = cy + innerR * Math.sin(cumAngle);
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M ${startX} ${startY} A ${outerR} ${outerR} 0 ${large} 1 ${endX} ${endY} L ${innerStartX} ${innerStartY} A ${innerR} ${innerR} 0 ${large} 0 ${innerEndX} ${innerEndY} Z`;
    arcs.push({ d, color: seg.color, idx });
    cumAngle = endAngle;
  });

  return (
    <div className="flex items-center gap-4">
      <div className="relative flex-shrink-0">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-[180px] h-[180px]" data-testid="chart-donut">
          {arcs.map((arc) => (
            <path
              key={arc.idx}
              d={arc.d}
              fill={arc.color}
              opacity={hovered === null || hovered === arc.idx ? 1 : 0.4}
              className="transition-opacity cursor-pointer"
              onMouseEnter={() => setHovered(arc.idx)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
          <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" className="fill-foreground" fontSize="14" fontFamily="monospace" fontWeight="bold">
            {formatUsd(totalValue)}
          </text>
          <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground" fontSize="8" fontFamily="monospace">
            total value
          </text>
        </svg>
      </div>
      <div className="flex-1 space-y-1">
        {segments.map((seg, i) => (
          <div
            key={i}
            className={`flex items-center justify-between py-1 transition-opacity ${hovered !== null && hovered !== i ? "opacity-40" : ""}`}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: seg.color }} />
              <span className="font-mono text-[11px]">{seg.label}</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className="text-muted-foreground/60">{formatUsd(seg.value)}</span>
              {seg.apy != null && (
                <span className={seg.apy > 100 ? "text-green-600" : "text-muted-foreground/40"}>{seg.apy.toFixed(0)}%</span>
              )}
              <span className="font-medium w-10 text-right">{seg.percent.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function HealthBadge({ value, thresholds, format = "percent" }: { value: number | null; thresholds: [number, number]; format?: "percent" | "ratio" | "number" }) {
  if (value == null) return <span className="font-mono text-[10px] text-muted-foreground/40">—</span>;
  let color: string;
  if (format === "ratio") {
    color = value <= thresholds[0] ? "text-green-600" : value <= thresholds[1] ? "text-amber-500" : "text-red-500";
  } else {
    color = value >= thresholds[1] ? "text-green-600" : value >= thresholds[0] ? "text-amber-500" : "text-red-500";
  }
  const display = format === "percent" ? `${(value * 100).toFixed(1)}%` : value.toFixed(2);
  return <span className={`font-mono text-xs font-medium ${color}`}>{display}</span>;
}

interface HistoryResponse {
  snapshots: SnapshotPoint[];
  liquidityFlow: Array<{ timestamp: string; delta: number; cumulativeFlow: number }>;
  bollingerBands: Array<{ timestamp: string; sma: number; upper: number; lower: number }>;
  volumeFlow: Array<{ timestamp: string; value: number }>;
  feeRevenue: Array<{ timestamp: string; hourlyFees: number; cumulativeFees: number }>;
}

interface CorrelationMatrixData {
  tokens: string[];
  matrix: number[][];
}

interface BuilderRevenueData {
  builders: Array<{ name: string; ticker: string; dailyRevenue: number; annualizedRevenue: number }>;
  totalDailyRevenue: number;
  totalAnnualizedRevenue: number;
  builderFeeShare: number;
  swapFeeRate: number;
  scoutEcosystemDailyFees: number;
}

interface HoldersData {
  holders: Array<{ address: string; quantity: number; percentage: number }>;
  totalHolders: number;
  topHolderConcentration: number;
}

interface PriceImpactData {
  poolImpacts: Array<any>;
  aggregateImpacts: Array<{ tradeSize: number; priceImpactPercent: number }>;
  totalLiquidity: number;
}

function ScoutTokenPanel() {
  const { toast } = useToast();
  const [historyDays, setHistoryDays] = useState(7);
  const [showBB, setShowBB] = useState(false);

  const { data: scoutData, isLoading, dataUpdatedAt } = useQuery<ScoutTokenData>({
    queryKey: ["/api/scout-token"],
    refetchInterval: 60000,
  });

  const { data: portfolio = [] } = useQuery<PortfolioItem[]>({
    queryKey: ["/api/scout-token/portfolio"],
    refetchInterval: 60000,
  });

  const { data: historyRaw } = useQuery<HistoryResponse>({
    queryKey: ["/api/scout-token/history", historyDays],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/history?days=${historyDays}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      if (Array.isArray(json)) return { snapshots: json, liquidityFlow: [], bollingerBands: [] };
      return json;
    },
    refetchInterval: 300000,
  });

  const history = historyRaw?.snapshots ?? [];
  const liquidityFlow = historyRaw?.liquidityFlow ?? [];
  const bollingerBands = historyRaw?.bollingerBands ?? [];
  const volumeFlow = historyRaw?.volumeFlow ?? [];
  const feeRevenue = historyRaw?.feeRevenue ?? [];

  const { data: analytics } = useQuery<AnalyticsData>({
    queryKey: ["/api/scout-token/analytics"],
    refetchInterval: 60000,
  });

  const { data: historicalAnalytics } = useQuery<HistoricalAnalytics>({
    queryKey: ["/api/scout-token/analytics/historical"],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/analytics/historical?days=${historyDays}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const { data: valuations } = useQuery<ValuationsData>({
    queryKey: ["/api/scout-token/valuations"],
    refetchInterval: 300000,
  });

  const { data: fairLaunchScore } = useQuery<FairLaunchScore>({
    queryKey: ["/api/scout-token/fair-launch-score"],
    refetchInterval: 300000,
  });

  const { data: correlationMatrix } = useQuery<CorrelationMatrixData>({
    queryKey: ["/api/scout-token/correlation-matrix"],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/correlation-matrix?days=7`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const { data: builderRevenue } = useQuery<BuilderRevenueData>({
    queryKey: ["/api/scout-token/builder-revenue"],
    refetchInterval: 300000,
  });

  const { data: holders } = useQuery<HoldersData>({
    queryKey: ["/api/scout-token/holders"],
    refetchInterval: 300000,
  });

  const { data: priceImpact } = useQuery<PriceImpactData>({
    queryKey: ["/api/scout-token/price-impact"],
    refetchInterval: 300000,
  });

  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    toast({ title: "Copied", description: "Address copied to clipboard." });
  };

  const updatedAgo = dataUpdatedAt ? (() => {
    const diff = Math.floor((Date.now() - dataUpdatedAt) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  })() : null;

  if (isLoading) {
    return (
      <div className="space-y-6" data-testid="panel-scout-token">
        <div>
          <h2 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">$SCOUT Analytics</h2>
          <p className="text-sm text-muted-foreground mt-1">Loading token data...</p>
        </div>
        <SkeletonRow lines={3} />
        <SkeletonRow lines={3} />
        <SkeletonRow lines={3} />
      </div>
    );
  }

  if (!scoutData) {
    return (
      <div className="space-y-6" data-testid="panel-scout-token">
        <div>
          <h2 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">$SCOUT Analytics</h2>
          <p className="text-sm text-muted-foreground mt-1">Unable to load token data. Try again later.</p>
        </div>
      </div>
    );
  }

  const sortedPairs = [...scoutData.pairs].sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  const portfolioWithPairs = portfolio.filter(p => p.pair);

  return (
    <div className="space-y-6" data-testid="panel-scout-token">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">$SCOUT Analytics</h2>
            {updatedAgo && (
              <span className="font-mono text-[10px] text-muted-foreground/40" data-testid="text-data-freshness">Updated {updatedAgo}</span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Builder index token on Base. {scoutData.pairCount} active pools. Data from DexScreener, refreshes every 60s.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => copyAddress(scoutData.tokenAddress)}
            className="text-xs font-mono text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
            data-testid="button-copy-scout-address"
          >
            <Copy className="h-3 w-3" />
            {scoutData.tokenAddress.slice(0, 6)}...{scoutData.tokenAddress.slice(-4)}
          </button>
          <a
            href={`https://dexscreener.com/base/${scoutData.tokenAddress}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-foreground transition-colors"
            data-testid="link-dexscreener-scout"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-baseline gap-4 sm:gap-8 border-t border-foreground/10 py-4">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Price</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold" data-testid="text-scout-price">{formatPrice(scoutData.price)}</p>
        </div>
        <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Cap</p>
          <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-scout-mcap">{formatUsd(scoutData.marketCap)}</p>
        </div>
        <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Volume</p>
          <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-scout-volume">{formatUsd(scoutData.totalVolume.h24)}</p>
        </div>
        <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
          <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-scout-liquidity">{formatUsd(scoutData.totalLiquidity)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6 border-t border-foreground/10 py-4">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">1h</p>
          <PriceChange value={scoutData.priceChange?.h1 ?? null} />
        </div>
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">6h</p>
          <PriceChange value={scoutData.priceChange?.h6 ?? null} />
        </div>
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">24h</p>
          <PriceChange value={scoutData.priceChange?.h24 ?? null} />
        </div>
        <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">FDV</p>
          <p className="font-mono text-sm font-medium" data-testid="text-scout-fdv">{formatUsd(scoutData.fdv)}</p>
        </div>
        {scoutData.txns && (
          <>
            <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
            <div>
              <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Txns 1h</p>
              <p className="font-mono text-sm">
                <span className="text-green-600">{scoutData.txns.h1.buys}B</span>
                <span className="text-muted-foreground/30 mx-1">/</span>
                <span className="text-red-600">{scoutData.txns.h1.sells}S</span>
              </p>
            </div>
            <div>
              <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Txns 24h</p>
              <p className="font-mono text-sm">
                <span className="text-green-600">{scoutData.txns.h24.buys}B</span>
                <span className="text-muted-foreground/30 mx-1">/</span>
                <span className="text-red-600">{scoutData.txns.h24.sells}S</span>
              </p>
            </div>
          </>
        )}
      </div>

      <div className="border-t border-foreground/10 py-4">
        <div className="flex items-center justify-between mb-3">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground">Price History</p>
          <div className="flex items-center gap-1">
            {[1, 7, 30].map(d => (
              <button
                key={d}
                onClick={() => setHistoryDays(d)}
                className={`font-mono text-xs px-2 py-0.5 transition-colors ${historyDays === d ? "text-foreground bg-foreground/10" : "text-muted-foreground hover:text-foreground"}`}
                data-testid={`button-history-${d}d`}
              >
                {d}D
              </button>
            ))}
            <button
              onClick={() => setShowBB(!showBB)}
              className={`font-mono text-xs px-2 py-0.5 ml-1 transition-colors ${showBB ? "text-indigo-400 bg-indigo-400/10" : "text-muted-foreground hover:text-foreground"}`}
              data-testid="button-toggle-bb"
            >
              BB
            </button>
          </div>
        </div>
        <MiniChart data={history} dataKey="priceUsd" height={64} bands={showBB && bollingerBands.length > 0 ? (() => {
          const offset = history.length - bollingerBands.length;
          return history.map((_, i) => {
            const b = i < offset ? bollingerBands[0] : bollingerBands[i - offset];
            return { sma: b.sma, upper: b.upper, lower: b.lower };
          });
        })() : undefined} />
        {history.length >= 2 && (
          <div className="flex justify-between mt-1">
            <span className="font-mono text-[11px] text-muted-foreground/50">
              {new Date(history[0].snapshotAt).toLocaleDateString()}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground/50">
              {new Date(history[history.length - 1].snapshotAt).toLocaleDateString()}
            </span>
          </div>
        )}
      </div>

      <div className="border-t border-foreground/10 py-4">
        <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
          Pool Breakdown ({sortedPairs.length} pools)
        </p>
        <div className="space-y-0">
          {sortedPairs.map((pair, idx) => (
            <div
              key={pair.pairAddress}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 border-t border-foreground/5 first:border-t-0 hover:bg-foreground/[0.02] transition-colors"
              data-testid={`row-pool-${idx}`}
            >
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-medium">{pair.baseToken.symbol}</span>
                  <span className="text-muted-foreground/30 font-mono text-xs">/</span>
                  <span className="font-mono text-xs text-muted-foreground">{pair.quoteToken.symbol}</span>
                </div>
                <a
                  href={pair.url || `https://dexscreener.com/base/${pair.pairAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground/40 hover:text-foreground transition-colors"
                  data-testid={`link-pool-${idx}`}
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="flex items-center gap-4 sm:gap-6 text-right">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Price</p>
                  <p className="font-mono text-xs">{formatPrice(pair.priceUsd)}</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Vol 24h</p>
                  <p className="font-mono text-xs">{formatUsd(pair.volume?.h24)}</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Liq</p>
                  <p className="font-mono text-xs">{formatUsd(pair.liquidity?.usd)}</p>
                </div>
                {pair.capitalEfficiency != null && (
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">APY</p>
                    <p className={`font-mono text-xs font-medium ${
                      pair.capitalEfficiency > 100 ? "text-green-600" :
                      pair.capitalEfficiency > 50 ? "text-amber-500" : "text-muted-foreground"
                    }`}>
                      {pair.capitalEfficiency.toFixed(0)}%
                    </p>
                  </div>
                )}
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">24h</p>
                  <PriceChange value={pair.priceChange?.h24 ?? null} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-foreground/10 py-4">
        <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Volume Breakdown</p>
        <div className="flex items-baseline gap-6 mt-2">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">1h</p>
            <p className="font-mono text-sm font-medium" data-testid="text-scout-vol-1h">{formatUsd(scoutData.totalVolume.h1)}</p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">6h</p>
            <p className="font-mono text-sm font-medium" data-testid="text-scout-vol-6h">{formatUsd(scoutData.totalVolume.h6)}</p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">24h</p>
            <p className="font-mono text-sm font-medium" data-testid="text-scout-vol-24h">{formatUsd(scoutData.totalVolume.h24)}</p>
          </div>
        </div>
        <MiniChart data={history} dataKey="volume24h" color="#6366f1" height={48} />
      </div>

      {liquidityFlow.length >= 2 && (
        <div className="border-t border-foreground/10 py-4" data-testid="section-liquidity-flow">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Liquidity Flow</p>
          {(() => {
            const flowValues = liquidityFlow.map(f => f.delta);
            const flowMax = Math.max(...flowValues.map(Math.abs), 1);
            const flowW = 300;
            const flowH = 48;
            const mid = flowH / 2;
            const netFlow = flowValues.reduce((a, b) => a + b, 0);

            return (
              <div>
                <svg viewBox={`0 0 ${flowW} ${flowH}`} className="w-full" style={{ height: flowH }} preserveAspectRatio="none" data-testid="chart-liquidity-flow">
                  <defs>
                    <linearGradient id="flow-green" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#16a34a" stopOpacity="0.5" />
                      <stop offset="100%" stopColor="#16a34a" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="flow-red" x1="0" y1="1" x2="0" y2="0">
                      <stop offset="0%" stopColor="#dc2626" stopOpacity="0.5" />
                      <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <line x1="0" y1={mid} x2={flowW} y2={mid} stroke="currentColor" strokeWidth="0.5" opacity="0.1" />
                  {flowValues.map((v, i) => {
                    const x = flowValues.length > 1 ? (i / (flowValues.length - 1)) * flowW : 0;
                    const barH = (Math.abs(v) / flowMax) * (flowH / 2 - 2);
                    const y = v >= 0 ? mid - barH : mid;
                    const barW = Math.max(flowW / flowValues.length - 1, 1);
                    return (
                      <rect
                        key={i}
                        x={x - barW / 2}
                        y={y}
                        width={barW}
                        height={barH}
                        fill={v >= 0 ? "#16a34a" : "#dc2626"}
                        opacity="0.6"
                      />
                    );
                  })}
                </svg>
                <p className="font-mono text-[11px] mt-1">
                  <span className="text-muted-foreground/60">Net flow: </span>
                  <span className={`font-medium ${netFlow >= 0 ? "text-green-600" : "text-red-500"}`}>
                    {netFlow >= 0 ? "+" : ""}{formatUsd(netFlow)}
                  </span>
                </p>
              </div>
            );
          })()}
        </div>
      )}

      {portfolio.length > 0 && (
        <div className="border-t border-foreground/10 py-4">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
            Portfolio Exposure ({portfolioWithPairs.length} tokens)
          </p>
          <p className="text-xs text-muted-foreground/60 mb-3">
            Graduated builder tokens paired with $SCOUT in liquidity pools. Shows correlation between each token and SCOUT 24h performance.
          </p>
          <div className="space-y-0">
            {portfolioWithPairs.map((item) => {
              const itemChange = item.pair?.priceChange?.h24 ?? null;
              const scoutChange = item.scoutChange24h;
              const sameDirection = itemChange !== null && scoutChange !== null && ((itemChange >= 0 && scoutChange >= 0) || (itemChange < 0 && scoutChange < 0));

              return (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 border-t border-foreground/5 first:border-t-0 hover:bg-foreground/[0.02] transition-colors"
                  data-testid={`row-portfolio-${item.id}`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium">{item.name}</span>
                      <span className="font-mono text-xs text-primary">{item.ticker}</span>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground mt-0.5">{item.author}</p>
                  </div>
                  <div className="flex items-center gap-4 sm:gap-6">
                    <div className="text-right">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Price</p>
                      <p className="font-mono text-xs">{formatPrice(item.pair?.priceUsd)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Vol 24h</p>
                      <p className="font-mono text-xs">{formatUsd(item.pair?.volume?.h24)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">24h</p>
                      <PriceChange value={itemChange} />
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Corr</p>
                      {itemChange !== null && scoutChange !== null ? (
                        <span className={`font-mono text-xs font-medium ${sameDirection ? "text-green-600" : "text-amber-500"}`}>
                          {sameDirection ? "aligned" : "diverged"}
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-muted-foreground/40">—</span>
                      )}
                    </div>
                    {item.pair?.url && (
                      <a
                        href={item.pair.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-muted-foreground/40 hover:text-foreground transition-colors"
                        data-testid={`link-portfolio-${item.id}`}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {portfolio.filter(p => !p.pair).length > 0 && (
            <p className="font-mono text-xs text-muted-foreground/40 mt-2">
              {portfolio.filter(p => !p.pair).length} token(s) without market data
            </p>
          )}
        </div>
      )}

      {analytics && (
        <div className="border-t border-foreground/10 py-4">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Health Metrics</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div data-testid="metric-liquidity-depth">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Liquidity Depth</p>
              <HealthBadge value={analytics.liquidityDepth} thresholds={[0.05, 0.15]} />
              <p className="font-mono text-[10px] text-muted-foreground/30 mt-0.5">liq / mcap</p>
              {analytics.liquidityDepth != null && analytics.liquidityDepth > 0.33 && (
                <p className="font-mono text-[10px] text-green-600/60 mt-0.5">Strong organic backing</p>
              )}
            </div>
            <div data-testid="metric-volume-liquidity">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Trading Velocity</p>
              <HealthBadge value={analytics.volumeLiquidityRatio} thresholds={[1, 5]} format="number" />
              <p className="font-mono text-[10px] text-muted-foreground/30 mt-0.5">vol / liq</p>
            </div>
            <div data-testid="metric-buy-pressure">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Buy Pressure 24h</p>
              {analytics.buyPressure.h24 != null ? (
                <div>
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 h-1.5 bg-foreground/5 overflow-hidden">
                      <div
                        className={`h-full transition-all ${analytics.buyPressure.h24 >= 0.5 ? "bg-green-600" : "bg-red-500"}`}
                        style={{ width: `${analytics.buyPressure.h24 * 100}%` }}
                      />
                    </div>
                    <span className={`font-mono text-xs font-medium ${analytics.buyPressure.h24 >= 0.5 ? "text-green-600" : "text-red-500"}`}>
                      {(analytics.buyPressure.h24 * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>
              ) : (
                <span className="font-mono text-xs text-muted-foreground/40">—</span>
              )}
            </div>
            <div data-testid="metric-hhi">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Pool Concentration</p>
              <HealthBadge value={analytics.hhi} thresholds={[0.25, 0.15]} format="number" />
              <div className="flex items-center gap-1.5 mt-0.5">
                <p className="font-mono text-[10px] text-muted-foreground/30">HHI</p>
                <span className={`font-mono text-[10px] font-medium ${
                  analytics.concentrationRisk === "diversified" ? "text-green-600" :
                  analytics.concentrationRisk === "concentrated" ? "text-amber-500" : "text-red-500"
                }`}>{analytics.concentrationRisk}</span>
              </div>
              {analytics.concentrationRisk === "diversified" && (
                <p className="font-mono text-[10px] text-green-600/60 mt-0.5">Organic market-making</p>
              )}
            </div>
          </div>
        </div>
      )}

      {historicalAnalytics && (
        <div className="border-t border-foreground/10 py-4">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Technical Indicators</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div data-testid="metric-vwap">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">VWAP</p>
              {historicalAnalytics.vwap != null ? (
                <div>
                  <p className="font-mono text-xs font-medium">{formatPrice(String(historicalAnalytics.vwap))}</p>
                  {historicalAnalytics.priceVsVwap != null && (
                    <span className={`font-mono text-xs ${historicalAnalytics.priceVsVwap >= 0 ? "text-green-600" : "text-red-500"}`}>
                      {historicalAnalytics.priceVsVwap >= 0 ? "above" : "below"} VWAP ({historicalAnalytics.priceVsVwap >= 0 ? "+" : ""}{historicalAnalytics.priceVsVwap.toFixed(1)}%)
                    </span>
                  )}
                </div>
              ) : (
                <p className="font-mono text-xs text-muted-foreground/40">collecting data...</p>
              )}
            </div>
            <div data-testid="metric-volatility">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Rolling Volatility</p>
              {historicalAnalytics.volatility != null ? (
                <div>
                  <p className="font-mono text-xs font-medium">{historicalAnalytics.volatility.toFixed(1)}%</p>
                  <div className="w-full h-1.5 bg-foreground/5 mt-1 overflow-hidden">
                    <div
                      className={`h-full transition-all ${historicalAnalytics.volatility < 5 ? "bg-green-600" : historicalAnalytics.volatility < 20 ? "bg-amber-500" : "bg-red-500"}`}
                      style={{ width: `${Math.min(historicalAnalytics.volatility, 100)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="font-mono text-xs text-muted-foreground/40">collecting data...</p>
              )}
            </div>
            <div data-testid="metric-rsi">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">RSI (14)</p>
              {historicalAnalytics.rsi != null ? (
                <div>
                  <p className={`font-mono text-xs font-medium ${historicalAnalytics.rsi < 30 ? "text-green-600" : historicalAnalytics.rsi > 70 ? "text-red-500" : "text-amber-500"}`}>
                    {historicalAnalytics.rsi.toFixed(1)}
                  </p>
                  <div className="relative w-full h-1.5 bg-foreground/5 mt-1 overflow-hidden">
                    <div className="absolute left-[30%] top-0 w-px h-full bg-foreground/10" />
                    <div className="absolute left-[70%] top-0 w-px h-full bg-foreground/10" />
                    <div
                      className={`absolute top-0 h-full w-1.5 rounded-full ${historicalAnalytics.rsi < 30 ? "bg-green-600" : historicalAnalytics.rsi > 70 ? "bg-red-500" : "bg-amber-500"}`}
                      style={{ left: `${Math.min(Math.max(historicalAnalytics.rsi, 0), 100)}%`, transform: "translateX(-50%)" }}
                    />
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground/30 mt-0.5">
                    {historicalAnalytics.rsi < 30 ? "oversold" : historicalAnalytics.rsi > 70 ? "overbought" : "neutral"}
                  </p>
                </div>
              ) : (
                <p className="font-mono text-xs text-muted-foreground/40">collecting data...</p>
              )}
            </div>
            <div data-testid="metric-snapshots">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Data Points</p>
              <p className="font-mono text-xs font-medium">{historicalAnalytics.snapshotCount} snapshots</p>
              <p className="font-mono text-[10px] text-muted-foreground/30 mt-0.5">1 per hour</p>
            </div>
          </div>

          {historicalAnalytics.builderBetas.length > 0 && (
            <div className="mt-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Builder Beta</p>
              <p className="text-[10px] text-muted-foreground/40 mb-2">&gt;1 amplified · &lt;1 dampened · negative = inverse to SCOUT</p>
              <div className="space-y-0">
                {historicalAnalytics.builderBetas.map((b) => (
                  <div key={b.tokenAddress} className="flex items-center justify-between py-1.5 border-t border-foreground/5 first:border-t-0" data-testid={`row-beta-${b.ticker}`}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium">{b.name}</span>
                      <span className="font-mono text-[11px] text-primary">{b.ticker}</span>
                    </div>
                    {b.beta != null ? (
                      <span className={`font-mono text-xs font-medium ${b.beta > 1 ? "text-red-500" : b.beta > 0 ? "text-green-600" : "text-amber-500"}`}>
                        {b.beta.toFixed(2)}x
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-muted-foreground/40">—</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {historicalAnalytics && (historicalAnalytics.maxDrawdown != null || historicalAnalytics.sharpeRatio != null || historicalAnalytics.tokenVelocity != null) && (
        <div className="border-t border-foreground/10 py-4" data-testid="section-risk-metrics">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Risk Metrics</p>
          <div className="grid grid-cols-3 gap-4">
            <div data-testid="metric-max-drawdown">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Max Drawdown</p>
              {historicalAnalytics.maxDrawdown != null ? (
                <div>
                  <span className="font-mono text-xs font-medium px-1.5 py-0.5 bg-red-500/10 text-red-500">
                    {historicalAnalytics.maxDrawdown.toFixed(1)}%
                  </span>
                  <p className="font-mono text-[10px] text-muted-foreground/30 mt-0.5">peak-to-trough</p>
                </div>
              ) : (
                <span className="font-mono text-xs text-muted-foreground/40">—</span>
              )}
            </div>
            <div data-testid="metric-sharpe-ratio">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Sharpe Ratio</p>
              {historicalAnalytics.sharpeRatio != null ? (
                <p className={`font-mono text-xs font-medium ${historicalAnalytics.sharpeRatio > 1 ? "text-green-600" : historicalAnalytics.sharpeRatio >= 0 ? "text-amber-500" : "text-red-500"}`}>
                  {historicalAnalytics.sharpeRatio.toFixed(2)}
                </p>
              ) : (
                <span className="font-mono text-xs text-muted-foreground/40">—</span>
              )}
            </div>
            <div data-testid="metric-token-velocity">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Token Velocity</p>
              {historicalAnalytics.tokenVelocity != null ? (
                <div>
                  <p className="font-mono text-xs font-medium">{historicalAnalytics.tokenVelocity.toFixed(2)}</p>
                  <p className="font-mono text-[10px] text-muted-foreground/30 mt-0.5">
                    {historicalAnalytics.tokenVelocity > 5 ? "speculative" : historicalAnalytics.tokenVelocity >= 1 ? "active" : "holder"}
                  </p>
                  {historicalAnalytics.tokenVelocity < 1 && (
                    <p className="font-mono text-[10px] text-green-600/60 mt-0.5">Community-driven, not speculative</p>
                  )}
                </div>
              ) : (
                <span className="font-mono text-xs text-muted-foreground/40">—</span>
              )}
            </div>
          </div>
        </div>
      )}

      {analytics && analytics.poolDominance.length > 0 && (() => {
        const topPoolIdx = analytics.poolDominance.reduce((best, p, i, arr) => (p.share > arr[best].share ? i : best), 0);
        return (
        <div className="border-t border-foreground/10 py-4">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Pool Dominance</p>
          <div className="flex h-4 w-full overflow-hidden bg-foreground/5" data-testid="chart-pool-dominance">
            {analytics.poolDominance.map((p, i) => {
              const colors = ["bg-primary", "bg-blue-500", "bg-indigo-500", "bg-purple-500", "bg-pink-500", "bg-emerald-500", "bg-amber-500", "bg-red-500"];
              return (
                <div
                  key={i}
                  className={`h-full ${colors[i % colors.length]} transition-all`}
                  style={{ width: `${p.share}%` }}
                  title={`${p.pair}: ${p.share.toFixed(1)}%`}
                />
              );
            })}
          </div>
          <div className="mt-2 space-y-0">
            {analytics.poolDominance.map((p, i) => {
              const colors = ["text-primary", "text-blue-500", "text-indigo-500", "text-purple-500", "text-pink-500", "text-emerald-500", "text-amber-500", "text-red-500"];
              const isTop = i === topPoolIdx;
              return (
                <div key={i} className={`flex items-center justify-between py-1 border-t border-foreground/5 first:border-t-0 ${isTop ? "bg-foreground/[0.03]" : ""}`} data-testid={`row-pool-${i}`}>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-[10px] ${colors[i % colors.length]}`}>{"\u25CF"}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{p.pair}</span>
                    {isTop && <span className="font-mono text-[9px] text-primary px-1 bg-primary/10">TOP</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    {p.capitalEfficiency != null && (
                      <span className="font-mono text-[10px] px-1 py-0.5 bg-emerald-400/10 text-emerald-400">{p.capitalEfficiency.toFixed(0)}% APY</span>
                    )}
                    <span className="font-mono text-[11px] text-muted-foreground/60">{formatUsd(p.liquidity)} liq</span>
                    <span className="font-mono text-[11px] text-muted-foreground/60">{formatUsd(p.volume24h)} vol</span>
                    <span className="font-mono text-[11px] font-medium">{p.share.toFixed(1)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
          {analytics.aggregateByQuote && analytics.aggregateByQuote.length > 1 && (
            <div className="mt-3 pt-2 border-t border-foreground/5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/40 mb-1.5">By Quote Asset</p>
              <div className="flex flex-wrap gap-3">
                {analytics.aggregateByQuote.map((q) => (
                  <div key={q.quote} className="font-mono text-[11px] text-muted-foreground">
                    {q.quote}: {q.liquidityShare.toFixed(1)}% liq · {q.volumeShare.toFixed(1)}% vol
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        );
      })()}

      {analytics && analytics.partnerAnalytics && analytics.partnerAnalytics.length > 0 && (
        <div className="border-t border-foreground/10 py-4">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Partner Token Analytics</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {analytics.partnerAnalytics.map((pa) => (
              <div key={pa.partnerToken.address} className="border border-foreground/5 p-3" data-testid={`partner-${pa.partnerToken.symbol}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-medium">{pa.pairLabel}</span>
                  {pa.correlationDirection && (
                    <span className={`font-mono text-[10px] px-1.5 py-0.5 ${
                      pa.correlationDirection === "aligned" ? "bg-green-600/10 text-green-600" : "bg-amber-500/10 text-amber-500"
                    }`}>{pa.correlationDirection}</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground/40">Price</p>
                    <p className="font-mono text-xs">{pa.price ? `$${parseFloat(pa.price).toFixed(6)}` : "\u2014"}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground/40">24h Change</p>
                    <p className={`font-mono text-xs ${(pa.priceChange24h ?? 0) >= 0 ? "text-green-600" : "text-red-500"}`}>
                      {pa.priceChange24h != null ? `${pa.priceChange24h >= 0 ? "+" : ""}${pa.priceChange24h.toFixed(1)}%` : "\u2014"}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground/40">Liquidity</p>
                    <p className="font-mono text-xs">{formatUsd(pa.liquidity)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground/40">Volume 24h</p>
                    <p className="font-mono text-xs">{formatUsd(pa.volume24h)}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-muted-foreground/50 border-t border-foreground/5 pt-1.5">
                  <span>{pa.poolShare.toFixed(1)}% of liq</span>
                  <span>{pa.volumeShare.toFixed(1)}% of vol</span>
                  <span>{pa.buys24h}B / {pa.sells24h}S</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {fairLaunchScore && (
        <div className="border-t border-foreground/10 py-4">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Fair Launch Health</p>
          <p className="text-xs text-muted-foreground/40 mb-4">
            Multi-dimensional scoring vs typical fair launch benchmarks (dashed line). No pre-mine, no VC allocation, 100% community-driven.
          </p>
          <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-4" data-testid="fair-launch-health">
            <RadarChart scores={fairLaunchScore.scores} overall={fairLaunchScore.overall} grade={fairLaunchScore.grade} />
            <div className="mt-3 pt-3 border-t border-foreground/5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {fairLaunchScore.scores.map((s) => (
                  <div key={s.name} className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-muted-foreground/60">{s.name}</span>
                    <div className="flex items-center gap-2">
                      <span className={`font-mono text-[11px] font-medium ${s.score > 70 ? "text-green-600" : s.score > 40 ? "text-amber-500" : "text-red-500"}`}>
                        {s.score.toFixed(0)}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground/30">{s.raw}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {historicalAnalytics?.macd && historicalAnalytics.macd.timestamps.length > 1 && (() => {
        const macd = historicalAnalytics.macd!;
        const len = macd.timestamps.length;
        const w = 600;
        const h = 120;
        const pad = 4;
        const allVals = [...macd.line, ...macd.signal, ...macd.histogram];
        const minV = Math.min(...allVals);
        const maxV = Math.max(...allVals);
        const range = maxV - minV || 1;
        const getY = (v: number) => h - pad - ((v - minV) / range) * (h - pad * 2);
        const getX = (i: number) => (i / (len - 1)) * w;
        const macdLine = macd.line.map((v, i) => `${getX(i)},${getY(v)}`).join(" ");
        const signalLine = macd.signal.map((v, i) => `${getX(i)},${getY(v)}`).join(" ");
        const barW = Math.max(1, w / len - 1);
        const zeroY = getY(0);
        return (
          <div className="border-t border-foreground/10 py-4" data-testid="section-macd">
            <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">MACD (12, 26, 9)</p>
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 120 }} preserveAspectRatio="none">
              {macd.histogram.map((v, i) => (
                <rect key={i} x={getX(i) - barW / 2} y={v >= 0 ? getY(v) : zeroY} width={barW} height={Math.abs(getY(v) - zeroY)} fill={v >= 0 ? "#16a34a" : "#dc2626"} opacity={0.5} />
              ))}
              <polyline points={macdLine} fill="none" stroke="#3b82f6" strokeWidth="1.5" />
              <polyline points={signalLine} fill="none" stroke="#f97316" strokeWidth="1.5" />
              <line x1={0} y1={zeroY} x2={w} y2={zeroY} stroke="currentColor" strokeWidth="0.5" opacity={0.15} />
            </svg>
            <div className="flex gap-4 mt-2">
              <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground"><span className="inline-block w-3 h-0.5 bg-[#3b82f6]" />MACD</span>
              <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground"><span className="inline-block w-3 h-0.5 bg-[#f97316]" />Signal</span>
              <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground"><span className="inline-block w-3 h-1.5 bg-[#16a34a]/50" />Histogram</span>
            </div>
          </div>
        );
      })()}

      {volumeFlow.length > 1 && (() => {
        const ad = volumeFlow;
        const w = 600;
        const h = 100;
        const pad = 4;
        const vals = ad.map(d => d.value);
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);
        const range = maxV - minV || 1;
        const getY = (v: number) => h - pad - ((v - minV) / range) * (h - pad * 2);
        const trending = vals[vals.length - 1] >= vals[0];
        const color = trending ? "#16a34a" : "#dc2626";
        const points = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${getY(v)}`).join(" ");
        return (
          <div className="border-t border-foreground/10 py-4" data-testid="section-accumulation-distribution">
            <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Volume Flow</p>
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 100 }} preserveAspectRatio="none">
              <defs>
                <linearGradient id="ad-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.2} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <polygon points={`0,${h} ${points} ${w},${h}`} fill="url(#ad-grad)" />
              <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" />
            </svg>
            <p className="font-mono text-[10px] text-muted-foreground/50 mt-1">
              {trending ? "↑ Accumulation trend" : "↓ Distribution trend"} — latest: {vals[vals.length - 1].toFixed(2)}
            </p>
          </div>
        );
      })()}

      {feeRevenue.length > 1 && (() => {
        const fr = feeRevenue;
        const w = 600;
        const h = 120;
        const pad = 4;
        const vals = fr.map(d => d.cumulativeFees);
        const maxV = Math.max(...vals);
        const minV = Math.min(...vals, 0);
        const range = maxV - minV || 1;
        const getY = (v: number) => h - pad - ((v - minV) / range) * (h - pad * 2);
        const points = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${getY(v)}`).join(" ");
        const totalFees = vals[vals.length - 1];
        return (
          <div className="border-t border-foreground/10 py-4" data-testid="section-fee-revenue">
            <div className="flex items-baseline justify-between mb-3">
              <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground">Fee Revenue</p>
              <span className="font-mono text-xs text-green-600" data-testid="text-total-cumulative-fees">{formatUsd(totalFees)} cumulative</span>
            </div>
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 120 }} preserveAspectRatio="none">
              <defs>
                <linearGradient id="fee-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#16a34a" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#16a34a" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <polygon points={`0,${h} ${points} ${w},${h}`} fill="url(#fee-grad)" />
              <polyline points={points} fill="none" stroke="#16a34a" strokeWidth="1.5" />
            </svg>
          </div>
        );
      })()}

      {correlationMatrix && correlationMatrix.tokens.length > 0 && (() => {
        const { tokens, matrix } = correlationMatrix;
        const n = tokens.length;
        const cellSize = 48;
        const labelW = 60;
        const labelH = 60;
        const w = labelW + n * cellSize;
        const h = labelH + n * cellSize;
        const getColor = (v: number) => {
          if (v > 0) return `rgba(22, 163, 106, ${Math.abs(v) * 0.7 + 0.1})`;
          if (v < 0) return `rgba(220, 38, 38, ${Math.abs(v) * 0.7 + 0.1})`;
          return "rgba(128, 128, 128, 0.2)";
        };
        return (
          <div className="border-t border-foreground/10 py-4" data-testid="section-correlation-matrix">
            <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Correlation Matrix</p>
            <div className="overflow-x-auto">
              <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ maxHeight: 400 }}>
                {tokens.map((t, i) => (
                  <text key={`top-${i}`} x={labelW + i * cellSize + cellSize / 2} y={labelH - 8} textAnchor="middle" className="fill-current" style={{ fontSize: 9, fontFamily: "monospace" }} opacity={0.6}>{t}</text>
                ))}
                {tokens.map((t, row) => (
                  <g key={`row-${row}`}>
                    <text x={labelW - 6} y={labelH + row * cellSize + cellSize / 2 + 3} textAnchor="end" className="fill-current" style={{ fontSize: 9, fontFamily: "monospace" }} opacity={0.6}>{t}</text>
                    {matrix[row]?.map((val, col) => (
                      <g key={`cell-${row}-${col}`}>
                        <rect x={labelW + col * cellSize} y={labelH + row * cellSize} width={cellSize - 1} height={cellSize - 1} fill={getColor(val)} rx={2} />
                        <text x={labelW + col * cellSize + cellSize / 2} y={labelH + row * cellSize + cellSize / 2 + 3} textAnchor="middle" style={{ fontSize: 8, fontFamily: "monospace" }} className="fill-current" opacity={0.8}>{val.toFixed(2)}</text>
                      </g>
                    ))}
                  </g>
                ))}
              </svg>
            </div>
          </div>
        );
      })()}

      {historicalAnalytics?.volumeProfile && historicalAnalytics.volumeProfile.length > 0 && (() => {
        const vp = historicalAnalytics.volumeProfile!;
        const maxVol = Math.max(...vp.map(v => v.volume));
        const currentPrice = historicalAnalytics.currentPrice;
        const barH = 18;
        const labelW = 80;
        const chartW = 500;
        const h = vp.length * barH + 4;
        let closestIdx = 0;
        if (currentPrice != null) {
          let minDiff = Infinity;
          vp.forEach((v, i) => {
            const diff = Math.abs(v.priceLevel - currentPrice);
            if (diff < minDiff) { minDiff = diff; closestIdx = i; }
          });
        }
        return (
          <div className="border-t border-foreground/10 py-4" data-testid="section-volume-profile">
            <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Volume Profile</p>
            <div className="overflow-x-auto">
              <svg viewBox={`0 0 ${labelW + chartW} ${h}`} className="w-full" style={{ maxHeight: 300 }}>
                {vp.map((v, i) => {
                  const barWidth = maxVol > 0 ? (v.volume / maxVol) * chartW : 0;
                  const isCurrent = i === closestIdx && currentPrice != null;
                  return (
                    <g key={i}>
                      <text x={labelW - 6} y={i * barH + barH / 2 + 3} textAnchor="end" style={{ fontSize: 9, fontFamily: "monospace" }} className="fill-current" opacity={0.5}>{formatPrice(String(v.priceLevel))}</text>
                      <rect x={labelW} y={i * barH + 2} width={barWidth} height={barH - 4} fill={isCurrent ? "#3b82f6" : "#6366f1"} opacity={isCurrent ? 0.8 : 0.4} rx={1} />
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        );
      })()}

      {builderRevenue && (
        <div className="border-t border-foreground/10 py-4" data-testid="section-builder-revenue">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Builder Revenue ({((builderRevenue.builderFeeShare ?? 0.57) * 100).toFixed(0)}% Fee Share)</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
            <div className="bg-foreground/[0.02] border border-foreground/5 p-3" data-testid="text-ecosystem-daily-fees">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/50 mb-1">Ecosystem Daily Fees</p>
              <p className="font-mono text-sm font-medium">{formatUsd(builderRevenue.scoutEcosystemDailyFees)}</p>
            </div>
            <div className="bg-foreground/[0.02] border border-foreground/5 p-3" data-testid="text-total-daily-revenue">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/50 mb-1">Builder Daily Rev</p>
              <p className="font-mono text-sm font-medium text-green-600">{formatUsd(builderRevenue.totalDailyRevenue)}</p>
            </div>
            <div className="bg-foreground/[0.02] border border-foreground/5 p-3" data-testid="text-total-annual-revenue">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/50 mb-1">Annualized</p>
              <p className="font-mono text-sm font-medium">{formatUsd(builderRevenue.totalAnnualizedRevenue)}</p>
            </div>
          </div>
          {builderRevenue.builders.length > 0 && (
            <div className="space-y-0">
              {builderRevenue.builders.map((b, i) => (
                <div key={i} className="flex items-center justify-between py-2 border-t border-foreground/5 first:border-t-0" data-testid={`row-builder-revenue-${i}`}>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-medium">{b.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground/40">{b.ticker}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs text-muted-foreground">{formatUsd(b.dailyRevenue)}/d</span>
                    <span className="font-mono text-xs text-green-600">{formatUsd(b.annualizedRevenue)}/yr</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {historicalAnalytics?.comparativePerformance && historicalAnalytics.comparativePerformance.timestamps.length > 1 && (() => {
        const cp = historicalAnalytics.comparativePerformance!;
        const len = cp.timestamps.length;
        const w = 600;
        const h = 140;
        const pad = 4;
        const allVals = [...cp.scoutIndexed, ...cp.ethIndexed];
        const minV = Math.min(...allVals, 100);
        const maxV = Math.max(...allVals, 100);
        const range = maxV - minV || 1;
        const getY = (v: number) => h - pad - ((v - minV) / range) * (h - pad * 2);
        const getX = (i: number) => (i / (len - 1)) * w;
        const scoutLine = cp.scoutIndexed.map((v, i) => `${getX(i)},${getY(v)}`).join(" ");
        const ethLine = cp.ethIndexed.map((v, i) => `${getX(i)},${getY(v)}`).join(" ");
        const baselineY = getY(100);
        return (
          <div className="border-t border-foreground/10 py-4" data-testid="section-comparative-performance">
            <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">SCOUT vs ETH Performance (Indexed)</p>
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 140 }} preserveAspectRatio="none">
              <line x1={0} y1={baselineY} x2={w} y2={baselineY} stroke="currentColor" strokeWidth="0.5" strokeDasharray="4 3" opacity={0.2} />
              <polyline points={ethLine} fill="none" stroke="#627eea" strokeWidth="1.5" />
              <polyline points={scoutLine} fill="none" stroke="#16a34a" strokeWidth="1.5" />
            </svg>
            <div className="flex gap-4 mt-2">
              <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground"><span className="inline-block w-3 h-0.5 bg-[#16a34a]" />SCOUT ({cp.scoutIndexed[cp.scoutIndexed.length - 1]?.toFixed(1)})</span>
              <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground"><span className="inline-block w-3 h-0.5 bg-[#627eea]" />ETH ({cp.ethIndexed[cp.ethIndexed.length - 1]?.toFixed(1)})</span>
              <span className="text-[10px] font-mono text-muted-foreground/40">base = 100</span>
            </div>
          </div>
        );
      })()}

      {(priceImpact || holders) && (
        <div className="border-t border-foreground/10 py-4" data-testid="section-liquidity-depth-holders">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Liquidity Depth & Distribution</p>

          {priceImpact && priceImpact.aggregateImpacts.length > 0 && (() => {
            const impacts = priceImpact.aggregateImpacts;
            const w = 600;
            const h = 100;
            const pad = 4;
            const maxImpact = Math.max(...impacts.map(d => d.priceImpactPercent), 0.01);
            const getX = (i: number) => (i / (impacts.length - 1 || 1)) * w;
            const getY = (v: number) => h - pad - (v / maxImpact) * (h - pad * 2);
            const stepPoints: string[] = [];
            impacts.forEach((d, i) => {
              const x = getX(i);
              const y = getY(d.priceImpactPercent);
              if (i > 0) stepPoints.push(`${x},${getY(impacts[i - 1].priceImpactPercent)}`);
              stepPoints.push(`${x},${y}`);
            });
            return (
              <div className="mb-4" data-testid="chart-price-impact">
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Price Impact (Slippage)</p>
                <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 100 }} preserveAspectRatio="none">
                  <polyline points={stepPoints.join(" ")} fill="none" stroke="#f97316" strokeWidth="2" />
                  {impacts.map((d, i) => (
                    <circle key={i} cx={getX(i)} cy={getY(d.priceImpactPercent)} r={3} fill="#f97316" />
                  ))}
                </svg>
                <div className="flex gap-4 mt-1">
                  {impacts.map((d, i) => (
                    <span key={i} className="font-mono text-[9px] text-muted-foreground/50">{formatUsd(d.tradeSize)} → {d.priceImpactPercent.toFixed(2)}%</span>
                  ))}
                </div>
              </div>
            );
          })()}

          {holders && holders.holders.length > 0 && (
            <div data-testid="chart-holder-distribution">
              <div className="flex items-baseline justify-between mb-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Holder Distribution</p>
                <span className="font-mono text-[10px] text-muted-foreground/40">{holders.totalHolders} holders — top {holders.topHolderConcentration.toFixed(1)}% concentrated</span>
              </div>
              <div className="space-y-1">
                {holders.holders.slice(0, 20).map((h, i) => (
                  <div key={i} className="flex items-center gap-2" data-testid={`row-holder-${i}`}>
                    <span className="font-mono text-[10px] text-muted-foreground/50 w-20 shrink-0 truncate">{h.address.slice(0, 6)}...{h.address.slice(-4)}</span>
                    <div className="flex-1 h-3 bg-foreground/5 relative">
                      <div className="h-full bg-indigo-500/40" style={{ width: `${Math.min(h.percentage, 100)}%` }} />
                    </div>
                    <span className="font-mono text-[10px] text-muted-foreground/60 w-12 text-right">{h.percentage.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="font-mono text-[10px] text-muted-foreground/30 mt-3">Funding Rate: Not available — DEX only</p>
        </div>
      )}

      {valuations && (
        <div className="border-t border-foreground/10 py-4">
          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-4">Treasury</p>

          <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-4 mb-4" data-testid="treasury-composition">
            <div className="flex items-baseline justify-between mb-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Pool Composition</p>
            </div>
            {valuations.treasury.composition.length > 0 && (
              <DonutChart
                totalValue={valuations.treasury.totalValue}
                segments={valuations.treasury.composition.map((c, i) => {
                  const colors = ["#6366f1", "#3b82f6", "#8b5cf6", "#a855f7", "#ec4899", "#10b981"];
                  return {
                    label: c.pool,
                    value: c.liquidity,
                    percent: c.allocationPercent,
                    color: colors[i % colors.length],
                    apy: c.feeYieldPercent,
                  };
                })}
              />
            )}
          </div>

          {valuations.treasury.partnerExposure.length > 0 && (
            <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3 mb-4" data-testid="partner-exposure">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Partner Token Exposure</p>
              {valuations.treasury.partnerExposure.map((pe) => (
                <div key={pe.address} className="py-2 border-t border-foreground/5 first:border-t-0">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium">{pe.symbol}</span>
                      <span className="font-mono text-xs text-muted-foreground/40">{pe.portfolioWeight.toFixed(1)}% weight</span>
                      {pe.correlationToScout && (
                        <span className={`font-mono text-xs px-1 ${pe.correlationToScout === "aligned" ? "bg-green-600/10 text-green-600" : "bg-amber-500/10 text-amber-500"}`}>
                          {pe.correlationToScout}
                        </span>
                      )}
                    </div>
                    <span className={`font-mono text-[11px] ${(pe.priceChange24h ?? 0) >= 0 ? "text-green-600" : "text-red-500"}`}>
                      {pe.priceChange24h != null ? `${pe.priceChange24h >= 0 ? "+" : ""}${pe.priceChange24h.toFixed(1)}%` : ""}
                    </span>
                  </div>
                  <div className="flex gap-3 text-xs text-muted-foreground/50">
                    <span>Exposure: {formatUsd(pe.scoutLiquidityExposure)}</span>
                    {pe.marketCap != null && <span>MCap: {formatUsd(pe.marketCap)}</span>}
                  </div>
                  <div className="flex gap-2 mt-1.5">
                    {pe.impactScenarios.map((s) => (
                      <div key={s.label} className="flex-1 bg-foreground/5 p-1.5 text-center">
                        <p className="font-mono text-xs text-muted-foreground/40">{s.label} {pe.symbol}</p>
                        <p className="font-mono text-[11px] font-medium">{formatUsd(s.impliedPoolValue)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-4 mt-6">Valuations</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3" data-testid="valuation-nav">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Net Asset Value</p>
              <p className="font-mono text-sm font-medium">{formatUsd(valuations.nav.portfolioValue)}</p>
              <p className="font-mono text-[11px] text-muted-foreground mt-1">{valuations.nav.graduatedCount} builder tokens</p>
              {valuations.nav.navPremiumDiscount != null && (
                <p className={`font-mono text-xs mt-1 ${valuations.nav.navPremiumDiscount >= 0 ? "text-amber-500" : "text-green-600"}`}>
                  {valuations.nav.navPremiumDiscount >= 0 ? "+" : ""}{valuations.nav.navPremiumDiscount.toFixed(1)}% {valuations.nav.navPremiumDiscount >= 0 ? "premium" : "discount"} to NAV
                </p>
              )}
            </div>

            <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3" data-testid="valuation-fee-yield">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Fee Yield</p>
              <div className="flex items-baseline gap-3">
                <div>
                  <p className="font-mono text-sm font-medium">{valuations.feeYield.feeYieldPercent != null ? `${valuations.feeYield.feeYieldPercent.toFixed(1)}%` : "\u2014"}</p>
                  <p className="font-mono text-[10px] text-muted-foreground/30">annual yield</p>
                </div>
                <div>
                  <p className="font-mono text-xs">{valuations.feeYield.pFeeRatio != null ? `${valuations.feeYield.pFeeRatio.toFixed(1)}x` : "\u2014"}</p>
                  <p className="font-mono text-[10px] text-muted-foreground/30">P/Fee</p>
                </div>
              </div>
              <p className="font-mono text-[11px] text-muted-foreground mt-1">
                {formatUsd(valuations.feeYield.dailyFees)}/day · {formatUsd(valuations.feeYield.annualizedFees)}/yr
              </p>
              <p className="font-mono text-xs text-muted-foreground/30 mt-0.5">{(valuations.feeYield.swapFeeRate * 100).toFixed(1)}% swap fee</p>
              <p className="font-mono text-[10px] text-green-600/60 mt-1">Revenue flows to community LPs, not team/VCs</p>
            </div>
          </div>

          {valuations.nvt && (
            <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3 mb-4" data-testid="valuation-nvt">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Network Value to Transactions (NVT)</p>
              <div className="flex items-baseline gap-3">
                <div>
                  <p className="font-mono text-sm font-medium">{valuations.nvt.ratio != null ? valuations.nvt.ratio.toFixed(2) : "\u2014"}</p>
                  <p className="font-mono text-xs text-muted-foreground/30">NVT ratio</p>
                </div>
                <span className={`font-mono text-xs font-medium px-1.5 py-0.5 ${
                  valuations.nvt.signal === "undervalued" ? "bg-green-600/10 text-green-600" :
                  valuations.nvt.signal === "fair" ? "bg-amber-500/10 text-amber-500" :
                  "bg-red-500/10 text-red-500"
                }`}>
                  {valuations.nvt.signal}
                </span>
              </div>
              <p className="font-mono text-[11px] text-muted-foreground/40 mt-1">
                {valuations.nvt.signal === "undervalued" ? "High transaction activity relative to market cap" :
                 valuations.nvt.signal === "fair" ? "Transaction activity proportional to valuation" :
                 "Speculative premium exceeds transaction volume"}
              </p>
            </div>
          )}

          {valuations.platformMetrics && (
            <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3 mb-4" data-testid="platform-metrics">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Platform Metrics</p>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <p className="font-mono text-xs text-muted-foreground/40 mb-0.5">Revenue / Builder</p>
                  {valuations.platformMetrics.revenuePerBuilder != null ? (
                    <p className="font-mono text-sm font-medium">{formatUsd(valuations.platformMetrics.revenuePerBuilder)}<span className="text-muted-foreground/30 text-xs">/yr</span></p>
                  ) : (
                    <p className="font-mono text-xs text-muted-foreground/40">Awaiting first graduation</p>
                  )}
                </div>
                <div>
                  <p className="font-mono text-xs text-muted-foreground/40 mb-0.5">Liquidity / Builder</p>
                  {valuations.platformMetrics.liquidityPerBuilder != null ? (
                    <p className="font-mono text-sm font-medium">{formatUsd(valuations.platformMetrics.liquidityPerBuilder)}</p>
                  ) : (
                    <p className="font-mono text-xs text-muted-foreground/40">Awaiting first graduation</p>
                  )}
                </div>
                <div>
                  <p className="font-mono text-xs text-muted-foreground/40 mb-0.5">Fair Launch Premium</p>
                  {valuations.platformMetrics.fairLaunchPremium != null ? (
                    <div>
                      <p className={`font-mono text-sm font-medium ${valuations.platformMetrics.fairLaunchPremium > 0 ? "text-green-600" : "text-amber-500"}`}>
                        {(valuations.platformMetrics.fairLaunchPremium * 100).toFixed(1)}%
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground/30">
                        {valuations.platformMetrics.fairLaunchPremium > 0 ? "MC exceeds liquidity backing" : "MC below liquidity backing"}
                      </p>
                    </div>
                  ) : (
                    <p className="font-mono text-xs text-muted-foreground/40">{"\u2014"}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {valuations.feeYield.poolFees && valuations.feeYield.poolFees.length > 0 && (
            <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3 mb-4" data-testid="pool-fee-breakdown">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Pool Fee Breakdown</p>
              <div className="space-y-0">
                {valuations.feeYield.poolFees.map((pf, i) => (
                  <div key={i} className="flex items-center justify-between py-1.5 border-t border-foreground/5 first:border-t-0" data-testid={`fee-pool-${i}`}>
                    <span className="font-mono text-[11px]">{pf.pair}</span>
                    <div className="flex items-center gap-3 font-mono text-[11px]">
                      <span className="text-muted-foreground/60">{formatUsd(pf.dailyFees)}/d</span>
                      <span className="text-muted-foreground/60">{formatUsd(pf.annualizedFees)}/yr</span>
                      <span className="font-medium w-12 text-right">{pf.feeShare.toFixed(1)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3 mb-4" data-testid="valuation-liquidity">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Liquidity Coverage</p>
            <div className="flex items-baseline gap-4">
              <div>
                <p className="font-mono text-sm font-medium">{valuations.liquidityCoverage.ratio?.toFixed(1) ?? "\u2014"}x</p>
                <p className="font-mono text-[10px] text-muted-foreground/30">MC / liquidity</p>
              </div>
              <span className={`font-mono text-xs font-medium ${
                valuations.liquidityCoverage.health === "strong" ? "text-green-600" :
                valuations.liquidityCoverage.health === "moderate" ? "text-amber-500" : "text-red-500"
              }`}>
                {valuations.liquidityCoverage.health}
              </span>
            </div>
            {valuations.liquidityCoverage.health === "strong" && (
              <p className="font-mono text-[10px] text-green-600/60 mt-1">Strong organic backing — fair launch advantage</p>
            )}
          </div>

          <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3 mb-4" data-testid="valuation-projections">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Growth Projections</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase text-muted-foreground/40 mb-1.5">Volume Scenarios</p>
                {valuations.volumeBased.projections.map((p) => (
                  <div key={p.label} className="flex items-center justify-between py-1 border-t border-foreground/5 first:border-t-0">
                    <span className="font-mono text-[11px] text-muted-foreground">{p.label}</span>
                    <span className="font-mono text-xs font-medium">{p.impliedMc != null ? formatUsd(p.impliedMc) : "\u2014"}</span>
                  </div>
                ))}
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-muted-foreground/40 mb-1.5">Builder Expansion</p>
                {valuations.builderGrowth.projections.map((p) => (
                  <div key={p.label} className="flex items-center justify-between py-1 border-t border-foreground/5 first:border-t-0">
                    <span className="font-mono text-[11px] text-muted-foreground">{p.label} ({p.totalBuilders})</span>
                    <span className="font-mono text-xs font-medium">{p.impliedMc != null ? formatUsd(p.impliedMc) : "\u2014"}</span>
                  </div>
                ))}
                <p className="font-mono text-[10px] text-muted-foreground/30 mt-1">
                  {formatUsd(valuations.builderGrowth.valuePerBuilder)} per builder
                </p>
              </div>
            </div>
          </div>

          {valuations.advancedProjections && (
            <div className="bg-foreground/[0.02] border border-foreground/5 rounded-sm p-3 mb-4" data-testid="advanced-projections">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Liquidity Growth Targets</p>
              <div className="space-y-0">
                {valuations.advancedProjections.liquidityTargets.map((t, i) => (
                  <div key={i} className="flex items-center justify-between py-1.5 border-t border-foreground/5 first:border-t-0">
                    <div>
                      <span className="font-mono text-xs font-medium">{t.label} liquidity</span>
                      {t.growthNeeded != null && (
                        <span className="font-mono text-[10px] text-muted-foreground/40 ml-2">
                          {t.growthNeeded > 0 ? "+" : ""}{t.growthNeeded.toFixed(0)}% growth
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px]">
                      <span className="text-muted-foreground/60">fees: {formatUsd(t.impliedAnnualFees)}/yr</span>
                      {t.impliedMcAtCurrentRatio != null && (
                        <span className="font-medium">MC: {formatUsd(t.impliedMcAtCurrentRatio)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {valuations.advancedProjections.diversifiedMcEstimate != null && (
                <div className="mt-2 pt-2 border-t border-foreground/5">
                  <p className="font-mono text-xs text-muted-foreground/40">
                    Diversified MC estimate (equal volume distribution): <span className="text-foreground font-medium">{formatUsd(valuations.advancedProjections.diversifiedMcEstimate)}</span>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

    </div>
  );
}

const ANALYTICS_COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16",
];

const ANALYTICS_CHART_BG = "bg-foreground/[0.02] border border-foreground/8";

const ARCHETYPE_COLORS: Record<string, string> = {
  "Code-First": "#3b82f6",
  "Social Builder": "#f59e0b",
  "Onchain Native": "#8b5cf6",
  "Full Stack": "#10b981",
  "Emerging": "#94a3b8",
};

function formatAnalyticsNum(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return "0";
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(1);
}

function formatShortDate(ts: string): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

interface AnalyticsStatCardProps {
  label: string;
  value: string;
  sub?: string;
  testId?: string;
}

function AnalyticsStatCard({ label, value, sub, testId }: AnalyticsStatCardProps) {
  return (
    <div className={`${ANALYTICS_CHART_BG} p-3`} data-testid={testId}>
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">{label}</p>
      <p className="font-mono text-lg font-semibold">{value}</p>
      {sub && <p className="font-mono text-[11px] text-muted-foreground/50 mt-0.5">{sub}</p>}
    </div>
  );
}

function AnalyticsChartCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`${ANALYTICS_CHART_BG} p-4 ${className}`}>{children}</div>;
}

function AnalyticsChartLabel({ text }: { text: string }) {
  return <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">{text}</p>;
}

const AnalyticsTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
      <p className="text-muted-foreground mb-1.5">{label}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 py-0.5">
          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground/80">{entry.name}:</span>
          <span className="font-medium">{typeof entry.value === "number" ? entry.value.toLocaleString(undefined, { maximumFractionDigits: 4 }) : entry.value}</span>
        </div>
      ))}
    </div>
  );
};

interface AnalyticsIntelligenceData {
  totalBuilders: number;
  totalScouts: number;
  totalWinners: number;
  scoreDistribution: Array<{
    name: string;
    score: number;
    hasToken: boolean;
    tokenVolume24h: number | null;
    tokenLiquidity: number | null;
    tokenPriceChange24h: number | null;
    twitterHandle: string | null;
    humanVerified: boolean;
    tags: string[];
    mainRole: string | null;
    builderQualityIndex: number;
    archetype: string;
    predictiveScore: number;
  }>;
  credentialSuccessCorrelation: Array<{
    credential: string;
    totalCount: number;
    totalPercent: number;
    successCount: number;
    successPercent: number;
    nonSuccessCount: number;
    nonSuccessPercent: number;
    liftRatio: number | null;
  }>;
  hiddenPotential: Array<{
    id: number;
    name: string;
    score: number;
    twitterHandle: string | null;
    githubHandle: string | null;
    humanVerified: boolean;
    mainRole: string | null;
    tags: string[];
    githubContributions: number | null;
    githubStars: number | null;
    farcasterFollowers: number | null;
    contractsDeployed: number | null;
    builderQualityIndex: number;
    archetype: string;
    predictiveScore: number;
  }>;
  highEngagementBelowThreshold: Array<{
    project: string;
    author: string;
    score: number;
    status: string;
  }>;
  highCredentialMissing: Array<{
    name: string;
    score: number;
    twitterHandle: string | null;
    humanVerified: boolean;
    mainRole: string | null;
  }>;
  scoutStatusCounts: Record<string, number>;
  scoreHistogram: Array<{ range: string; count: number }>;
  conversionRate: number;
  avgScore: number;
  avgBqi: number;
  archetypeDistribution: Array<{ name: string; count: number; percent: number; color: string }>;
  archetypeRadar: Array<{ archetype: string; code: number; social: number; onchain: number; verification: number; color: string }>;
  credentialDepth: Array<{
    credential: string;
    key: string;
    successMedian: number;
    successP75: number;
    nonSuccessMedian: number;
    nonSuccessP75: number;
    successCount: number;
    nonSuccessCount: number;
  }>;
  correlationMatrix: Array<{ row: string; col: string; value: number }>;
  correlationLabels: string[];
  avgPredictiveScore: number;
}

interface TalentRadarStarItem {
  builderId: number;
  builderName: string;
  twitterHandle: string | null;
  radarScore: number;
  confidence: "low" | "medium" | "high";
  confidencePercent: number;
  highPotential: boolean;
  topFactors: string[];
  components: {
    currentStrength: number;
    trajectoryMomentum: number;
    earlySignalScore: number;
    consistencyScore: number;
  };
  daysSinceFirstSeen: number;
  snapshotCount: number;
}

interface RadarExplanationData {
  id: number;
  builderId: number;
  inputHash: string;
  summary: string;
  fullExplanation: string;
  generatedAt: string;
}

function HiddenPotentialRow({ builder, isAdmin }: {
  builder: { id: number; name: string; score: number; predictiveScore: number; builderQualityIndex: number; archetype: string; mainRole: string | null; humanVerified: boolean; githubContributions: number | null; githubStars: number | null; farcasterFollowers: number | null; contractsDeployed: number | null; twitterHandle: string | null; githubHandle: string | null };
  isAdmin: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const queryClient = useQueryClient();

  const { data: explanation, isLoading, isFetching } = useQuery<RadarExplanationData>({
    queryKey: [`/api/builders/${builder.id}/radar-explanation`],
    enabled: expanded,
    staleTime: 5 * 60 * 1000,
  });

  const regenerateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/builders/${builder.id}/radar-explanation/regenerate`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to regenerate");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.setQueryData([`/api/builders/${builder.id}/radar-explanation`], data);
    },
  });

  return (
    <>
      <tr
        className="border-b border-foreground/5 hover:bg-foreground/[0.02] cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`row-hidden-${builder.id}`}
      >
        <td className="py-2 font-medium">
          <div className="flex items-center gap-1.5">
            {expanded ? <ChevronUp className="h-3 w-3 text-muted-foreground" /> : <ChevronDown className="h-3 w-3 text-muted-foreground" />}
            <Link href={`/builder/${builder.id}`} className="hover:text-emerald-400 transition-colors" onClick={(e: React.MouseEvent) => e.stopPropagation()} data-testid={`link-hidden-builder-${builder.id}`}>{builder.name}</Link>
          </div>
          {!expanded && explanation?.summary && (
            <p className="text-[10px] text-muted-foreground/70 mt-0.5 ml-4.5 line-clamp-1 flex items-center gap-1">
              <Sparkles className="h-2.5 w-2.5 text-amber-500 shrink-0" />
              {explanation.summary}
            </p>
          )}
        </td>
        <td className="py-2 text-right">
          <span className={`font-medium ${builder.predictiveScore >= 60 ? "text-green-500" : builder.predictiveScore >= 30 ? "text-amber-500" : "text-muted-foreground"}`}>
            {builder.predictiveScore}
          </span>
        </td>
        <td className="py-2 text-right">
          <span className={`font-medium ${builder.builderQualityIndex >= 60 ? "text-green-500" : builder.builderQualityIndex >= 30 ? "text-amber-500" : "text-muted-foreground"}`}>
            {builder.builderQualityIndex}
          </span>
        </td>
        <td className="py-2 text-right">
          <span className={`font-medium ${builder.score >= 80 ? "text-green-500" : builder.score >= 60 ? "text-amber-500" : "text-muted-foreground"}`}>
            {builder.score}
          </span>
        </td>
        <td className="py-2">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ARCHETYPE_COLORS[builder.archetype] || "#94a3b8" }} />
            <span className="text-muted-foreground text-[10px]">{builder.archetype}</span>
          </span>
        </td>
        <td className="py-2 text-muted-foreground">{builder.mainRole || "—"}</td>
        <td className="py-2 text-center">{builder.humanVerified ? "✓" : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.githubContributions != null ? formatAnalyticsNum(builder.githubContributions) : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.githubStars != null ? formatAnalyticsNum(builder.githubStars) : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.farcasterFollowers != null ? formatAnalyticsNum(builder.farcasterFollowers) : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.contractsDeployed != null ? String(builder.contractsDeployed) : "—"}</td>
      </tr>
      {expanded && (
        <tr data-testid={`row-explanation-${builder.id}`}>
          <td colSpan={11} className="px-4 py-3 bg-foreground/[0.02]">
            {(isLoading || isFetching) && !explanation ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono py-4" data-testid={`loading-explanation-${builder.id}`}>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Generating Talent Radar explanation...
              </div>
            ) : explanation ? (
              <div className="space-y-3" data-testid={`explanation-content-${builder.id}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-amber-500/80 font-medium">Talent Radar Assessment</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {explanation.generatedAt && (
                      <span className="font-mono text-[9px] text-muted-foreground/40">
                        Generated {new Date(explanation.generatedAt).toLocaleDateString()}
                      </span>
                    )}
                    {isAdmin && (
                      <button
                        onClick={(e) => { e.stopPropagation(); regenerateMutation.mutate(); }}
                        disabled={regenerateMutation.isPending}
                        className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                        data-testid={`btn-regenerate-${builder.id}`}
                      >
                        <RefreshCw className={`h-3 w-3 ${regenerateMutation.isPending ? "animate-spin" : ""}`} />
                        Regenerate
                      </button>
                    )}
                  </div>
                </div>
                <p className="font-mono text-xs font-medium text-foreground/90">{explanation.summary}</p>
                <div className="font-mono text-[11px] text-muted-foreground/80 leading-relaxed whitespace-pre-wrap">
                  {explanation.fullExplanation}
                </div>
              </div>
            ) : (
              <p className="font-mono text-xs text-muted-foreground/60 py-2">Could not load explanation. Try again later.</p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function AnalyticsIntelligencePanel() {
  const { user } = useAuth();
  const isUserAdmin = user?.isAdmin ?? false;
  const [activeSection, setActiveSection] = useState<string>("builders");
  const [hiddenSortField, setHiddenSortField] = useState<"bqi" | "score" | "predictive">("predictive");
  const [hiddenSortAsc, setHiddenSortAsc] = useState(false);
  const [hiddenMinBqi, setHiddenMinBqi] = useState(0);
  const [hiddenArchetypeFilter, setHiddenArchetypeFilter] = useState<string>("all");

  const { data: scouts = [] } = useQuery<Scout[]>({
    queryKey: ["/api/scouts"],
    refetchInterval: 300000,
  });

  const { data: intelligence } = useQuery<AnalyticsIntelligenceData>({
    queryKey: ["/api/public/analytics-intelligence"],
    refetchInterval: 300000,
  });

  const { data: snapshotStats } = useQuery<{
    totalSnapshots: number;
    buildersTracked: number;
    earliestSnapshot: string | null;
    latestSnapshot: string | null;
  }>({
    queryKey: ["/api/builder-snapshots/stats"],
    refetchInterval: 300000,
  });

  const { data: talentRadar } = useQuery<{ risingStars: TalentRadarStarItem[] }>({
    queryKey: ["/api/talent-radar"],
    refetchInterval: 300000,
  });

  const { data: builderRevenue } = useQuery<{
    builders: Array<{
      name: string; ticker: string; tokenAddress: string;
      dailyRevenue: number; annualizedRevenue: number; volume24h: number; liquidityUsd: number;
    }>;
    totalDailyRevenue: number;
    totalAnnualizedRevenue: number;
    totalBuilderVolume: number;
    scoutEcosystemDailyFees: number;
    scoutEcosystemAnnualFees: number;
    builderFeeShare: number;
    swapFeeRate: number;
  }>({
    queryKey: ["/api/scout-token/builder-revenue"],
    refetchInterval: 300000,
  });

  const { data: tokenHistory } = useQuery<{
    snapshots: Array<{ tokenAddress: string; symbol: string | null; priceUsd: string | null; marketCap: number | null; volume24h: number | null; liquidity: number | null; priceChange24h: number | null; snapshotAt: string }>;
    feeRevenue: Array<{ timestamp: string; hourlyFees: number; cumulativeFees: number }>;
  }>({
    queryKey: ["/api/scout-token/history", 7],
    queryFn: async () => {
      const res = await fetch("/api/scout-token/history?days=7");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const feeChartData = useMemo(() => {
    return (tokenHistory?.feeRevenue ?? []).map(f => ({
      time: formatShortDate(f.timestamp),
      hourlyFees: f.hourlyFees,
      cumulativeFees: f.cumulativeFees,
    }));
  }, [tokenHistory]);

  const pipelineFunnel = useMemo(() => {
    const totalScouts = intelligence?.totalScouts ?? scouts.length;
    const evaluating = intelligence?.scoutStatusCounts?.["Evaluating"] ?? scouts.filter(s => s.status === "Evaluating").length;
    const approved = (intelligence?.scoutStatusCounts?.["Approved"] ?? 0) + (intelligence?.scoutStatusCounts?.["Winner"] ?? 0);
    const graduated = intelligence?.totalWinners ?? 0;
    return [
      { stage: "Scouted", count: totalScouts },
      { stage: "Evaluating", count: evaluating },
      { stage: "Approved", count: approved },
      { stage: "Graduated", count: graduated },
    ];
  }, [scouts, intelligence]);

  const scoutStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    scouts.forEach(s => {
      counts[s.status] = (counts[s.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [scouts]);

  const scoutScoreDistribution = useMemo(() => {
    const buckets = [
      { range: "0-20", min: 0, max: 20, count: 0 },
      { range: "21-40", min: 21, max: 40, count: 0 },
      { range: "41-60", min: 41, max: 60, count: 0 },
      { range: "61-80", min: 61, max: 80, count: 0 },
      { range: "81-100", min: 81, max: 100, count: 0 },
    ];
    scouts.forEach(s => {
      const b = buckets.find(b => s.score >= b.min && s.score <= b.max);
      if (b) b.count++;
    });
    return buckets.map(b => ({ range: b.range, count: b.count }));
  }, [scouts]);

  const builderScoreScatter = useMemo(() => {
    if (!intelligence?.scoreDistribution) return [];
    return intelligence.scoreDistribution.map(b => ({
      name: b.name,
      score: b.score,
      tokenVolume: b.tokenVolume24h ?? 0,
      hasToken: b.hasToken,
      bqi: b.builderQualityIndex,
      predictive: b.predictiveScore,
      archetype: b.archetype,
      fill: ARCHETYPE_COLORS[b.archetype] || "#94a3b8",
      role: b.mainRole || "unknown",
    }));
  }, [intelligence]);

  const credentialHeatData = useMemo(() => {
    if (!intelligence?.credentialSuccessCorrelation) return [];
    const labels: Record<string, string> = {
      twitter: "Twitter", github: "GitHub", human_verified: "Human Verified",
      talent_score: "Talent Score", coinbase_verified_account: "Coinbase Verified",
      self_verification: "Self Verified", world_id_human: "World ID", farcaster: "Farcaster",
      ens: "ENS Name", linkedin: "LinkedIn", onchain_balance: "Wallet Balance",
      onchain_transactions: "Onchain TXs", github_crypto_commits: "Crypto Commits",
      github_base_eco_commits: "Base Eco Commits", base_contract_tx: "Base Contract TXs",
      base_contracts_deployed: "Base Contracts Deployed", base_active_contracts: "Base Active Contracts",
      github_stars: "GitHub Stars", github_followers: "GitHub Followers", github_repos: "GitHub Repos",
      mainnet_contracts: "Mainnet Contracts", builder_rewards: "Builder Rewards",
    };
    return intelligence.credentialSuccessCorrelation.map(c => ({
      credential: labels[c.credential] || c.credential,
      totalCount: c.totalCount,
      totalPercent: c.totalPercent,
      successPercent: c.successPercent,
      nonSuccessPercent: c.nonSuccessPercent,
      liftRatio: c.liftRatio,
    }));
  }, [intelligence]);

  const filteredHiddenPotential = useMemo(() => {
    if (!intelligence?.hiddenPotential) return [];
    let filtered = intelligence.hiddenPotential.filter(b => b.builderQualityIndex >= hiddenMinBqi);
    if (hiddenArchetypeFilter !== "all") {
      filtered = filtered.filter(b => b.archetype === hiddenArchetypeFilter);
    }
    filtered.sort((a, b) => {
      const getVal = (item: typeof filtered[0]) => {
        if (hiddenSortField === "bqi") return item.builderQualityIndex;
        if (hiddenSortField === "predictive") return item.predictiveScore;
        return item.score;
      };
      return hiddenSortAsc ? getVal(a) - getVal(b) : getVal(b) - getVal(a);
    });
    return filtered;
  }, [intelligence, hiddenMinBqi, hiddenArchetypeFilter, hiddenSortField, hiddenSortAsc]);

  const revenueBarData = useMemo(() => {
    if (!builderRevenue?.builders) return [];
    return builderRevenue.builders
      .filter(b => b.dailyRevenue > 0)
      .slice(0, 10)
      .map(b => ({
        name: `$${b.ticker}`,
        daily: b.dailyRevenue,
        annual: b.annualizedRevenue,
        volume: b.volume24h,
        liquidity: b.liquidityUsd,
      }));
  }, [builderRevenue]);

  const sections = [
    { id: "builders", label: "Builders", icon: Users },
    { id: "radar", label: "Rising Stars", icon: Radar },
    { id: "scouting", label: "Scouting", icon: Zap },
    { id: "hidden", label: "Hidden Potential", icon: Filter },
    { id: "revenue", label: "Revenue", icon: BarChart3 },
    { id: "snapshots", label: "Snapshots", icon: Camera },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <BarChart3 className="h-4 w-4 text-primary" />
        <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Analytics Intelligence</h3>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="panel-analytics-summary">
        <AnalyticsStatCard label="Total Builders" value={String(intelligence?.totalBuilders ?? 0)} testId="stat-analytics-builders" />
        <AnalyticsStatCard label="Avg BQI" value={intelligence ? String(intelligence.avgBqi) : "—"} testId="stat-analytics-bqi" />
        <AnalyticsStatCard label="Conversion" value={intelligence ? `${intelligence.conversionRate.toFixed(1)}%` : "—"} testId="stat-analytics-conversion" />
        <AnalyticsStatCard label="Top Archetype" value={intelligence?.archetypeDistribution?.[0]?.name ?? "—"} sub={intelligence?.archetypeDistribution?.[0] ? `${intelligence.archetypeDistribution[0].percent.toFixed(0)}%` : undefined} testId="stat-analytics-archetype" />
      </div>

      <div className="flex gap-1 border-b border-foreground/10 overflow-x-auto" data-testid="nav-analytics-tabs">
        {sections.map(s => (
          <button
            key={s.id}
            onClick={() => setActiveSection(s.id)}
            className={`flex items-center gap-1.5 px-3 py-2.5 font-mono text-xs uppercase tracking-[0.1em] transition-colors border-b-2 whitespace-nowrap ${
              activeSection === s.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            data-testid={`tab-analytics-${s.id}`}
          >
            <s.icon className="h-3.5 w-3.5" />
            {s.label}
          </button>
        ))}
      </div>

      {activeSection === "builders" && (
        <div className="space-y-6" data-testid="section-analytics-builders">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            <AnalyticsStatCard label="Total Builders" value={String(intelligence?.totalBuilders ?? 0)} testId="stat-total-builders" />
            <AnalyticsStatCard label="With Tokens" value={String(intelligence?.totalWinners ?? 0)} testId="stat-with-tokens" />
            <AnalyticsStatCard label="Conversion" value={intelligence ? `${intelligence.conversionRate.toFixed(1)}%` : "—"} testId="stat-builder-conversion" />
            <AnalyticsStatCard label="Avg Score" value={intelligence ? intelligence.avgScore.toFixed(0) : "—"} testId="stat-builder-avg" />
            <AnalyticsStatCard label="Avg BQI" value={intelligence ? String(intelligence.avgBqi) : "—"} testId="stat-avg-bqi" />
            <AnalyticsStatCard label="Avg Predictive" value={intelligence ? String(intelligence.avgPredictiveScore) : "—"} testId="stat-avg-predictive" />
          </div>

          {builderScoreScatter.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Builder Score vs Token Volume — colored by archetype" />
              <div className="flex flex-wrap gap-3 mb-2 px-1">
                {Object.entries(ARCHETYPE_COLORS).map(([name, color]) => (
                  <span key={name} className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                    <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: color }} />
                    {name}
                  </span>
                ))}
              </div>
              <div className="h-64" data-testid="chart-builder-scatter">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis type="number" dataKey="score" name="Score" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} domain={[0, 100]} label={{ value: "Builder Score", position: "insideBottom", offset: -5, fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis type="number" dataKey="tokenVolume" name="24h Volume" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`} label={{ value: "Token 24h Volume ($)", angle: -90, position: "insideLeft", fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as typeof builderScoreScatter[0];
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                          <p className="font-medium">{d?.name}</p>
                          <p className="text-muted-foreground">Score: {d?.score} | BQI: {d?.bqi} | Pred: {d?.predictive}</p>
                          <p className="text-muted-foreground">Archetype: {d?.archetype}</p>
                          <p className="text-muted-foreground">24h Volume: {d?.tokenVolume > 0 ? `$${d.tokenVolume.toLocaleString()}` : "No token"}</p>
                        </div>
                      );
                    }} />
                    <Scatter data={builderScoreScatter} name="Builders">
                      {builderScoreScatter.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.archetypeDistribution && intelligence.archetypeDistribution.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Builder Archetype Distribution" />
                <div className="h-64" data-testid="chart-archetype-pie">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={intelligence.archetypeDistribution} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                        {intelligence.archetypeDistribution.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as typeof intelligence.archetypeDistribution[0];
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium">{d?.name}</p>
                            <p className="text-muted-foreground">{d?.count} builders ({d?.percent.toFixed(1)}%)</p>
                          </div>
                        );
                      }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </AnalyticsChartCard>

              {intelligence.archetypeRadar.length > 0 && (
                <AnalyticsChartCard>
                  <AnalyticsChartLabel text="Archetype Profiles — avg dimension scores" />
                  <div className="h-64" data-testid="chart-archetype-radar">
                    <ResponsiveContainer width="100%" height="100%">
                      <RechartsRadarChart cx="50%" cy="50%" outerRadius={80} data={[
                        { dimension: "Code", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.code])) },
                        { dimension: "Social", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.social])) },
                        { dimension: "Onchain", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.onchain])) },
                        { dimension: "Verify", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.verification])) },
                      ]}>
                        <PolarGrid stroke="var(--color-muted-foreground)" opacity={0.15} />
                        <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                        <PolarRadiusAxis tick={{ fontSize: 8, fill: "var(--color-muted-foreground)" }} domain={[0, 100]} />
                        {intelligence.archetypeRadar.map(a => (
                          <RechartsRadar key={a.archetype} name={a.archetype} dataKey={a.archetype} stroke={a.color} fill={a.color} fillOpacity={0.15} />
                        ))}
                        <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                        <Tooltip contentStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                      </RechartsRadarChart>
                    </ResponsiveContainer>
                  </div>
                </AnalyticsChartCard>
              )}
            </div>
          )}

          {credentialHeatData.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Credential-to-Success Correlation (success = token launched)" />
              <div className="h-72" data-testid="chart-credential-heatmap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={credentialHeatData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => `${v}%`} />
                    <YAxis type="category" dataKey="credential" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={120} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as typeof credentialHeatData[0];
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                          <p className="font-medium">{d?.credential}</p>
                          <p className="text-muted-foreground">In successful builders: {d?.successPercent.toFixed(0)}%</p>
                          <p className="text-muted-foreground">In non-successful: {d?.nonSuccessPercent.toFixed(0)}%</p>
                          <p className="text-muted-foreground">Lift ratio: {d?.liftRatio != null ? `${d.liftRatio.toFixed(1)}x` : "N/A"}</p>
                          <p className="text-muted-foreground">Total: {d?.totalCount} ({d?.totalPercent.toFixed(0)}%)</p>
                        </div>
                      );
                    }} />
                    <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                    <Bar dataKey="successPercent" name="In Successful %" fill="#10b981" opacity={0.8} />
                    <Bar dataKey="nonSuccessPercent" name="In Non-Successful %" fill="#94a3b8" opacity={0.6} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.scoreHistogram && intelligence.scoreHistogram.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Builder Score Distribution (from scouted projects)" />
              <div className="h-48" data-testid="chart-builder-score-hist">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={intelligence.scoreHistogram}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis dataKey="range" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Bar dataKey="count" name="Projects" fill="#8b5cf6" opacity={0.8} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.credentialDepth && intelligence.credentialDepth.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Credential Depth — median values for builders with vs without tokens" />
              <div className="h-72" data-testid="chart-credential-depth">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={intelligence.credentialDepth} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis type="category" dataKey="credential" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={120} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as { credential: string; successMedian: number; nonSuccessMedian: number; successP75: number; nonSuccessP75: number; successCount: number; nonSuccessCount: number };
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                          <p className="font-medium">{d?.credential}</p>
                          <p className="text-muted-foreground">Successful median: {d?.successMedian.toLocaleString()} (n={d?.successCount})</p>
                          <p className="text-muted-foreground">Non-successful median: {d?.nonSuccessMedian.toLocaleString()} (n={d?.nonSuccessCount})</p>
                          <p className="text-muted-foreground">Successful P75: {d?.successP75.toLocaleString()}</p>
                          <p className="text-muted-foreground">Non-successful P75: {d?.nonSuccessP75.toLocaleString()}</p>
                        </div>
                      );
                    }} />
                    <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                    <Bar dataKey="successMedian" name="With Token (median)" fill="#10b981" opacity={0.8} />
                    <Bar dataKey="nonSuccessMedian" name="Without Token (median)" fill="#94a3b8" opacity={0.6} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.correlationMatrix && intelligence.correlationLabels && intelligence.correlationLabels.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Cross-Credential Correlation Matrix (Pearson r)" />
              <div className="overflow-x-auto" data-testid="chart-correlation-matrix">
                <table className="w-full font-mono text-[10px]">
                  <thead>
                    <tr>
                      <th className="py-1.5 px-1 text-left text-muted-foreground/60" />
                      {intelligence.correlationLabels.map(l => (
                        <th key={l} className="py-1.5 px-1 text-center text-muted-foreground/60 whitespace-nowrap" style={{ writingMode: "vertical-lr", transform: "rotate(180deg)", maxHeight: 80 }}>{l}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {intelligence.correlationLabels.map(row => (
                      <tr key={row}>
                        <td className="py-1 px-1 text-muted-foreground/60 whitespace-nowrap">{row}</td>
                        {intelligence.correlationLabels.map(col => {
                          const cell = intelligence.correlationMatrix.find(c => c.row === row && c.col === col);
                          const v = cell?.value ?? 0;
                          const abs = Math.abs(v);
                          const bg = v === 1 ? "rgba(59,130,246,0.3)" :
                            v > 0 ? `rgba(16,185,129,${abs * 0.6})` :
                            v < 0 ? `rgba(239,68,68,${abs * 0.6})` : "transparent";
                          return (
                            <td key={col} className="py-1 px-1 text-center" style={{ backgroundColor: bg, minWidth: 32 }} title={`${row} vs ${col}: ${v}`}>
                              {row === col ? "1" : v.toFixed(2)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "radar" && (
        <div className="space-y-6" data-testid="section-analytics-radar">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Rising Stars" value={String(talentRadar?.risingStars?.length ?? 0)} sub="Flagged as high potential" testId="stat-radar-count" />
            <AnalyticsStatCard label="Avg Radar Score" value={talentRadar?.risingStars?.length ? (talentRadar.risingStars.reduce((s, r) => s + r.radarScore, 0) / talentRadar.risingStars.length).toFixed(0) : "—"} testId="stat-radar-avg" />
            <AnalyticsStatCard label="High Confidence" value={String(talentRadar?.risingStars?.filter(r => r.confidence === "high").length ?? 0)} testId="stat-radar-high-conf" />
            <AnalyticsStatCard label="New (<7 days)" value={String(talentRadar?.risingStars?.filter(r => r.daysSinceFirstSeen <= 7).length ?? 0)} testId="stat-radar-new" />
          </div>

          {talentRadar?.risingStars && talentRadar.risingStars.length > 0 && (
            <>
              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Rising Stars — Radar Score Breakdown" />
                <div className="h-72" data-testid="chart-radar-scores">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={talentRadar.risingStars.slice(0, 15)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis type="category" dataKey="builderName" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={120} />
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as TalentRadarStarItem;
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium">{d?.builderName}</p>
                            <p className="text-muted-foreground">Radar Score: {d?.radarScore}</p>
                            <p className="text-muted-foreground">Confidence: {d?.confidence} ({d?.confidencePercent}%)</p>
                            <p className="text-muted-foreground">Strength: {d?.components.currentStrength} | Momentum: {d?.components.trajectoryMomentum}</p>
                          </div>
                        );
                      }} />
                      <Bar dataKey="radarScore" name="Radar Score" fill="#10b981" opacity={0.8} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AnalyticsChartCard>

              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Rising Stars Detail" />
                <div className="overflow-x-auto" data-testid="table-rising-stars">
                  <table className="w-full font-mono text-xs">
                    <thead>
                      <tr className="border-b border-foreground/10">
                        <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Radar</th>
                        <th className="text-center py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Confidence</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Strength</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Momentum</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Signal</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Days</th>
                        <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Top Signals</th>
                      </tr>
                    </thead>
                    <tbody>
                      {talentRadar.risingStars.map((star, i) => (
                        <tr key={star.builderId} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-radar-${i}`}>
                          <td className="py-2">
                            <span className="font-medium">{star.builderName}</span>
                            {star.twitterHandle && <span className="text-muted-foreground/50 ml-1.5">@{star.twitterHandle}</span>}
                          </td>
                          <td className="py-2 text-right">
                            <span className={`font-semibold ${star.radarScore >= 80 ? "text-green-400" : star.radarScore >= 65 ? "text-green-500" : "text-amber-500"}`}>
                              {star.radarScore}
                            </span>
                          </td>
                          <td className="py-2 text-center">
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded ${
                              star.confidence === "high" ? "bg-green-500/15 text-green-400" :
                              star.confidence === "medium" ? "bg-amber-500/15 text-amber-400" :
                              "bg-muted-foreground/10 text-muted-foreground"
                            }`}>
                              {star.confidence} ({star.confidencePercent}%)
                            </span>
                          </td>
                          <td className="py-2 text-right text-muted-foreground">{star.components.currentStrength}</td>
                          <td className="py-2 text-right">
                            <span className={star.components.trajectoryMomentum >= 50 ? "text-green-500" : "text-muted-foreground"}>
                              {star.components.trajectoryMomentum}
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            <span className={star.components.earlySignalScore >= 50 ? "text-green-500" : "text-muted-foreground"}>
                              {star.components.earlySignalScore}
                            </span>
                          </td>
                          <td className="py-2 text-right text-muted-foreground">{star.daysSinceFirstSeen}d</td>
                          <td className="py-2 text-left max-w-[200px]">
                            <div className="flex flex-wrap gap-1">
                              {star.topFactors.slice(0, 2).map((f, fi) => (
                                <span key={fi} className="inline-block px-1.5 py-0.5 text-[9px] bg-primary/10 text-primary rounded">
                                  {f}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </AnalyticsChartCard>

              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Score Components — Strength vs Momentum" />
                <div className="h-64" data-testid="chart-radar-scatter">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis type="number" dataKey="components.currentStrength" name="Strength" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} label={{ value: "Current Strength", position: "insideBottom", offset: -5, fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis type="number" dataKey="components.trajectoryMomentum" name="Momentum" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} label={{ value: "Trajectory Momentum", angle: -90, position: "insideLeft", fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as TalentRadarStarItem;
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium">{d?.builderName}</p>
                            <p className="text-muted-foreground">Radar: {d?.radarScore} | Confidence: {d?.confidence}</p>
                            <p className="text-muted-foreground">Strength: {d?.components.currentStrength} | Momentum: {d?.components.trajectoryMomentum}</p>
                          </div>
                        );
                      }} />
                      <Scatter data={talentRadar.risingStars} name="Rising Stars">
                        {talentRadar.risingStars.map((star, i) => (
                          <Cell key={i} fill={star.confidence === "high" ? "#10b981" : star.confidence === "medium" ? "#f59e0b" : "#94a3b8"} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </AnalyticsChartCard>
            </>
          )}

          {(!talentRadar?.risingStars || talentRadar.risingStars.length === 0) && (
            <AnalyticsChartCard>
              <div className="py-12 text-center">
                <Radar className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
                <p className="font-mono text-sm text-muted-foreground/60">No rising stars detected yet</p>
                <p className="font-mono text-xs text-muted-foreground/40 mt-1">Talent Radar scores are computed from builder credential snapshots over time.</p>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "scouting" && (
        <div className="space-y-6" data-testid="section-analytics-scouting">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Total Scouted" value={String(scouts.length)} testId="stat-total-scouted" />
            <AnalyticsStatCard label="Graduated" value={String(intelligence?.totalWinners ?? 0)} testId="stat-graduated" />
            <AnalyticsStatCard label="Conversion Rate" value={scouts.length > 0 ? `${((intelligence?.totalWinners ?? 0) / scouts.length * 100).toFixed(1)}%` : "—"} testId="stat-conversion" />
            <AnalyticsStatCard label="Avg Score" value={scouts.length > 0 ? (scouts.reduce((s, sc) => s + sc.score, 0) / scouts.length).toFixed(0) : "—"} testId="stat-avg-score" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Pipeline Status Breakdown" />
              <div className="h-56" data-testid="chart-status-pie">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={scoutStatusData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value" nameKey="name" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {scoutStatusData.map((_, i) => (
                        <Cell key={i} fill={ANALYTICS_COLORS[i % ANALYTICS_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<AnalyticsTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>

            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Score Distribution" />
              <div className="h-56" data-testid="chart-score-dist">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoutScoreDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis dataKey="range" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Bar dataKey="count" name="Projects" fill="#10b981" opacity={0.8} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          </div>

          <AnalyticsChartCard>
            <AnalyticsChartLabel text="Pipeline Funnel" />
            <div className="h-48" data-testid="chart-funnel">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pipelineFunnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                  <YAxis type="category" dataKey="stage" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} width={80} />
                  <Tooltip content={<AnalyticsTooltip />} />
                  <Bar dataKey="count" name="Count">
                    {pipelineFunnel.map((_, i) => (
                      <Cell key={i} fill={ANALYTICS_COLORS[i]} opacity={0.8} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>
        </div>
      )}

      {activeSection === "hidden" && (
        <div className="space-y-6" data-testid="section-analytics-hidden">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <AnalyticsStatCard label="High-Score No Token" value={String(intelligence?.hiddenPotential?.length ?? 0)} sub="Score ≥ 50, no token or scout" testId="stat-hidden-count" />
            <AnalyticsStatCard label="Below Threshold" value={String(intelligence?.highEngagementBelowThreshold?.length ?? 0)} sub="Score 40-69, still evaluating" testId="stat-below-threshold" />
            <AnalyticsStatCard label="Verified Not Scouted" value={String(intelligence?.highCredentialMissing?.length ?? 0)} sub="Human verified, not in pipeline" testId="stat-verified-missing" />
          </div>

          {intelligence?.hiddenPotential && intelligence.hiddenPotential.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="High-Score Builders Without Tokens" />
              <div className="flex flex-wrap items-center gap-3 mb-3 px-1">
                <label className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                  Min BQI:
                  <input type="number" min={0} max={100} value={hiddenMinBqi} onChange={e => setHiddenMinBqi(Number(e.target.value) || 0)} className="w-14 bg-foreground/5 border border-foreground/10 rounded px-1.5 py-0.5 text-[10px] font-mono" data-testid="input-hidden-min-bqi" />
                </label>
                <label className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                  Archetype:
                  <select value={hiddenArchetypeFilter} onChange={e => setHiddenArchetypeFilter(e.target.value)} className="bg-foreground/5 border border-foreground/10 rounded px-1.5 py-0.5 text-[10px] font-mono" data-testid="select-hidden-archetype">
                    <option value="all">All</option>
                    {Object.keys(ARCHETYPE_COLORS).map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </label>
                <span className="text-[10px] font-mono text-muted-foreground/60">{filteredHiddenPotential.length} results</span>
              </div>
              <div className="overflow-x-auto" data-testid="table-hidden-potential">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px] cursor-pointer select-none" onClick={() => { if (hiddenSortField === "predictive") setHiddenSortAsc(!hiddenSortAsc); else { setHiddenSortField("predictive"); setHiddenSortAsc(false); } }} data-testid="sort-predictive">Pred {hiddenSortField === "predictive" ? (hiddenSortAsc ? "\u25B2" : "\u25BC") : ""}</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px] cursor-pointer select-none" onClick={() => { if (hiddenSortField === "bqi") setHiddenSortAsc(!hiddenSortAsc); else { setHiddenSortField("bqi"); setHiddenSortAsc(false); } }} data-testid="sort-bqi">BQI {hiddenSortField === "bqi" ? (hiddenSortAsc ? "\u25B2" : "\u25BC") : ""}</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px] cursor-pointer select-none" onClick={() => { if (hiddenSortField === "score") setHiddenSortAsc(!hiddenSortAsc); else { setHiddenSortField("score"); setHiddenSortAsc(false); } }} data-testid="sort-score">Score {hiddenSortField === "score" ? (hiddenSortAsc ? "\u25B2" : "\u25BC") : ""}</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Archetype</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Role</th>
                      <th className="text-center py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Verified</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">GH Contribs</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">GH Stars</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">FC Followers</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Contracts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHiddenPotential.map((b) => (
                      <HiddenPotentialRow key={b.id} builder={b} isAdmin={isUserAdmin} />
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.highEngagementBelowThreshold && intelligence.highEngagementBelowThreshold.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="High-Engagement Projects Below Threshold" />
              <div className="overflow-x-auto" data-testid="table-below-threshold">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Project</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Author</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Score</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {intelligence.highEngagementBelowThreshold.map((s, i) => (
                      <tr key={i} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-below-${i}`}>
                        <td className="py-2 font-medium">{s.project}</td>
                        <td className="py-2 text-muted-foreground">@{s.author}</td>
                        <td className="py-2 text-right text-amber-500 font-medium">{s.score}</td>
                        <td className="py-2 text-muted-foreground">{s.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.highCredentialMissing && intelligence.highCredentialMissing.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Verified Builders Missing from Pipeline" />
              <div className="overflow-x-auto" data-testid="table-verified-missing">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Score</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Role</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Twitter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {intelligence.highCredentialMissing.map((b, i) => (
                      <tr key={i} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-missing-${i}`}>
                        <td className="py-2 font-medium">{b.name}</td>
                        <td className="py-2 text-right font-medium">{b.score}</td>
                        <td className="py-2 text-muted-foreground">{b.mainRole || "—"}</td>
                        <td className="py-2 text-muted-foreground">{b.twitterHandle ? `@${b.twitterHandle}` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "revenue" && (
        <div className="space-y-6" data-testid="section-analytics-revenue">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Daily Builder Revenue" value={formatUsd(builderRevenue?.totalDailyRevenue)} testId="stat-daily-revenue" />
            <AnalyticsStatCard label="Annualized Revenue" value={formatUsd(builderRevenue?.totalAnnualizedRevenue)} testId="stat-annual-revenue" />
            <AnalyticsStatCard label="SCOUT Daily Fees" value={formatUsd(builderRevenue?.scoutEcosystemDailyFees)} testId="stat-scout-fees" />
            <AnalyticsStatCard label="Builder Share" value={builderRevenue ? `${(builderRevenue.builderFeeShare * 100).toFixed(0)}%` : "—"} testId="stat-builder-share" />
          </div>

          {revenueBarData.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Daily Revenue by Builder Token" />
              <div className="h-64" data-testid="chart-revenue-bars">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                    <Bar dataKey="daily" fill="#10b981" opacity={0.8} name="Daily Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {feeChartData.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Cumulative Fee Revenue (SCOUT)" />
              <div className="h-56" data-testid="chart-cumulative-fees">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={feeChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Area type="monotone" dataKey="cumulativeFees" stroke="#10b981" fill="#10b981" fillOpacity={0.15} strokeWidth={2} name="Cumulative Fees" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {builderRevenue && builderRevenue.builders.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Builder Revenue Detail" />
              <div className="overflow-x-auto" data-testid="table-builder-revenue">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder Token</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Vol 24h</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Daily Rev</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Annual Rev</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Liquidity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {builderRevenue.builders.map((b, i) => (
                      <tr key={b.tokenAddress} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-revenue-${i}`}>
                        <td className="py-2 font-medium">${b.ticker} <span className="text-muted-foreground/50 font-normal">{b.name}</span></td>
                        <td className="py-2 text-right">{formatUsd(b.volume24h)}</td>
                        <td className="py-2 text-right text-green-500">{formatUsd(b.dailyRevenue)}</td>
                        <td className="py-2 text-right">{formatUsd(b.annualizedRevenue)}</td>
                        <td className="py-2 text-right">{formatUsd(b.liquidityUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "snapshots" && (
        <div className="space-y-6" data-testid="section-analytics-snapshots">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Total Snapshots" value={formatAnalyticsNum(snapshotStats?.totalSnapshots ?? 0)} testId="stat-total-snapshots" />
            <AnalyticsStatCard label="Builders Tracked" value={formatAnalyticsNum(snapshotStats?.buildersTracked ?? 0)} testId="stat-builders-tracked" />
            <AnalyticsStatCard label="First Snapshot" value={snapshotStats?.earliestSnapshot ? formatShortDate(snapshotStats.earliestSnapshot) : "—"} testId="stat-earliest-snapshot" />
            <AnalyticsStatCard label="Latest Snapshot" value={snapshotStats?.latestSnapshot ? formatShortDate(snapshotStats.latestSnapshot) : "—"} testId="stat-latest-snapshot" />
          </div>

          <AnalyticsChartCard>
            <AnalyticsChartLabel text="Snapshot Coverage" />
            <div className="font-mono text-xs text-muted-foreground space-y-2">
              <p>Builder snapshots capture daily longitudinal data for all active builders.</p>
              <p>Each snapshot records: Talent Protocol score, rank, credentials (GitHub, onchain, Farcaster), traction level, and human verification status.</p>
              <p>Snapshots use change detection — a new row is only stored when builder data has actually changed, keeping storage efficient.</p>
              {snapshotStats && snapshotStats.totalSnapshots > 0 && snapshotStats.buildersTracked > 0 && (
                <p className="text-foreground/80 mt-3">
                  Average {(snapshotStats.totalSnapshots / snapshotStats.buildersTracked).toFixed(1)} snapshots per builder tracked.
                </p>
              )}
            </div>
          </AnalyticsChartCard>
        </div>
      )}
    </div>
  );
}
