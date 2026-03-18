import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import {
  ArrowLeft, ExternalLink, Shield, Code, Globe, TrendingUp,
  TrendingDown, Users, Lock, BarChart3, Zap, Award, Star,
  Github, ChevronRight, Activity,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer,
  Tooltip, LineChart, Line, Legend,
} from "recharts";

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
    traction: Record<string, unknown> | null;
    credentials: Record<string, unknown> | null;
    discoveredAt: string;
    updatedAt: string;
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
    bqiScore: number | null;
    archetype: string | null;
    githubContributions: number | null;
    githubStars: number | null;
    onchainContractTx: number | null;
    farcasterFollowers: number | null;
  }>;
  radar: {
    radarScore: number;
    confidence: string;
    confidencePercent: number;
    highPotential: boolean;
    topFactors: string[];
    components: {
      currentStrength: number;
      trajectoryMomentum: number;
      earlySignalScore: number;
      consistencyScore: number;
    };
  } | null;
  recentActivity: Array<{
    type: string;
    description: string;
    date: string;
  }>;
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

function formatPrice(v: string | number | null | undefined): string {
  if (v == null) return "$0";
  const n = typeof v === "string" ? parseFloat(v) : v;
  if (isNaN(n)) return "$0";
  if (n < 0.0001) return `$${n.toExponential(2)}`;
  if (n < 1) return `$${n.toFixed(6)}`;
  return `$${n.toFixed(2)}`;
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

const ARCHETYPE_COLORS: Record<string, string> = {
  "Code-First": "#3b82f6",
  "Social Builder": "#f59e0b",
  "Onchain Native": "#8b5cf6",
  "Full Stack": "#10b981",
  "Emerging": "#94a3b8",
};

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
      {sub && <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">{sub}</p>}
    </div>
  );
}

export default function BuilderProfilePage() {
  const [, params] = useRoute("/builder/:id");
  const [, navigate] = useLocation();
  const builderId = params?.id;

  const { data, isLoading, error } = useQuery<BuilderProfileData>({
    queryKey: [`/api/public/builders/${builderId}/profile`],
    enabled: !!builderId,
    refetchInterval: 60000,
  });

  const { data: scoreHistory } = useQuery<MarketScoreHistoryEntry[]>({
    queryKey: [`/api/market/history/${builderId}`],
    enabled: !!builderId,
    refetchInterval: 120000,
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
      score: s.score ?? 0,
      bqi: s.bqiScore ?? 0,
      github: s.githubContributions ?? 0,
      stars: s.githubStars ?? 0,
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
      <div className="min-h-screen flex items-center justify-center bg-background" data-testid="loading-builder-profile">
        <div className="h-8 w-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4" data-testid="error-builder-profile">
        <p className="font-mono text-sm text-muted-foreground">Builder not found</p>
        <button
          onClick={() => navigate("/market")}
          className="font-mono text-xs text-emerald-500 hover:text-emerald-400 flex items-center gap-1"
          data-testid="button-back-to-market"
        >
          <ArrowLeft className="h-3 w-3" /> Back to Market
        </button>
      </div>
    );
  }

  const { builder, tokens, marketStats, radar } = data;
  const latestSnapshot = data.snapshots.length > 0 ? data.snapshots[data.snapshots.length - 1] : null;
  const archetype = latestSnapshot?.archetype || "Emerging";
  const archetypeColor = ARCHETYPE_COLORS[archetype] || "#94a3b8";

  return (
    <div className="min-h-screen bg-background relative z-10">
      <div className="max-w-5xl mx-auto px-4 py-6">
        <button
          onClick={() => window.history.length > 1 ? window.history.back() : navigate("/market")}
          className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-6"
          data-testid="button-back"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        <div className={`${CHART_BG} p-6 mb-6`} data-testid="section-builder-header">
          <div className="flex items-start gap-5">
            {builder.imageUrl ? (
              <img
                src={builder.imageUrl}
                alt={builder.displayName}
                className="h-20 w-20 rounded-full object-cover border-2 border-foreground/10"
                data-testid="img-builder-avatar"
              />
            ) : (
              <div className="h-20 w-20 rounded-full bg-emerald-500/20 flex items-center justify-center font-mono text-2xl font-bold text-emerald-500">
                {builder.displayName.charAt(0)}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-mono text-xl font-bold" data-testid="text-builder-name">{builder.displayName}</h1>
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
              <div className="flex items-center gap-3 mt-3 flex-wrap">
                {builder.mainRole && (
                  <span className="font-mono text-[10px] px-2 py-0.5 bg-foreground/5 border border-foreground/10 text-muted-foreground" data-testid="text-builder-role">
                    {builder.mainRole}
                  </span>
                )}
                <span
                  className="font-mono text-[10px] px-2 py-0.5 border"
                  style={{ borderColor: archetypeColor + "40", color: archetypeColor, backgroundColor: archetypeColor + "10" }}
                  data-testid="text-builder-archetype"
                >
                  {archetype}
                </span>
                {builder.tags.slice(0, 4).map((tag) => (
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
              {builder.score != null && (
                <div data-testid="text-talent-score">
                  <p className="font-mono text-3xl font-bold text-emerald-500">{builder.score}</p>
                  <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Talent Score</p>
                </div>
              )}
              {builder.rankPosition != null && (
                <p className="font-mono text-xs text-muted-foreground/50 mt-1" data-testid="text-rank">
                  Rank #{builder.rankPosition}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6" data-testid="section-score-cards">
          <div className={`${CHART_BG} p-3`}>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Talent Score</p>
            <p className="font-mono text-xl font-semibold" data-testid="text-score-talent">{builder.score ?? "—"}</p>
          </div>
          <div className={`${CHART_BG} p-3`}>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">BQI</p>
            <p className="font-mono text-xl font-semibold" data-testid="text-score-bqi">{latestSnapshot?.bqiScore ?? "—"}</p>
          </div>
          {radar && (
            <div className={`${CHART_BG} p-3`}>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Radar Score</p>
              <div className="flex items-baseline gap-2">
                <p className="font-mono text-xl font-semibold" data-testid="text-score-radar">{radar.radarScore.toFixed(0)}</p>
                <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                  radar.confidence === "high" ? "bg-green-500/10 text-green-500" :
                  radar.confidence === "medium" ? "bg-yellow-500/10 text-yellow-500" :
                  "bg-gray-500/10 text-gray-500"
                }`}>{radar.confidence}</span>
              </div>
            </div>
          )}
          {marketStats && (
            <div className={`${CHART_BG} p-3`}>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Market Score</p>
              <p className="font-mono text-xl font-semibold text-emerald-500" data-testid="text-score-market">{marketStats.normalizedScore.toFixed(1)}</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {marketChartData.length >= 2 && (
            <div data-testid="section-market-performance">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="h-4 w-4 text-primary" />
                <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Market Performance</h3>
              </div>
              <div className={`${CHART_BG} p-4`}>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">
                  Conviction Unit Price · Pool Allocation · Market Score (30d)
                </p>
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={marketChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fontFamily: "monospace", fill: "rgba(255,255,255,0.3)" }} />
                    <YAxis yAxisId="price" orientation="left" tick={{ fontSize: 10, fontFamily: "monospace", fill: "rgba(255,255,255,0.3)" }} tickFormatter={(v) => v.toFixed(2)} label={{ value: "Unit Price", angle: -90, position: "insideLeft", style: { fontSize: 9, fontFamily: "monospace", fill: "rgba(255,255,255,0.2)" } }} />
                    <YAxis yAxisId="scout" orientation="right" tick={{ fontSize: 10, fontFamily: "monospace", fill: "rgba(255,255,255,0.3)" }} tickFormatter={(v) => formatNum(v)} label={{ value: "Allocation / Score", angle: 90, position: "insideRight", style: { fontSize: 9, fontFamily: "monospace", fill: "rgba(255,255,255,0.2)" } }} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      wrapperStyle={{ fontFamily: "monospace", fontSize: 10 }}
                      iconType="line"
                      iconSize={10}
                    />
                    <Line yAxisId="price" type="monotone" dataKey="sharePrice" stroke="#10b981" strokeWidth={2} dot={false} name="Conviction Unit Price" />
                    <Line yAxisId="scout" type="monotone" dataKey="scoutLocked" stroke="#3b82f6" strokeWidth={2} dot={false} name="Pool Allocation" />
                    <Line yAxisId="scout" type="monotone" dataKey="marketScore" stroke="#f59e0b" strokeWidth={2} dot={false} name="Market Score" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {radar && (
            <div data-testid="section-radar">
              <div className="flex items-center gap-2 mb-3">
                <Zap className="h-4 w-4 text-primary" />
                <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Talent Radar</h3>
              </div>
              <div className={`${CHART_BG} p-4 space-y-4`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-2xl font-bold" data-testid="text-radar-score-large">{radar.radarScore.toFixed(0)}</p>
                    <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Predictive Score</p>
                  </div>
                  {radar.highPotential && (
                    <span className="font-mono text-[10px] px-2 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-500 uppercase">
                      High Potential
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Strength", value: radar.components.currentStrength },
                    { label: "Momentum", value: radar.components.trajectoryMomentum },
                    { label: "Early Signal", value: radar.components.earlySignalScore },
                    { label: "Consistency", value: radar.components.consistencyScore },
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
                {radar.topFactors.length > 0 && (
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground/50 uppercase mb-1.5">Key Factors</p>
                    <div className="flex flex-wrap gap-1.5">
                      {radar.topFactors.map((f) => (
                        <span key={f} className="font-mono text-[10px] px-1.5 py-0.5 bg-foreground/5 text-muted-foreground/70">
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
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
            <div className="flex items-center gap-2 mb-3">
              <Lock className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Conviction Market</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Pool Allocation</p>
                <p className="font-mono text-lg font-semibold" data-testid="text-market-locked">{formatNum(marketStats.totalScoutLocked)} SCOUT</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Conviction Unit Price</p>
                <p className="font-mono text-lg font-semibold" data-testid="text-market-share-price">{marketStats.sharePrice.toFixed(4)}</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Backers</p>
                <p className="font-mono text-lg font-semibold" data-testid="text-market-backers">{marketStats.backersCount}</p>
              </div>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Market Score</p>
                <p className="font-mono text-lg font-semibold text-emerald-500" data-testid="text-market-score-value">{marketStats.normalizedScore.toFixed(1)}</p>
              </div>
            </div>
            <button
              onClick={() => navigate("/market")}
              className="mt-3 font-mono text-xs text-emerald-500 hover:text-emerald-400 flex items-center gap-1 transition-colors"
              data-testid="link-to-market"
            >
              Trade in Conviction Market <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        )}

        {tokens.length > 0 && (
          <div className="mb-6" data-testid="section-tokens">
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 className="h-4 w-4 text-primary" />
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Tokens ({tokens.length})</h3>
            </div>
            <div className="space-y-2">
              {tokens.map((token) => (
                <div key={token.tokenAddress} className={`${CHART_BG} p-4`} data-testid={`card-token-${token.tokenAddress}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-mono text-sm font-medium" data-testid={`text-token-symbol-${token.tokenAddress}`}>
                            {token.tokenSymbol ? `$${token.tokenSymbol}` : token.name || "Token"}
                          </p>
                          <span className="font-mono text-[10px] text-muted-foreground/40 px-1.5 py-0.5 bg-foreground/5">{token.source}</span>
                        </div>
                        <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">
                          {token.tokenAddress.slice(0, 8)}...{token.tokenAddress.slice(-6)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-right">
                      <div>
                        <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Price</p>
                        <p className="font-mono text-sm font-medium">{formatPrice(token.priceUsd)}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Volume 24h</p>
                        <p className="font-mono text-sm">{formatUsd(token.volume24h)}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Liquidity</p>
                        <p className="font-mono text-sm">{formatUsd(token.liquidity)}</p>
                      </div>
                      {token.priceChange24h != null && (
                        <div>
                          <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">24h</p>
                          <p className={`font-mono text-sm font-medium flex items-center gap-0.5 ${token.priceChange24h >= 0 ? "text-green-500" : "text-red-500"}`}>
                            {token.priceChange24h >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                            {token.priceChange24h >= 0 ? "+" : ""}{token.priceChange24h.toFixed(1)}%
                          </p>
                        </div>
                      )}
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
                </div>
              ))}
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
                    <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">{timeAgo(item.date)}</p>
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground/30 shrink-0">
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
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">Score & BQI Over Time</p>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={snapshotChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="score" stroke="#10b981" strokeWidth={2} dot={false} name="Talent Score" />
                  <Line type="monotone" dataKey="bqi" stroke="#3b82f6" strokeWidth={2} dot={false} name="BQI" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {snapshotChartData.some((d) => d.github > 0) && (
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
                      <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">{label}</p>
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
    </div>
  );
}
