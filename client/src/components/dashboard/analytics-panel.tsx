import { useState, useMemo } from "react";
import { useQuery, useQueries, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip, Legend, ScatterChart, Scatter,
  RadarChart as RechartsRadarChart, Radar as RechartsRadar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis, AreaChart, Area, LineChart, Line,
  ReferenceLine,
} from "recharts";
import {
  Radar,
  ChevronDown,
  ChevronUp,
  Camera,
  Eye,
  ExternalLink,
  Brain,
  Target,
  Users,
  Zap,
  Filter,
  BarChart3,
  Sparkles,
  Loader2,
  RefreshCw,
  BookOpen,
} from "lucide-react";
import { formatUsd, formatShortDate, formatAnalyticsNum, scoreColor, ANALYTICS_COLORS, ARCHETYPE_COLORS } from "@/lib/utils";
import { AnalyticsStatCard, AnalyticsChartCard, AnalyticsChartLabel, AnalyticsTooltip, ReviewScoreBar } from "@/components/dashboard/shared";
import { ScoringMethodology } from "@/components/dashboard/scoring-methodology";
import type { Scout } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { Link } from "wouter";

interface AnalyticsIntelligenceData {
  totalBuilders: number;
  totalScouts: number;
  totalWinners: number;
  scoreDistribution: Array<{
    id: number;
    name: string;
    score: number;
    hasToken: boolean;
    tokenVolume24h: number | null;
    tokenLiquidity: number | null;
    tokenPriceChange24h: number | null;
    twitterHandle: string | null;
    humanVerified: boolean;
    tags: string[];
    mainRole: string | null;
    builderQualityIndex: number;
    archetype: string;
    predictiveScore: number;
    codeScore: number;
    socialScore: number;
    onchainScore: number;
    twitterLikeVelocity: number;
    twitterEngagementRate: number;
    github30dContributions: number;
  }>;
  signalCoverage?: Array<{
    field: string;
    label: string;
    count: number;
    percent: number;
  }>;
  credentialSuccessCorrelation: Array<{
    credential: string;
    totalCount: number;
    totalPercent: number;
    successCount: number;
    successPercent: number;
    nonSuccessCount: number;
    nonSuccessPercent: number;
    liftRatio: number | null;
  }>;
  hiddenPotential: Array<{
    id: number;
    name: string;
    score: number;
    twitterHandle: string | null;
    githubHandle: string | null;
    humanVerified: boolean;
    mainRole: string | null;
    tags: string[];
    githubContributions: number | null;
    githubStars: number | null;
    farcasterFollowers: number | null;
    contractsDeployed: number | null;
    builderQualityIndex: number;
    archetype: string;
    predictiveScore: number;
  }>;
  highEngagementBelowThreshold: Array<{
    project: string;
    author: string;
    score: number;
    status: string;
  }>;
  highCredentialMissing: Array<{
    name: string;
    score: number;
    twitterHandle: string | null;
    humanVerified: boolean;
    mainRole: string | null;
  }>;
  scoutStatusCounts: Record<string, number>;
  scoreHistogram: Array<{ range: string; count: number }>;
  conversionRate: number;
  avgScore: number;
  avgBqi: number;
  archetypeDistribution: Array<{ name: string; count: number; percent: number; color: string }>;
  domainDistribution?: Array<{ name: string; count: number; percent: number; color: string }>;
  archetypeRadar: Array<{ archetype: string; code: number; social: number; onchain: number; verification: number; color: string }>;
  credentialDepth: Array<{
    credential: string;
    key: string;
    successMedian: number;
    successP75: number;
    nonSuccessMedian: number;
    nonSuccessP75: number;
    successCount: number;
    nonSuccessCount: number;
  }>;
  correlationMatrix: Array<{ row: string; col: string; value: number }>;
  correlationLabels: string[];
  avgPredictiveScore: number;
}

interface TalentRadarStarItem {
  builderId: number;
  builderName: string;
  twitterHandle: string | null;
  radarScore: number;
  confidence: "low" | "medium" | "high";
  confidencePercent: number;
  highPotential: boolean;
  topFactors: string[];
  components: {
    currentStrength: number;
    trajectoryMomentum: number;
    earlySignalScore: number;
    consistencyScore: number;
  };
  daysSinceFirstSeen: number;
  snapshotCount: number;
}

interface RadarExplanationData {
  id: number;
  builderId: number;
  inputHash: string;
  summary: string;
  fullExplanation: string;
  generatedAt: string;
}

export function HiddenPotentialRow({ builder, isAdmin }: {
  builder: { id: number; name: string; score: number; predictiveScore: number; builderQualityIndex: number; archetype: string; mainRole: string | null; humanVerified: boolean; githubContributions: number | null; githubStars: number | null; farcasterFollowers: number | null; contractsDeployed: number | null; twitterHandle: string | null; githubHandle: string | null };
  isAdmin: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const queryClient = useQueryClient();

  const { data: explanation, isLoading, isFetching } = useQuery<RadarExplanationData>({
    queryKey: [`/api/builders/${builder.id}/radar-explanation`],
    enabled: expanded,
    staleTime: 5 * 60 * 1000,
  });

  const regenerateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/builders/${builder.id}/radar-explanation/regenerate`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to regenerate");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.setQueryData([`/api/builders/${builder.id}/radar-explanation`], data);
    },
  });

  return (
    <>
      <tr
        className="border-b border-foreground/5 hover:bg-foreground/[0.02] cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`row-hidden-${builder.id}`}
      >
        <td className="py-2 font-medium">
          <div className="flex items-center gap-1.5">
            {expanded ? <ChevronUp className="h-3 w-3 text-muted-foreground" /> : <ChevronDown className="h-3 w-3 text-muted-foreground" />}
            <Link href={`/builder/${builder.id}`} className="hover:text-emerald-400 transition-colors" onClick={(e: React.MouseEvent) => e.stopPropagation()} data-testid={`link-hidden-builder-${builder.id}`}>{builder.name}</Link>
          </div>
          {!expanded && explanation?.summary && (
            <p className="text-[10px] text-muted-foreground/70 mt-0.5 ml-4.5 line-clamp-1 flex items-center gap-1">
              <Sparkles className="h-2.5 w-2.5 text-amber-500 shrink-0" />
              {explanation.summary}
            </p>
          )}
        </td>
        <td className="py-2 text-right">
          <span className={`font-medium ${builder.predictiveScore >= 60 ? "text-green-500" : builder.predictiveScore >= 30 ? "text-amber-500" : "text-muted-foreground"}`}>
            {builder.predictiveScore}
          </span>
        </td>
        <td className="py-2 text-right">
          <span className={`font-medium ${builder.builderQualityIndex >= 60 ? "text-green-500" : builder.builderQualityIndex >= 30 ? "text-amber-500" : "text-muted-foreground"}`}>
            {builder.builderQualityIndex}
          </span>
        </td>
        <td className="py-2 text-right">
          <span className={`font-medium ${builder.score >= 80 ? "text-green-500" : builder.score >= 60 ? "text-amber-500" : "text-muted-foreground"}`}>
            {builder.score}
          </span>
        </td>
        <td className="py-2">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ARCHETYPE_COLORS[builder.archetype] || "#94a3b8" }} />
            <span className="text-muted-foreground text-[10px]">{builder.archetype}</span>
          </span>
        </td>
        <td className="py-2 text-muted-foreground">{builder.mainRole || "—"}</td>
        <td className="py-2 text-center">{builder.humanVerified ? "✓" : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.githubContributions != null ? formatAnalyticsNum(builder.githubContributions) : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.githubStars != null ? formatAnalyticsNum(builder.githubStars) : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.farcasterFollowers != null ? formatAnalyticsNum(builder.farcasterFollowers) : "—"}</td>
        <td className="py-2 text-right text-muted-foreground">{builder.contractsDeployed != null ? String(builder.contractsDeployed) : "—"}</td>
      </tr>
      {expanded && (
        <tr data-testid={`row-explanation-${builder.id}`}>
          <td colSpan={11} className="px-4 py-3 bg-foreground/[0.02]">
            {(isLoading || isFetching) && !explanation ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono py-4" data-testid={`loading-explanation-${builder.id}`}>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Generating Talent Radar explanation...
              </div>
            ) : explanation ? (
              <div className="space-y-3" data-testid={`explanation-content-${builder.id}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-amber-500/80 font-medium">Talent Radar Assessment</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {explanation.generatedAt && (
                      <span className="font-mono text-[9px] text-muted-foreground/40">
                        Generated {new Date(explanation.generatedAt).toLocaleDateString()}
                      </span>
                    )}
                    {isAdmin && (
                      <button
                        onClick={(e) => { e.stopPropagation(); regenerateMutation.mutate(); }}
                        disabled={regenerateMutation.isPending}
                        className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                        data-testid={`btn-regenerate-${builder.id}`}
                      >
                        <RefreshCw className={`h-3 w-3 ${regenerateMutation.isPending ? "animate-spin" : ""}`} />
                        Regenerate
                      </button>
                    )}
                  </div>
                </div>
                <p className="font-mono text-xs font-medium text-foreground/90">{explanation.summary}</p>
                <div className="font-mono text-[11px] text-muted-foreground/80 leading-relaxed whitespace-pre-wrap">
                  {explanation.fullExplanation}
                </div>
              </div>
            ) : (
              <p className="font-mono text-xs text-muted-foreground/60 py-2">Could not load explanation. Try again later.</p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function MiniSparkline({ values, color = "#10b981" }: { values: number[]; color?: string }) {
  if (!values || values.length < 2) {
    return <span className="inline-block w-14 h-5 rounded bg-foreground/5 text-[9px] text-muted-foreground/40 text-center leading-5">—</span>;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 56, h = 20, pad = 2;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (v - min) / range) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={w} height={h} className="inline-block overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" opacity={0.85} />
    </svg>
  );
}

function ScoreTrajectoryCard({ builders }: { builders: Array<{ id: number; name: string; bqi: number }> }) {
  const top5 = builders.slice(0, 5);
  const results = useQueries({
    queries: top5.map(b => ({
      queryKey: [`/api/builders/${b.id}/snapshots`],
      queryFn: async () => {
        const res = await fetch(`/api/builders/${b.id}/snapshots?days=90`, { credentials: "include" });
        if (!res.ok) return [];
        return res.json() as Promise<Array<{ snapshotAt: string; bqiScore: number | null; score: number | null }>>;
      },
      staleTime: 10 * 60 * 1000,
    })),
  });

  const isLoading = results.some(r => r.isLoading);

  const chartData = useMemo(() => {
    if (isLoading) return [];
    const dateMap = new Map<string, Record<string, number>>();
    results.forEach((r, idx) => {
      const snaps = r.data ?? [];
      snaps.forEach(s => {
        const dateKey = new Date(s.snapshotAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
        if (!dateMap.has(dateKey)) dateMap.set(dateKey, { date: dateKey as unknown as number });
        const val = s.bqiScore ?? s.score ?? 0;
        const existing = dateMap.get(dateKey)!;
        existing[top5[idx].name] = val;
      });
    });
    return Array.from(dateMap.values());
  }, [results, isLoading]);

  const DIM_COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#8b5cf6", "#ef4444"];

  if (isLoading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/40" />
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center">
        <p className="text-xs font-mono text-muted-foreground/50">No snapshot history available yet</p>
      </div>
    );
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 10, right: 20, bottom: 20, left: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} />
          <XAxis dataKey="date" tick={{ fontSize: 9, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} domain={[0, 100]} tickCount={6} />
          <Tooltip content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            return (
              <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                <p className="text-muted-foreground text-[10px]">{label}</p>
                {payload.map((p, i) => (
                  <p key={i} style={{ color: p.color }}>{p.name}: <span className="font-medium">{p.value}</span></p>
                ))}
              </div>
            );
          }} />
          <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace" }} />
          {top5.map((b, i) => (
            <Line key={b.id} type="monotone" dataKey={b.name} stroke={DIM_COLORS[i]} strokeWidth={1.5} dot={false} connectNulls />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export type AnalyticsSection = "builders" | "radar" | "scouting" | "hidden" | "revenue" | "snapshots" | "model" | "methodology";

export function AnalyticsIntelligencePanel({ externalSection, hideNav }: { externalSection?: AnalyticsSection; hideNav?: boolean } = {}) {
  const { user } = useAuth();
  const isUserAdmin = user?.isAdmin ?? false;
  const [internalSection, setInternalSection] = useState<AnalyticsSection>("builders");
  const activeSection = externalSection ?? internalSection;
  const setActiveSection = setInternalSection;
  const [hiddenSortField, setHiddenSortField] = useState<"bqi" | "score" | "predictive">("predictive");
  const [hiddenSortAsc, setHiddenSortAsc] = useState(false);
  const [hiddenMinBqi, setHiddenMinBqi] = useState(0);
  const [hiddenArchetypeFilter, setHiddenArchetypeFilter] = useState<string>("all");

  const { data: scouts = [] } = useQuery<Scout[]>({
    queryKey: ["/api/scouts"],
    refetchInterval: 300000,
  });

  const { data: intelligence } = useQuery<AnalyticsIntelligenceData>({
    queryKey: ["/api/public/analytics-intelligence"],
    refetchInterval: 300000,
  });

  const { data: snapshotStats } = useQuery<{
    totalSnapshots: number;
    buildersTracked: number;
    earliestSnapshot: string | null;
    latestSnapshot: string | null;
  }>({
    queryKey: ["/api/builder-snapshots/stats"],
    refetchInterval: 300000,
  });

  const { data: talentRadar } = useQuery<{ risingStars: TalentRadarStarItem[] }>({
    queryKey: ["/api/talent-radar"],
    refetchInterval: 300000,
  });

  const { data: intelligenceModels } = useQuery<{
    calibrationHistory: Array<{
      runAt: string;
      populationSize: number;
      bqiWeights: { code: number; social: number; onchain: number; verification: number; ecosystem: number };
      radarWeights: { currentStrength: number; trajectoryMomentum: number; earlySignalScore: number; consistencyScore: number };
      notes?: string;
    }>;
    calibrationLastUpdatedAt: string | null;
    dataCoverage: {
      total: number;
      signals: Array<{ key: string; label: string; count: number; pct: number }>;
    };
  }>({
    queryKey: ["/api/public/intelligence-models"],
    enabled: activeSection === "model",
    staleTime: 15 * 60 * 1000,
  });

  const { data: adminCalibrationHistory } = useQuery<Array<{
    id: number;
    runAt: string;
    populationSize: number;
    bqiWeights: { code: number; social: number; onchain: number; verification: number; ecosystem: number };
    radarWeights: { currentStrength: number; trajectoryMomentum: number; earlySignalScore: number; consistencyScore: number };
    notes?: string | null;
  }>>({
    queryKey: ["/api/admin/calibration/history"],
    queryFn: async () => {
      const res = await fetch("/api/admin/calibration/history?limit=20", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: activeSection === "model",
    staleTime: 15 * 60 * 1000,
  });

  const { data: leaderboardForSparklines } = useQuery<Array<{
    builder: { id: number };
    scoreHistory7d: number[];
  }>>({
    queryKey: ["/api/market/leaderboard", "sparklines"],
    queryFn: async () => {
      const res = await fetch("/api/market/leaderboard?limit=200", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: activeSection === "model",
    staleTime: 10 * 60 * 1000,
  });

  const { data: builderRevenue } = useQuery<{
    builders: Array<{
      name: string; ticker: string; tokenAddress: string;
      dailyRevenue: number; annualizedRevenue: number; volume24h: number; liquidityUsd: number;
    }>;
    totalDailyRevenue: number;
    totalAnnualizedRevenue: number;
    totalBuilderVolume: number;
    scoutEcosystemDailyFees: number;
    scoutEcosystemAnnualFees: number;
    builderFeeShare: number;
    swapFeeRate: number;
  }>({
    queryKey: ["/api/scout-token/builder-revenue"],
    refetchInterval: 300000,
  });

  const { data: tokenHistory } = useQuery<{
    snapshots: Array<{ tokenAddress: string; symbol: string | null; priceUsd: string | null; marketCap: number | null; volume24h: number | null; liquidity: number | null; priceChange24h: number | null; snapshotAt: string }>;
    feeRevenue: Array<{ timestamp: string; hourlyFees: number; cumulativeFees: number }>;
  }>({
    queryKey: ["/api/scout-token/history", 7],
    queryFn: async () => {
      const res = await fetch("/api/scout-token/history?days=7");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const feeChartData = useMemo(() => {
    return (tokenHistory?.feeRevenue ?? []).map(f => ({
      time: formatShortDate(f.timestamp),
      hourlyFees: f.hourlyFees,
      cumulativeFees: f.cumulativeFees,
    }));
  }, [tokenHistory]);

  const pipelineFunnel = useMemo(() => {
    const totalScouts = intelligence?.totalScouts ?? scouts.length;
    const evaluating = intelligence?.scoutStatusCounts?.["Evaluating"] ?? scouts.filter(s => s.status === "Evaluating").length;
    const approved = (intelligence?.scoutStatusCounts?.["Approved"] ?? 0) + (intelligence?.scoutStatusCounts?.["Winner"] ?? 0);
    const graduated = intelligence?.totalWinners ?? 0;
    return [
      { stage: "Scouted", count: totalScouts },
      { stage: "Evaluating", count: evaluating },
      { stage: "Approved", count: approved },
      { stage: "Graduated", count: graduated },
    ];
  }, [scouts, intelligence]);

  const scoutStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    scouts.forEach(s => {
      counts[s.status] = (counts[s.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [scouts]);

  const scoutScoreDistribution = useMemo(() => {
    const buckets = [
      { range: "0-20", min: 0, max: 20, count: 0 },
      { range: "21-40", min: 21, max: 40, count: 0 },
      { range: "41-60", min: 41, max: 60, count: 0 },
      { range: "61-80", min: 61, max: 80, count: 0 },
      { range: "81-100", min: 81, max: 100, count: 0 },
    ];
    scouts.forEach(s => {
      const b = buckets.find(b => s.score >= b.min && s.score <= b.max);
      if (b) b.count++;
    });
    return buckets.map(b => ({ range: b.range, count: b.count }));
  }, [scouts]);

  const builderScoreScatter = useMemo(() => {
    if (!intelligence?.scoreDistribution) return [];
    return intelligence.scoreDistribution.map(b => ({
      name: b.name,
      score: b.score,
      tokenVolume: b.tokenVolume24h ?? 0,
      hasToken: b.hasToken,
      bqi: b.builderQualityIndex,
      predictive: b.predictiveScore,
      archetype: b.archetype,
      fill: ARCHETYPE_COLORS[b.archetype] || "#94a3b8",
      role: b.mainRole || "unknown",
    }));
  }, [intelligence]);

  const credentialHeatData = useMemo(() => {
    if (!intelligence?.credentialSuccessCorrelation) return [];
    const labels: Record<string, string> = {
      twitter: "Twitter", github: "GitHub", human_verified: "Human Verified",
      talent_score: "Talent Score", coinbase_verified_account: "Coinbase Verified",
      self_verification: "Self Verified", world_id_human: "World ID", farcaster: "Farcaster",
      ens: "ENS Name", linkedin: "LinkedIn", onchain_balance: "Wallet Balance",
      onchain_transactions: "Onchain TXs", github_crypto_commits: "Crypto Commits",
      github_base_eco_commits: "Base Eco Commits", base_contract_tx: "Base Contract TXs",
      base_contracts_deployed: "Base Contracts Deployed", base_active_contracts: "Base Active Contracts",
      github_stars: "GitHub Stars", github_followers: "GitHub Followers", github_repos: "GitHub Repos",
      mainnet_contracts: "Mainnet Contracts", builder_rewards: "Builder Rewards",
    };
    return intelligence.credentialSuccessCorrelation.map(c => ({
      credential: labels[c.credential] || c.credential,
      totalCount: c.totalCount,
      totalPercent: c.totalPercent,
      successPercent: c.successPercent,
      nonSuccessPercent: c.nonSuccessPercent,
      liftRatio: c.liftRatio,
    }));
  }, [intelligence]);

  const filteredHiddenPotential = useMemo(() => {
    if (!intelligence?.hiddenPotential) return [];
    let filtered = intelligence.hiddenPotential.filter(b => b.builderQualityIndex >= hiddenMinBqi);
    if (hiddenArchetypeFilter !== "all") {
      filtered = filtered.filter(b => b.archetype === hiddenArchetypeFilter);
    }
    filtered.sort((a, b) => {
      const getVal = (item: typeof filtered[0]) => {
        if (hiddenSortField === "bqi") return item.builderQualityIndex;
        if (hiddenSortField === "predictive") return item.predictiveScore;
        return item.score;
      };
      return hiddenSortAsc ? getVal(a) - getVal(b) : getVal(b) - getVal(a);
    });
    return filtered;
  }, [intelligence, hiddenMinBqi, hiddenArchetypeFilter, hiddenSortField, hiddenSortAsc]);

  const revenueBarData = useMemo(() => {
    if (!builderRevenue?.builders) return [];
    return builderRevenue.builders
      .filter(b => b.dailyRevenue > 0)
      .slice(0, 10)
      .map(b => ({
        name: `$${b.ticker}`,
        daily: b.dailyRevenue,
        annual: b.annualizedRevenue,
        volume: b.volume24h,
        liquidity: b.liquidityUsd,
      }));
  }, [builderRevenue]);

  const [dimScatterX, setDimScatterX] = useState<"codeScore" | "socialScore">("codeScore");
  const [velocityMetric, setVelocityMetric] = useState<"velocity" | "engagement" | "github30d">("velocity");
  const dimScatterData = useMemo(() => {
    if (!intelligence?.scoreDistribution) return [];
    return intelligence.scoreDistribution
      .filter(b => b.codeScore > 0 || b.onchainScore > 0 || b.socialScore > 0)
      .map(b => ({
        id: b.id,
        name: b.name,
        x: b[dimScatterX],
        y: b.onchainScore,
        archetype: b.archetype,
        bqi: b.builderQualityIndex,
        fill: ARCHETYPE_COLORS[b.archetype] || "#94a3b8",
      }));
  }, [intelligence, dimScatterX]);

  const sparklineMap = useMemo(() => {
    const map = new Map<number, number[]>();
    if (!leaderboardForSparklines) return map;
    leaderboardForSparklines.forEach(e => map.set(e.builder.id, e.scoreHistory7d ?? []));
    return map;
  }, [leaderboardForSparklines]);

  const velocityLeaderboard = useMemo(() => {
    if (!intelligence?.scoreDistribution) return [];
    const getSortVal = (b: typeof intelligence.scoreDistribution[0]) => {
      if (velocityMetric === "engagement") return b.twitterEngagementRate;
      if (velocityMetric === "github30d") return b.github30dContributions;
      return b.twitterLikeVelocity;
    };
    return [...intelligence.scoreDistribution]
      .filter(b => getSortVal(b) > 0)
      .sort((a, b) => getSortVal(b) - getSortVal(a))
      .slice(0, 15);
  }, [intelligence, velocityMetric]);

  const modelWeightHistory = useMemo(() => {
    const history = adminCalibrationHistory ?? intelligenceModels?.calibrationHistory ?? [];
    if (!history.length) return [];
    return [...history]
      .reverse()
      .map(c => ({
        runAt: new Date(c.runAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        code: c.bqiWeights.code,
        social: c.bqiWeights.social,
        onchain: c.bqiWeights.onchain,
        verification: c.bqiWeights.verification,
        ecosystem: c.bqiWeights.ecosystem,
        popSize: c.populationSize,
      }));
  }, [adminCalibrationHistory, intelligenceModels]);

  const sections = [
    { id: "builders", label: "Builders", icon: Users },
    { id: "radar", label: "Rising Stars", icon: Radar },
    { id: "scouting", label: "Scouting", icon: Zap },
    { id: "hidden", label: "Hidden Potential", icon: Filter },
    { id: "revenue", label: "Revenue", icon: BarChart3 },
    { id: "snapshots", label: "Snapshots", icon: Camera },
    { id: "model", label: "Model Analytics", icon: Brain },
    { id: "methodology", label: "Methodology", icon: BookOpen },
  ];

  return (
    <div className="space-y-4">
      {!hideNav && (
        <>
          <div className="flex items-center gap-2 mb-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Analytics Intelligence</h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="panel-analytics-summary">
            <AnalyticsStatCard label="Total Builders" value={String(intelligence?.totalBuilders ?? 0)} testId="stat-analytics-builders" />
            <AnalyticsStatCard label="Avg BQI" value={intelligence ? String(intelligence.avgBqi) : "—"} testId="stat-analytics-bqi" />
            <AnalyticsStatCard label="Conversion" value={intelligence ? `${intelligence.conversionRate.toFixed(1)}%` : "—"} testId="stat-analytics-conversion" />
            <AnalyticsStatCard label="Top Archetype" value={intelligence?.archetypeDistribution?.[0]?.name ?? "—"} sub={intelligence?.archetypeDistribution?.[0] ? `${intelligence.archetypeDistribution[0].percent.toFixed(0)}%` : undefined} testId="stat-analytics-archetype" />
          </div>

          <div className="flex gap-1 border-b border-foreground/10 overflow-x-auto" data-testid="nav-analytics-tabs">
            {sections.map(s => (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={`flex items-center gap-1.5 px-3 py-2.5 font-mono text-xs uppercase tracking-[0.1em] transition-colors border-b-2 whitespace-nowrap ${
                  activeSection === s.id
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
                data-testid={`tab-analytics-${s.id}`}
              >
                <s.icon className="h-3.5 w-3.5" />
                {s.label}
              </button>
            ))}
          </div>
        </>
      )}

      {activeSection === "builders" && (
        <div className="space-y-6" data-testid="section-analytics-builders">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            <AnalyticsStatCard label="Total Builders" value={String(intelligence?.totalBuilders ?? 0)} testId="stat-total-builders" />
            <AnalyticsStatCard label="With Tokens" value={String(intelligence?.totalWinners ?? 0)} testId="stat-with-tokens" />
            <AnalyticsStatCard label="Conversion" value={intelligence ? `${intelligence.conversionRate.toFixed(1)}%` : "—"} testId="stat-builder-conversion" />
            <AnalyticsStatCard label="Avg Score" value={intelligence ? intelligence.avgScore.toFixed(0) : "—"} testId="stat-builder-avg" />
            <AnalyticsStatCard label="Avg BQI" value={intelligence ? String(intelligence.avgBqi) : "—"} testId="stat-avg-bqi" />
            <AnalyticsStatCard label="Avg Predictive" value={intelligence ? String(intelligence.avgPredictiveScore) : "—"} testId="stat-avg-predictive" />
          </div>

          {builderScoreScatter.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Builder Score vs Token Volume — scores drive conviction unit pricing in the global pool" />
              <div className="flex flex-wrap gap-3 mb-2 px-1">
                {Object.entries(ARCHETYPE_COLORS).map(([name, color]) => (
                  <span key={name} className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                    <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: color }} />
                    {name}
                  </span>
                ))}
              </div>
              <div className="h-72" data-testid="chart-builder-scatter">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 20, bottom: 25, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} />
                    <XAxis type="number" dataKey="score" name="Score" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} domain={[0, 100]} tickCount={6} label={{ value: "Builder Score", position: "insideBottom", offset: -15, fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis type="number" dataKey="tokenVolume" name="24h Volume" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={(v: number) => v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`} label={{ value: "Token 24h Volume", angle: -90, position: "insideLeft", offset: 5, fontSize: 10, fill: "var(--color-muted-foreground)" }} width={65} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as typeof builderScoreScatter[0];
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-3 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                          <p className="font-medium text-sm">{d?.name}</p>
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: d?.fill }} />
                            <span className="text-muted-foreground">{d?.archetype}</span>
                          </div>
                          <p className="text-muted-foreground">Score: <span className="text-foreground">{d?.score}</span> | BQI: <span className="text-foreground">{d?.bqi}</span> | Predictive: <span className="text-foreground">{d?.predictive}</span></p>
                          <p className="text-muted-foreground">24h Volume: <span className="text-foreground">{d?.tokenVolume != null && d.tokenVolume > 0 ? `$${d.tokenVolume.toLocaleString()}` : "No token"}</span></p>
                        </div>
                      );
                    }} />
                    <Scatter data={builderScoreScatter} name="Builders">
                      {builderScoreScatter.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} opacity={0.85} />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.archetypeDistribution && intelligence.archetypeDistribution.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Builder Archetype Distribution (shape)" />
                <div className="h-72" data-testid="chart-archetype-pie">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={intelligence.archetypeDistribution} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={85} paddingAngle={2} label={({ name, count, percent }) => `${name} (${count}) ${(percent * 100).toFixed(0)}%`} labelLine={true} fontSize={10}>
                        {intelligence.archetypeDistribution.map((entry, i) => (
                          <Cell key={i} fill={entry.color} stroke="var(--color-background)" strokeWidth={2} />
                        ))}
                      </Pie>
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as typeof intelligence.archetypeDistribution[0];
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-3 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium text-sm">{d?.name}</p>
                            <p className="text-muted-foreground">{d?.count} builders ({d?.percent.toFixed(1)}%)</p>
                          </div>
                        );
                      }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </AnalyticsChartCard>

              {intelligence.domainDistribution && intelligence.domainDistribution.length > 0 ? (
                <AnalyticsChartCard>
                  <AnalyticsChartLabel text="Builder Domain Distribution" />
                  <div className="h-72" data-testid="chart-domain-pie">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={intelligence.domainDistribution} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={85} paddingAngle={2} label={({ name, count, percent }) => `${name} (${count}) ${(percent * 100).toFixed(0)}%`} labelLine={true} fontSize={10}>
                          {intelligence.domainDistribution.map((entry, i) => (
                            <Cell key={i} fill={entry.color} stroke="var(--color-background)" strokeWidth={2} />
                          ))}
                        </Pie>
                        <Tooltip content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0]?.payload as NonNullable<typeof intelligence.domainDistribution>[0];
                          return (
                            <div className="bg-background/95 border border-foreground/10 p-3 text-xs font-mono shadow-lg backdrop-blur-sm">
                              <p className="font-medium text-sm">{d?.name}</p>
                              <p className="text-muted-foreground">{d?.count} builders ({d?.percent.toFixed(1)}%)</p>
                            </div>
                          );
                        }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </AnalyticsChartCard>
              ) : intelligence.archetypeRadar.length > 0 && (
                <AnalyticsChartCard>
                  <AnalyticsChartLabel text="Archetype Profiles — avg dimension scores" />
                  <div className="h-64" data-testid="chart-archetype-radar">
                    <ResponsiveContainer width="100%" height="100%">
                      <RechartsRadarChart cx="50%" cy="50%" outerRadius={80} data={[
                        { dimension: "Code", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.code])) },
                        { dimension: "Social", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.social])) },
                        { dimension: "Onchain", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.onchain])) },
                        { dimension: "Verify", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.verification])) },
                      ]}>
                        <PolarGrid stroke="var(--color-muted-foreground)" opacity={0.15} />
                        <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                        <PolarRadiusAxis tick={{ fontSize: 8, fill: "var(--color-muted-foreground)" }} domain={[0, 100]} />
                        {intelligence.archetypeRadar.map(a => (
                          <RechartsRadar key={a.archetype} name={a.archetype} dataKey={a.archetype} stroke={a.color} fill={a.color} fillOpacity={0.15} />
                        ))}
                        <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                        <Tooltip contentStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                      </RechartsRadarChart>
                    </ResponsiveContainer>
                  </div>
                </AnalyticsChartCard>
              )}
            </div>
          )}

          {credentialHeatData.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Credential-to-Success Correlation (success = token launched)" />
              <div className="h-80" data-testid="chart-credential-heatmap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={credentialHeatData} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={(v: number) => `${v}%`} domain={[0, 100]} />
                    <YAxis type="category" dataKey="credential" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={130} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as typeof credentialHeatData[0];
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-3 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                          <p className="font-medium text-sm">{d?.credential}</p>
                          <p className="text-muted-foreground">In successful: <span className="text-emerald-500 font-medium">{d?.successPercent.toFixed(0)}%</span></p>
                          <p className="text-muted-foreground">In non-successful: <span className="text-foreground">{d?.nonSuccessPercent.toFixed(0)}%</span></p>
                          <p className="text-muted-foreground">Lift ratio: <span className="text-foreground font-medium">{d?.liftRatio != null ? `${d.liftRatio.toFixed(1)}x` : "N/A"}</span></p>
                          <p className="text-muted-foreground">Total: {d?.totalCount} ({d?.totalPercent.toFixed(0)}%)</p>
                        </div>
                      );
                    }} />
                    <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                    <Bar dataKey="successPercent" name="In Successful %" fill="#10b981" opacity={0.85} radius={[0, 3, 3, 0]} />
                    <Bar dataKey="nonSuccessPercent" name="In Non-Successful %" fill="#94a3b8" opacity={0.5} radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.scoreHistogram && intelligence.scoreHistogram.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Builder Score Distribution (from scouted projects)" />
              <div className="h-56" data-testid="chart-builder-score-hist">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={intelligence.scoreHistogram} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} horizontal />
                    <XAxis dataKey="range" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} allowDecimals={false} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Bar dataKey="count" name="Projects" fill="#8b5cf6" opacity={0.85} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.credentialDepth && intelligence.credentialDepth.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Credential Depth — median values for builders with vs without tokens" />
              <div className="h-80" data-testid="chart-credential-depth">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={intelligence.credentialDepth} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={(v: number) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} />
                    <YAxis type="category" dataKey="credential" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={130} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as { credential: string; successMedian: number; nonSuccessMedian: number; successP75: number; nonSuccessP75: number; successCount: number; nonSuccessCount: number };
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-3 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                          <p className="font-medium text-sm">{d?.credential}</p>
                          <p className="text-muted-foreground">With token median: <span className="text-emerald-500 font-medium">{d?.successMedian.toLocaleString()}</span> (n={d?.successCount})</p>
                          <p className="text-muted-foreground">Without token median: <span className="text-foreground">{d?.nonSuccessMedian.toLocaleString()}</span> (n={d?.nonSuccessCount})</p>
                          <p className="text-muted-foreground">P75: {d?.successP75.toLocaleString()} / {d?.nonSuccessP75.toLocaleString()}</p>
                        </div>
                      );
                    }} />
                    <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                    <Bar dataKey="successMedian" name="With Token (median)" fill="#10b981" opacity={0.85} radius={[0, 3, 3, 0]} />
                    <Bar dataKey="nonSuccessMedian" name="Without Token (median)" fill="#94a3b8" opacity={0.5} radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.correlationMatrix && intelligence.correlationLabels && intelligence.correlationLabels.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Cross-Credential Correlation Matrix (Pearson r)" />
              <div className="overflow-x-auto" data-testid="chart-correlation-matrix">
                <table className="w-full font-mono text-[10px]">
                  <thead>
                    <tr>
                      <th className="py-1.5 px-1 text-left text-muted-foreground/60" />
                      {intelligence.correlationLabels.map(l => (
                        <th key={l} className="py-1.5 px-1 text-center text-muted-foreground/60 whitespace-nowrap" style={{ writingMode: "vertical-lr", transform: "rotate(180deg)", maxHeight: 80 }}>{l}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {intelligence.correlationLabels.map(row => (
                      <tr key={row}>
                        <td className="py-1 px-1 text-muted-foreground/60 whitespace-nowrap">{row}</td>
                        {intelligence.correlationLabels.map(col => {
                          const cell = intelligence.correlationMatrix.find(c => c.row === row && c.col === col);
                          const v = cell?.value ?? 0;
                          const abs = Math.abs(v);
                          const bg = v === 1 ? "rgba(59,130,246,0.3)" :
                            v > 0 ? `rgba(16,185,129,${abs * 0.6})` :
                            v < 0 ? `rgba(239,68,68,${abs * 0.6})` : "transparent";
                          return (
                            <td key={col} className="py-1 px-1 text-center" style={{ backgroundColor: bg, minWidth: 32 }} title={`${row} vs ${col}: ${v}`}>
                              {row === col ? "1" : v.toFixed(2)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "radar" && (
        <div className="space-y-6" data-testid="section-analytics-radar">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Rising Stars" value={String(talentRadar?.risingStars?.length ?? 0)} sub="Flagged as high potential" testId="stat-radar-count" />
            <AnalyticsStatCard label="Avg Radar Score" value={talentRadar?.risingStars?.length ? (talentRadar.risingStars.reduce((s, r) => s + r.radarScore, 0) / talentRadar.risingStars.length).toFixed(0) : "—"} testId="stat-radar-avg" />
            <AnalyticsStatCard label="High Confidence" value={String(talentRadar?.risingStars?.filter(r => r.confidence === "high").length ?? 0)} testId="stat-radar-high-conf" />
            <AnalyticsStatCard label="New (<7 days)" value={String(talentRadar?.risingStars?.filter(r => r.daysSinceFirstSeen <= 7).length ?? 0)} testId="stat-radar-new" />
          </div>

          {talentRadar?.risingStars && talentRadar.risingStars.length > 0 && (
            <>
              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Rising Stars — Radar Score Breakdown" />
                <div className="h-80" data-testid="chart-radar-scores">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={talentRadar.risingStars.slice(0, 15)} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickCount={6} />
                      <YAxis type="category" dataKey="builderName" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={130} />
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as TalentRadarStarItem;
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-3 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                            <p className="font-medium text-sm">{d?.builderName}</p>
                            <p className="text-muted-foreground">Radar Score: <span className="text-emerald-500 font-medium">{d?.radarScore}</span></p>
                            <p className="text-muted-foreground">Confidence: <span className="text-foreground">{d?.confidence} ({d?.confidencePercent}%)</span></p>
                            <p className="text-muted-foreground">Strength: {d?.components.currentStrength} | Momentum: {d?.components.trajectoryMomentum}</p>
                          </div>
                        );
                      }} />
                      <Bar dataKey="radarScore" name="Radar Score" fill="#10b981" opacity={0.85} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AnalyticsChartCard>

              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Rising Stars Detail" />
                <div className="overflow-x-auto" data-testid="table-rising-stars">
                  <table className="w-full font-mono text-xs">
                    <thead>
                      <tr className="border-b border-foreground/10">
                        <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Radar</th>
                        <th className="text-center py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Confidence</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Strength</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Momentum</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Signal</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Days</th>
                        <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Top Signals</th>
                      </tr>
                    </thead>
                    <tbody>
                      {talentRadar.risingStars.map((star, i) => (
                        <tr key={star.builderId} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-radar-${i}`}>
                          <td className="py-2">
                            <span className="font-medium">{star.builderName}</span>
                            {star.twitterHandle && <span className="text-muted-foreground/50 ml-1.5">@{star.twitterHandle}</span>}
                          </td>
                          <td className="py-2 text-right">
                            <span className={`font-semibold ${star.radarScore >= 80 ? "text-green-400" : star.radarScore >= 65 ? "text-green-500" : "text-amber-500"}`}>
                              {star.radarScore}
                            </span>
                          </td>
                          <td className="py-2 text-center">
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded ${
                              star.confidence === "high" ? "bg-green-500/15 text-green-400" :
                              star.confidence === "medium" ? "bg-amber-500/15 text-amber-400" :
                              "bg-muted-foreground/10 text-muted-foreground"
                            }`}>
                              {star.confidence} ({star.confidencePercent}%)
                            </span>
                          </td>
                          <td className="py-2 text-right text-muted-foreground">{star.components.currentStrength}</td>
                          <td className="py-2 text-right">
                            <span className={star.components.trajectoryMomentum >= 50 ? "text-green-500" : "text-muted-foreground"}>
                              {star.components.trajectoryMomentum}
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            <span className={star.components.earlySignalScore >= 50 ? "text-green-500" : "text-muted-foreground"}>
                              {star.components.earlySignalScore}
                            </span>
                          </td>
                          <td className="py-2 text-right text-muted-foreground">{star.daysSinceFirstSeen}d</td>
                          <td className="py-2 text-left max-w-[200px]">
                            <div className="flex flex-wrap gap-1">
                              {star.topFactors.slice(0, 2).map((f, fi) => (
                                <span key={fi} className="inline-block px-1.5 py-0.5 text-[9px] bg-primary/10 text-primary rounded">
                                  {f}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </AnalyticsChartCard>

              <AnalyticsChartCard>
                <AnalyticsChartLabel text="Score Components — Strength vs Momentum" />
                <div className="h-64" data-testid="chart-radar-scatter">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis type="number" dataKey="components.currentStrength" name="Strength" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} label={{ value: "Current Strength", position: "insideBottom", offset: -5, fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis type="number" dataKey="components.trajectoryMomentum" name="Momentum" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} label={{ value: "Trajectory Momentum", angle: -90, position: "insideLeft", fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as TalentRadarStarItem;
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium">{d?.builderName}</p>
                            <p className="text-muted-foreground">Radar: {d?.radarScore} | Confidence: {d?.confidence}</p>
                            <p className="text-muted-foreground">Strength: {d?.components.currentStrength} | Momentum: {d?.components.trajectoryMomentum}</p>
                          </div>
                        );
                      }} />
                      <Scatter data={talentRadar.risingStars} name="Rising Stars">
                        {talentRadar.risingStars.map((star, i) => (
                          <Cell key={i} fill={star.confidence === "high" ? "#10b981" : star.confidence === "medium" ? "#f59e0b" : "#94a3b8"} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </AnalyticsChartCard>
            </>
          )}

          {(!talentRadar?.risingStars || talentRadar.risingStars.length === 0) && (
            <AnalyticsChartCard>
              <div className="py-12 text-center">
                <Radar className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
                <p className="font-mono text-sm text-muted-foreground/60">No rising stars detected yet</p>
                <p className="font-mono text-xs text-muted-foreground/40 mt-1">Talent Radar scores are computed from builder credential snapshots over time.</p>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "scouting" && (
        <div className="space-y-6" data-testid="section-analytics-scouting">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Total Scouted" value={String(scouts.length)} testId="stat-total-scouted" />
            <AnalyticsStatCard label="Graduated" value={String(intelligence?.totalWinners ?? 0)} testId="stat-graduated" />
            <AnalyticsStatCard label="Conversion Rate" value={scouts.length > 0 ? `${((intelligence?.totalWinners ?? 0) / scouts.length * 100).toFixed(1)}%` : "—"} testId="stat-conversion" />
            <AnalyticsStatCard label="Avg Score" value={scouts.length > 0 ? (scouts.reduce((s, sc) => s + sc.score, 0) / scouts.length).toFixed(0) : "—"} testId="stat-avg-score" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Pipeline Status Breakdown" />
              <div className="h-60" data-testid="chart-status-pie">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={scoutStatusData} cx="50%" cy="50%" innerRadius={45} outerRadius={80} paddingAngle={3} dataKey="value" nameKey="name" label={({ name, value, percent }) => `${name} (${value}) ${(percent * 100).toFixed(0)}%`} fontSize={10}>
                      {scoutStatusData.map((_, i) => (
                        <Cell key={i} fill={ANALYTICS_COLORS[i % ANALYTICS_COLORS.length]} stroke="var(--color-background)" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip content={<AnalyticsTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>

            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Score Distribution" />
              <div className="h-60" data-testid="chart-score-dist">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoutScoreDistribution} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} />
                    <XAxis dataKey="range" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} allowDecimals={false} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Bar dataKey="count" name="Projects" fill="#10b981" opacity={0.85} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          </div>

          <AnalyticsChartCard>
            <AnalyticsChartLabel text="Builder Pipeline Funnel — scouted to conviction market participant" />
            <div className="h-56" data-testid="chart-funnel">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pipelineFunnel} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={90} />
                  <Tooltip content={<AnalyticsTooltip />} />
                  <Bar dataKey="count" name="Count" radius={[0, 4, 4, 0]}>
                    {pipelineFunnel.map((_, i) => (
                      <Cell key={i} fill={ANALYTICS_COLORS[i]} opacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>
        </div>
      )}

      {activeSection === "hidden" && (
        <div className="space-y-6" data-testid="section-analytics-hidden">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <AnalyticsStatCard label="High-Score No Token" value={String(intelligence?.hiddenPotential?.length ?? 0)} sub="Score ≥ 50, no token or scout" testId="stat-hidden-count" />
            <AnalyticsStatCard label="Below Threshold" value={String(intelligence?.highEngagementBelowThreshold?.length ?? 0)} sub="Score 40-69, still evaluating" testId="stat-below-threshold" />
            <AnalyticsStatCard label="Verified Not Scouted" value={String(intelligence?.highCredentialMissing?.length ?? 0)} sub="Human verified, not in pipeline" testId="stat-verified-missing" />
          </div>

          {intelligence?.hiddenPotential && intelligence.hiddenPotential.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="High-Score Builders Without Tokens" />
              <div className="flex flex-wrap items-center gap-3 mb-3 px-1">
                <label className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                  Min BQI:
                  <input type="number" min={0} max={100} value={hiddenMinBqi} onChange={e => setHiddenMinBqi(Number(e.target.value) || 0)} className="w-14 bg-foreground/5 border border-foreground/10 rounded px-1.5 py-0.5 text-[10px] font-mono" data-testid="input-hidden-min-bqi" />
                </label>
                <label className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                  Archetype:
                  <select value={hiddenArchetypeFilter} onChange={e => setHiddenArchetypeFilter(e.target.value)} className="bg-foreground/5 border border-foreground/10 rounded px-1.5 py-0.5 text-[10px] font-mono" data-testid="select-hidden-archetype">
                    <option value="all">All</option>
                    {Object.keys(ARCHETYPE_COLORS).map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </label>
                <span className="text-[10px] font-mono text-muted-foreground/60">{filteredHiddenPotential.length} results</span>
              </div>
              <div className="overflow-x-auto" data-testid="table-hidden-potential">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px] cursor-pointer select-none" onClick={() => { if (hiddenSortField === "predictive") setHiddenSortAsc(!hiddenSortAsc); else { setHiddenSortField("predictive"); setHiddenSortAsc(false); } }} data-testid="sort-predictive">Pred {hiddenSortField === "predictive" ? (hiddenSortAsc ? "\u25B2" : "\u25BC") : ""}</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px] cursor-pointer select-none" onClick={() => { if (hiddenSortField === "bqi") setHiddenSortAsc(!hiddenSortAsc); else { setHiddenSortField("bqi"); setHiddenSortAsc(false); } }} data-testid="sort-bqi">BQI {hiddenSortField === "bqi" ? (hiddenSortAsc ? "\u25B2" : "\u25BC") : ""}</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px] cursor-pointer select-none" onClick={() => { if (hiddenSortField === "score") setHiddenSortAsc(!hiddenSortAsc); else { setHiddenSortField("score"); setHiddenSortAsc(false); } }} data-testid="sort-score">Score {hiddenSortField === "score" ? (hiddenSortAsc ? "\u25B2" : "\u25BC") : ""}</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Archetype</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Role</th>
                      <th className="text-center py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Verified</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">GH Contribs</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">GH Stars</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">FC Followers</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Contracts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHiddenPotential.map((b) => (
                      <HiddenPotentialRow key={b.id} builder={b} isAdmin={isUserAdmin} />
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.highEngagementBelowThreshold && intelligence.highEngagementBelowThreshold.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="High-Engagement Projects Below Threshold" />
              <div className="overflow-x-auto" data-testid="table-below-threshold">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Project</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Author</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Score</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {intelligence.highEngagementBelowThreshold.map((s, i) => (
                      <tr key={i} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-below-${i}`}>
                        <td className="py-2 font-medium">{s.project}</td>
                        <td className="py-2 text-muted-foreground">@{s.author}</td>
                        <td className="py-2 text-right text-amber-500 font-medium">{s.score}</td>
                        <td className="py-2 text-muted-foreground">{s.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.highCredentialMissing && intelligence.highCredentialMissing.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Verified Builders Missing from Pipeline" />
              <div className="overflow-x-auto" data-testid="table-verified-missing">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Score</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Role</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Twitter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {intelligence.highCredentialMissing.map((b, i) => (
                      <tr key={i} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-missing-${i}`}>
                        <td className="py-2 font-medium">{b.name}</td>
                        <td className="py-2 text-right font-medium">{b.score}</td>
                        <td className="py-2 text-muted-foreground">{b.mainRole || "—"}</td>
                        <td className="py-2 text-muted-foreground">{b.twitterHandle ? `@${b.twitterHandle}` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "revenue" && (
        <div className="space-y-6" data-testid="section-analytics-revenue">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Daily Builder Revenue" value={formatUsd(builderRevenue?.totalDailyRevenue)} testId="stat-daily-revenue" />
            <AnalyticsStatCard label="Annualized Revenue" value={formatUsd(builderRevenue?.totalAnnualizedRevenue)} testId="stat-annual-revenue" />
            <AnalyticsStatCard label="SCOUT Daily Fees" value={formatUsd(builderRevenue?.scoutEcosystemDailyFees)} testId="stat-scout-fees" />
            <AnalyticsStatCard label="Builder Share" value={builderRevenue ? `${(builderRevenue.builderFeeShare * 100).toFixed(0)}%` : "—"} testId="stat-builder-share" />
          </div>

          {revenueBarData.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Daily Revenue by Builder Token — fees from global pool locks" />
              <div className="h-64" data-testid="chart-revenue-bars">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                    <Bar dataKey="daily" fill="#10b981" opacity={0.8} name="Daily Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {feeChartData.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Cumulative Fee Revenue (SCOUT)" />
              <div className="h-56" data-testid="chart-cumulative-fees">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={feeChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Area type="monotone" dataKey="cumulativeFees" stroke="#10b981" fill="#10b981" fillOpacity={0.15} strokeWidth={2} name="Cumulative Fees" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {builderRevenue && builderRevenue.builders.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Builder Revenue Detail" />
              <div className="overflow-x-auto" data-testid="table-builder-revenue">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder Token</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Vol 24h</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Daily Rev</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Annual Rev</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Liquidity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {builderRevenue.builders.map((b, i) => (
                      <tr key={b.tokenAddress} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-revenue-${i}`}>
                        <td className="py-2 font-medium">${b.ticker} <span className="text-muted-foreground/50 font-normal">{b.name}</span></td>
                        <td className="py-2 text-right">{formatUsd(b.volume24h)}</td>
                        <td className="py-2 text-right text-green-500">{formatUsd(b.dailyRevenue)}</td>
                        <td className="py-2 text-right">{formatUsd(b.annualizedRevenue)}</td>
                        <td className="py-2 text-right">{formatUsd(b.liquidityUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "snapshots" && (
        <div className="space-y-6" data-testid="section-analytics-snapshots">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Total Snapshots" value={formatAnalyticsNum(snapshotStats?.totalSnapshots ?? 0)} testId="stat-total-snapshots" />
            <AnalyticsStatCard label="Builders Tracked" value={formatAnalyticsNum(snapshotStats?.buildersTracked ?? 0)} testId="stat-builders-tracked" />
            <AnalyticsStatCard label="First Snapshot" value={snapshotStats?.earliestSnapshot ? formatShortDate(snapshotStats.earliestSnapshot) : "—"} testId="stat-earliest-snapshot" />
            <AnalyticsStatCard label="Latest Snapshot" value={snapshotStats?.latestSnapshot ? formatShortDate(snapshotStats.latestSnapshot) : "—"} testId="stat-latest-snapshot" />
          </div>

          <AnalyticsChartCard>
            <AnalyticsChartLabel text="Snapshot Coverage" />
            <div className="font-mono text-xs text-muted-foreground space-y-2">
              <p>Builder snapshots capture daily longitudinal data for all active builders.</p>
              <p>Each snapshot records: Talent Protocol score, rank, credentials (GitHub, onchain, Farcaster), traction level, and human verification status.</p>
              <p>Snapshots use change detection — a new row is only stored when builder data has actually changed, keeping storage efficient.</p>
              {snapshotStats && snapshotStats.totalSnapshots > 0 && snapshotStats.buildersTracked > 0 && (
                <p className="text-foreground/80 mt-3">
                  Average {(snapshotStats.totalSnapshots / snapshotStats.buildersTracked).toFixed(1)} snapshots per builder tracked.
                </p>
              )}
            </div>
          </AnalyticsChartCard>
        </div>
      )}

      {activeSection === "model" && (
        <div className="space-y-6" data-testid="section-analytics-model">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AnalyticsStatCard label="Population" value={intelligenceModels?.calibrationHistory?.[0]?.populationSize != null ? String(intelligenceModels.calibrationHistory[0].populationSize) : String(intelligence?.totalBuilders ?? 0)} sub="builders in model" testId="stat-model-population" />
            <AnalyticsStatCard label="Calibration Runs" value={String(intelligenceModels?.calibrationHistory?.length ?? 0)} sub="last 10 stored" testId="stat-model-runs" />
            <AnalyticsStatCard label="Signal Fields" value="15" sub="tracked credential signals" testId="stat-model-signals" />
            <AnalyticsStatCard label="Last Calibrated" value={intelligenceModels?.calibrationLastUpdatedAt ? new Date(intelligenceModels.calibrationLastUpdatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"} testId="stat-model-last" />
          </div>

          {intelligence?.signalCoverage && intelligence.signalCoverage.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Signal Coverage — % of builders with each credential populated" />
              <div className="h-96" data-testid="chart-signal-coverage">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={intelligence.signalCoverage} layout="vertical" margin={{ top: 5, right: 40, bottom: 5, left: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={(v: number) => `${v}%`} />
                    <YAxis type="category" dataKey="label" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={140} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as NonNullable<typeof intelligence.signalCoverage>[0];
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                          <p className="font-medium">{d?.label}</p>
                          <p className="text-muted-foreground">{d?.count} builders ({d?.percent}%)</p>
                        </div>
                      );
                    }} />
                    <Bar dataKey="percent" name="Coverage %" radius={[0, 3, 3, 0]}>
                      {intelligence.signalCoverage.map((entry, i) => (
                        <Cell key={i} fill={entry.percent >= 60 ? "#10b981" : entry.percent >= 30 ? "#f59e0b" : "#94a3b8"} opacity={0.85} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {dimScatterData.length > 0 && (
            <AnalyticsChartCard>
              <div className="flex items-center justify-between mb-2">
                <AnalyticsChartLabel text={`BQI Dimension Scatter — ${dimScatterX === "codeScore" ? "Code" : "Social"} vs Onchain`} />
                <div className="flex gap-1">
                  <button
                    onClick={() => setDimScatterX("codeScore")}
                    className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${dimScatterX === "codeScore" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                    data-testid="btn-scatter-code"
                  >Code</button>
                  <button
                    onClick={() => setDimScatterX("socialScore")}
                    className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${dimScatterX === "socialScore" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                    data-testid="btn-scatter-social"
                  >Social</button>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 mb-2 px-1">
                {Object.entries(ARCHETYPE_COLORS).map(([name, color]) => (
                  <span key={name} className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                    <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: color }} />
                    {name}
                  </span>
                ))}
              </div>
              <div className="h-72" data-testid="chart-dimension-scatter">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 20, bottom: 25, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} />
                    <XAxis type="number" dataKey="x" name={dimScatterX === "codeScore" ? "Code Score" : "Social Score"} domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} label={{ value: dimScatterX === "codeScore" ? "Code Score" : "Social Score", position: "insideBottom", offset: -15, fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis type="number" dataKey="y" name="Onchain Score" domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} label={{ value: "Onchain Score", angle: -90, position: "insideLeft", fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <ReferenceLine x={50} stroke="var(--color-muted-foreground)" strokeDasharray="4 4" opacity={0.3} />
                    <ReferenceLine y={50} stroke="var(--color-muted-foreground)" strokeDasharray="4 4" opacity={0.3} />
                    <Tooltip content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as typeof dimScatterData[0];
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                          <p className="font-medium text-sm">{d?.name}</p>
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: d?.fill }} />
                            <span className="text-muted-foreground">{d?.archetype}</span>
                          </div>
                          <p className="text-muted-foreground">{dimScatterX === "codeScore" ? "Code" : "Social"}: <span className="text-foreground">{d?.x}</span> | Onchain: <span className="text-foreground">{d?.y}</span> | BQI: <span className="text-foreground">{d?.bqi}</span></p>
                        </div>
                      );
                    }} />
                    <Scatter data={dimScatterData} name="Builders">
                      {dimScatterData.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} opacity={0.75} />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </AnalyticsChartCard>
          )}

          {velocityLeaderboard.length > 0 && (
            <AnalyticsChartCard>
              <div className="flex items-center justify-between gap-3 mb-1">
                <AnalyticsChartLabel text="Velocity Leaderboard — top builders by signal" />
                <div className="flex gap-1 font-mono text-[10px]" data-testid="toggle-velocity-metric">
                  {(["velocity", "engagement", "github30d"] as const).map(m => (
                    <button
                      key={m}
                      onClick={() => setVelocityMetric(m)}
                      data-testid={`btn-velocity-metric-${m}`}
                      className={`px-2 py-0.5 rounded border transition-colors ${velocityMetric === m ? "border-emerald-500 text-emerald-400 bg-emerald-500/10" : "border-foreground/10 text-muted-foreground hover:border-foreground/25"}`}
                    >
                      {m === "velocity" ? "Like Vel." : m === "engagement" ? "Engagement" : "GH 30d"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto" data-testid="table-velocity-leaderboard">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-foreground/10">
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">#</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Builder</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">
                        {velocityMetric === "velocity" ? "Like Velocity" : velocityMetric === "engagement" ? "Eng. Rate" : "GH 30d Contribs"}
                      </th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">BQI</th>
                      <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Archetype</th>
                      <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">7d Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {velocityLeaderboard.map((b, i) => {
                      const metricVal = velocityMetric === "engagement" ? b.twitterEngagementRate : velocityMetric === "github30d" ? b.github30dContributions : b.twitterLikeVelocity;
                      const isHigh = velocityMetric === "engagement" ? metricVal >= 3 : velocityMetric === "github30d" ? metricVal >= 100 : metricVal >= 100;
                      const isMid = velocityMetric === "engagement" ? metricVal >= 1 : velocityMetric === "github30d" ? metricVal >= 20 : metricVal >= 20;
                      const sparkValues = sparklineMap.get(b.id) ?? [];
                      return (
                        <tr key={b.id} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-velocity-${i}`}>
                          <td className="py-2 text-muted-foreground/50">{i + 1}</td>
                          <td className="py-2 font-medium max-w-[140px]">
                            <Link href={`/builder/${b.id}`} className="hover:text-emerald-400 transition-colors truncate block" data-testid={`link-velocity-${b.id}`}>{b.name}</Link>
                            {b.twitterHandle && <span className="text-muted-foreground/50 text-[10px]">@{b.twitterHandle}</span>}
                          </td>
                          <td className="py-2 text-right">
                            <span className={`font-medium ${isHigh ? "text-green-400" : isMid ? "text-amber-400" : "text-foreground"}`}>
                              {velocityMetric === "engagement" ? `${metricVal.toFixed(2)}%` : metricVal.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2 text-right font-medium">{b.builderQualityIndex}</td>
                          <td className="py-2">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: ARCHETYPE_COLORS[b.archetype] || "#94a3b8" }} />
                              <span className="text-muted-foreground text-[10px] truncate">{b.archetype}</span>
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            <MiniSparkline values={sparkValues} color={ARCHETYPE_COLORS[b.archetype] || "#10b981"} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.scoreDistribution && intelligence.scoreDistribution.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Score Trajectory — BQI over last 90 days (top 5 builders by BQI)" />
              <ScoreTrajectoryCard
                builders={[...intelligence.scoreDistribution]
                  .sort((a, b) => b.builderQualityIndex - a.builderQualityIndex)
                  .slice(0, 5)
                  .map(b => ({ id: b.id, name: b.name, bqi: b.builderQualityIndex }))}
              />
            </AnalyticsChartCard>
          )}

          {modelWeightHistory.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Model Weight History — BQI dimension weights across calibration runs" />
              <div className="h-64" data-testid="chart-model-weight-history">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={modelWeightHistory} margin={{ top: 5, right: 10, bottom: 20, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.08} />
                    <XAxis dataKey="runAt" tick={{ fontSize: 9, fill: "var(--color-muted-foreground)" }} angle={-30} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={(v: number) => `${v.toFixed(0)}%`} domain={[0, 100]} />
                    <Tooltip content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                          <p className="text-muted-foreground text-[10px]">{label}</p>
                          {payload.map((p, i) => (
                            <p key={i} style={{ color: p.color }}>{p.name}: <span className="font-medium">{typeof p.value === "number" ? p.value.toFixed(1) : p.value}%</span></p>
                          ))}
                        </div>
                      );
                    }} />
                    <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                    <Bar dataKey="code" name="Code" fill="#3b82f6" opacity={0.85} />
                    <Bar dataKey="social" name="Social" fill="#10b981" opacity={0.85} />
                    <Bar dataKey="onchain" name="Onchain" fill="#8b5cf6" opacity={0.85} />
                    <Bar dataKey="verification" name="Verify" fill="#f59e0b" opacity={0.85} />
                    <Bar dataKey="ecosystem" name="Ecosystem" fill="#ef4444" opacity={0.85} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1">
                {modelWeightHistory.slice(-1).map((run, i) => (
                  <div key={i} className="flex flex-wrap gap-3 font-mono text-[10px] text-muted-foreground">
                    <span>Latest weights:</span>
                    <span className="text-blue-400">Code {run.code.toFixed(1)}%</span>
                    <span className="text-emerald-400">Social {run.social.toFixed(1)}%</span>
                    <span className="text-violet-400">Onchain {run.onchain.toFixed(1)}%</span>
                    <span className="text-amber-400">Verify {run.verification.toFixed(1)}%</span>
                    <span className="text-red-400">Ecosystem {run.ecosystem.toFixed(1)}%</span>
                    <span className="text-muted-foreground/50">n={run.popSize}</span>
                  </div>
                ))}
              </div>
            </AnalyticsChartCard>
          )}

          {intelligence?.correlationMatrix && intelligence.correlationLabels && intelligence.correlationLabels.length > 0 && (
            <AnalyticsChartCard>
              <AnalyticsChartLabel text="Credential Correlation Heatmap (Pearson r) — 8×8 cross-signal matrix" />
              <div className="overflow-x-auto" data-testid="chart-model-correlation-heatmap">
                <table className="font-mono text-[10px] mx-auto">
                  <thead>
                    <tr>
                      <th className="py-1.5 px-1 text-left text-muted-foreground/60" />
                      {intelligence.correlationLabels.map(l => (
                        <th key={l} className="py-1.5 px-1 text-center text-muted-foreground/60 whitespace-nowrap" style={{ writingMode: "vertical-lr", transform: "rotate(180deg)", maxHeight: 80, minWidth: 36 }}>{l}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {intelligence.correlationLabels.map(row => (
                      <tr key={row}>
                        <td className="py-1 px-1.5 text-muted-foreground/60 whitespace-nowrap pr-3">{row}</td>
                        {intelligence.correlationLabels.map(col => {
                          const cell = intelligence.correlationMatrix.find(c => c.row === row && c.col === col);
                          const v = cell?.value ?? 0;
                          const abs = Math.abs(v);
                          const bg = v === 1 ? "rgba(59,130,246,0.35)" :
                            v > 0 ? `rgba(16,185,129,${abs * 0.7})` :
                            v < 0 ? `rgba(239,68,68,${abs * 0.7})` : "transparent";
                          const textColor = abs > 0.4 ? "var(--color-foreground)" : "var(--color-muted-foreground)";
                          return (
                            <td key={col} className="py-1 px-1 text-center transition-colors" style={{ backgroundColor: bg, minWidth: 36, color: textColor }} title={`${row} × ${col}: r=${v}`}>
                              {row === col ? "1.00" : v.toFixed(2)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-center gap-4 mt-3 font-mono text-[9px] text-muted-foreground/60">
                  <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: "rgba(16,185,129,0.7)" }} /> Strong positive</span>
                  <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: "rgba(59,130,246,0.35)" }} /> Self (1.0)</span>
                  <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: "rgba(239,68,68,0.7)" }} /> Negative</span>
                </div>
              </div>
            </AnalyticsChartCard>
          )}

          {(!intelligence?.signalCoverage || intelligence.signalCoverage.length === 0) && !intelligenceModels?.calibrationHistory?.length && (
            <AnalyticsChartCard>
              <div className="py-12 text-center">
                <Brain className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
                <p className="font-mono text-sm text-muted-foreground/60">Model analytics loading…</p>
                <p className="font-mono text-xs text-muted-foreground/40 mt-1">Calibration history and signal coverage will appear once scoring has run.</p>
              </div>
            </AnalyticsChartCard>
          )}
        </div>
      )}

      {activeSection === "methodology" && (
        <ScoringMethodology />
      )}
    </div>
  );
}
