"use client";
import { usePositions, useBalance } from "@/hooks/usePositions";
import { useAuth } from "@/hooks/useAuth";
import PositionCard from "@/components/PositionCard";

function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(2);
}

export default function PositionsPage() {
  const { isAuthenticated, isConnected, signIn, isSigning } = useAuth();
  const { data: positions, isLoading: posLoading } = usePositions();
  const { data: balance } = useBalance();

  if (!isConnected) {
    return (
      <div className="px-4 py-16 text-center" data-testid="page-positions">
        <p className="text-zinc-500 text-sm mb-2">Connect your wallet to see positions</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="px-4 py-16 text-center" data-testid="page-positions">
        <p className="text-zinc-500 text-sm mb-3">Sign in to view your positions</p>
        <button
          onClick={signIn}
          disabled={isSigning}
          className="px-6 py-2.5 rounded font-medium text-sm border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
          data-testid="button-signin-positions"
        >
          {isSigning ? "Signing…" : "Sign In"}
        </button>
      </div>
    );
  }

  const totalValue = positions?.reduce((s, p) => s + p.currentValue, 0) ?? 0;
  const totalPnl = positions?.reduce((s, p) => s + p.pnl, 0) ?? 0;
  const pnlPositive = totalPnl >= 0;

  return (
    <div data-testid="page-positions">
      <div className="grid grid-cols-3 gap-px bg-zinc-800/30 border-b border-zinc-800/50">
        <div className="bg-zinc-950 px-3 py-2.5 text-center">
          <div className="text-[10px] text-zinc-500">Balance</div>
          <div className="text-sm font-mono text-white" data-testid="text-balance">
            {balance ? formatNum(balance.balance) : "—"}
          </div>
        </div>
        <div className="bg-zinc-950 px-3 py-2.5 text-center">
          <div className="text-[10px] text-zinc-500">Locked Value</div>
          <div className="text-sm font-mono text-white" data-testid="text-total-value">{formatNum(totalValue)}</div>
        </div>
        <div className="bg-zinc-950 px-3 py-2.5 text-center">
          <div className="text-[10px] text-zinc-500">Total P&L</div>
          <div className={`text-sm font-mono ${pnlPositive ? "text-emerald-400" : "text-red-400"}`} data-testid="text-total-pnl">
            {pnlPositive ? "+" : ""}{formatNum(totalPnl)}
          </div>
        </div>
      </div>

      {posLoading ? (
        <div className="space-y-0">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-zinc-800/50 animate-pulse">
              <div className="w-8 h-8 bg-zinc-800 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <div className="w-24 h-3 bg-zinc-800 rounded" />
                <div className="w-16 h-2 bg-zinc-800 rounded" />
              </div>
              <div className="w-16 h-8 bg-zinc-800 rounded" />
            </div>
          ))}
        </div>
      ) : positions && positions.length > 0 ? (
        positions.map((pos) => (
          <PositionCard key={pos.position.id} pos={pos} />
        ))
      ) : (
        <div className="px-4 py-12 text-center" data-testid="text-no-positions">
          <p className="text-zinc-500 text-sm mb-1">No positions yet</p>
          <p className="text-zinc-600 text-xs">Lock SCOUT on builders to get started</p>
        </div>
      )}
    </div>
  );
}
