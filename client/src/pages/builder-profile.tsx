import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { PublicNav, PublicFooter } from "@/components/public-nav";
import {
  ArrowLeft, ExternalLink, Shield, Code, Globe, TrendingUp,
  TrendingDown, Users, Lock, Unlock, BarChart3, Zap, Award, Star,
  Github, ChevronRight, Activity, Flame, Heart, Info, Bot, Sparkles,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer,
  Tooltip, LineChart, Line, Legend,
} from "recharts";
import { apiRequest } from "@/lib/queryClient";
import { formatPrice, ARCHETYPE_COLORS, DOMAIN_COLORS } from "@/lib/utils";

interface BuilderProfileData {
  builder: {
    id: number;
    displayName: string;
    name: string | null;
    bio: string | null;
    imageUrl: string | null;
    humanCheckmark: boolean;
    walletVerified: boolean;
    builderCode: string | null;
    tags: string[];
    mainRole: string | null;
    rankPosition: number | null;
    score: number | null;
    twitterHandle: string | null;
    githubHandle: string | null;
    githubHandleVerified: boolean;
    traction: Record<string, unknown> | null;
    credentials: Record<string, unknown> | null;
    discoveredAt: string;
    updatedAt: string;
    domainTag: string | null;
  };
  tokens: Array<{
    tokenAddress: string;
    tokenSymbol: string | null;
    name: string | null;
    source: string;
    priceUsd: string | null;
    volume24h: number | null;
    liquidity: number | null;
    priceChange24h: number | null;
    marketCap: number | null;
  }>;
  tokenSnapshots: Record<string, Array<{
    snapshotAt: string;
    priceUsd: string | null;
    marketCap: number | null;
    volume24h: number | null;
    liquidity: number | null;
    priceChange24h: number | null;
  }>>;
  marketStats: {
    totalScoutLocked: number;
    totalShares: number;
    sharePrice: number;
    normalizedScore: number;
    backersCount: number;
  } | null;
  snapshots: Array<{
    snapshotAt: string;
    score: number | null;
    rankPosition: number | null;
    bqiScore: number | null;
    archetype: string | null;
    githubContributions: number | null;
    githubStars: number | null;
    onchainContractTx: number | null;
    farcasterFollowers: number | null;
  }>;
  radar: {
    radarScore: number;
    highPotential: boolean | null;
    trajectoryPotentialScore?: number | null;
    trajectoryPotentialModelVersion?: string | null;
    trajectoryPotentialStatus?: "available" | "no_active_model" | "insufficient_signal_coverage" | "not_recorded";
    trajectoryPotentialHorizon?: "P30D" | null;
    trajectoryPotentialAsOf?: string | null;
    trajectoryPotentialSourceFamilyCoverage?: number | null;
    topFactors: string[];
    components: {
      currentStrength: number;
      trajectoryMomentum: number;
      earlySignalScore: number;
      consistencyScore: number;
      trajectoryPotential?: number;
    } | null;
    daysSinceFirstSeen: number | null;
    snapshotCount: number | null;
  } | null;
  bqiDimensions: {
    code: number | null;
    social: number | null;
    onchain: number | null;
    verification: number | null;
    ecosystem: number | null;
  } | null;
  bqiDimensionCoverage: {
    code: number;
    social: number;
    onchain: number;
    verification: number;
    ecosystem: number;
  } | null;
  scorePublication: {
    status: "current" | "stale" | "legacy" | "pending" | "unavailable";
    calibrationId: number | null;
    modelVersion: string | null;
    outputVersion: number | null;
    asOf: string | null;
    detailsAvailable: boolean;
    staleReasons: string[];
    bqiScore: number | null;
    radarScore: number | null;
    archetype: string | null;
  };
  recentActivity: Array<{
    type: string;
    description: string;
    date: string;
  }>;
  agents: {
    agentCount: number;
    agents: Array<{
      agentName: string;
      verified: boolean;
      poc: { totalScore: number; grade: string } | null;
    }>;
  } | null;
}

interface MarketScoreHistoryEntry {
  id: number;
  builderId: number;
  normalizedScore: number;
  sharePrice: number;
  totalScoutLocked: number;
  backersCount: number;
  recordedAt: string;
}

const CHART_BG = "bg-foreground/[0.02] border border-foreground/8";

function InfoTip({ text }: { text: string }) {
  return (
    <span className="relative group cursor-help" data-testid="info-tip">
      <Info className="h-3 w-3 text-muted-foreground/30 hover:text-muted-foreground/60 transition-colors inline" />
      <span className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1.5 bg-popover border border-foreground/5 text-popover-foreground text-[10px] font-sans font-normal normal-case tracking-normal rounded shadow-lg w-48 text-center opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity whitespace-normal">
        {text}
      </span>
    </span>
  );
}

function formatUsd(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return "$0";
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
}

function formatNum(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return "0";
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
}


function formatShortDate(ts: string): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function timeAgo(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function computeTokenHealth(token: BuilderProfileData["tokens"][0], snapshots: BuilderProfileData["tokenSnapshots"][string]): { score: number; label: string; color: string } {
  let volumeScore = 0;
  let liquidityScore = 0;
  let stabilityScore = 0;

  const volumes = snapshots.map((s) => s.volume24h).filter((v): v is number => v != null && v > 0);
  if (volumes.length >= 2) {
    const recentHalf = volumes.slice(Math.floor(volumes.length / 2));
    const olderHalf = volumes.slice(0, Math.floor(volumes.length / 2));
    const recentAvg = recentHalf.reduce((a, b) => a + b, 0) / recentHalf.length;
    const olderAvg = olderHalf.reduce((a, b) => a + b, 0) / olderHalf.length;
    const trendRatio = olderAvg > 0 ? recentAvg / olderAvg : 1;

    const baseVolScore = recentAvg >= 50000 ? 100 : recentAvg >= 10000 ? 75 : recentAvg >= 1000 ? 50 : 25;
    const trendBonus = trendRatio >= 1.2 ? 10 : trendRatio >= 0.8 ? 0 : -10;
    volumeScore = Math.max(0, Math.min(100, baseVolScore + trendBonus));
  } else if (token.volume24h != null && token.volume24h > 0) {
    if (token.volume24h >= 50000) volumeScore = 100;
    else if (token.volume24h >= 10000) volumeScore = 75;
    else if (token.volume24h >= 1000) volumeScore = 50;
    else volumeScore = 25;
  }

  if (token.liquidity != null && token.marketCap != null && token.marketCap > 0) {
    const liqRatio = token.liquidity / token.marketCap;
    if (liqRatio >= 0.1) liquidityScore = 100;
    else if (liqRatio >= 0.05) liquidityScore = 75;
    else if (liqRatio >= 0.02) liquidityScore = 50;
    else liquidityScore = 25;
  } else if (token.liquidity != null && token.liquidity > 0) {
    liquidityScore = 40;
  }

  if (snapshots.length >= 2) {
    const prices = snapshots.map((s) => (s.priceUsd != null ? parseFloat(s.priceUsd) : null)).filter((p): p is number => p != null && p > 0);
    if (prices.length >= 2) {
      const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
      const variance = prices.reduce((a, p) => a + (p - mean) ** 2, 0) / prices.length;
      const cv = mean > 0 ? Math.sqrt(variance) / mean : 1;
      if (cv < 0.05) stabilityScore = 100;
      else if (cv < 0.15) stabilityScore = 75;
      else if (cv < 0.3) stabilityScore = 50;
      else stabilityScore = 25;
    }
  }

  const score = Math.round(volumeScore * 0.35 + liquidityScore * 0.35 + stabilityScore * 0.3);

  if (score >= 75) return { score, label: "Strong", color: "#10b981" };
  if (score >= 50) return { score, label: "Moderate", color: "#f59e0b" };
  if (score >= 25) return { score, label: "Weak", color: "#ef4444" };
  return { score, label: "Low Data", color: "#6b7280" };
}

function aggregateDailyVolumes(snapshots: BuilderProfileData["tokenSnapshots"][string]): Array<{ date: string; volume: number }> {
  const dayMap = new Map<string, number[]>();
  for (const s of snapshots) {
    const day = new Date(s.snapshotAt).toISOString().slice(0, 10);
    if (s.volume24h != null) {
      const arr = dayMap.get(day) || [];
      arr.push(s.volume24h);
      dayMap.set(day, arr);
    }
  }
  return Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, vols]) => ({
      date: `${parseInt(day.slice(5, 7))}/${parseInt(day.slice(8, 10))}`,
      volume: vols[vols.length - 1],
    }));
}

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) => {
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

function CredentialCard({ label, value, icon: Icon, sub }: {
  label: string; value: string | number | null; icon: React.ElementType; sub?: string;
}) {
  return (
    <div className={`${CHART_BG} p-3`}>
      <div className="flex items-center gap-2 mb-1">
        <Icon className="h-3.5 w-3.5 text-emerald-500/70" />
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">{label}</p>
      </div>
      <p className="font-mono text-lg font-semibold" data-testid={`text-credential-${label.toLowerCase().replace(/\s+/g, "-")}`}>
        {value ?? "—"}
      </p>
      {sub && <p className="font-mono text-[10px] text-muted-foreground/60 mt-0.5">{sub}</p>}
    </div>
  );
}

export default function BuilderProfilePage() {
  const [, params] = useRoute("/builder/:id");
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const builderId = params?.id;
  const [showLock, setShowLock] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const [lockAmount, setLockAmount] = useState("");
  const [unlockShares, setUnlockShares] = useState("");

  const { data, isLoading, error } = useQuery<BuilderProfileData>({
    queryKey: [`/api/public/builders/${builderId}/profile`],
    enabled: !!builderId,
    refetchInterval: 60000,
  });

  const builderName = data?.builder?.displayName ?? "Builder";
  const builderRole = data?.builder?.mainRole ?? "builder";
  const builderScore = data?.builder?.score;
  usePageMeta({
    title: `${builderName} — BuilderScout Builder Profile`,
    description: `Explore ${builderName}'s public BuilderScout profile, recorded activity, and available scores. Rankings are not outcome probabilities; Base market data is separate.`,
    ogTitle: `${builderName} — Builder Profile on BuilderScout`,
    ogDescription: `Explore ${builderName}'s public work and recorded trajectory on BuilderScout. Scores are signals to inspect, not outcome probabilities.`,
  });

  const { data: scoreHistory } = useQuery<MarketScoreHistoryEntry[]>({
    queryKey: [`/api/market/history/${builderId}`],
    enabled: !!builderId,
    refetchInterval: 120000,
  });

  const { data: balance } = useQuery<{ balance: number; campaignBalance: number }>({
    queryKey: ["/api/market/balance"],
    retry: false,
  });

  const { data: positions } = useQuery<Array<{ position: { builderId: number; shares: number; totalScoutLocked: number }; currentValue: number; currentPrice: number; pnl: number }>>({
    queryKey: ["/api/market/positions"],
    retry: false,
  });

  const myPosition = positions?.find(p => p.position.builderId === Number(builderId));

  const { data: builderTxData } = useQuery<{
    transactions: Array<{
      id: number;
      type: string;
      scoutAmount: number;
      shares: number;
      pricePerShare: number;
      builderFee: number;
      burnAmount: number;
      createdAt: string;
    }>;
    totalFeeIncome: number;
    totalTransactions: number;
  }>({
    queryKey: [`/api/market/builder-transactions/${builderId}`],
    enabled: !!builderId,
  });

  const lockMutation = useMutation({
    mutationFn: (d: { builderId: number; amount: number }) =>
      apiRequest("POST", "/api/market/lock", d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] });
      queryClient.invalidateQueries({ queryKey: [`/api/public/builders/${builderId}/profile`] });
      queryClient.invalidateQueries({ queryKey: [`/api/market/builder-transactions/${builderId}`] });
      setShowLock(false);
      setLockAmount("");
      toast({ title: "Locked successfully", description: "Your SCOUT has been locked on this builder." });
    },
    onError: async (err: unknown) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: [`/api/public/builders/${builderId}/profile`] }),
        queryClient.invalidateQueries({ queryKey: [`/api/market/builder-transactions/${builderId}`] }),
      ]);
      const msg = err instanceof Error ? err.message : "Lock failed";
      const uncertain = /(?:\b5\d\d\b|timeout|timed out|network|failed to fetch|connection terminated)/i.test(msg);
      toast({
        title: uncertain ? "Lock status not confirmed" : "Lock failed",
        description: uncertain
          ? `${msg}. Your balance and position were refreshed; check them before retrying.`
          : msg,
        variant: "destructive",
      });
    },
  });

  const unlockMutation = useMutation({
    mutationFn: (d: { builderId: number; shares: number }) =>
      apiRequest("POST", "/api/market/unlock", d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] });
      queryClient.invalidateQueries({ queryKey: [`/api/public/builders/${builderId}/profile`] });
      queryClient.invalidateQueries({ queryKey: [`/api/market/builder-transactions/${builderId}`] });
      setShowUnlock(false);
      setUnlockShares("");
      toast({ title: "Unlocked successfully", description: "Your conviction units have been sold." });
    },
    onError: async (err: unknown) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: [`/api/public/builders/${builderId}/profile`] }),
        queryClient.invalidateQueries({ queryKey: [`/api/market/builder-transactions/${builderId}`] }),
      ]);
      const msg = err instanceof Error ? err.message : "Unlock failed";
      const uncertain = /(?:\b5\d\d\b|timeout|timed out|network|failed to fetch|connection terminated)/i.test(msg);
      toast({
        title: uncertain ? "Unlock status not confirmed" : "Unlock failed",
        description: uncertain
          ? `${msg}. Your balance and position were refreshed; check them before retrying.`
          : msg,
        variant: "destructive",
      });
    },
  });

  const marketChartData = useMemo(() => {
    if (!scoreHistory?.length) return [];
    return scoreHistory.map((entry) => ({
      date: formatShortDate(entry.recordedAt),
      sharePrice: entry.sharePrice,
      scoutLocked: entry.totalScoutLocked,
      marketScore: entry.normalizedScore,
    }));
  }, [scoreHistory]);

  const snapshotChartData = useMemo(() => {
    if (!data?.snapshots?.length) return [];
    return data.snapshots.map((s) => ({
      date: formatShortDate(s.snapshotAt),
      providerRank: s.rankPosition,
      bqi: s.bqiScore,
      github: s.githubContributions,
      stars: s.githubStars,
    }));
  }, [data?.snapshots]);

  const credentials = data?.builder?.credentials as Record<string, unknown> | null;

  const githubData = useMemo(() => {
    if (!credentials) return null;
    const contributions = (credentials.githubTotalContributions as number) ?? (credentials.github7dContributions as number) ?? null;
    const stars = (credentials.githubStars as number) ?? null;
    const repos = (credentials.githubRepositories as number) ?? null;
    const cryptoCommits = (credentials.githubCryptoRepoCommits as number) ?? (credentials.githubBaseEcoCommits as number) ?? null;
    if (contributions == null && stars == null && repos == null && cryptoCommits == null) return null;
    return { contributions, stars, repos, cryptoCommits };
  }, [credentials]);

  const onchainData = useMemo(() => {
    if (!credentials) return null;
    const transactions = (credentials.onchainTotalContractTx as number) ?? (credentials.baseTotalContractTx as number) ?? null;
    const contractsDeployed = (credentials.onchainMainnetContractsDeployed as number) ?? (credentials.baseMainnetContractsDeployed as number) ?? null;
    const activeContracts = (credentials.onchainActiveContracts as number) ?? (credentials.baseActiveContracts as number) ?? null;
    if (transactions == null && contractsDeployed == null && activeContracts == null) return null;
    return { transactions, contractsDeployed, activeContracts };
  }, [credentials]);

  const socialData = useMemo(() => {
    if (!credentials) return null;
    const followers = (credentials.farcasterFollowers as number) ?? null;
    const casts = (credentials.farcasterCasts as number) ?? null;
    if (followers == null && casts == null) return null;
    return { followers, casts };
  }, [credentials]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-background" data-testid="loading-builder-profile">
        <PublicNav />
        <div className="flex-1 flex items-center justify-center pt-14">
          <div className="h-8 w-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
        </div>
        <PublicFooter />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col bg-background" data-testid="error-builder-profile">
        <PublicNav />
        <div className="flex-1 flex flex-col items-center justify-center gap-4 pt-14">
          <p className="font-mono text-sm text-muted-foreground">Builder not found</p>
          <button
            onClick={() => navigate("/market")}
            className="font-mono text-xs text-emerald-500 hover:text-emerald-400 flex items-center gap-1"
            data-testid="button-back-to-market"
          >
            <ArrowLeft className="h-3 w-3" /> Back to Market
          </button>
        </div>
        <PublicFooter />
      </div>
    );
  }

  const { builder, tokens, marketStats, radar } = data;
  const latestSnapshot = data.snapshots.length > 0 ? data.snapshots[data.snapshots.length - 1] : null;
  const archetype = data.scorePublication.archetype
    ?? (data.scorePublication.status === "stale" || data.scorePublication.status === "legacy" ? latestSnapshot?.archetype : null);
  const archetypeColor = archetype ? ARCHETYPE_COLORS[archetype] || "#94a3b8" : "#94a3b8";
  const domainTag = builder.domainTag;
  const domainColor = domainTag ? (DOMAIN_COLORS[domainTag] || "#64748b") : null;
  const hasBqiEvidence = !!data.bqiDimensionCoverage
    && Object.values(data.bqiDimensionCoverage).some((value) => value > 0);
  const publicationStatusLabel = {
    current: "Current publication",
    stale: "Stale publication",
    legacy: "Details not recorded",
    pending: "Score refresh pending",
    unavailable: "No published scores",
  }[data.scorePublication.status];

  return (
    <div className="min-h-screen bg-background relative z-10 flex flex-col overflow-x-hidden">
      <PublicNav />
      <div className="flex-1 max-w-5xl mx-auto px-3 sm:px-4 pt-14 pb-4 sm:pb-6 w-full">
        <button
          onClick={() => window.history.length > 1 ? window.history.back() : navigate("/market")}
          className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-4 sm:mb-6"
          data-testid="button-back"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        <div className="mb-4 rounded-lg border border-amber-300/15 bg-amber-300/[0.03] px-3 py-2 text-xs leading-5 text-muted-foreground">
          Builder evidence and scores are separate from Base market activity. SCOUT locks, prices, and market rankings below are not measures of builder potential.
          {" "}<a href="/migration" className="text-amber-200 hover:underline">View SCOUT network addresses</a>
        </div>

        <div className={`${CHART_BG} p-4 sm:p-6 mb-4 sm:mb-6`} data-testid="section-builder-header">
          <div className="flex items-start gap-3 sm:gap-5">
            {builder.imageUrl ? (
              <img
                src={builder.imageUrl}
                alt={builder.displayName}
                className="h-14 w-14 sm:h-20 sm:w-20 rounded-full object-cover border-2 border-foreground/10"
                data-testid="img-builder-avatar"
              />
            ) : (
              <div className="h-14 w-14 sm:h-20 sm:w-20 rounded-full bg-emerald-500/20 flex items-center justify-center font-mono text-xl sm:text-2xl font-bold text-emerald-500">
                {builder.displayName.charAt(0)}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-mono text-xl font-bold truncate" data-testid="text-builder-name">{builder.displayName}</h1>
                {builder.humanCheckmark && (
                  <span className="flex items-center gap-1 text-emerald-500 font-mono text-[10px] uppercase">
                    <Shield className="h-3.5 w-3.5" /> Verified
                  </span>
                )}
                {builder.walletVerified && (
                  <span className="flex items-center gap-1 text-blue-400 font-mono text-[10px] uppercase">
                    <Shield className="h-3.5 w-3.5" /> Wallet
                  </span>
                )}
              </div>
              {builder.bio && (
                <p className="text-sm text-muted-foreground mt-1.5 line-clamp-2" data-testid="text-builder-bio">{builder.bio}</p>
              )}
              <div className="flex items-center gap-2 mt-3 flex-wrap">
                {builder.mainRole && (
                  <span className="font-mono text-[11px] px-2 py-0.5 bg-foreground/5 border border-foreground/10 text-muted-foreground/80" data-testid="text-builder-role">
                    {builder.mainRole}
                  </span>
                )}
                {domainTag && domainColor && (
                  <span
                    className="font-mono text-[11px] px-2 py-0.5 border font-semibold uppercase tracking-wide"
                    style={{ borderColor: domainColor + "50", color: domainColor, backgroundColor: domainColor + "15" }}
                    data-testid="text-builder-domain"
                  >
                    {domainTag}
                  </span>
                )}
                {archetype && <span
                  className="font-mono text-[11px] px-2 py-0.5 border"
                  style={{ borderColor: archetypeColor + "40", color: archetypeColor, backgroundColor: archetypeColor + "10" }}
                  data-testid="text-builder-archetype"
                >
                  {archetype}
                </span>}
                {builder.tags.slice(0, 3).map((tag) => (
                  <span key={tag} className="font-mono text-[10px] px-1.5 py-0.5 bg-foreground/5 text-muted-foreground/60">
                    {tag}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-4 mt-3 flex-wrap">
                {builder.twitterHandle && (
                  <a
                    href={`https://x.com/${builder.twitterHandle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
                    data-testid="link-twitter"
                  >
                    <ExternalLink className="h-3 w-3" /> @{builder.twitterHandle}
                    <span className="text-[9px] text-muted-foreground/60 uppercase tracking-wide">Self-declared</span>
                  </a>
                )}
                {builder.githubHandle && (
                  <a
                    href={`https://github.com/${builder.githubHandle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
                    data-testid="link-github"
                  >
                    <Github className="h-3 w-3" /> {builder.githubHandle}
                    <span className={`text-[9px] uppercase tracking-wide ${builder.githubHandleVerified ? "text-emerald-500" : "text-muted-foreground/60"}`}>
                      {builder.githubHandleVerified ? "Verified" : "Unverified"}
                    </span>
                  </a>
                )}
                {builder.builderCode && (
                  <span className="font-mono text-[10px] px-2 py-0.5 border border-emerald-400/20 bg-emerald-400/5 text-emerald-400" data-testid="text-builder-code">
                    {builder.builderCode}
                  </span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              {radar ? (
                <div data-testid="text-radar-header">
                  <p className="font-mono text-3xl font-bold text-emerald-500">{radar.radarScore.toFixed(0)}</p>
                  <p className="font-mono text-[10px] text-muted-foreground/65 uppercase">Talent Radar · relative ranking · 0–100</p>
                  {radar.highPotential && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500 mt-1 inline-block">High Radar band</span>
                  )}
                </div>
              ) : builder.rankPosition != null ? (
                <div data-testid="text-talent-rank">
                  <p className="font-mono text-3xl font-bold text-emerald-500">#{builder.rankPosition.toLocaleString()}</p>
                  <p className="font-mono text-[10px] text-muted-foreground/65 uppercase">Optional Talent Protocol rank</p>
                </div>
              ) : (
                <div data-testid="text-radar-unavailable">
                  <p className="font-mono text-3xl font-bold text-muted-foreground/50">—</p>
                  <p className="font-mono text-[10px] text-muted-foreground/65 uppercase">
                    {data.scorePublication.status === "pending" ? "Talent Radar pending" : "Talent Radar unavailable"}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3" data-testid="section-score-cards">
          <div className={`${CHART_BG} p-3`}>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">
              Optional provider rank <InfoTip text="External Talent Protocol rank, shown only when available. It is separate from BQI, Talent Radar, and the market score." />
            </p>
            <p className="font-mono text-xl font-semibold" data-testid="text-score-talent">
              {builder.rankPosition != null ? `#${builder.rankPosition.toLocaleString()}` : "—"}
            </p>
            {builder.rankPosition != null && (
              <p className="font-mono text-[10px] text-muted-foreground/50 mt-0.5">
                {builder.rankPosition <= 100 ? "top 100" : builder.rankPosition <= 1000 ? "top 1K" : builder.rankPosition <= 5000 ? "top 5K" : "ranked"}
              </p>
            )}
          </div>
          <div className={`${CHART_BG} p-3`}>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground/70 mb-1 flex items-center gap-1.5">
              BQI <InfoTip text="Builder Quality Index — a weighted summary of eligible code, social, onchain, verification, and ecosystem evidence. It is separate from Talent Radar, provider rank, and market score; it is not a success probability." />
            </p>
            <p className="font-mono text-xl font-semibold" data-testid="text-score-bqi">
              {data.scorePublication.bqiScore == null
                ? data.scorePublication.status === "pending" ? "Pending" : "—"
                : data.bqiDimensionCoverage && !hasBqiEvidence
                  ? "Insufficient evidence"
                  : data.scorePublication.bqiScore}
            </p>
            {hasBqiEvidence && data.scorePublication.bqiScore != null && (
              <p className="font-mono text-[10px] mt-0.5" style={{ color: archetypeColor }}>
                {archetype ?? "Archetype unavailable"}
              </p>
            )}
          </div>
          <div className={`${CHART_BG} p-3`}>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">
              Top BQI dimension <InfoTip text="Strongest dimension among those with recorded evidence in the same published BQI calculation." />
            </p>
            {(() => {
              if (!data.bqiDimensions || !data.bqiDimensionCoverage) {
                return <p className="font-mono text-sm font-semibold text-muted-foreground" data-testid="text-score-top-dim">Not recorded</p>;
              }
              const dims = [
                { key: "Code", value: data.bqiDimensions.code, coverage: data.bqiDimensionCoverage.code, color: "#3b82f6" },
                { key: "Ecosystem", value: data.bqiDimensions.ecosystem, coverage: data.bqiDimensionCoverage.ecosystem, color: "#14b8a6" },
                { key: "Social", value: data.bqiDimensions.social, coverage: data.bqiDimensionCoverage.social, color: "#f59e0b" },
                { key: "Onchain", value: data.bqiDimensions.onchain, coverage: data.bqiDimensionCoverage.onchain, color: "#8b5cf6" },
                { key: "Verification", value: data.bqiDimensions.verification, coverage: data.bqiDimensionCoverage.verification, color: "#10b981" },
              ];
              const observed = dims.filter((dimension) => dimension.coverage > 0 && dimension.value != null);
              if (!observed.length) {
                return <p className="font-mono text-sm font-semibold text-muted-foreground" data-testid="text-score-top-dim">Insufficient evidence</p>;
              }
              const top = observed.reduce((a, b) => (b.value! > a.value! ? b : a), observed[0]);
              return (
                <>
                  <p className="font-mono text-xl font-semibold" data-testid="text-score-top-dim">{top.value}</p>
                  <p className="font-mono text-[10px] mt-0.5" style={{ color: top.color }}>{top.key}</p>
                </>
              );
            })()}
          </div>
          <div className={`${CHART_BG} p-3`}>
            {data.agents && data.agents.agentCount > 0 ? (
              <>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">
                  <Bot className="h-3 w-3 text-emerald-500/70 inline" /> Agents <InfoTip text="AI agents registered via SelfClaw with Proof of Contribution scores." />
                </p>
                <p className="font-mono text-xl font-semibold" data-testid="text-score-agents">{data.agents.agentCount}</p>
                <p className="font-mono text-[10px] text-muted-foreground/60 mt-0.5">
                  {data.agents.agents.filter(a => a.verified).length} verified
                </p>
              </>
            ) : (
              <>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">
                  {marketStats && marketStats.normalizedScore > 0 ? "Base Market Score" : "No active market score"} <InfoTip text="The market score is a Base-specific pricing input. It is separate from BQI and Talent Radar." />
                </p>
                <p className="font-mono text-xl font-semibold text-emerald-500" data-testid="text-score-market">
                  {marketStats && marketStats.normalizedScore > 0 ? marketStats.normalizedScore.toFixed(1) : "—"}
                </p>
              </>
            )}
          </div>
        </div>

        <div className={`${CHART_BG} p-3 sm:p-4 mb-3`} data-testid="section-score-publication-status">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70">Published score outputs</p>
            <span className={`font-mono text-[10px] uppercase tracking-wide ${
              data.scorePublication.status === "current" ? "text-emerald-400" :
              data.scorePublication.status === "stale" || data.scorePublication.status === "legacy" ? "text-amber-400" :
              "text-muted-foreground"
            }`}>{publicationStatusLabel}</span>
          </div>
          {data.scorePublication.calibrationId != null && (
            <p className="font-mono text-[10px] text-muted-foreground/60 mt-1">
              Calibration {data.scorePublication.calibrationId}
              {data.scorePublication.modelVersion ? ` · ${data.scorePublication.modelVersion}` : ""}
              {data.scorePublication.asOf ? ` · as of ${new Date(data.scorePublication.asOf).toLocaleString()}` : ""}
            </p>
          )}
          {data.scorePublication.staleReasons.map((reason) => (
            <p key={reason} className="text-[10px] text-amber-400/80 mt-1">{reason}</p>
          ))}
          {data.scorePublication.status === "legacy" && (
            <p className="text-[10px] text-amber-400/80 mt-1">
              This saved score predates detailed output storage. Breakdown and forecast details will appear after score publication refreshes.
            </p>
          )}
          {data.scorePublication.status === "pending" && (
            <p className="text-[10px] text-muted-foreground/70 mt-1">
              No completed publication matches the stored builder scores; profile requests do not recalculate scores.
            </p>
          )}
          {data.scorePublication.status === "unavailable" && (
            <p className="text-[10px] text-muted-foreground/70 mt-1">No score has been published for this profile yet.</p>
          )}
        </div>

        <div className={`${CHART_BG} p-3 sm:p-4 mb-6`} data-testid="section-bqi-evidence-coverage">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 mb-2">Evidence availability</p>
            <p className="text-[10px] text-muted-foreground/60 mb-3">Coverage shows which signal families have data, not how strong the builder is. Missing data is not scored as zero.</p>
            {data.bqiDimensionCoverage ? (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3">
                {[
                  { key: "Code", value: data.bqiDimensionCoverage.code },
                  { key: "Social", value: data.bqiDimensionCoverage.social },
                  { key: "Onchain", value: data.bqiDimensionCoverage.onchain },
                  { key: "Verification", value: data.bqiDimensionCoverage.verification },
                  { key: "Ecosystem", value: data.bqiDimensionCoverage.ecosystem },
                ].map((item) => (
                  <div key={item.key} className="border border-foreground/5 p-2">
                    <p className="font-mono text-[9px] text-muted-foreground/70">{item.key}</p>
                    <p className="font-mono text-sm font-semibold">{Math.round(item.value * 100)}%</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-muted-foreground/60">Coverage wasn't saved with this score publication.</p>
            )}
        </div>

        {/* BQI dimension bars */}
        {data.bqiDimensions && data.bqiDimensionCoverage && (
          <div className={`${CHART_BG} p-3 sm:p-4 mb-6`} data-testid="section-bqi-dimensions">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 mb-3">BQI Breakdown</p>
            <p className="text-[10px] text-muted-foreground/60 mb-3">Per-dimension values are shown only when computed from available evidence. Active weights can be proxy-calibrated; this is not an outcome probability.</p>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 sm:gap-3">
              {[
                { key: "Code", value: data.bqiDimensions.code, coverage: data.bqiDimensionCoverage.code, color: "#3b82f6" },
                { key: "Ecosystem", value: data.bqiDimensions.ecosystem, coverage: data.bqiDimensionCoverage.ecosystem, color: "#14b8a6" },
                { key: "Social", value: data.bqiDimensions.social, coverage: data.bqiDimensionCoverage.social, color: "#f59e0b" },
                { key: "Onchain", value: data.bqiDimensions.onchain, coverage: data.bqiDimensionCoverage.onchain, color: "#8b5cf6" },
                { key: "Verification", value: data.bqiDimensions.verification, coverage: data.bqiDimensionCoverage.verification, color: "#10b981" },
              ].map(({ key, value, color }) => (
                <div key={key} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-muted-foreground/70">{key}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold" style={{ color }}>{value == null ? "No evidence" : value}</span>
                    </div>
                  </div>
                  <div className="h-1 bg-foreground/5 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, value ?? 0)}%`, backgroundColor: color, opacity: 0.8 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {marketChartData.length >= 2 && (
            <div data-testid="section-market-performance" className="flex flex-col">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="h-4 w-4 text-primary" />
                <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Base Market Performance</h3>
              </div>
              <div className={`${CHART_BG} p-4 flex-1`}>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">
                  Base market SCOUT unit price · pool allocation · market score
                </p>
                <div className="h-[200px] sm:h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={marketChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fontFamily: "monospace", fill: "rgba(255,255,255,0.3)" }} />
                    <YAxis yAxisId="price" orientation="left" tick={{ fontSize: 10, fontFamily: "monospace", fill: "rgba(255,255,255,0.3)" }} tickFormatter={(v) => v.toFixed(2)} label={{ value: "Unit Price", angle: -90, position: "insideLeft", style: { fontSize: 9, fontFamily: "monospace", fill: "rgba(255,255,255,0.2)" } }} />
                    <YAxis yAxisId="scout" orientation="right" tick={{ fontSize: 10, fontFamily: "monospace", fill: "rgba(255,255,255,0.3)" }} tickFormatter={(v) => formatNum(v)} label={{ value: "Pool Allocation", angle: 90, position: "insideRight", style: { fontSize: 9, fontFamily: "monospace", fill: "rgba(255,255,255,0.2)" } }} />
                    <YAxis yAxisId="score" orientation="right" domain={[0, 100]} hide tick={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      wrapperStyle={{ fontFamily: "monospace", fontSize: 10 }}
                      iconType="line"
                      iconSize={10}
                    />
                    <Line yAxisId="price" type="basis" dataKey="sharePrice" stroke="#10b981" strokeWidth={2} dot={false} name="Conviction Unit Price" />
                    <Line yAxisId="scout" type="basis" dataKey="scoutLocked" stroke="#3b82f6" strokeWidth={2} dot={false} name="Pool Allocation" />
                    <Line yAxisId="score" type="basis" dataKey="marketScore" stroke="#f59e0b" strokeWidth={2} dot={false} name="Market Score" />
                  </LineChart>
                </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          <div data-testid="section-radar" className="flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <Zap className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Talent Radar</h3>
            </div>
            <div className={`${CHART_BG} p-4 space-y-4 flex-1`}>
              {radar ? (
                <>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-2xl font-bold" data-testid="text-radar-score-large">{radar.radarScore.toFixed(0)}</p>
                    <p className="font-mono text-[10px] text-muted-foreground/65 uppercase">Talent Radar · relative ranking · 0–100</p>
                  </div>
                  {radar.highPotential === true && (
                    <span className="font-mono text-[10px] px-2 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-500 uppercase">
                      High Radar band
                    </span>
                  )}
                </div>
                {radar.components ? (
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Strength", value: radar.components.currentStrength },
                      { label: "Momentum", value: radar.components.trajectoryMomentum },
                      { label: "Early Signal", value: radar.components.earlySignalScore },
                      { label: "Consistency", value: radar.components.consistencyScore },
                      ...(radar.components.trajectoryPotential == null ? [] : [
                        { label: "P30D Activity Index", value: radar.components.trajectoryPotential },
                      ]),
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-[10px] text-muted-foreground/60 uppercase">{label}</span>
                          <span className="font-mono text-xs font-medium">{value.toFixed(0)}</span>
                        </div>
                        <div className="h-1.5 bg-foreground/5 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${value}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-muted-foreground/60">
                    {data.scorePublication.detailsAvailable
                      ? "Component values were not included in this stored Radar output."
                      : "This older publication stored the Radar score without its component breakdown. A score publication refresh is required to add it."}
                  </p>
                )}
                {radar.trajectoryPotentialScore != null && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-muted-foreground/70">
                      Cross-source activity growth index · {radar.trajectoryPotentialHorizon ?? "P30D"} · model {radar.trajectoryPotentialModelVersion}
                    </p>
                    <p className="text-[10px] text-muted-foreground/60">
                      As of {radar.trajectoryPotentialAsOf ? new Date(radar.trajectoryPotentialAsOf).toLocaleString() : "not recorded"}
                      {radar.trajectoryPotentialSourceFamilyCoverage != null
                        ? ` · evidence from ${radar.trajectoryPotentialSourceFamilyCoverage} of 3 source families`
                        : ""}
                      {" · not a success probability"}
                    </p>
                  </div>
                )}
                {radar.trajectoryPotentialScore == null && (
                  <p className="text-[10px] text-muted-foreground/60">
                    {radar.trajectoryPotentialStatus === "insufficient_signal_coverage"
                      ? `No forecast: only ${radar.trajectoryPotentialSourceFamilyCoverage ?? 0} of 3 independent source families had evidence; at least 2 are required.`
                      : radar.trajectoryPotentialStatus === "no_active_model"
                        ? "No forecast was published because no active outcome-gated trajectory model was available."
                        : "No forecast was recorded with this score publication."}
                  </p>
                )}
                {radar.snapshotCount != null && radar.snapshotCount < 2 && (
                  <p className="text-[10px] text-amber-400/80">
                    Limited history: {radar.snapshotCount} stored profile snapshot{radar.snapshotCount === 1 ? "" : "s"} at publication.
                  </p>
                )}
                {radar.topFactors.length > 0 && (
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground/65 uppercase mb-1.5">Key Factors</p>
                    <div className="flex flex-wrap gap-1.5">
                      {radar.topFactors.map((f) => (
                        <span key={f} className="font-mono text-[10px] px-1.5 py-0.5 bg-foreground/5 text-muted-foreground/70">
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                </>
              ) : (
                <p className="text-[10px] text-muted-foreground/60">
                  {data.scorePublication.status === "pending"
                    ? "Talent Radar publication is pending. This page does not rescore the builder population."
                    : "No published Talent Radar output is available for this builder yet."}
                </p>
              )}
              </div>
            </div>
        </div>

        {(githubData || onchainData || socialData) ? (
          <div className="mb-6" data-testid="section-credentials">
            <div className="flex items-center gap-2 mb-3">
              <Code className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Credentials</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <CredentialCard label="GitHub Contributions" value={githubData?.contributions != null ? formatNum(githubData.contributions) : null} icon={Github} />
              <CredentialCard label="GitHub Stars" value={githubData?.stars != null ? formatNum(githubData.stars) : null} icon={Star} />
              <CredentialCard label="Repos" value={githubData?.repos != null ? formatNum(githubData.repos) : null} icon={Code} />
              <CredentialCard label="Crypto Commits" value={githubData?.cryptoCommits != null ? formatNum(githubData.cryptoCommits) : null} icon={Zap} />
              <CredentialCard label="Onchain Txns" value={onchainData?.transactions != null ? formatNum(onchainData.transactions) : null} icon={Globe} />
              <CredentialCard label="Contracts Deployed" value={onchainData?.contractsDeployed != null ? formatNum(onchainData.contractsDeployed) : null} icon={Award} />
              <CredentialCard label="Farcaster Followers" value={socialData?.followers != null ? formatNum(socialData.followers) : null} icon={Users} />
              <CredentialCard label="Farcaster Casts" value={socialData?.casts != null ? formatNum(socialData.casts) : null} icon={BarChart3} />
            </div>
          </div>
        ) : (
          <div data-testid="section-credentials-empty" />
        )}

        {marketStats && (
          <div className="mb-6" data-testid="section-market">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-4 w-4 text-primary shrink-0" />
                <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Base Conviction Market</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    if (!isAuthenticated) {
                      toast({ title: "Sign in required", description: "Connect your wallet and sign in to lock SCOUT on builders.", variant: "destructive" });
                      return;
                    }
                    setShowLock(true);
                  }}
                  className="flex-1 sm:flex-none px-4 py-2 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 font-mono text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer min-w-[80px]"
                  data-testid="button-profile-lock"
                >
                  <Lock className="h-3 w-3" /> Lock
                </button>
                <button
                  onClick={() => {
                    if (myPosition && myPosition.position.shares > 0) setShowUnlock(true);
                  }}
                  disabled={!myPosition || myPosition.position.shares <= 0}
                  className="flex-1 sm:flex-none px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-mono text-xs font-bold rounded transition-colors flex items-center justify-center gap-1.5 min-w-[80px]"
                  data-testid="button-profile-unlock"
                >
                  <Unlock className="h-3 w-3" /> Unlock
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">Pool Allocation <InfoTip text="SCOUT locked on this builder in the global conviction pool." /></p>
                <p className="font-mono text-lg font-semibold" data-testid="text-market-locked">{formatNum(marketStats.totalScoutLocked)} SCOUT</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">Unit Price <InfoTip text="Cost per conviction unit — rises when more SCOUT is locked on this builder." /></p>
                <p className="font-mono text-lg font-semibold" data-testid="text-market-share-price">{marketStats.sharePrice.toFixed(4)}</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">Backers <InfoTip text="Number of scouts who have locked SCOUT on this builder." /></p>
                <p className="font-mono text-lg font-semibold" data-testid="text-market-backers">{marketStats.backersCount}</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">
                  Base Market Score <InfoTip text="Base-specific pricing input. It is separate from BQI, Talent Radar, and optional provider scores." />
                </p>
                <p className="font-mono text-lg font-semibold text-emerald-500" data-testid="text-market-score-value">
                  {marketStats.normalizedScore > 0 ? marketStats.normalizedScore.toFixed(1) : "—"}
                </p>
              </div>
            </div>
            {myPosition && (
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div className={`${CHART_BG} p-3`}>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Your Units</p>
                  <p className="font-mono text-sm font-semibold" data-testid="text-my-shares">{myPosition.position.shares.toFixed(2)}</p>
                </div>
                <div className={`${CHART_BG} p-3`}>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Current Value</p>
                  <p className="font-mono text-sm font-semibold">{myPosition.currentValue.toFixed(2)} SCOUT</p>
                </div>
                <div className={`${CHART_BG} p-3`}>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">P&L</p>
                  <p className={`font-mono text-sm font-semibold ${myPosition.pnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                    {myPosition.pnl >= 0 ? "+" : ""}{myPosition.pnl.toFixed(2)}
                  </p>
                </div>
              </div>
            )}
            <button
              onClick={() => navigate("/market")}
              className="mt-3 font-mono text-xs text-emerald-500 hover:text-emerald-400 flex items-center gap-1 transition-colors"
              data-testid="link-to-market"
            >
              View Conviction Market <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        )}

        {builderTxData && (builderTxData.totalTransactions > 0 || builderTxData.totalFeeIncome > 0) && (
          <div className="mb-6" data-testid="section-financials">
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Financials</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">Total Locked <InfoTip text="Total SCOUT currently locked on this builder in the conviction pool." /></p>
                <p className="font-mono text-lg font-semibold" data-testid="text-fin-locked">{formatNum(marketStats?.totalScoutLocked ?? 0)} SCOUT</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">Fee Income <InfoTip text="Total 1% builder fees earned from scouts locking SCOUT on this builder." /></p>
                <p className="font-mono text-lg font-semibold text-emerald-500" data-testid="text-fin-fees">{builderTxData.totalFeeIncome.toFixed(2)} SCOUT</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1 flex items-center gap-1.5">Transactions <InfoTip text="Total number of lock and unlock transactions on this builder." /></p>
                <p className="font-mono text-lg font-semibold" data-testid="text-fin-tx-count">{builderTxData.totalTransactions}</p>
              </div>
            </div>
            {builderTxData.transactions.length > 0 && (
              <div className={`${CHART_BG} overflow-hidden`}>
                <table className="w-full text-xs font-mono" data-testid="table-builder-transactions">
                  <thead>
                    <tr className="border-b border-foreground/8">
                      <th className="text-left py-2 px-3 text-muted-foreground/60 uppercase tracking-[0.12em] text-[10px]">Date</th>
                      <th className="text-left py-2 px-3 text-muted-foreground/60 uppercase tracking-[0.12em] text-[10px]">Type</th>
                      <th className="text-right py-2 px-3 text-muted-foreground/60 uppercase tracking-[0.12em] text-[10px]">Amount</th>
                      <th className="text-right py-2 px-3 text-muted-foreground/60 uppercase tracking-[0.12em] text-[10px] hidden sm:table-cell">Units</th>
                      <th className="text-right py-2 px-3 text-muted-foreground/60 uppercase tracking-[0.12em] text-[10px] hidden sm:table-cell">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {builderTxData.transactions.map((tx) => (
                      <tr key={tx.id} className="border-b border-foreground/5 last:border-0" data-testid={`row-tx-${tx.id}`}>
                        <td className="py-2 px-3 text-muted-foreground/80">{new Date(tx.createdAt).toLocaleDateString()}</td>
                        <td className="py-2 px-3">
                          <span className={`inline-flex items-center gap-1 ${tx.type === "lock" ? "text-emerald-500" : "text-red-400"}`}>
                            {tx.type === "lock" ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                            {tx.type === "lock" ? "Lock" : "Unlock"}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">{formatNum(tx.scoutAmount)}</td>
                        <td className="py-2 px-3 text-right text-muted-foreground/60 hidden sm:table-cell">{tx.shares.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right text-muted-foreground/60 hidden sm:table-cell">{tx.pricePerShare.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tokens.length > 0 && (
          <div className="mb-6" data-testid="section-tokens">
            <div className="flex items-center gap-2 mb-3">
              <Flame className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Token Performance Vitals ({tokens.length})</h3>
            </div>
            <div className={`grid gap-4 ${tokens.length > 1 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
              {tokens.map((token) => {
                const snapshots = data.tokenSnapshots?.[token.tokenAddress.toLowerCase()] || [];
                const chartData = snapshots.map((s) => ({
                  date: formatShortDate(s.snapshotAt),
                  price: s.priceUsd != null ? parseFloat(s.priceUsd) : null,
                  volume: s.volume24h,
                  liquidity: s.liquidity,
                  marketCap: s.marketCap,
                })).filter((d) => d.price != null);

                const firstSnap = snapshots.length > 1 ? snapshots[0] : null;
                const lastSnap = snapshots.length > 1 ? snapshots[snapshots.length - 1] : null;
                const priceStart = firstSnap?.priceUsd != null ? parseFloat(firstSnap.priceUsd) : null;
                const priceEnd = lastSnap?.priceUsd != null ? parseFloat(lastSnap.priceUsd) : null;
                const sevenDayChange = priceStart != null && priceEnd != null && priceStart > 0
                  ? ((priceEnd - priceStart) / priceStart) * 100
                  : null;

                const peakPrice = chartData.length > 0 ? Math.max(...chartData.map((d) => d.price ?? 0)) : null;
                const lowPrice = chartData.length > 0 ? Math.min(...chartData.filter(d => (d.price ?? 0) > 0).map((d) => d.price ?? 0)) : null;

                const health = computeTokenHealth(token, snapshots);
                const dailyVolumes = aggregateDailyVolumes(snapshots);

                return (
                  <div key={token.tokenAddress} className={`${CHART_BG} p-4`} data-testid={`card-token-${token.tokenAddress}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-mono text-sm font-medium truncate" data-testid={`text-token-symbol-${token.tokenAddress}`}>
                              {token.tokenSymbol ? `$${token.tokenSymbol}` : token.name || "Token"}
                            </p>
                            <span className="font-mono text-[10px] text-muted-foreground/60 px-1.5 py-0.5 bg-foreground/5 shrink-0">{token.source}</span>
                          </div>
                          <p className="font-mono text-[10px] text-muted-foreground/60 mt-0.5">
                            {token.tokenAddress.slice(0, 8)}...{token.tokenAddress.slice(-6)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="font-mono text-lg font-semibold" data-testid={`text-token-price-${token.tokenAddress}`}>{formatPrice(token.priceUsd)}</p>
                          <div className="flex items-center gap-2 justify-end">
                            {token.priceChange24h != null && (
                              <span className={`font-mono text-[10px] font-medium flex items-center gap-0.5 ${token.priceChange24h >= 0 ? "text-green-500" : "text-red-500"}`} data-testid={`text-token-change24h-${token.tokenAddress}`}>
                                {token.priceChange24h >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
                                {token.priceChange24h >= 0 ? "+" : ""}{token.priceChange24h.toFixed(1)}% 24h
                              </span>
                            )}
                            {sevenDayChange != null && (
                              <span className={`font-mono text-[10px] font-medium flex items-center gap-0.5 ${sevenDayChange >= 0 ? "text-emerald-400" : "text-red-400"}`} data-testid={`text-token-change7d-${token.tokenAddress}`}>
                                {sevenDayChange >= 0 ? "+" : ""}{sevenDayChange.toFixed(1)}% 7d
                              </span>
                            )}
                          </div>
                        </div>
                        <a
                          href={`https://dexscreener.com/base/${token.tokenAddress}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted-foreground hover:text-foreground transition-colors"
                          data-testid={`link-dexscreener-${token.tokenAddress}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 mb-3" data-testid={`token-health-${token.tokenAddress}`}>
                      <Heart className="h-3.5 w-3.5" style={{ color: health.color }} />
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/65">Token Health</span>
                          <span className="font-mono text-[10px] font-semibold" style={{ color: health.color }} data-testid={`text-token-health-label-${token.tokenAddress}`}>
                            {health.label} ({health.score})
                          </span>
                        </div>
                        <div className="h-1.5 bg-foreground/5 rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all" style={{ width: `${health.score}%`, backgroundColor: health.color }} data-testid={`bar-token-health-${token.tokenAddress}`} />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-3">
                      <div className="bg-foreground/[0.03] p-2 border border-foreground/5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/65">MCap</p>
                        <p className="font-mono text-xs font-semibold" data-testid={`text-token-mcap-${token.tokenAddress}`}>{formatUsd(token.marketCap)}</p>
                      </div>
                      <div className="bg-foreground/[0.03] p-2 border border-foreground/5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/65">Vol 24h</p>
                        <p className="font-mono text-xs font-semibold" data-testid={`text-token-vol-${token.tokenAddress}`}>{formatUsd(token.volume24h)}</p>
                      </div>
                      <div className="bg-foreground/[0.03] p-2 border border-foreground/5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/65">Liq</p>
                        <p className="font-mono text-xs font-semibold" data-testid={`text-token-liq-${token.tokenAddress}`}>{formatUsd(token.liquidity)}</p>
                      </div>
                      <div className="bg-foreground/[0.03] p-2 border border-foreground/5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/65">7d Hi</p>
                        <p className="font-mono text-xs font-semibold text-green-500/80">{peakPrice != null ? formatPrice(peakPrice) : "—"}</p>
                      </div>
                      <div className="bg-foreground/[0.03] p-2 border border-foreground/5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/65">7d Lo</p>
                        <p className="font-mono text-xs font-semibold text-red-500/80">{lowPrice != null ? formatPrice(lowPrice) : "—"}</p>
                      </div>
                    </div>

                    {chartData.length >= 2 && (
                      <div data-testid={`chart-token-price-${token.tokenAddress}`}>
                        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/65 mb-2">7-Day Price</p>
                        <ResponsiveContainer width="100%" height={120}>
                          <AreaChart data={chartData}>
                            <defs>
                              <linearGradient id={`priceGrad-${token.tokenAddress.slice(-6)}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={sevenDayChange != null && sevenDayChange >= 0 ? "#10b981" : "#ef4444"} stopOpacity={0.2} />
                                <stop offset="95%" stopColor={sevenDayChange != null && sevenDayChange >= 0 ? "#10b981" : "#ef4444"} stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                            <XAxis dataKey="date" tick={{ fontSize: 9, fontFamily: "monospace", fill: "rgba(255,255,255,0.25)" }} />
                            <YAxis tick={{ fontSize: 9, fontFamily: "monospace", fill: "rgba(255,255,255,0.25)" }} tickFormatter={(v) => formatPrice(v).replace("$", "")} domain={["auto", "auto"]} />
                            <Tooltip content={<CustomTooltip />} />
                            <Area
                              type="monotone"
                              dataKey="price"
                              stroke={sevenDayChange != null && sevenDayChange >= 0 ? "#10b981" : "#ef4444"}
                              strokeWidth={1.5}
                              fill={`url(#priceGrad-${token.tokenAddress.slice(-6)})`}
                              name="Price (USD)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    {dailyVolumes.length >= 2 && (
                      <div className="mt-2" data-testid={`chart-token-volume-${token.tokenAddress}`}>
                        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/65 mb-2">7-Day Volume Trend</p>
                        <ResponsiveContainer width="100%" height={60}>
                          <AreaChart data={dailyVolumes}>
                            <defs>
                              <linearGradient id={`volGrad-${token.tokenAddress.slice(-6)}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <XAxis dataKey="date" tick={{ fontSize: 8, fontFamily: "monospace", fill: "rgba(255,255,255,0.2)" }} />
                            <Tooltip content={<CustomTooltip />} />
                            <Area type="monotone" dataKey="volume" stroke="#3b82f6" strokeWidth={1} fill={`url(#volGrad-${token.tokenAddress.slice(-6)})`} name="Volume (USD)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {data.recentActivity && data.recentActivity.length > 0 && (
          <div className="mb-6" data-testid="section-activity">
            <div className="flex items-center gap-2 mb-3">
              <Zap className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Recent Activity</h3>
            </div>
            <div className={`${CHART_BG} divide-y divide-foreground/5`}>
              {data.recentActivity.map((item, i) => (
                <div key={i} className="px-4 py-3 flex items-start gap-3" data-testid={`activity-item-${i}`}>
                  <div className={`mt-1 h-2 w-2 rounded-full shrink-0 ${
                    item.type === "token_launched" ? "bg-amber-500" :
                    item.type === "scouted" ? "bg-emerald-500" :
                    "bg-blue-500"
                  }`} />
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-foreground" data-testid={`text-activity-desc-${i}`}>{item.description}</p>
                    <p className="font-mono text-[10px] text-muted-foreground/60 mt-0.5">{timeAgo(item.date)}</p>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/50 shrink-0">
                    {item.type.replace(/_/g, " ")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {snapshotChartData.length >= 2 && (
          <div className="mb-6" data-testid="section-snapshots">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Growth Trajectory</h3>
            </div>
            <div className={`${CHART_BG} p-4`}>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">Optional Provider Rank & BQI Over Time</p>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={snapshotChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                  <YAxis yAxisId="rank" reversed orientation="left" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                  <YAxis yAxisId="bqi" orientation="right" domain={[0, 100]} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line yAxisId="rank" type="basis" dataKey="providerRank" stroke="#10b981" strokeWidth={2} dot={false} name="Optional provider rank (lower is better)" />
                  <Line yAxisId="bqi" type="basis" dataKey="bqi" stroke="#3b82f6" strokeWidth={2} dot={false} name="BQI" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {snapshotChartData.some((d) => d.github != null && d.github > 0) && (
              <div className={`${CHART_BG} p-4 mt-3`}>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">GitHub Activity</p>
                <ResponsiveContainer width="100%" height={150}>
                  <AreaChart data={snapshotChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area type="monotone" dataKey="github" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.1} name="Contributions" />
                    <Area type="monotone" dataKey="stars" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.1} name="Stars" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {builder.traction && Object.keys(builder.traction as Record<string, unknown>).length > 0 && (
          <div className="mb-6" data-testid="section-traction">
            <div className="flex items-center gap-2 mb-3">
              <Globe className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Traction</h3>
            </div>
            <div className={`${CHART_BG} p-4`}>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {Object.entries(builder.traction as Record<string, unknown>).map(([key, value]) => {
                  if (value == null) return null;
                  const label = key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
                  const display = typeof value === "number" ? formatNum(value) : String(value);
                  return (
                    <div key={key}>
                      <p className="font-mono text-[10px] text-muted-foreground/65 uppercase">{label}</p>
                      <p className="font-mono text-sm font-medium">{display}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="text-center pb-8">
          <p className="font-mono text-[10px] text-muted-foreground/30">
            Last updated {timeAgo(builder.updatedAt)} · Discovered {timeAgo(builder.discoveredAt)}
          </p>
        </div>
      </div>
      <PublicFooter />

      {showLock && marketStats && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-profile-lock">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => { setShowLock(false); lockMutation.reset(); }} />
          <div className="relative w-full sm:max-w-md mx-0 sm:mx-4 bg-background border border-foreground/10 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/10 shrink-0">
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2 min-w-0">
                <Lock className="h-4 w-4 text-emerald-500 shrink-0" />
                <span className="truncate">Lock SCOUT on {builder.displayName}</span>
              </h3>
              <button onClick={() => { setShowLock(false); lockMutation.reset(); }} className="text-muted-foreground hover:text-foreground cursor-pointer" data-testid="button-close-profile-lock">×</button>
            </div>
            <div className="p-4 space-y-4 overflow-y-auto pb-[env(safe-area-inset-bottom,16px)]">
              <div className="grid grid-cols-2 gap-3">
                <div className={`${CHART_BG} p-3`}>
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase flex items-center gap-1.5">Unit Price <InfoTip text="Cost per conviction unit — rises when more SCOUT is locked on this builder." /></p>
                  <p className="font-mono text-lg font-semibold">{marketStats.sharePrice.toFixed(4)}</p>
                </div>
                <div className={`${CHART_BG} p-3`}>
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase flex items-center gap-1.5">
                    Base Market Score <InfoTip text="Base-specific pricing input. It is separate from BQI, Talent Radar, and optional provider scores." />
                  </p>
                  <p className="font-mono text-lg font-semibold">
                    {marketStats.normalizedScore > 0 ? marketStats.normalizedScore.toFixed(1) : "—"}
                  </p>
                </div>
              </div>
              {balance && (
                <div className={`${CHART_BG} p-3`}>
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase">Your Balance</p>
                  <p className="font-mono text-sm font-semibold text-emerald-500">{balance.balance.toFixed(0)} SCOUT</p>
                </div>
              )}
              <div>
                <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Amount (SCOUT)</label>
                <input
                  type="number"
                  value={lockAmount}
                  onChange={(e) => setLockAmount(e.target.value)}
                  placeholder="100"
                  className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/10 rounded font-mono text-sm focus:outline-none focus:border-emerald-500"
                  data-testid="input-profile-lock-amount"
                  min="0"
                  step="any"
                />
                {parseFloat(lockAmount) > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                      <span>Builder fee (1%)</span>
                      <span>{(parseFloat(lockAmount) * 0.01).toFixed(2)} SCOUT</span>
                    </div>
                    <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                      <span>To pool</span>
                      <span>{(parseFloat(lockAmount) * 0.99).toFixed(2)} SCOUT</span>
                    </div>
                    <div className="flex justify-between font-mono text-xs text-muted-foreground/70 pt-1 border-t border-foreground/5">
                      <span>Conviction units</span>
                      <span>≈ {((parseFloat(lockAmount) * 0.99) / marketStats.sharePrice).toFixed(4)}</span>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {[500, 2000, 5000, 10000].map(v => (
                  <button
                    key={v}
                    onClick={() => setLockAmount(String(v))}
                    className="flex-1 px-2 py-1.5 bg-foreground/5 border border-foreground/10 rounded font-mono text-xs hover:bg-foreground/10 transition-colors"
                    data-testid={`button-profile-preset-${v}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {lockMutation.isError && (
                <p className="font-mono text-xs text-red-400" data-testid="text-lock-error">{lockMutation.error instanceof Error ? lockMutation.error.message : "Failed to lock"}</p>
              )}
              <button
                onClick={() => {
                  const num = parseFloat(lockAmount);
                  if (num > 0) lockMutation.mutate({ builderId: builder.id, amount: num });
                }}
                disabled={!lockAmount || parseFloat(lockAmount) <= 0 || lockMutation.isPending}
                className="w-full py-2.5 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 disabled:opacity-40 font-mono text-sm font-bold transition-colors"
                data-testid="button-confirm-profile-lock"
              >
                {lockMutation.isPending ? "Locking..." : `Lock ${lockAmount || "0"} SCOUT`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUnlock && myPosition && marketStats && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-profile-unlock">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => { setShowUnlock(false); unlockMutation.reset(); }} />
          <div className="relative w-full sm:max-w-md mx-0 sm:mx-4 bg-background border border-foreground/10 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/10 shrink-0">
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2 min-w-0">
                <Unlock className="h-4 w-4 text-red-500 shrink-0" />
                <span className="truncate">Unlock from {builder.displayName}</span>
              </h3>
              <button onClick={() => { setShowUnlock(false); unlockMutation.reset(); }} className="text-muted-foreground hover:text-foreground cursor-pointer" data-testid="button-close-profile-unlock">×</button>
            </div>
            <div className="p-4 space-y-4 overflow-y-auto pb-[env(safe-area-inset-bottom,16px)]">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className={`${CHART_BG} p-2 sm:p-3`}>
                  <p className="font-mono text-[9px] sm:text-[10px] text-muted-foreground/60 uppercase">Your Units</p>
                  <p className="font-mono text-xs sm:text-sm font-semibold">{myPosition.position.shares.toFixed(2)}</p>
                </div>
                <div className={`${CHART_BG} p-2 sm:p-3`}>
                  <p className="font-mono text-[9px] sm:text-[10px] text-muted-foreground/60 uppercase">Value</p>
                  <p className="font-mono text-xs sm:text-sm font-semibold">{myPosition.currentValue.toFixed(2)}</p>
                </div>
                <div className={`${CHART_BG} p-2 sm:p-3`}>
                  <p className="font-mono text-[9px] sm:text-[10px] text-muted-foreground/60 uppercase">P&L</p>
                  <p className={`font-mono text-xs sm:text-sm font-semibold truncate ${myPosition.pnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                    {myPosition.pnl >= 0 ? "+" : ""}{myPosition.pnl.toFixed(2)}
                  </p>
                </div>
              </div>
              <div>
                <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Conviction units to sell</label>
                <input
                  type="number"
                  value={unlockShares}
                  onChange={(e) => setUnlockShares(e.target.value)}
                  placeholder={myPosition.position.shares.toFixed(2)}
                  className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/10 rounded font-mono text-sm focus:outline-none focus:border-red-500"
                  data-testid="input-profile-unlock-shares"
                  min="0"
                  max={myPosition.position.shares}
                  step="any"
                />
                {parseFloat(unlockShares) > 0 && (() => {
                  const gross = parseFloat(unlockShares) * myPosition.currentPrice;
                  const burn = gross * 0.01;
                  const net = gross - burn;
                  return (
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                        <span>Gross value</span>
                        <span>{gross.toFixed(2)} SCOUT</span>
                      </div>
                      <div className="flex justify-between font-mono text-xs text-red-500/70">
                        <span className="flex items-center gap-1"><Flame className="h-3 w-3" /> Burn (1%)</span>
                        <span>-{burn.toFixed(2)} SCOUT</span>
                      </div>
                      <div className="flex justify-between font-mono text-xs text-muted-foreground/70 pt-1 border-t border-foreground/5">
                        <span>You receive</span>
                        <span className="font-medium">{net.toFixed(2)} SCOUT</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="flex gap-2">
                {[25, 50, 75, 100].map(pct => (
                  <button
                    key={pct}
                    onClick={() => setUnlockShares(String(myPosition.position.shares * pct / 100))}
                    className="flex-1 px-2 py-1.5 bg-foreground/5 border border-foreground/10 rounded font-mono text-xs hover:bg-foreground/10 transition-colors"
                    data-testid={`button-profile-sell-pct-${pct}`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              {unlockMutation.isError && (
                <p className="font-mono text-xs text-red-400" data-testid="text-unlock-error">{unlockMutation.error instanceof Error ? unlockMutation.error.message : "Failed to unlock"}</p>
              )}
              <button
                onClick={() => {
                  const num = parseFloat(unlockShares);
                  if (num > 0) unlockMutation.mutate({ builderId: builder.id, shares: num });
                }}
                disabled={!unlockShares || parseFloat(unlockShares) <= 0 || unlockMutation.isPending}
                className="w-full py-2.5 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-mono text-sm font-bold rounded transition-colors"
                data-testid="button-confirm-profile-unlock"
              >
                {unlockMutation.isPending ? "Unlocking..." : `Unlock ${unlockShares || "0"} Units`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
