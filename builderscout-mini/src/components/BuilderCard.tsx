"use client";
import Link from "next/link";
import Sparkline from "./Sparkline";
import type { LeaderboardEntry } from "@/lib/api";

function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(n < 1 ? 4 : 1);
}

export default function BuilderCard({ entry, rank }: { entry: LeaderboardEntry; rank: number }) {
  const { builder, stats, priceChange24h, sparkline7d, marketCap } = entry;
  const positive = priceChange24h >= 0;

  return (
    <Link
      href={`/builder/${builder.id}`}
      className="flex items-center gap-3 px-4 py-3 border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors active:bg-zinc-800/50"
      data-testid={`card-builder-${builder.id}`}
    >
      <span className="text-[10px] text-zinc-600 w-5 text-right font-mono" data-testid={`text-rank-${builder.id}`}>{rank}</span>

      <div className="w-8 h-8 rounded-full bg-zinc-800 overflow-hidden flex-shrink-0">
        {builder.imageUrl ? (
          <img src={builder.imageUrl} alt={builder.displayName} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-zinc-500 text-xs">
            {builder.displayName.charAt(0)}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium text-white truncate" data-testid={`text-name-${builder.id}`}>
            {builder.displayName}
          </span>
          {builder.mainRole && (
            <span className="text-[10px] text-zinc-500 truncate">{builder.mainRole}</span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] text-zinc-500 font-mono">
            {formatNum(stats.totalScoutLocked)} SCOUT
          </span>
          <span className="text-[10px] text-zinc-600">·</span>
          <span className="text-[10px] text-zinc-500 font-mono">
            MC {formatNum(marketCap)}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Sparkline data={sparkline7d} positive={positive} />
        <div className="text-right">
          <div className="text-xs font-mono text-white" data-testid={`text-price-${builder.id}`}>
            {stats.sharePrice.toFixed(4)}
          </div>
          <div className={`text-[10px] font-mono ${positive ? "text-emerald-400" : "text-red-400"}`} data-testid={`text-change-${builder.id}`}>
            {positive ? "+" : ""}{priceChange24h.toFixed(2)}%
          </div>
        </div>
      </div>
    </Link>
  );
}
