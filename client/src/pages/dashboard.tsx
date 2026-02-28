import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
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

export default function Dashboard() {
  const [chatInput, setChatInput] = useState("");
  const [activeTab, setActiveTab] = useState("feed");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [scoutUrl, setScoutUrl] = useState("");
  const [showAddProject, setShowAddProject] = useState(false);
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

  const NavButton = ({ tab, icon: Icon, label }: { tab: string; icon: any; label: string }) => (
    <Button 
      variant={activeTab === tab ? "secondary" : "ghost"} 
      className={`w-full justify-start gap-3 h-10 ${activeTab === tab ? "bg-secondary text-secondary-foreground font-medium" : "text-muted-foreground"}`}
      onClick={() => { setActiveTab(tab); setIsMobileMenuOpen(false); }}
      data-testid={`nav-${tab}`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </Button>
  );

  const launchCount = scouts.filter(s => s.type === "launch").length;
  const maxLaunches = parseInt(configData.maxDailyLaunches || "5");

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <aside className={`fixed inset-y-0 left-0 w-[280px] border-r border-border/40 bg-background/95 backdrop-blur-xl flex flex-col z-50 transition-transform duration-300 ease-in-out md:relative md:translate-x-0 ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-6 pb-2 flex items-center justify-between">
          <div className="flex items-center gap-3 mb-4">
            <div className={`flex h-8 w-8 items-center justify-center rounded-md shadow-sm ${isPaused ? 'bg-amber-500/20 text-amber-400' : 'bg-primary text-primary-foreground'}`}>
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-semibold tracking-tight text-sm" data-testid="text-app-title">BuilderScout</h1>
              <p className="text-[10px] text-muted-foreground/70 font-medium tracking-wide mt-0.5">DeFi Builders Primitive</p>
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-1">
                {isPaused ? (
                  <>
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-400"></span>
                    </span>
                    <span data-testid="status-system" className="text-amber-400">Paused</span>
                  </>
                ) : (
                  <>
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                    </span>
                    <span data-testid="status-system">
                      {scoutStatus?.isRunning ? "Scouting Active" : "System Active"}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" className="md:hidden mb-4 -mr-2 text-muted-foreground" onClick={() => setIsMobileMenuOpen(false)} data-testid="button-close-menu">
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="px-4 mb-4">
          <Button 
            variant={isPaused ? "default" : "outline"}
            className={`w-full h-10 gap-2 text-sm font-medium ${isPaused ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'border-amber-500/40 text-amber-400 hover:bg-amber-500/10 hover:text-amber-300'}`}
            onClick={() => togglePause.mutate()}
            disabled={togglePause.isPending}
            data-testid="button-toggle-pause"
          >
            {togglePause.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPaused ? (
              <Play className="h-4 w-4" />
            ) : (
              <Pause className="h-4 w-4" />
            )}
            {isPaused ? "Resume System" : "Pause All Actions"}
          </Button>
        </div>
        
        <div className="px-4 py-2 flex-1">
          <nav className="space-y-1">
            <NavButton tab="feed" icon={Activity} label="Scout Feed" />
            <NavButton tab="chat" icon={MessageSquare} label="Agent Chat" />
            <NavButton tab="tokens" icon={Layers} label="Launches & Tokens" />
            <NavButton tab="discover" icon={Compass} label="Discover Builders" />
            <NavButton tab="gallery" icon={Trophy} label="Graduated" />
            <NavButton tab="history" icon={History} label="Decision Log" />
            <NavButton tab="how-it-works" icon={BookOpen} label="How It Works" />
          </nav>
        </div>
        <div className="p-4 mt-auto">
          <Separator className="mb-4 opacity-50" />
          <NavButton tab="config" icon={Settings} label="Quick Settings" />
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 h-10 px-3 text-sm text-muted-foreground hover:text-foreground mt-2"
            onClick={() => logout()}
            data-testid="button-logout"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col relative overflow-hidden bg-muted/20">
        <header className="h-16 flex items-center justify-between px-4 md:px-8 bg-background/40 backdrop-blur-md border-b border-border/40 z-10 shrink-0">
          <div className="flex items-center gap-2 md:gap-4 w-full max-w-md">
            <Button variant="ghost" size="icon" className="md:hidden text-muted-foreground" onClick={() => setIsMobileMenuOpen(true)} data-testid="button-open-menu">
              <Menu className="h-5 w-5" />
            </Button>
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground hidden md:block" />
              <Input 
                value={scoutUrl}
                onChange={(e) => setScoutUrl(e.target.value)}
                placeholder="Paste X URL to scout..." 
                className="md:pl-9 h-9 bg-background/50 border-border/50 focus-visible:ring-1 focus-visible:ring-primary/30 text-sm shadow-sm"
                data-testid="input-scout-url"
                onKeyDown={(e) => { if (e.key === "Enter") handleManualScout(); }}
              />
            </div>
            <Button size="sm" className="h-9 whitespace-nowrap shadow-sm px-2 md:px-4" onClick={handleManualScout} disabled={evaluateUrl.isPending} data-testid="button-scout-now">
              {evaluateUrl.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 md:mr-2" />}
              <span className="hidden md:inline">Scout Now</span>
            </Button>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm">
            {isPaused && (
              <>
                <Badge variant="outline" className="border-amber-500/40 text-amber-400 bg-amber-500/10 gap-1.5 font-medium" data-testid="badge-paused">
                  <Pause className="h-3 w-3" /> Paused
                </Badge>
                <div className="h-8 w-px bg-border/50" />
              </>
            )}
            <div className="flex flex-col items-end">
              <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Scouted</span>
              <span className="font-mono font-medium" data-testid="text-scout-count">{scouts.length}</span>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div className="flex flex-col items-end">
              <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Launched</span>
              <span className="font-mono font-medium" data-testid="text-launch-count">{launchCount}</span>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div className="flex flex-col items-end">
              <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Graduated</span>
              <span className="font-mono font-medium text-emerald-400" data-testid="text-graduated-count">{winnersData.length}</span>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 md:p-8">
          <div className="max-w-6xl mx-auto h-full flex flex-col">

            {/* ========== LIVE FEED ========== */}
            {activeTab === "feed" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">Scout Feed</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                      Builder projects discovered and evaluated for token launches.
                      {scoutStatus?.lastScanTime && (
                        <span className="ml-2 text-xs">Last scan: {timeAgo(scoutStatus.lastScanTime)}</span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-2 text-xs"
                      onClick={() => triggerScan.mutate()}
                      disabled={triggerScan.isPending || scoutStatus?.scanInProgress}
                      data-testid="button-manual-scan"
                    >
                      {triggerScan.isPending || scoutStatus?.scanInProgress ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      {scoutStatus?.scanInProgress ? "Scanning..." : "Scan Now"}
                    </Button>
                    {scoutStatus?.isRunning ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-2 text-xs border-red-500/40 text-red-400 hover:bg-red-500/10"
                        onClick={() => stopScouting.mutate()}
                        disabled={stopScouting.isPending}
                        data-testid="button-stop-scouting"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Stop Auto-Scout
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => startScouting.mutate()}
                        disabled={startScouting.isPending}
                        data-testid="button-start-scouting"
                      >
                        {startScouting.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Radar className="h-3.5 w-3.5" />
                        )}
                        Start Auto-Scout
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-2 text-xs"
                      onClick={() => setShowAddProject(!showAddProject)}
                      data-testid="button-add-project"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Project
                    </Button>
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
                  <div className="flex items-center gap-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 text-amber-300 text-sm" data-testid="banner-paused-feed">
                    <Pause className="h-4 w-4 shrink-0" />
                    <span>System is paused. No new public actions will be taken. You can still scout manually and chat with BuilderScout.</span>
                  </div>
                )}

                {loadingScouts ? (
                  <div className="flex items-center justify-center py-20 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading feed...
                  </div>
                ) : scouts.length === 0 ? (
                  <Card className="glass-card border-border/40 p-12 text-center">
                    <div className="mx-auto max-w-sm space-y-4">
                      <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center mx-auto">
                        <Activity className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <h3 className="font-medium">No scouting activity yet</h3>
                      <p className="text-sm text-muted-foreground">Paste a tweet URL in the header and hit "Scout Now" to get started, or use the chat to configure automatic scouting.</p>
                    </div>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {scouts.map((item) => (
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
                        <Card key={item.id} className="glass-card overflow-hidden transition-all duration-300 hover:shadow-md group border-border/40" data-testid={`card-scout-${item.id}`}>
                          <div className="flex items-stretch">
                            <div className={`w-1 shrink-0 ${item.type === 'launch' ? 'bg-primary' : 'bg-muted-foreground/30'}`} />
                            <div className="flex-1 p-4 md:p-5 min-w-0">
                              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start mb-4 gap-2">
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-10 w-10 border border-border/50 shrink-0">
                                    <AvatarFallback className="bg-secondary text-secondary-foreground font-mono text-xs">{item.author.substring(1, 3)}</AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h3 className="font-medium text-foreground" data-testid={`text-project-${item.id}`}>{item.project}</h3>
                                      {item.ticker && (
                                        <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px] bg-primary/5 text-primary border-primary/20 shrink-0">
                                          {item.ticker}
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-0.5 truncate">{item.author} • {timeAgo(item.createdAt)}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 sm:gap-1.5 w-full sm:w-auto mt-2 sm:mt-0 justify-between sm:justify-end">
                                  <div className="flex flex-row sm:flex-col items-center sm:items-end gap-1.5">
                                    {item.score >= parseInt(configData.minThreshold || "85") && item.type !== 'launch' ? (
                                      <Badge className="shadow-sm shrink-0 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20" data-testid={`badge-launch-ready-${item.id}`}>
                                        <Rocket className="h-3 w-3 mr-1" /> Launch Ready
                                      </Badge>
                                    ) : (
                                      <Badge variant={item.type === 'launch' ? 'default' : 'secondary'} className="shadow-sm shrink-0">
                                        {item.type === 'launch' ? 'Launched' : item.status}
                                      </Badge>
                                    )}
                                    <span className="font-mono text-xs text-muted-foreground flex items-center gap-1">
                                      Score: <span className={`font-medium ${item.score >= parseInt(configData.minThreshold || "85") ? 'text-emerald-400' : item.score >= 70 ? 'text-amber-400' : 'text-foreground'}`}>{item.score}</span>
                                    </span>
                                  </div>
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity" data-testid={`button-actions-${item.id}`}>
                                        <MoreVertical className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem onClick={() => setEditingScoutId(item.id)} data-testid={`button-edit-${item.id}`}>
                                        <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => setDeletingScout(item)} className="text-red-400 focus:text-red-400" data-testid={`button-delete-${item.id}`}>
                                        <Trash2 className="h-3.5 w-3.5 mr-2" /> Remove
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                              <p className="text-sm text-foreground/80 mb-4 leading-relaxed break-words">"{item.description}"</p>
                              {item.agentNote && (
                                <div className="p-3 bg-secondary/40 rounded-lg border border-border/40 flex items-start gap-3">
                                  <BrainCircuit className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                  <div>
                                    <p className="text-xs font-medium text-primary mb-1">Agent Reasoning</p>
                                    <p className="text-xs text-muted-foreground leading-relaxed">{item.agentNote}</p>
                                  </div>
                                </div>
                              )}
                              {(item.type === 'launch' || item.tweetUrl) && (
                                <div className="mt-3 flex items-center justify-between border-t border-border/40 pt-3">
                                  <div className="flex items-center gap-4 md:gap-6">
                                    {item.type === 'launch' && (
                                      <>
                                        <div>
                                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Status</p>
                                          <p className="text-[11px] md:text-xs font-medium flex items-center gap-1.5">
                                            <span className="relative flex h-2 w-2">
                                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                            </span>
                                            {item.status}
                                          </p>
                                        </div>
                                        {item.volume && (
                                          <div>
                                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">24h Vol</p>
                                            <p className="font-mono text-[11px] md:text-xs font-medium">{item.volume}</p>
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                  {item.tweetUrl && (
                                    <a href={item.tweetUrl} target="_blank" rel="noopener noreferrer" data-testid={`link-tweet-${item.id}`}>
                                      <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground px-2 md:px-3">
                                        View Post <ExternalLink className="h-3 w-3 ml-1.5" />
                                      </Button>
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </Card>
                      )
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ========== CHAT ========== */}
            {activeTab === "chat" && (
              <div className="h-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold tracking-tight">Agent Chat</h2>
                  <p className="text-sm text-muted-foreground mt-1">Talk to BuilderScout — ask about builders, evaluate projects, or adjust strategy.</p>
                </div>
                
                <Card className="flex-1 glass-card flex flex-col overflow-hidden border-border/40 shadow-sm">
                  <CardContent className="flex-1 overflow-auto p-6 space-y-6">
                    {loadingMessages ? (
                      <div className="flex items-center justify-center py-20 text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading...
                      </div>
                    ) : messagesData.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground space-y-3">
                        <MessageSquare className="h-8 w-8" />
                        <p className="text-sm">Start a conversation with BuilderScout</p>
                      </div>
                    ) : (
                      messagesData.map((msg) => (
                        <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`} data-testid={`msg-${msg.id}`}>
                          <div className="flex items-end gap-2 max-w-[80%]">
                            {msg.role === 'agent' && (
                              <Avatar className="h-8 w-8 border border-border/50 shrink-0">
                                <AvatarFallback className="bg-primary/10 text-primary text-xs">ZS</AvatarFallback>
                              </Avatar>
                            )}
                            <div className={`rounded-2xl px-5 py-3 ${
                              msg.role === 'user' 
                                ? 'bg-foreground text-background rounded-br-sm' 
                                : 'bg-secondary/60 border border-border/40 text-foreground rounded-bl-sm'
                            }`}>
                              <p className="text-sm leading-relaxed">{msg.text}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                    {sendMessage.isPending && (
                      <div className="flex justify-start">
                        <div className="flex items-end gap-2">
                          <Avatar className="h-8 w-8 border border-border/50 shrink-0">
                            <AvatarFallback className="bg-primary/10 text-primary text-xs">ZS</AvatarFallback>
                          </Avatar>
                          <div className="bg-secondary/60 border border-border/40 rounded-2xl rounded-bl-sm px-5 py-3">
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                  
                  <div className="p-4 bg-background/60 border-t border-border/40 backdrop-blur-xl">
                    <form onSubmit={handleSendMessage} className="relative flex items-center shadow-sm">
                      <Input 
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Instruct BuilderScout..." 
                        className="pr-12 bg-background border-border/50 h-12 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/50 shadow-sm"
                        data-testid="input-chat"
                        disabled={sendMessage.isPending}
                      />
                      <Button type="submit" size="icon" className="absolute right-1.5 h-9 w-9 rounded-lg" disabled={sendMessage.isPending} data-testid="button-send-chat">
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                    </form>
                    <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                      {["Show top builders ready for launch", "What's the graduation rate?", "Find builders with high traction", "Evaluate this project for launch", "Run a full scan now"].map(suggestion => (
                        <Badge 
                          key={suggestion} 
                          variant="secondary" 
                          className="cursor-pointer font-normal text-xs hover:bg-secondary/80 transition-colors whitespace-nowrap" 
                          onClick={() => setChatInput(suggestion)}
                          data-testid={`chip-${suggestion.substring(0, 10)}`}
                        >
                          "{suggestion}"
                        </Badge>
                      ))}
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {/* ========== WINNERS GALLERY ========== */}
            {activeTab === "gallery" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">Graduated</h2>
                    <p className="text-sm text-muted-foreground mt-1">Projects that hit volume targets and graduated to $SCOUT LP pairing. BuilderScout learns from these successes.</p>
                  </div>
                </div>

                {loadingWinners ? (
                  <div className="flex items-center justify-center py-20 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading...
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                    {winnersData.map(winner => (
                      <Card key={winner.id} className={`glass-card border-border/40 transition-all duration-300 ${winner.isReference ? 'border-primary/30 bg-primary/5' : 'hover:border-primary/20'}`} data-testid={`card-winner-${winner.id}`}>
                        <CardHeader className="pb-3">
                          <div className="flex justify-between items-start">
                            <CardTitle className="text-base font-medium">{winner.name}</CardTitle>
                            <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 font-mono text-[10px]">
                              {winner.ticker}
                            </Badge>
                          </div>
                          <CardDescription>{winner.author}</CardDescription>
                        </CardHeader>
                        <CardContent className="pb-4">
                          <div className="flex flex-wrap gap-1.5">
                            {winner.tags.map(tag => (
                              <Badge key={tag} variant="secondary" className="text-[10px] font-normal px-1.5">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        </CardContent>
                        <CardFooter className="pt-0">
                          <Button 
                            variant={winner.isReference ? "default" : "outline"} 
                            size="sm" 
                            className="w-full text-xs h-8"
                            onClick={() => toggleWinnerRef.mutate({ id: winner.id, isReference: !winner.isReference })}
                            data-testid={`button-toggle-ref-${winner.id}`}
                          >
                            <ThumbsUp className="h-3 w-3 mr-1.5" /> 
                            {winner.isReference ? "Reference Set" : "Mark as Reference"}
                          </Button>
                        </CardFooter>
                      </Card>
                    ))}
                    <AddWinnerCard onAdd={(data) => createWinner.mutate(data)} isPending={createWinner.isPending} />
                  </div>
                )}
              </div>
            )}

            {/* ========== HISTORY LOG ========== */}
            {activeTab === "history" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">Decision Log</h2>
                  <p className="text-sm text-muted-foreground mt-1">Every scouting decision, launch evaluation, and graduation event with full reasoning.</p>
                </div>
                
                {loadingHistory ? (
                  <div className="flex items-center justify-center py-20 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading...
                  </div>
                ) : historyData.length === 0 ? (
                  <Card className="glass-card border-border/40 p-12 text-center">
                    <div className="mx-auto max-w-sm space-y-4">
                      <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center mx-auto">
                        <History className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <h3 className="font-medium">No history yet</h3>
                      <p className="text-sm text-muted-foreground">Agent decisions will appear here as you interact with BuilderScout.</p>
                    </div>
                  </Card>
                ) : (
                  <Card className="glass-card border-border/40">
                    <div className="divide-y divide-border/40">
                      {historyData.map(log => (
                        <div key={log.id} className="p-4 flex gap-4 hover:bg-secondary/20 transition-colors" data-testid={`log-${log.id}`}>
                          <div className="mt-1 shrink-0 text-muted-foreground">
                            {log.action.includes("Scouted") || log.action.includes("Launched") ? <Zap className="h-4 w-4 text-primary" /> : 
                             log.action.includes("Updated") || log.action.includes("Changed") ? <Settings className="h-4 w-4" /> : 
                             log.action.includes("Paused") || log.action.includes("Resumed") ? <Power className="h-4 w-4 text-amber-400" /> :
                             <Circle className="h-4 w-4" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-center mb-1">
                              <p className="text-sm font-medium text-foreground">{log.action}</p>
                              <span className="text-xs text-muted-foreground shrink-0 ml-2">{timeAgo(log.createdAt)}</span>
                            </div>
                            <p className="text-sm text-muted-foreground leading-relaxed break-words">{log.reason}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </div>
            )}

            {/* ========== CONFIG ========== */}
            {activeTab === "config" && (
              <ConfigPanel configData={configData} updateConfig={updateConfig} isAdmin={user?.isAdmin} />
            )}

            {activeTab === "tokens" && (
              <TokenDashboard />
            )}

            {activeTab === "discover" && (
              <DiscoverBuildersPanel />
            )}

            {activeTab === "how-it-works" && (
              <HowItWorksPanel />
            )}

          </div>
        </div>
      </main>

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
    </div>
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
    <Card className="border-primary/30 bg-card" data-testid={`form-edit-scout-${scout.id}`}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Pencil className="h-4 w-4 text-primary" />
          Edit: {scout.project}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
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
      </CardContent>
    </Card>
  );
}

function AddWinnerCard({ onAdd, isPending }: { onAdd: (data: any) => void; isPending: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [ticker, setTicker] = useState("");
  const [tags, setTags] = useState("");

  const handleSubmit = () => {
    if (!name || !author || !ticker) return;
    onAdd({
      name,
      author,
      ticker,
      tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      isReference: false,
    });
    setName(""); setAuthor(""); setTicker(""); setTags("");
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <Card className="glass-card border-dashed border-2 border-border/60 flex flex-col items-center justify-center text-center p-6 text-muted-foreground hover:bg-secondary/20 hover:text-foreground transition-colors cursor-pointer" onClick={() => setIsOpen(true)} data-testid="button-add-winner">
        <div className="h-10 w-10 rounded-full bg-secondary flex items-center justify-center mb-3">
          <Plus className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium">Add Winner</p>
        <p className="text-xs mt-1">Add a project to train BuilderScout</p>
      </Card>
    );
  }

  return (
    <Card className="glass-card border-border/40 p-5 space-y-3">
      <Input placeholder="Project Name" value={name} onChange={(e) => setName(e.target.value)} className="h-9 text-sm" data-testid="input-winner-name" />
      <Input placeholder="@author" value={author} onChange={(e) => setAuthor(e.target.value)} className="h-9 text-sm" data-testid="input-winner-author" />
      <Input placeholder="$TICKER" value={ticker} onChange={(e) => setTicker(e.target.value)} className="h-9 text-sm" data-testid="input-winner-ticker" />
      <Input placeholder="Tags (comma separated)" value={tags} onChange={(e) => setTags(e.target.value)} className="h-9 text-sm" data-testid="input-winner-tags" />
      <div className="flex gap-2">
        <Button size="sm" className="flex-1 h-8 text-xs" onClick={handleSubmit} disabled={isPending} data-testid="button-submit-winner">
          {isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setIsOpen(false)}>Cancel</Button>
      </div>
    </Card>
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
  const [studioName, setStudioName] = useState(configData.studioName || "Selfclaw");
  const [studioBio, setStudioBio] = useState(configData.studioBio || "");

  const [watchAccounts, setWatchAccounts] = useState(configData.watchAccounts || "");
  const [keywords, setKeywords] = useState(configData.keywords || "");
  const [followerNetworks, setFollowerNetworks] = useState(configData.followerNetworks || "");

  const [aiModel, setAiModel] = useState(configData.aiModel || "grok-4-1-fast");

  useEffect(() => {
    setThreshold(parseInt(configData.minThreshold || "85"));
    setMaxLaunches(parseInt(configData.maxDailyLaunches || "5"));
    setFrequency(configData.scoutFrequency || "6h");
    setAutoLaunch(configData.autoLaunch !== "false");
    setAutoCollab(configData.autoCollabDM !== "false");
    setManualApproval(configData.requireApproval === "true");
    setXHandle(configData.xHandle || "");
    setStudioName(configData.studioName || "Selfclaw");
    setStudioBio(configData.studioBio || "");
    setWatchAccounts(configData.watchAccounts || "");
    setKeywords(configData.keywords || "");
    setFollowerNetworks(configData.followerNetworks || "");
    setAiModel(configData.aiModel || "grok-4-1-fast");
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
    });
  };

  const AI_MODELS = [
    { value: "grok-4-1-fast", label: "Grok 4.1 Fast", desc: "Latest frontier model, 2M context" },
    { value: "grok-4", label: "Grok 4", desc: "Flagship, most intelligent" },
    { value: "grok-3", label: "Grok 3", desc: "Superior reasoning" },
    { value: "grok-3-mini-fast", label: "Grok 3 Mini Fast", desc: "Budget-friendly, fast" },
  ];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Quick Settings</h2>
        <p className="text-sm text-muted-foreground mt-1">Changes take effect on the next cycle.</p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">

        {/* Identity Card */}
        <Card className="glass-card border-border/40 shadow-sm md:col-span-2">
          <CardHeader className="pb-4 border-b border-border/40">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-primary" />
              <CardTitle className="text-base font-medium">Identity</CardTitle>
            </div>
            <CardDescription>Who BuilderScout represents when scouting and posting.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label className="text-sm">Your X Handle</Label>
                <Input 
                  value={xHandle} 
                  onChange={(e) => setXHandle(e.target.value)} 
                  placeholder="@yourhandle" 
                  className="h-9 text-sm" 
                  data-testid="input-x-handle" 
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm">Studio Name</Label>
                <Input 
                  value={studioName} 
                  onChange={(e) => setStudioName(e.target.value)} 
                  placeholder="Selfclaw" 
                  className="h-9 text-sm" 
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
          </CardContent>
        </Card>

        {/* Scouting Targets Card */}
        <Card className="glass-card border-border/40 shadow-sm md:col-span-2">
          <CardHeader className="pb-4 border-b border-border/40">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-primary" />
              <CardTitle className="text-base font-medium">Scouting Targets</CardTitle>
            </div>
            <CardDescription>What and who BuilderScout monitors on X/Twitter.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                <Label className="text-sm">Accounts to Watch</Label>
              </div>
              <Textarea 
                value={watchAccounts} 
                onChange={(e) => setWatchAccounts(e.target.value)} 
                placeholder="@account1, @account2, @account3..."
                className="text-sm min-h-[60px] resize-none"
                data-testid="input-watch-accounts"
              />
              <p className="text-xs text-muted-foreground">Comma-separated X handles to monitor for new projects.</p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                <Label className="text-sm">Keywords & Hashtags</Label>
              </div>
              <Textarea 
                value={keywords} 
                onChange={(e) => setKeywords(e.target.value)} 
                placeholder="#AI, #Base, #agents, open-source, launched..."
                className="text-sm min-h-[60px] resize-none"
                data-testid="input-keywords"
              />
              <p className="text-xs text-muted-foreground">Comma-separated keywords and hashtags to track in posts.</p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                <Label className="text-sm">Follower Networks</Label>
              </div>
              <Textarea 
                value={followerNetworks} 
                onChange={(e) => setFollowerNetworks(e.target.value)} 
                placeholder="@influencer1, @influencer2..."
                className="text-sm min-h-[60px] resize-none"
                data-testid="input-follower-networks"
              />
              <p className="text-xs text-muted-foreground">Scan followers of these accounts for builder activity.</p>
            </div>
          </CardContent>
        </Card>

        {/* Scouting Engine Card */}
        <Card className="glass-card border-border/40 shadow-sm">
          <CardHeader className="pb-4 border-b border-border/40">
            <CardTitle className="text-base font-medium">Scouting Engine</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="space-y-4">
              <div className="flex justify-between">
                <Label className="text-sm">Minimum Score Threshold</Label>
                <span className="font-mono text-sm font-medium" data-testid="text-threshold">{threshold}</span>
              </div>
              <Slider value={[threshold]} onValueChange={([v]) => setThreshold(v)} max={100} step={1} className="py-2" data-testid="slider-threshold" />
            </div>
            <div className="space-y-4">
              <div className="flex justify-between">
                <Label className="text-sm">Max Daily Launches</Label>
                <span className="font-mono text-sm font-medium" data-testid="text-max-launches">{maxLaunches}</span>
              </div>
              <Slider value={[maxLaunches]} onValueChange={([v]) => setMaxLaunches(v)} max={20} step={1} className="py-2" data-testid="slider-max-launches" />
            </div>
            <div className="space-y-3">
              <Label className="text-sm">Scout Frequency</Label>
              <div className="flex gap-2">
                {["6h", "12h", "24h"].map(f => (
                  <Button 
                    key={f} 
                    variant={frequency === f ? "default" : "outline"} 
                    className="flex-1 h-9"
                    onClick={() => setFrequency(f)}
                    data-testid={`button-freq-${f}`}
                  >
                    Every {f}
                  </Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right Column */}
        <div className="space-y-6">
          {/* AI Model Card */}
          <Card className="glass-card border-border/40 shadow-sm">
            <CardHeader className="pb-4 border-b border-border/40">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-primary" />
                <CardTitle className="text-base font-medium">AI Model</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {AI_MODELS.map(m => (
                <button
                  key={m.value}
                  onClick={() => setAiModel(m.value)}
                  className={`w-full text-left p-3 rounded-lg border transition-all ${
                    aiModel === m.value 
                      ? 'border-primary/40 bg-primary/5' 
                      : 'border-border/40 hover:border-border/60 hover:bg-secondary/20'
                  }`}
                  data-testid={`button-model-${m.value}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{m.label}</span>
                    {aiModel === m.value && (
                      <Badge variant="default" className="text-[10px] h-5 px-1.5">Active</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">{m.desc}</p>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Public Behavior Card */}
          <Card className="glass-card border-border/40 shadow-sm">
            <CardHeader className="pb-4 border-b border-border/40">
              <CardTitle className="text-base font-medium">Public Behavior</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 pt-6">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Auto-Launch Reply</Label>
                  <p className="text-xs text-muted-foreground">Reply directly using @bankrbot</p>
                </div>
                <Switch checked={autoLaunch} onCheckedChange={setAutoLaunch} data-testid="switch-auto-launch" />
              </div>
              <Separator className="opacity-50" />
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Auto-Collab DMs</Label>
                  <p className="text-xs text-muted-foreground">Warm private DM after launch</p>
                </div>
                <Switch checked={autoCollab} onCheckedChange={setAutoCollab} data-testid="switch-auto-collab" />
              </div>
              <Separator className="opacity-50" />
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Require Manual Approval</Label>
                  <p className="text-xs text-muted-foreground">Review before launching</p>
                </div>
                <Switch checked={manualApproval} onCheckedChange={setManualApproval} data-testid="switch-manual-approval" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="max-w-4xl">
        <Button className="w-full h-10 text-sm" onClick={handleSave} disabled={updateConfig.isPending} data-testid="button-save-config">
          {updateConfig.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" /> : <Sparkles className="h-3.5 w-3.5 mr-2" />}
          Save All Settings
        </Button>
      </div>

      {isAdmin && <UserManagement />}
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
    <div className="max-w-4xl mt-8">
      <Card className="glass-card border-border/40 shadow-sm">
        <CardHeader className="pb-4 border-b border-border/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <CardTitle className="text-base font-medium">User Management</CardTitle>
            </div>
            <Button
              size="sm"
              variant={showForm ? "secondary" : "default"}
              onClick={() => setShowForm(!showForm)}
              data-testid="button-toggle-add-user"
            >
              {showForm ? "Cancel" : "Add User"}
            </Button>
          </div>
          <CardDescription>Manage who can access the BuilderScout dashboard.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          {showForm && (
            <div className="p-4 rounded-xl border border-border/40 bg-secondary/20 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-sm">First name</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="John" className="h-9 text-sm" data-testid="input-new-user-first" />
                </div>
                <div className="space-y-1">
                  <Label className="text-sm">Last name</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Doe" className="h-9 text-sm" data-testid="input-new-user-last" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-sm">Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" className="h-9 text-sm" required data-testid="input-new-user-email" />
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
            <div className="space-y-2">
              {managedUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between p-3 rounded-lg border border-border/40 bg-card/50" data-testid={`row-user-${u.id}`}>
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
        </CardContent>
      </Card>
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
    <Card className="border-primary/20 bg-card" data-testid="form-add-project">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Plus className="h-4 w-4 text-primary" />
          Add Launched Project
        </CardTitle>
        <CardDescription>Add a project that already has a token launched.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
      </CardContent>
    </Card>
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
    <span className={`text-xs font-medium flex items-center gap-0.5 ${isPositive ? "text-emerald-400" : "text-red-400"}`}>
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
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500" data-testid="panel-token-dashboard">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Token Dashboard</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Live price and volume data for all tracked tokens. Data from DexScreener, refreshes every 60s.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading token data...
        </div>
      ) : tokens.length === 0 ? (
        <Card className="border-border/40 p-12 text-center">
          <div className="mx-auto max-w-sm space-y-4">
            <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center mx-auto">
              <Coins className="h-6 w-6 text-muted-foreground" />
            </div>
            <h3 className="font-medium">No tokens tracked yet</h3>
            <p className="text-sm text-muted-foreground">Add projects with token addresses from the Live Feed to start tracking their performance here.</p>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-border/40">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2 text-muted-foreground mb-1">
                  <BarChart3 className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wider">Total Market Cap</span>
                </div>
                <p className="text-2xl font-bold font-mono" data-testid="text-total-mcap">{formatUsd(totalMarketCap)}</p>
              </CardContent>
            </Card>
            <Card className="border-border/40">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2 text-muted-foreground mb-1">
                  <DollarSign className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wider">24h Volume</span>
                </div>
                <p className="text-2xl font-bold font-mono" data-testid="text-total-volume">{formatUsd(totalVolume24h)}</p>
              </CardContent>
            </Card>
            <Card className="border-border/40">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2 text-muted-foreground mb-1">
                  <Layers className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wider">Total Liquidity</span>
                </div>
                <p className="text-2xl font-bold font-mono" data-testid="text-total-liquidity">{formatUsd(totalLiquidity)}</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4">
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
              <Card key={token.scoutId} className="border-border/40 overflow-hidden hover:shadow-md transition-all group" data-testid={`card-token-${token.scoutId}`}>
                <div className="flex items-stretch">
                  <div className="w-1 shrink-0 bg-primary" />
                  <div className="flex-1 p-4 md:p-5">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-foreground">{token.project}</h3>
                          {token.ticker && (
                            <Badge variant="outline" className="font-mono text-xs bg-primary/5 text-primary border-primary/20">{token.ticker}</Badge>
                          )}
                          <Badge variant="secondary" className="text-xs">{token.pair!.chainId}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{token.author}</p>
                        <div className="flex items-center gap-1 mt-1">
                          <span className="text-xs font-mono text-muted-foreground truncate max-w-[200px]">{token.tokenAddress}</span>
                          <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={() => copyAddress(token.tokenAddress)} data-testid={`button-copy-address-${token.scoutId}`}>
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Price</p>
                          <p className="text-lg font-bold font-mono" data-testid={`text-price-${token.scoutId}`}>{formatPrice(token.pair!.priceUsd)}</p>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity" data-testid={`button-token-actions-${token.scoutId}`}>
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

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                      <div className="rounded-lg bg-muted/30 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Market Cap</p>
                        <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.marketCap)}</p>
                      </div>
                      <div className="rounded-lg bg-muted/30 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">24h Volume</p>
                        <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.volume.h24)}</p>
                      </div>
                      <div className="rounded-lg bg-muted/30 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Liquidity</p>
                        <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.liquidity.usd)}</p>
                      </div>
                      <div className="rounded-lg bg-muted/30 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">1h Change</p>
                        <PriceChange value={token.pair!.priceChange.h1} />
                      </div>
                      <div className="rounded-lg bg-muted/30 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">24h Change</p>
                        <PriceChange value={token.pair!.priceChange.h24} />
                      </div>
                      <div className="rounded-lg bg-muted/30 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">24h Txns</p>
                        <p className="text-xs font-mono">
                          <span className="text-emerald-400">{token.pair!.txns.h24.buys}B</span>
                          {" / "}
                          <span className="text-red-400">{token.pair!.txns.h24.sells}S</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3 pt-2 border-t border-border/30">
                      {token.pair!.url && (
                        <a href={token.pair!.url} target="_blank" rel="noopener noreferrer">
                          <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1.5" data-testid={`button-dex-${token.scoutId}`}>
                            DexScreener <ExternalLink className="h-3 w-3" />
                          </Button>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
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
                  <Card key={token.scoutId} className="border-border/30 border-dashed group" data-testid={`card-token-nodata-${token.scoutId}`}>
                    <CardContent className="py-3 px-4 flex items-center justify-between">
                      <div>
                        <span className="text-sm font-medium">{token.project}</span>
                        {token.ticker && <span className="text-xs text-muted-foreground ml-2">{token.ticker}</span>}
                        <p className="text-xs text-muted-foreground font-mono mt-0.5">{token.tokenAddress}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs text-muted-foreground">No pair found</Badge>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity" data-testid={`button-nodata-actions-${token.scoutId}`}>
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
                    </CardContent>
                  </Card>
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
    </div>
  );
}

function PipelineStep({ step, title, icon: Icon, children }: { step: number; title: string; icon: any; children: React.ReactNode }) {
  return (
    <div className="relative" data-testid={`pipeline-step-${step}`}>
      <div className="flex items-start gap-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-primary font-bold text-sm">
          {step}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <Icon className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-semibold text-foreground">{title}</h3>
          </div>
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
                <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl border-2 shrink-0" style={{ borderColor: scoreColor(review.overallScore) }}>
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
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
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
                <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl border-2 shrink-0" style={{ borderColor: tractionLevelColor(data.tractionLevel) }}>
                  <span className="text-lg font-bold" style={{ color: tractionLevelColor(data.tractionLevel) }} data-testid={`text-traction-level-${builderId}`}>
                    {data.tractionLevel}
                  </span>
                  <span className="text-[10px] text-muted-foreground">Traction</span>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-border/50 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.totalStars}</div>
                    <div className="text-[10px] text-muted-foreground">Total Stars</div>
                  </div>
                  <div className="rounded-lg border border-border/50 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.totalOriginalRepos}</div>
                    <div className="text-[10px] text-muted-foreground">Original Repos</div>
                  </div>
                  <div className="rounded-lg border border-border/50 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.npmDownloads?.total ? formatNumber(data.npmDownloads.total) : "0"}</div>
                    <div className="text-[10px] text-muted-foreground">npm Downloads/mo</div>
                  </div>
                  <div className="rounded-lg border border-border/50 p-2 text-center">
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
                      <div className="rounded-lg border border-border/50 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.monthlyCommits}</div>
                        <div className="text-[10px] text-muted-foreground">Commits/month</div>
                      </div>
                      <div className="rounded-lg border border-border/50 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.yearlyCommits}</div>
                        <div className="text-[10px] text-muted-foreground">Commits/year</div>
                      </div>
                      <div className="rounded-lg border border-border/50 p-2 text-center">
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
                          data.socialBuzz.engagementScore > 500 ? "text-emerald-400 bg-emerald-500/10" :
                          data.socialBuzz.engagementScore > 50 ? "text-yellow-400 bg-yellow-500/10" :
                          "text-muted-foreground bg-muted/30"
                        }`} data-testid="text-engagement-score">
                          Engagement: {formatNumber(data.socialBuzz.engagementScore)}
                        </span>
                      )}
                    </div>
                    {data.socialBuzz.tweetCount > 0 ? (
                      <>
                        <div className="grid grid-cols-4 gap-2 mb-2">
                          <div className="rounded-lg border border-border/50 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{data.socialBuzz.tweetCount}</div>
                            <div className="text-[10px] text-muted-foreground">Total Tweets</div>
                          </div>
                          <div className="rounded-lg border border-border/50 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalLikes)}</div>
                            <div className="text-[10px] text-muted-foreground">Likes</div>
                          </div>
                          <div className="rounded-lg border border-border/50 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalRetweets)}</div>
                            <div className="text-[10px] text-muted-foreground">Retweets</div>
                          </div>
                          <div className="rounded-lg border border-border/50 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalReplies)}</div>
                            <div className="text-[10px] text-muted-foreground">Replies</div>
                          </div>
                        </div>
                        {(data.socialBuzz.ownTweets > 0 || data.socialBuzz.mentionTweets > 0 || data.socialBuzz.projectTweets > 0) && (
                          <div className="grid grid-cols-3 gap-2">
                            <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-sky-400">{data.socialBuzz.ownTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Own Tweets</div>
                            </div>
                            <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-violet-400">{data.socialBuzz.mentionTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Mentions</div>
                            </div>
                            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-amber-400">{data.socialBuzz.projectTweets || 0}</div>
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
                      <div className="rounded-lg border border-border/50 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.totalStories}</div>
                        <div className="text-[10px] text-muted-foreground">Stories</div>
                      </div>
                      <div className="rounded-lg border border-border/50 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.topStoryPoints}</div>
                        <div className="text-[10px] text-muted-foreground">Top Points</div>
                      </div>
                      <div className="rounded-lg border border-border/50 p-2 text-center">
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
                            {proj.npmDownloads !== null && <span className="text-[10px] text-emerald-400">{formatNumber(proj.npmDownloads)} dl</span>}
                            {proj.trancoRank && <span className="text-[10px] text-yellow-400">#{formatNumber(proj.trancoRank)}</span>}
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
  const [filterTwitter, setFilterTwitter] = useState(false);
  const [filterGithub, setFilterGithub] = useState(false);
  const [filterRanked, setFilterRanked] = useState(true);
  const [builderSortBy, setBuilderSortBy] = useState<string>("rank");
  const [page, setPage] = useState(0);
  const [addHandle, setAddHandle] = useState("");
  const [reviewBuilder, setReviewBuilder] = useState<{ id: number; name: string } | null>(null);
  const [tractionBuilder, setTractionBuilder] = useState<{ id: number; name: string; githubHandle: string } | null>(null);
  const [activityBuilder, setActivityBuilder] = useState<{ id: number; name: string; hasTalent: boolean } | null>(null);
  const pageSize = 50;

  const { data: stats } = useQuery<BuilderStats>({
    queryKey: ["/api/builders/stats"],
  });

  const { data: builders = [], isLoading } = useQuery<BuilderRecord[]>({
    queryKey: ["/api/builders", searchText, filterTwitter, filterGithub, filterRanked, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
      });
      if (searchText) params.set("search", searchText);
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
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500" data-testid="panel-discover">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-1" data-testid="text-discover-title">Discover Builders</h2>
        <p className="text-sm text-muted-foreground">
          Browse top-ranked builders saved from Talent Protocol. Sync more builders to expand your database over time.
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-3 gap-3">
          <Card className="border-border/40 bg-card/50">
            <CardContent className="py-3 px-4 flex items-center gap-3">
              <Database className="h-5 w-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-lg font-bold" data-testid="text-stats-total">{stats.total}</p>
                <p className="text-[11px] text-muted-foreground">Builders Tracked</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border/40 bg-card/50">
            <CardContent className="py-3 px-4 flex items-center gap-3">
              <Globe className="h-5 w-5 text-sky-400 shrink-0" />
              <div>
                <p className="text-lg font-bold" data-testid="text-stats-twitter">{stats.withTwitter}</p>
                <p className="text-[11px] text-muted-foreground">With X Profile</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border/40 bg-card/50">
            <CardContent className="py-3 px-4 flex items-center gap-3">
              <Github className="h-5 w-5 text-purple-400 shrink-0" />
              <div>
                <p className="text-lg font-bold" data-testid="text-stats-github">{stats.withGithub}</p>
                <p className="text-[11px] text-muted-foreground">With GitHub</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="border-border/40 bg-card/50">
        <CardContent className="pt-5 pb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search builders by name, X handle, or GitHub..."
                value={searchText}
                onChange={(e) => { setSearchText(e.target.value); setPage(0); }}
                className="pl-8 h-8 text-xs"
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
                <Label className="text-[11px] text-muted-foreground">Has X</Label>
              </div>
              <div className="flex items-center gap-1.5">
                <Switch
                  checked={filterGithub}
                  onCheckedChange={(v) => { setFilterGithub(v); setPage(0); }}
                  data-testid="switch-filter-github"
                />
                <Label className="text-[11px] text-muted-foreground">Has GitHub</Label>
              </div>
              <div className="flex items-center gap-1.5">
                <Switch
                  checked={filterRanked}
                  onCheckedChange={(v) => { setFilterRanked(v); setPage(0); }}
                  data-testid="switch-filter-ranked"
                />
                <Label className="text-[11px] text-muted-foreground">Ranked only</Label>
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
                className="h-8 w-32 text-xs"
                data-testid="input-add-builder"
              />
              <Button
                onClick={() => addHandle.trim() && addBuilderMutation.mutate(addHandle.trim())}
                disabled={addBuilderMutation.isPending || !addHandle.trim()}
                variant="outline"
                className="h-8 px-3 text-xs"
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
              className="bg-emerald-500 hover:bg-emerald-600 text-black font-medium h-8 px-4 text-xs"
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
        </CardContent>
      </Card>

      {syncMutation.isPending && (
        <div className="flex flex-col items-center justify-center py-8 gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          <p className="text-sm text-muted-foreground">Fetching and enriching the next batch of builders...</p>
          <p className="text-xs text-muted-foreground">This may take a moment as we look up X and GitHub profiles.</p>
        </div>
      )}

      {isLoading && !syncMutation.isPending && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && builders.length === 0 && stats?.total === 0 && (
        <div className="text-center py-16">
          <Compass className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No builders in your database yet.</p>
          <p className="text-xs text-muted-foreground mt-1">Click "Sync More Builders" to fetch your first batch of top builders.</p>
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
            <span className="text-[11px] text-muted-foreground">Sort by:</span>
            <select
              value={builderSortBy}
              onChange={(e) => setBuilderSortBy(e.target.value)}
              className="text-[11px] bg-card border border-border/50 rounded px-1.5 py-0.5 text-foreground"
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
          <div className="space-y-2">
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
              <Card key={builder.id} className="border-border/30 bg-card/40 hover:bg-card/60 transition-colors" data-testid={`card-builder-${builder.id}`}>
                <CardContent className="py-3 px-4">
                  <div className="flex gap-3">
                    <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
                      {builder.imageUrl ? (
                        <img
                          src={builder.imageUrl}
                          alt={builder.displayName}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                      ) : (
                        <Avatar className="w-10 h-10">
                          <AvatarFallback className="text-xs">
                            {(builder.displayName || builder.name || "?").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      {builder.rankPosition && (
                        <span className="text-[10px] font-mono text-muted-foreground" data-testid={`text-rank-${builder.id}`}>
                          #{builder.rankPosition}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium truncate" data-testid={`text-name-${builder.id}`}>{builder.displayName || builder.name}</span>
                        {builder.humanCheckmark && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        )}
                        {builder.mainRole && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 shrink-0">
                            {builder.mainRole}
                          </Badge>
                        )}
                        {builder.score !== null && (
                          <span className="text-[10px] text-muted-foreground shrink-0" data-testid={`text-score-${builder.id}`}>
                            Score: {builder.score}
                          </span>
                        )}
                      </div>

                      {builder.bio && (
                        <p className="text-xs text-muted-foreground line-clamp-2" data-testid={`text-bio-${builder.id}`}>{builder.bio}</p>
                      )}

                      {(() => {
                        const creds = builder.credentials as any;
                        if (!creds) return null;
                        const items: { label: string; value: string; color: string }[] = [];
                        if (creds.githubTotalContributions != null && creds.githubTotalContributions > 0) {
                          items.push({ label: "GH Contribs", value: formatNumber(creds.githubTotalContributions), color: "text-emerald-400" });
                        }
                        if (creds.github30dContributions != null && creds.github30dContributions > 0) {
                          items.push({ label: "30d", value: formatNumber(creds.github30dContributions), color: "text-emerald-400" });
                        }
                        if (creds.onchainTotalContractTx != null && creds.onchainTotalContractTx > 0) {
                          items.push({ label: "Contract Tx", value: formatNumber(creds.onchainTotalContractTx), color: "text-blue-400" });
                        }
                        if (creds.onchainMainnetContractsDeployed != null && creds.onchainMainnetContractsDeployed > 0) {
                          items.push({ label: "Deployed", value: String(creds.onchainMainnetContractsDeployed), color: "text-blue-400" });
                        }
                        if (creds.talentBuilderRewardsUsd != null && creds.talentBuilderRewardsUsd > 0) {
                          items.push({ label: "Rewards", value: "$" + formatNumber(creds.talentBuilderRewardsUsd), color: "text-yellow-400" });
                        }
                        if (creds.builderScore != null && creds.builderScore > 0) {
                          items.push({ label: "Score", value: String(creds.builderScore), color: "text-purple-400" });
                        }
                        if (items.length === 0) return null;
                        return (
                          <div className="flex items-center gap-2 flex-wrap">
                            {items.map((item) => (
                              <span key={item.label} className="text-[10px] text-muted-foreground">
                                {item.label}: <span className={`font-mono font-medium ${item.color}`}>{item.value}</span>
                              </span>
                            ))}
                          </div>
                        );
                      })()}

                      <div className="flex items-center gap-2 flex-wrap">
                        {builder.tags?.length > 0 && builder.tags.map((tag) => (
                          <Badge key={tag} variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-border/50">
                            {tag}
                          </Badge>
                        ))}

                        {builder.mainWallet && (
                          <span className="text-[10px] font-mono text-muted-foreground/60">
                            {builder.mainWallet.slice(0, 6)}...{builder.mainWallet.slice(-4)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <button
                        onClick={() => setReviewBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder" })}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 transition-colors"
                        data-testid={`button-review-${builder.id}`}
                      >
                        <FileSearch className="h-3 w-3" />
                        Review
                      </button>

                      {builder.githubHandle && (
                        <button
                          onClick={() => setTractionBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder", githubHandle: builder.githubHandle! })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                          data-testid={`button-traction-${builder.id}`}
                        >
                          <TrendingUp className="h-3 w-3" />
                          Traction
                          {(builder.traction as any)?.tractionLevel && (
                            <span className={`ml-0.5 w-1.5 h-1.5 rounded-full inline-block ${
                              (builder.traction as any).tractionLevel === "High" ? "bg-emerald-400" :
                              (builder.traction as any).tractionLevel === "Medium" ? "bg-yellow-400" :
                              (builder.traction as any).tractionLevel === "Low" ? "bg-orange-400" : "bg-muted-foreground/30"
                            }`} />
                          )}
                        </button>
                      )}

                      {builder.talentId && !builder.talentId.startsWith("manual_") && (
                        <button
                          onClick={() => setActivityBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder", hasTalent: true })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-violet-500/10 border border-violet-500/30 text-violet-400 hover:bg-violet-500/20 transition-colors"
                          data-testid={`button-activity-${builder.id}`}
                        >
                          <Activity className="h-3 w-3" />
                          Activity
                        </button>
                      )}

                      {builder.twitterHandle ? (
                        <a
                          href={`https://x.com/${builder.twitterHandle}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-sky-500/10 border border-sky-500/30 text-sky-400 hover:bg-sky-500/20 transition-colors"
                          data-testid={`link-twitter-${builder.id}`}
                        >
                          <Globe className="h-3 w-3" />
                          @{builder.twitterHandle}
                        </a>
                      ) : (
                        <span className="text-[10px] text-muted-foreground/40 px-2" data-testid={`text-no-twitter-${builder.id}`}>No X</span>
                      )}

                      {builder.githubHandle && (
                        <a
                          href={`https://github.com/${builder.githubHandle}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-purple-500/10 border border-purple-500/30 text-purple-400 hover:bg-purple-500/20 transition-colors"
                          data-testid={`link-github-${builder.id}`}
                        >
                          <Github className="h-3 w-3" />
                          {builder.githubHandle}
                        </a>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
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
    </div>
  );
}

const EVENT_TYPE_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  basename_created: { label: "Basename Created", color: "text-purple-400 bg-purple-500/10 border-purple-500/30", icon: "🏷️" },
  smart_contract_deployed: { label: "Contract Deployed", color: "text-blue-400 bg-blue-500/10 border-blue-500/30", icon: "📜" },
  github_contribution: { label: "GitHub Contribution", color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30", icon: "💻" },
  wallet_created: { label: "Wallet Created", color: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30", icon: "👛" },
  token_transfer: { label: "Token Transfer", color: "text-orange-400 bg-orange-500/10 border-orange-500/30", icon: "💸" },
  nft_mint: { label: "NFT Minted", color: "text-pink-400 bg-pink-500/10 border-pink-500/30", icon: "🎨" },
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
            <Activity className="h-5 w-5 text-violet-400" />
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
              <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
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
                    <div className="absolute -left-2.5 top-1 w-2 h-2 rounded-full bg-violet-400 ring-2 ring-background" />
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

function HowItWorksPanel() {
  return (
    <div className="space-y-6" data-testid="panel-how-it-works">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-1">How BuilderScout Works</h2>
        <p className="text-muted-foreground">The full pipeline — from discovering builders on X to launching tokens and growing the $SCOUT ecosystem on Base.</p>
      </div>

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <Zap className="h-6 w-6 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-foreground mb-1">The Vision</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                BuilderScout is a DeFi builders primitive — an AI agent powered by Selfclaw and Talent Protocol that finds the best builders, launches tokens for their projects on Base via @bankrbot, and pairs successful launches with $SCOUT in liquidity pools. Every graduated token adds to the $SCOUT ecosystem, collecting trading fees and creating a merit-based builder index.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-emerald-500/20 bg-emerald-500/5">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <CircleDollarSign className="h-6 w-6 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-foreground mb-1">The $SCOUT Flywheel</h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                $SCOUT is the agent's native token. When a launched project token hits volume targets, it graduates and gets paired with $SCOUT in a liquidity pool. This creates a self-reinforcing cycle:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: "Discover", desc: "Find great builders", color: "text-cyan-400" },
                  { label: "Launch", desc: "Create project tokens", color: "text-violet-400" },
                  { label: "Graduate", desc: "Volume proves traction", color: "text-amber-400" },
                  { label: "Pair", desc: "LP with $SCOUT", color: "text-emerald-400" },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-border/50 bg-card p-3 text-center">
                    <p className={`text-sm font-semibold ${item.color}`}>{item.label}</p>
                    <p className="text-xs text-muted-foreground mt-1">{item.desc}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                More graduated tokens = more LP pairs = more trading fees for $SCOUT holders. The agent becomes a builder index — a single token with exposure to the best builder projects in the ecosystem.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-8">
        <PipelineStep step={1} title="Discovery — Scanning X for Builders" icon={Radar}>
          <p>BuilderScout continuously monitors X for builders sharing projects. It pulls from three sources:</p>
          <div className="grid gap-3 mt-2">
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2 mb-1">
                <Users className="h-4 w-4 text-blue-400" />
                <span className="font-medium text-foreground text-sm">Followed Accounts</span>
                <Badge variant="secondary" className="text-xs">Primary</Badge>
              </div>
              <p>Every account @BuilderScout follows on X is automatically monitored. Their tweets are included in every scan cycle.</p>
            </div>
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2 mb-1">
                <Eye className="h-4 w-4 text-green-400" />
                <span className="font-medium text-foreground text-sm">Watch List & Keywords</span>
              </div>
              <p>Additional handles and keyword queries configured in Settings. Useful for targeting specific niches or emerging builders.</p>
            </div>
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2 mb-1">
                <Database className="h-4 w-4 text-violet-400" />
                <span className="font-medium text-foreground text-sm">Talent Protocol Builder Database</span>
              </div>
              <p>A persistent database of builders synced from Talent Protocol, enriched with reputation scores, credentials, and social handles. Builders can also be added manually by X handle.</p>
            </div>
          </div>
        </PipelineStep>

        <div className="flex justify-center">
          <ArrowRight className="h-5 w-5 text-muted-foreground/50 rotate-90" />
        </div>

        <PipelineStep step={2} title="Evaluation — AI Scoring & Reputation" icon={Brain}>
          <p>Every discovered tweet is evaluated by AI (xAI Grok) and enriched with real reputation data to determine if it's a genuine builder project worth launching.</p>

          <div className="rounded-lg border border-border/50 bg-card p-4 mt-2">
            <h4 className="font-medium text-foreground text-sm mb-3">Scoring Criteria (0–100 scale)</h4>
            <div className="space-y-3">
              {[
                { label: "Technical Merit & Project Substance", pct: 30, color: "bg-blue-500" },
                { label: "Builder Credibility & Reputation", pct: 25, color: "bg-green-500" },
                { label: "Community Traction & Engagement", pct: 20, color: "bg-yellow-500" },
                { label: "AI / Crypto / Web3 Relevance", pct: 25, color: "bg-purple-500" },
              ].map((c) => (
                <div key={c.label}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-foreground">{c.label}</span>
                    <Badge variant="outline" className="text-xs">{c.pct}%</Badge>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2">
                    <div className={`${c.color} h-2 rounded-full`} style={{ width: `${c.pct}%` }}></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2 mb-1">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <span className="font-medium text-foreground text-sm">Talent Protocol</span>
              </div>
              <p>Builder Score, credentials, rank position, human verification status, and on-chain activity history.</p>
            </div>
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2 mb-1">
                <Github className="h-4 w-4 text-foreground" />
                <span className="font-medium text-foreground text-sm">GitHub Analysis</span>
              </div>
              <p>Repository quality, stars, languages, contribution recency, and project traction metrics.</p>
            </div>
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2 mb-1">
                <FileSearch className="h-4 w-4 text-violet-400" />
                <span className="font-medium text-foreground text-sm">Deep AI Review</span>
              </div>
              <p>Comprehensive analysis of X content, code repos, and engagement patterns with scored breakdowns.</p>
            </div>
          </div>
        </PipelineStep>

        <div className="flex justify-center">
          <ArrowRight className="h-5 w-5 text-muted-foreground/50 rotate-90" />
        </div>

        <PipelineStep step={3} title="Decision — Launch or Pass" icon={Target}>
          <p>The agent decides whether a project qualifies for a token launch based on multiple signals:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>AI score must meet the configurable threshold (default: <span className="font-mono text-primary">85/100</span>)</li>
            <li>Tweet must describe a genuine project announcement — not casual commentary or speculation</li>
            <li>Builder reputation data adds weight — higher Talent Protocol scores and verified credentials increase confidence</li>
            <li>Cooldown periods prevent launching multiple tokens for the same builder too quickly</li>
          </ul>
          <div className="rounded-lg border border-dashed border-border/50 bg-muted/30 p-3 mt-2">
            <p className="text-xs font-medium text-muted-foreground mb-1">What gets filtered out:</p>
            <p className="text-xs text-muted-foreground">Memes, price speculation, promotions, general commentary, and tweets that don't describe an actual buildable project or tool.</p>
          </div>
        </PipelineStep>

        <div className="flex justify-center">
          <ArrowRight className="h-5 w-5 text-muted-foreground/50 rotate-90" />
        </div>

        <PipelineStep step={4} title="Launch — Token Creation on Base" icon={Rocket}>
          <p>When a project qualifies, BuilderScout triggers a token launch on Base blockchain:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>The agent replies to the builder's X post with a @bankrbot command to create the token</li>
            <li>The token is created on Base with the project name and ticker</li>
            <li>The launch is recorded in the system with full decision reasoning for audit</li>
            <li>The builder gets visibility — their project now has a tradeable token endorsed by BuilderScout</li>
          </ul>
          <div className="rounded-lg border border-border/50 bg-card p-3 mt-2">
            <div className="flex items-center gap-2 mb-1">
              <Bot className="h-4 w-4 text-cyan-400" />
              <span className="font-medium text-foreground text-sm">Safety First</span>
            </div>
            <p>Launches can be set to manual approval mode. Every decision is logged with full reasoning. Daily caps and cooldown periods prevent runaway behavior.</p>
          </div>
        </PipelineStep>

        <div className="flex justify-center">
          <ArrowRight className="h-5 w-5 text-muted-foreground/50 rotate-90" />
        </div>

        <PipelineStep step={5} title="Monitoring — Volume & Traction Tracking" icon={BarChart3}>
          <p>After launch, the agent monitors each token's performance via DexScreener:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>Real-time price, volume, liquidity, and transaction data</li>
            <li>Graduation window: if the token hits the volume threshold (default: $100K) within 3 hours, it qualifies for graduation</li>
            <li>Tokens that don't hit the threshold expire — no LP pairing, but the data feeds back into the agent's learning</li>
          </ul>
        </PipelineStep>

        <div className="flex justify-center">
          <ArrowRight className="h-5 w-5 text-muted-foreground/50 rotate-90" />
        </div>

        <PipelineStep step={6} title="Graduation — $SCOUT LP Pairing" icon={Award}>
          <p>Tokens that prove real traction graduate to the $SCOUT ecosystem:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>Graduated tokens are paired with $SCOUT in a liquidity pool on Base</li>
            <li>This creates a trading pair where fees accrue to the $SCOUT ecosystem</li>
            <li>Each new graduation strengthens $SCOUT as a builder index — more pairs, more fee revenue, more exposure to quality projects</li>
            <li>Graduated projects are showcased in the portfolio as proven success stories</li>
          </ul>
        </PipelineStep>
      </div>

      <Card className="border-border/50">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <Clock className="h-6 w-6 text-muted-foreground flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-foreground mb-1">Scan Schedule</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                When scouting is active, scans run automatically at the configured frequency (default: every 6 hours). You can also trigger a manual scan at any time from the Scout Feed. If the system is paused, scheduled scans are skipped until you resume.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/50">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-muted-foreground flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-foreground mb-1">Powered By</h3>
              <div className="text-sm text-muted-foreground leading-relaxed space-y-2">
                <p>BuilderScout is a joint venture combining:</p>
                <ul className="list-disc list-inside space-y-1 ml-1">
                  <li><span className="font-medium text-foreground">Selfclaw</span> — Venture studio providing the AI agent infrastructure and token strategy</li>
                  <li><span className="font-medium text-foreground">Talent Protocol</span> — Builder reputation data, credentials, scores, and identity verification</li>
                  <li><span className="font-medium text-foreground">@bankrbot</span> — Token creation and deployment on Base blockchain</li>
                  <li><span className="font-medium text-foreground">xAI Grok</span> — AI evaluation and scoring engine</li>
                  <li><span className="font-medium text-foreground">DexScreener</span> — Real-time token price, volume, and liquidity tracking</li>
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
