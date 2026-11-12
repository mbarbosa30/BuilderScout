import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Award, ExternalLink, Lock, Users, TrendingUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Winner } from "@shared/schema";
import { SkeletonRow } from "@/components/dashboard/shared";
import { TokenDashboard } from "@/components/dashboard/token-dashboard";
import { GraduatedCard, AddWinnerCard } from "@/components/dashboard/graduated-card";
import { useState } from "react";

interface LeaderboardEntry {
  builder: { id: number; displayName: string; imageUrl: string | null; builderCode: string | null; bqiScore: number | null; radarScore: number | null };
  stats: { builderId: number; totalScoutLocked: number; totalShares: number; sharePrice: number; normalizedScore: number; backersCount: number };
  compositeScore: number;
  priceChange24h: number | null;
}

function formatNum(v: number): string {
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
}

export function MarketPanel() {
  const [marketSubTab, setMarketSubTab] = useState<"launches" | "conviction" | "graduated">("launches");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: winnersData = [], isLoading: loadingWinners } = useQuery<Winner[]>({
    queryKey: ["/api/winners"],
  });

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

  return (
    <div className="space-y-0">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Market</h2>
          <p className="text-sm text-muted-foreground mt-1">Active launches and graduated projects.</p>
        </div>
        <div className="flex items-center gap-0 border border-foreground/10">
          {([
            { id: "launches" as const, label: "Launches" },
            { id: "conviction" as const, label: "Conviction" },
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
      {marketSubTab === "conviction" && <ConvictionMarketSection />}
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
  );
}

function ConvictionMarketSection() {
  const { data: leaderboard, isLoading } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/market/leaderboard"],
    refetchInterval: 30000,
  });

  const { data: overview } = useQuery<{
    totalScoutLocked: number;
    totalBuilders: number;
    totalPositions: number;
    volume24h: number;
    totalBuilderFees: number;
    totalBurned: number;
  }>({
    queryKey: ["/api/market/overview"],
    refetchInterval: 30000,
  });

  return (
    <div data-testid="conviction-market-section">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px border border-foreground/10 mb-6" data-testid="conviction-stats">
        <div className="p-3 bg-foreground/[0.02]">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Global Pool</p>
          <p className="font-mono text-lg font-bold mt-1 text-emerald-400" data-testid="stat-total-locked">{formatNum(overview?.totalScoutLocked || 0)} SCOUT</p>
        </div>
        <div className="p-3 bg-foreground/[0.02]">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Active Builders</p>
          <p className="font-mono text-lg font-bold mt-1" data-testid="stat-active-builders">{overview?.totalBuilders || 0}</p>
        </div>
        <div className="p-3 bg-foreground/[0.02]">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">24h Volume</p>
          <p className="font-mono text-lg font-bold mt-1" data-testid="stat-volume-24h">{formatNum(overview?.volume24h || 0)} SCOUT</p>
        </div>
        <div className="p-3 bg-foreground/[0.02]">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Total Burned</p>
          <p className="font-mono text-lg font-bold mt-1 text-amber-400" data-testid="stat-total-burned">{formatNum(overview?.totalBurned || 0)} SCOUT</p>
        </div>
      </div>

      {isLoading ? (
        <div data-testid="skeleton-conviction">
          <SkeletonRow /><SkeletonRow /><SkeletonRow />
        </div>
      ) : !leaderboard?.length ? (
        <div className="py-16 text-center border-t border-foreground/10">
          <Lock className="h-8 w-8 text-muted-foreground/20 mx-auto mb-3" />
          <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground">No builders in conviction market yet</p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-foreground/10">
          <table className="w-full min-w-[900px] font-mono text-xs" data-testid="table-conviction-builders">
            <thead>
              <tr className="border-b border-foreground/10 bg-foreground/[0.03]">
                <th className="text-left py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">#</th>
                <th className="text-left py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">Builder</th>
                <th title="Builder Quality Index, not a success probability." className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">BQI</th>
                <th title="Talent Radar relative trajectory ranking, not a success probability." className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">Radar</th>
                <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">Unit Price</th>
                <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">Pool Alloc.</th>
                <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">Score</th>
                <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">Backers</th>
                <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium whitespace-nowrap">24h</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((entry, idx) => {
                const change = entry.priceChange24h ?? 0;
                const isUp = change >= 0;
                return (
                  <tr key={entry.stats.builderId} className="border-b border-foreground/5 hover:bg-foreground/[0.03] transition-colors" data-testid={`row-conviction-${entry.stats.builderId}`}>
                    <td className="py-2 px-3 text-muted-foreground">{idx + 1}</td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2">
                        {entry.builder.imageUrl ? (
                          <img src={entry.builder.imageUrl} alt="" className="h-6 w-6 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="h-6 w-6 rounded-full bg-emerald-500/20 flex items-center justify-center text-[9px] font-bold text-emerald-500 shrink-0">{entry.builder.displayName.charAt(0)}</div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate max-w-[140px] font-medium">{entry.builder.displayName}</p>
                          {entry.builder.builderCode && <p className="text-[9px] text-muted-foreground/60 tracking-wider">{entry.builder.builderCode}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right text-blue-400 tabular-nums whitespace-nowrap">{entry.builder.bqiScore ?? "\u2014"}</td>
                    <td className="py-2 px-3 text-right text-violet-400 tabular-nums whitespace-nowrap">{entry.builder.radarScore ?? "\u2014"}</td>
                    <td className={`py-2 px-3 text-right font-medium ${isUp ? "text-emerald-500" : "text-red-400"}`}>{entry.stats.sharePrice.toFixed(4)}</td>
                    <td className="py-2 px-3 text-right">{formatNum(entry.stats.totalScoutLocked)}</td>
                    <td className="py-2 px-3 text-right font-medium">{entry.stats.normalizedScore.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right">{entry.stats.backersCount}</td>
                    <td className={`py-2 px-3 text-right font-medium ${isUp ? "text-emerald-500" : "text-red-400"}`}>
                      <span className="flex items-center gap-0.5 justify-end">
                        {isUp ? <TrendingUp className="h-3 w-3" /> : null}
                        {isUp ? "+" : ""}{change.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
