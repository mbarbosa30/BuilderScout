"use client";
import { useState } from "react";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import BuilderCard from "@/components/BuilderCard";
import { useQuery } from "@tanstack/react-query";
import { getMarketOverview } from "@/lib/api";

function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
}

export default function LeaderboardPage() {
  const [search, setSearch] = useState("");
  const { data: entries, isLoading } = useLeaderboard(100);
  const { data: overview } = useQuery({ queryKey: ["overview"], queryFn: getMarketOverview, refetchInterval: 30_000 });

  const filtered = entries?.filter((e) =>
    e.builder.displayName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div data-testid="page-leaderboard">
      {overview && (
        <div className="grid grid-cols-3 gap-px bg-zinc-800/30 border-b border-zinc-800/50" data-testid="market-stats">
          <div className="bg-zinc-950 px-3 py-2.5 text-center">
            <div className="text-[10px] text-zinc-500">Total SCOUT Locked</div>
            <div className="text-sm font-mono text-white" data-testid="text-total-locked">{formatNum(overview.totalScoutLocked)}</div>
          </div>
          <div className="bg-zinc-950 px-3 py-2.5 text-center">
            <div className="text-[10px] text-zinc-500">Builders</div>
            <div className="text-sm font-mono text-white" data-testid="text-total-builders">{overview.totalBuilders}</div>
          </div>
          <div className="bg-zinc-950 px-3 py-2.5 text-center">
            <div className="text-[10px] text-zinc-500">24h Vol</div>
            <div className="text-sm font-mono text-white" data-testid="text-volume-24h">{formatNum(overview.volume24h)}</div>
          </div>
        </div>
      )}

      <div className="px-4 py-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search builders…"
          className="w-full px-3 py-2 bg-zinc-800/50 border border-zinc-800 rounded text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-700"
          data-testid="input-search"
        />
      </div>

      <div>
        {isLoading ? (
          <div className="space-y-0">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-zinc-800/50">
                <div className="w-5 h-3 bg-zinc-800 rounded animate-pulse" />
                <div className="w-8 h-8 bg-zinc-800 rounded-full animate-pulse" />
                <div className="flex-1 space-y-1.5">
                  <div className="w-24 h-3 bg-zinc-800 rounded animate-pulse" />
                  <div className="w-16 h-2 bg-zinc-800 rounded animate-pulse" />
                </div>
                <div className="w-14 h-6 bg-zinc-800 rounded animate-pulse" />
              </div>
            ))}
          </div>
        ) : filtered && filtered.length > 0 ? (
          filtered.map((entry, i) => (
            <BuilderCard key={entry.builder.id} entry={entry} rank={i + 1} />
          ))
        ) : (
          <div className="px-4 py-12 text-center text-zinc-600 text-sm" data-testid="text-empty">
            {search ? "No builders found" : "No builders in the market yet"}
          </div>
        )}
      </div>
    </div>
  );
}
