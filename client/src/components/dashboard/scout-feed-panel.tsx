import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  Search,
  Plus,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Pencil,
  Trash2,
  Rocket,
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
import type { Scout } from "@shared/schema";
import { timeAgo } from "@/lib/dashboard-utils";
import { EditScoutForm } from "@/components/dashboard/edit-scout-form";
import { AddProjectForm } from "@/components/dashboard/add-project-form";
import { LaunchTokenDialog } from "@/components/dashboard/launch-token-dialog";

interface ScoutFeedPanelProps {
  scouts: Scout[];
  loadingScouts: boolean;
  isPaused: boolean;
  configData: Record<string, string>;
}

export function ScoutFeedPanel({ scouts, loadingScouts, isPaused, configData }: ScoutFeedPanelProps) {
  const [scoutUrl, setScoutUrl] = useState("");
  const [showAddProject, setShowAddProject] = useState(false);
  const [feedFilter, setFeedFilter] = useState<"all" | "launch-ready" | "launched" | "discovery">("all");
  const [feedSort, setFeedSort] = useState<"date" | "score" | "status">("date");
  const [editingScoutId, setEditingScoutId] = useState<number | null>(null);
  const [deletingScout, setDeletingScout] = useState<Scout | null>(null);
  const [launchingScout, setLaunchingScout] = useState<Scout | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: scoutStatus } = useQuery<{ isRunning: boolean; scanInProgress: boolean; lastScanTime: string | null }>({
    queryKey: ["/api/scout/status"],
    refetchInterval: 10000,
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

  const startScouting = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/scout/start");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scout/status"] });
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
      queryClient.invalidateQueries({ queryKey: ["/api/scout/status"] });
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
      queryClient.invalidateQueries({ queryKey: ["/api/scout/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Scan complete", description: "Check the feed for new results." });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to run scan";
      toast({ title: "Scan error", description: message, variant: "destructive" });
    },
  });

  const handleManualScout = () => {
    if (!scoutUrl.trim()) return;
    evaluateUrl.mutate(scoutUrl);
    setScoutUrl("");
  };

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

  return (
    <>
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
    </>
  );
}
