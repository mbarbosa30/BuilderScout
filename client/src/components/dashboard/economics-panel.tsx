import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Loader2 } from "lucide-react";

interface EconomicsSummary {
  totalRevenueUsd: number;
  totalCostUsd: number;
  netPnl: number;
  bankrWalletBalanceEth: number | null;
  bankrWalletBalanceUsd: number | null;
  revenueEventCount: number;
  inferenceCallCount: number;
}

interface InferenceLog {
  id: number;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: string;
  purpose: string | null;
  createdAt: string;
}

interface RevenueEvent {
  id: number;
  type: string;
  amountUsd: string;
  description: string | null;
  createdAt: string;
}

interface DailyChartPoint {
  date: string;
  revenueUsd: number;
  costUsd: number;
}

function MetricCard({ label, value, sub, positive }: { label: string; value: string; sub?: string; positive?: boolean }) {
  const color = positive === undefined ? "text-foreground" : positive ? "text-emerald-400" : "text-rose-400";
  return (
    <div className="border border-foreground/10 p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">{label}</p>
      <p className={`font-mono text-xl font-bold ${color}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

function TrendChart({ data }: { data: DailyChartPoint[] }) {
  if (!data || data.length === 0) return null;

  const maxRevenue = Math.max(...data.map(d => d.revenueUsd));
  const maxCost = Math.max(...data.map(d => d.costUsd));
  const maxVal = Math.max(maxRevenue, maxCost, 0.0000001);

  const hasActivity = maxRevenue > 0 || maxCost > 0;

  return (
    <div className="border border-foreground/10 p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">14-Day Revenue vs Cost</p>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 bg-emerald-400" />
            <span className="font-mono text-[9px] text-muted-foreground">Revenue</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 bg-rose-400" />
            <span className="font-mono text-[9px] text-muted-foreground">Cost</span>
          </div>
        </div>
      </div>
      {!hasActivity ? (
        <p className="text-xs text-muted-foreground text-center py-4">No economic activity yet. Costs accumulate as AI calls are made; revenue accrues when partner fees are earned.</p>
      ) : (
        <div className="flex items-end gap-0.5 h-24">
          {data.map((d, i) => {
            const revH = maxVal > 0 ? (d.revenueUsd / maxVal) * 96 : 0;
            const costH = maxVal > 0 ? (d.costUsd / maxVal) * 96 : 0;
            const isToday = i === data.length - 1;
            return (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-0.5 group relative" title={`${d.date}: +$${d.revenueUsd.toFixed(6)} revenue / -$${d.costUsd.toFixed(6)} cost`}>
                <div className="flex items-end gap-px w-full justify-center h-24">
                  <div
                    style={{ height: `${Math.max(revH, 1)}px` }}
                    className={`w-1 ${isToday ? "bg-emerald-400" : "bg-emerald-400/50"}`}
                  />
                  <div
                    style={{ height: `${Math.max(costH, 1)}px` }}
                    className={`w-1 ${isToday ? "bg-rose-400" : "bg-rose-400/50"}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex justify-between mt-1">
        <span className="font-mono text-[9px] text-muted-foreground">{data[0]?.date.slice(5)}</span>
        <span className="font-mono text-[9px] text-muted-foreground">Today</span>
      </div>
    </div>
  );
}

export function EconomicsPanel() {
  const { data: summary, isLoading: summaryLoading } = useQuery<EconomicsSummary>({
    queryKey: ["/api/economics/summary"],
    queryFn: () => apiRequest("GET", "/api/economics/summary").then(r => r.json()),
    refetchInterval: 30000,
  });

  const { data: chartData, isLoading: chartLoading } = useQuery<DailyChartPoint[]>({
    queryKey: ["/api/economics/daily-chart"],
    queryFn: () => apiRequest("GET", "/api/economics/daily-chart").then(r => r.json()),
    refetchInterval: 60000,
  });

  const { data: inferenceLogs = [], isLoading: logsLoading } = useQuery<InferenceLog[]>({
    queryKey: ["/api/economics/inference-logs"],
    queryFn: () => apiRequest("GET", "/api/economics/inference-logs").then(r => r.json()),
  });

  const { data: revenueEvents = [], isLoading: revenueLoading } = useQuery<RevenueEvent[]>({
    queryKey: ["/api/economics/revenue-events"],
    queryFn: () => apiRequest("GET", "/api/economics/revenue-events").then(r => r.json()),
  });

  if (summaryLoading) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const pnlPositive = (summary?.netPnl ?? 0) >= 0;

  return (
    <div className="p-4 space-y-6 max-w-4xl">
      <div>
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-3">Agent Economics</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <MetricCard
            label="Total Revenue"
            value={`$${(summary?.totalRevenueUsd ?? 0).toFixed(6)}`}
            sub={`${summary?.revenueEventCount ?? 0} events`}
            positive={true}
          />
          <MetricCard
            label="Inference Cost"
            value={`$${(summary?.totalCostUsd ?? 0).toFixed(6)}`}
            sub={`${summary?.inferenceCallCount ?? 0} calls`}
            positive={false}
          />
          <MetricCard
            label="Operating Margin"
            value={`${pnlPositive ? "+" : ""}$${(summary?.netPnl ?? 0).toFixed(6)}`}
            sub="revenue − inference costs"
            positive={pnlPositive}
          />
          {summary?.bankrWalletBalanceEth != null && (
            <MetricCard
              label="Bankr Wallet"
              value={`${summary.bankrWalletBalanceEth.toFixed(4)} ETH`}
              sub={summary.bankrWalletBalanceUsd != null ? `≈ $${summary.bankrWalletBalanceUsd.toFixed(2)}` : undefined}
            />
          )}
        </div>
      </div>

      <div>
        {chartLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground text-xs border border-foreground/10 p-4">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading chart...
          </div>
        ) : chartData ? (
          <TrendChart data={chartData} />
        ) : null}
      </div>

      <div>
        <h3 className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Recent Revenue Events</h3>
        {revenueLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground text-xs"><Loader2 className="h-3 w-3 animate-spin" /> Loading...</div>
        ) : revenueEvents.length === 0 ? (
          <p className="text-xs text-muted-foreground">No revenue events yet. Revenue is logged when partner fees are earned from token swaps.</p>
        ) : (
          <div className="border border-foreground/10 divide-y divide-foreground/5">
            {revenueEvents.slice(0, 10).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between px-3 py-2" data-testid={`row-revenue-${ev.id}`}>
                <div>
                  <p className="font-mono text-xs">{ev.type}</p>
                  {ev.description && <p className="text-[10px] text-muted-foreground truncate max-w-xs">{ev.description}</p>}
                </div>
                <div className="text-right shrink-0 ml-4">
                  <p className={`font-mono text-xs ${parseFloat(ev.amountUsd) > 0 ? "text-emerald-400" : "text-muted-foreground"}`}>
                    {parseFloat(ev.amountUsd) > 0 ? `+$${parseFloat(ev.amountUsd).toFixed(6)}` : "pending accrual"}
                  </p>
                  <p className="text-[10px] text-muted-foreground">{new Date(ev.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Recent Inference Calls</h3>
        {logsLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground text-xs"><Loader2 className="h-3 w-3 animate-spin" /> Loading...</div>
        ) : inferenceLogs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No inference logs yet. Costs are tracked when xAI Grok is called.</p>
        ) : (
          <div className="border border-foreground/10 divide-y divide-foreground/5">
            {inferenceLogs.slice(0, 10).map((log) => (
              <div key={log.id} className="flex items-center justify-between px-3 py-2" data-testid={`row-inference-${log.id}`}>
                <div>
                  <p className="font-mono text-xs">{log.model}</p>
                  <p className="text-[10px] text-muted-foreground">{log.purpose || "—"} · {log.totalTokens.toLocaleString()} tokens</p>
                </div>
                <div className="text-right shrink-0 ml-4">
                  <p className="font-mono text-xs text-rose-400">−${parseFloat(log.estimatedCostUsd).toFixed(6)}</p>
                  <p className="text-[10px] text-muted-foreground">{new Date(log.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
