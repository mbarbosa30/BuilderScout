"use client";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getBuilderMarketData } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import Sparkline from "@/components/Sparkline";
import LockDialog from "@/components/LockDialog";
import BuilderProfileCard from "@/components/BuilderProfileCard";

function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(n < 1 ? 4 : 2);
}

export default function BuilderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const builderId = parseInt(params.id as string);
  const { isAuthenticated, signIn, isConnected, isSigning } = useAuth();
  const [lockOpen, setLockOpen] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["builder", builderId],
    queryFn: () => getBuilderMarketData(builderId),
    enabled: !isNaN(builderId),
  });

  if (isLoading) {
    return (
      <div className="p-4 space-y-4 animate-pulse" data-testid="builder-loading">
        <div className="w-16 h-16 bg-zinc-800 rounded-full mx-auto" />
        <div className="w-32 h-4 bg-zinc-800 rounded mx-auto" />
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 bg-zinc-800/50 rounded" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 text-center" data-testid="builder-error">
        <p className="text-zinc-500 text-sm mb-3">Builder not found</p>
        <button onClick={() => router.push("/")} className="text-emerald-400 text-sm hover:underline" data-testid="button-back">
          ← Back to leaderboard
        </button>
      </div>
    );
  }

  const { builder, stats, priceChange24h, sparkline7d, talentScore, marketCap, volume24h, builderFeeEarned } = data;
  const positive = priceChange24h >= 0;

  return (
    <div data-testid="page-builder-detail">
      <button onClick={() => router.push("/")} className="px-4 pt-3 text-zinc-500 text-sm hover:text-white" data-testid="button-back">
        ← Back
      </button>

      <div className="px-4 pt-4 pb-3">
        <BuilderProfileCard
          displayName={builder.displayName}
          imageUrl={builder.imageUrl}
          score={builder.score}
          talentScore={talentScore}
          twitterHandle={builder.twitterHandle}
          githubHandle={(builder as { githubHandle?: string | null }).githubHandle ?? null}
          mainRole={builder.mainRole}
          builderCode={builder.builderCode}
          onLock={isAuthenticated ? () => setLockOpen(true) : undefined}
          lockDisabled={!isConnected || !isAuthenticated}
          lockLabel={`Lock SCOUT on ${builder.displayName}`}
        />
      </div>

      <div className="px-4 py-3 flex justify-center">
        <Sparkline data={sparkline7d} width={200} height={40} positive={positive} />
      </div>

      <div className="grid grid-cols-2 gap-px bg-zinc-800/30 mx-4 rounded overflow-hidden mb-4">
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">Share Price</div>
          <div className="text-sm font-mono text-white" data-testid="text-share-price">{stats.sharePrice.toFixed(4)}</div>
          <div className={`text-[10px] font-mono ${positive ? "text-emerald-400" : "text-red-400"}`}>
            {positive ? "+" : ""}{priceChange24h.toFixed(2)}%
          </div>
        </div>
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">Market Cap</div>
          <div className="text-sm font-mono text-white" data-testid="text-market-cap">{formatNum(marketCap)}</div>
        </div>
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">Locked</div>
          <div className="text-sm font-mono text-white" data-testid="text-locked">{formatNum(stats.totalScoutLocked)} SCOUT</div>
        </div>
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">Backers</div>
          <div className="text-sm font-mono text-white" data-testid="text-backers">{stats.backersCount ?? "—"}</div>
        </div>
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">24h Volume</div>
          <div className="text-sm font-mono text-white" data-testid="text-volume">{formatNum(volume24h)}</div>
        </div>
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">Normalized Score</div>
          <div className="text-sm font-mono text-white" data-testid="text-norm-score">{stats.normalizedScore?.toFixed(2) ?? "—"}</div>
        </div>
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">Total Shares</div>
          <div className="text-sm font-mono text-white" data-testid="text-total-shares">{formatNum(stats.totalShares)}</div>
        </div>
        <div className="bg-zinc-900 px-3 py-2.5">
          <div className="text-[10px] text-zinc-500">Fees Earned</div>
          <div className="text-sm font-mono text-white" data-testid="text-fees">{formatNum(builderFeeEarned)} SCOUT</div>
        </div>
      </div>

      <div className="mx-4 mb-4 bg-zinc-900 border border-zinc-800 rounded p-3">
        <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Score Breakdown</div>
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="flex justify-between">
            <span className="text-zinc-500">Builder Score (BQI)</span>
            <span className="font-mono text-white">{builder.score ?? "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Talent Protocol</span>
            <span className="font-mono text-white">{talentScore || "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Conviction Score</span>
            <span className="font-mono text-white">{stats.normalizedScore?.toFixed(2) ?? "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Builder Code</span>
            <span className="font-mono text-emerald-400 text-[10px]">{builder.builderCode ?? "—"}</span>
          </div>
        </div>
      </div>

      <div className="px-4 pb-6">
        {!isConnected ? (
          <p className="text-center text-zinc-500 text-xs">Connect wallet to lock SCOUT</p>
        ) : !isAuthenticated ? (
          <button
            onClick={signIn}
            disabled={isSigning}
            className="w-full py-3 rounded font-medium text-sm border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
            data-testid="button-signin-to-lock"
          >
            {isSigning ? "Signing in…" : "Sign in to Lock SCOUT"}
          </button>
        ) : (
          <button
            onClick={() => setLockOpen(true)}
            className="w-full py-3 rounded font-medium text-sm border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors"
            data-testid="button-lock"
          >
            Lock SCOUT on {builder.displayName}
          </button>
        )}
      </div>

      <LockDialog
        builderId={builder.id}
        builderName={builder.displayName}
        sharePrice={stats.sharePrice}
        open={lockOpen}
        onClose={() => setLockOpen(false)}
      />
    </div>
  );
}
