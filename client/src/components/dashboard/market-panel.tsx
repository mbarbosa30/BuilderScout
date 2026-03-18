import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Award, ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Winner } from "@shared/schema";
import { SkeletonRow } from "@/components/dashboard/shared";
import { TokenDashboard } from "@/components/dashboard/token-dashboard";
import { GraduatedCard, AddWinnerCard } from "@/components/dashboard/graduated-card";
import { useState } from "react";

export function MarketPanel() {
  const [marketSubTab, setMarketSubTab] = useState<"launches" | "graduated">("launches");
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
  );
}
