import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip, Legend, ComposedChart,
  ScatterChart, Scatter, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis,
} from "recharts";
import {
  ArrowLeft, TrendingUp, TrendingDown, BarChart3,
  Activity, Droplets, Users, Zap, Filter, ChevronDown,
} from "lucide-react";

const COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16",
];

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
  return v.toFixed(1);
}

function formatPrice(v: string | number | null | undefined): string {
  if (v == null) return "$0";
  const n = typeof v === "string" ? parseFloat(v) : v;
  if (isNaN(n)) return "$0";
  if (n < 0.0001) return `$${n.toExponential(2)}`;
  if (n < 1) return `$${n.toFixed(6)}`;
  return `$${n.toFixed(2)}`;
}

function formatDate(ts: string): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatShortDate(ts: string): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  trend?: number | null;
  testId?: string;
}

function StatCard({ label, value, sub, trend, testId }: StatCardProps) {
  return (
    <div className={`${CHART_BG} p-3`} data-testid={testId}>
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">{label}</p>
      <div className="flex items-baseline gap-2">
        <p className="font-mono text-lg font-semibold">{value}</p>
        {trend != null && (
          <span className={`font-mono text-xs font-medium flex items-center gap-0.5 ${trend >= 0 ? "text-green-500" : "text-red-500"}`}>
            {trend >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {trend >= 0 ? "+" : ""}{trend.toFixed(1)}%
          </span>
        )}
      </div>
      {sub && <p className="font-mono text-[11px] text-muted-foreground/50 mt-0.5">{sub}</p>}
    </div>
  );
}

function SectionTitle({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-1">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">{title}</h3>
      </div>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

function ChartCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`${CHART_BG} p-4 ${className}`}>
      {children}
    </div>
  );
}

function ChartLabel({ text }: { text: string }) {
  return <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">{text}</p>;
}

interface HistorySnapshot {
  tokenAddress: string;
  symbol: string | null;
  priceUsd: string | null;
  marketCap: number | null;
  volume24h: number | null;
  liquidity: number | null;
  priceChange24h: number | null;
  snapshotAt: string;
}

interface HistoryResponse {
  snapshots: HistorySnapshot[];
  liquidityFlow: Array<{ timestamp: string; delta: number; cumulativeFlow: number }>;
  bollingerBands: Array<{ timestamp: string; sma: number; upper: number; lower: number }>;
  volumeFlow: Array<{ timestamp: string; value: number }>;
  feeRevenue: Array<{ timestamp: string; hourlyFees: number; cumulativeFees: number }>;
}

interface AnalyticsData {
  liquidityDepth: number | null;
  volumeLiquidityRatio: number | null;
  buyPressure: { h1: number | null; h24: number | null };
  hhi: number;
  concentrationRisk: string;
  poolDominance: Array<{ pair: string; quote: string; share: number; liquidity: number; volume24h: number; volumeShare: number; capitalEfficiency: number | null }>;
  mcLiquidityRatio: number | null;
  partnerAnalytics: Array<{
    partnerToken: { symbol: string; address: string; name: string };
    pairLabel: string;
    price: string | null;
    volume24h: number;
    liquidity: number;
    priceChange24h: number | null;
    buys24h: number;
    sells24h: number;
    poolShare: number;
    volumeShare: number;
  }>;
  aggregateByQuote: Array<{ quote: string; poolCount: number; totalLiquidity: number; totalVolume24h: number; liquidityShare: number; volumeShare: number }>;
}

interface HistoricalAnalytics {
  vwap: number | null;
  volatility: number | null;
  priceVsVwap: number | null;
  currentPrice: number | null;
  snapshotCount: number;
  rsi: number | null;
  maxDrawdown: number | null;
  sharpeRatio: number | null;
  tokenVelocity: number | null;
  macd: { timestamps: string[]; line: number[]; signal: number[]; histogram: number[] } | null;
  volumeProfile: Array<{ priceLevel: number; volume: number }> | null;
  comparativePerformance: { timestamps: string[]; scoutIndexed: number[]; ethIndexed: number[] } | null;
  builderBetas: Array<{ name: string; ticker: string; beta: number | null; tokenAddress: string }>;
}

interface BuilderRevenueData {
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
}

interface PortfolioItem {
  id: number;
  name: string;
  ticker: string;
  tokenAddress: string | null;
  author: string;
  graduatedAt: string | null;
  pair: {
    priceUsd: string | null;
    marketCap: number | null;
    volume: { h24: number | null };
    liquidity: { usd: number | null };
    priceChange: { h24: number | null };
  } | null;
  scoutChange24h: number | null;
}

interface ScoutSummary {
  price: string | null;
  priceChange24h: number | null;
  volume24h: number;
  liquidity: number;
  marketCap: number | null;
}

interface Scout {
  id: number;
  type: string;
  author: string;
  project: string;
  ticker: string | null;
  tokenAddress: string | null;
  score: number;
  status: string;
  description: string;
  createdAt: string;
}

interface IntelligenceData {
  totalBuilders: number;
  totalScouts: number;
  totalWinners: number;
  scoreDistribution: Array<{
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

export default function AnalyticsPage() {
  const [historyDays, setHistoryDays] = useState(7);
  const [activeSection, setActiveSection] = useState<string>("market");
  const [hiddenSortField, setHiddenSortField] = useState<"bqi" | "score" | "predictive">("predictive");
  const [hiddenSortAsc, setHiddenSortAsc] = useState(false);
  const [hiddenMinBqi, setHiddenMinBqi] = useState(0);
  const [hiddenArchetypeFilter, setHiddenArchetypeFilter] = useState<string>("all");

  const { data: summary } = useQuery<ScoutSummary>({
    queryKey: ["/api/scout-token/summary"],
    refetchInterval: 60000,
  });

  const { data: historyData } = useQuery<HistoryResponse>({
    queryKey: ["/api/scout-token/history", historyDays],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/history?days=${historyDays}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const { data: analytics } = useQuery<AnalyticsData>({
    queryKey: ["/api/scout-token/analytics"],
    refetchInterval: 60000,
  });

  const { data: historical } = useQuery<HistoricalAnalytics>({
    queryKey: ["/api/scout-token/analytics/historical", historyDays],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/analytics/historical?days=${historyDays}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const { data: builderRevenue } = useQuery<BuilderRevenueData>({
    queryKey: ["/api/scout-token/builder-revenue"],
    refetchInterval: 300000,
  });

  const { data: portfolio = [] } = useQuery<PortfolioItem[]>({
    queryKey: ["/api/scout-token/portfolio"],
    refetchInterval: 60000,
  });

  const { data: scouts = [] } = useQuery<Scout[]>({
    queryKey: ["/api/scouts"],
    refetchInterval: 300000,
  });

  const { data: intelligence } = useQuery<IntelligenceData>({
    queryKey: ["/api/public/analytics-intelligence"],
    refetchInterval: 300000,
  });

  const history = historyData?.snapshots ?? [];
  const feeRevenue = historyData?.feeRevenue ?? [];
  const liquidityFlow = historyData?.liquidityFlow ?? [];

  const priceChartData = useMemo(() => {
    return history.map(s => ({
      time: formatDate(s.snapshotAt),
      price: parseFloat(s.priceUsd || "0"),
      volume: s.volume24h || 0,
      liquidity: s.liquidity || 0,
      marketCap: s.marketCap || 0,
    }));
  }, [history]);

  const feeChartData = useMemo(() => {
    return feeRevenue.map(f => ({
      time: formatDate(f.timestamp),
      hourlyFees: f.hourlyFees,
      cumulativeFees: f.cumulativeFees,
    }));
  }, [feeRevenue]);

  const liquidityFlowData = useMemo(() => {
    return liquidityFlow.map(l => ({
      time: formatDate(l.timestamp),
      delta: l.delta,
      cumulative: l.cumulativeFlow,
    }));
  }, [liquidityFlow]);

  const poolPieData = useMemo(() => {
    if (!analytics?.poolDominance) return [];
    return analytics.poolDominance.map(p => ({
      name: p.pair,
      value: p.liquidity,
      share: p.share,
    }));
  }, [analytics]);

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

  const macdData = useMemo(() => {
    if (!historical?.macd) return [];
    return historical.macd.timestamps.map((ts, i) => ({
      time: formatShortDate(ts),
      macd: historical.macd!.line[i],
      signal: historical.macd!.signal[i],
      histogram: historical.macd!.histogram[i],
    }));
  }, [historical]);

  const comparativeData = useMemo(() => {
    if (!historical?.comparativePerformance) return [];
    const cp = historical.comparativePerformance;
    return cp.timestamps.map((ts, i) => ({
      time: formatShortDate(ts),
      scout: cp.scoutIndexed[i],
      eth: cp.ethIndexed[i],
    }));
  }, [historical]);

  const volumeProfileData = useMemo(() => {
    if (!historical?.volumeProfile) return [];
    return historical.volumeProfile.map(vp => ({
      price: formatPrice(vp.priceLevel),
      volume: vp.volume,
    }));
  }, [historical]);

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

  const portfolioComposition = useMemo(() => {
    return portfolio
      .filter(p => p.pair?.marketCap && p.pair.marketCap > 0)
      .map(p => ({
        name: `$${p.ticker}`,
        value: p.pair!.marketCap!,
        change: p.pair!.priceChange?.h24 ?? null,
      }))
      .sort((a, b) => b.value - a.value);
  }, [portfolio]);

  const betaData = useMemo(() => {
    if (!historical?.builderBetas) return [];
    return historical.builderBetas
      .filter(b => b.beta !== null)
      .map(b => ({
        name: `$${b.ticker}`,
        beta: b.beta!,
        fill: b.beta! > 1 ? "#ef4444" : b.beta! > 0.5 ? "#f59e0b" : "#10b981",
      }));
  }, [historical]);

  const pipelineFunnel = useMemo(() => {
    const totalScouts = intelligence?.totalScouts ?? scouts.length;
    const evaluating = intelligence?.scoutStatusCounts?.["Evaluating"] ?? scouts.filter(s => s.status === "Evaluating").length;
    const approved = (intelligence?.scoutStatusCounts?.["Approved"] ?? 0) + (intelligence?.scoutStatusCounts?.["Winner"] ?? 0);
    const graduated = intelligence?.totalWinners ?? portfolio.length;
    return [
      { stage: "Scouted", count: totalScouts },
      { stage: "Evaluating", count: evaluating },
      { stage: "Approved", count: approved },
      { stage: "Graduated", count: graduated },
    ];
  }, [scouts, portfolio, intelligence]);

  const ARCHETYPE_COLORS: Record<string, string> = {
    "Code-First": "#3b82f6",
    "Social Builder": "#f59e0b",
    "Onchain Native": "#8b5cf6",
    "Full Stack": "#10b981",
    "Emerging": "#94a3b8",
  };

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
      twitter: "Twitter",
      github: "GitHub",
      human_verified: "Human Verified",
      talent_score: "Talent Score",
      coinbase_verified_account: "Coinbase Verified",
      self_verification: "Self Verified",
      world_id_human: "World ID",
      farcaster: "Farcaster",
      ens: "ENS Name",
      linkedin: "LinkedIn",
      onchain_balance: "Wallet Balance",
      onchain_transactions: "Onchain TXs",
      github_crypto_commits: "Crypto Commits",
      github_base_eco_commits: "Base Eco Commits",
      base_contract_tx: "Base Contract TXs",
      base_contracts_deployed: "Base Contracts Deployed",
      base_active_contracts: "Base Active Contracts",
      github_stars: "GitHub Stars",
      github_followers: "GitHub Followers",
      github_repos: "GitHub Repos",
      mainnet_contracts: "Mainnet Contracts",
      builder_rewards: "Builder Rewards",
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

  const sections = [
    { id: "market", label: "Market", icon: TrendingUp },
    { id: "technical", label: "Technical", icon: Activity },
    { id: "builders", label: "Builders", icon: Users },
    { id: "scouting", label: "Scouting", icon: Zap },
    { id: "liquidity", label: "Liquidity", icon: Droplets },
    { id: "portfolio", label: "Portfolio", icon: BarChart3 },
    { id: "revenue", label: "Revenue", icon: BarChart3 },
    { id: "hidden", label: "Hidden Potential", icon: Filter },
  ];

  return (
    <div className="min-h-screen bg-background relative" style={{ zIndex: 1 }}>
      <header className="border-b border-foreground/10">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="/scout" className="text-muted-foreground hover:text-foreground transition-colors" data-testid="link-back-scout">
              <ArrowLeft className="h-4 w-4" />
            </a>
            <span className="font-mono text-sm font-medium tracking-tight">BuilderScout</span>
            <span className="text-foreground/20 font-mono">|</span>
            <span className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground">Intelligence Dashboard</span>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={historyDays}
              onChange={e => setHistoryDays(Number(e.target.value))}
              className="font-mono text-xs bg-background border border-foreground/10 px-2 py-1 text-foreground"
              data-testid="select-history-days"
            >
              <option value={1}>24h</option>
              <option value={7}>7d</option>
              <option value={30}>30d</option>
            </select>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-6" data-testid="panel-summary-cards">
          <StatCard
            label="Price"
            value={formatPrice(summary?.price)}
            trend={summary?.priceChange24h}
            testId="stat-price"
          />
          <StatCard
            label="Market Cap"
            value={formatUsd(summary?.marketCap)}
            testId="stat-mcap"
          />
          <StatCard
            label="Volume 24h"
            value={formatUsd(summary?.volume24h)}
            testId="stat-volume"
          />
          <StatCard
            label="Liquidity"
            value={formatUsd(summary?.liquidity)}
            testId="stat-liquidity"
          />
          <StatCard
            label="RSI"
            value={historical?.rsi != null ? historical.rsi.toFixed(1) : "—"}
            sub={historical?.rsi != null ? (historical.rsi > 70 ? "Overbought" : historical.rsi < 30 ? "Oversold" : "Neutral") : undefined}
            testId="stat-rsi"
          />
          <StatCard
            label="Sharpe Ratio"
            value={historical?.sharpeRatio != null ? historical.sharpeRatio.toFixed(2) : "—"}
            testId="stat-sharpe"
          />
        </div>

        <div className="flex gap-1 mb-6 border-b border-foreground/10 overflow-x-auto" data-testid="nav-analytics-tabs">
          {sections.map(s => (
            <button
              key={s.id}
              onClick={() => setActiveSection(s.id)}
              className={`flex items-center gap-1.5 px-3 py-2.5 font-mono text-xs uppercase tracking-[0.1em] transition-colors border-b-2 whitespace-nowrap ${
                activeSection === s.id
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
              data-testid={`tab-${s.id}`}
            >
              <s.icon className="h-3.5 w-3.5" />
              {s.label}
            </button>
          ))}
        </div>

        {activeSection === "market" && (
          <div className="space-y-6" data-testid="section-market">
            <SectionTitle icon={TrendingUp} title="Market Overview" description="Price action, volume, and market metrics over time." />

            <ChartCard>
              <ChartLabel text="Price & Volume History" />
              <div className="h-72" data-testid="chart-price-volume">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={priceChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                    <YAxis yAxisId="price" orientation="left" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatPrice(v)} />
                    <YAxis yAxisId="vol" orientation="right" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatNum(v)} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                    <Bar yAxisId="vol" dataKey="volume" fill="#3b82f6" opacity={0.3} name="Volume 24h" />
                    <Area yAxisId="price" type="monotone" dataKey="price" stroke="#10b981" fill="#10b981" fillOpacity={0.1} strokeWidth={2} name="Price" dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ChartCard>
                <ChartLabel text="Liquidity Over Time" />
                <div className="h-52" data-testid="chart-liquidity-time">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={priceChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="liquidity" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.15} strokeWidth={2} name="Liquidity" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>

              <ChartCard>
                <ChartLabel text="Market Cap Over Time" />
                <div className="h-52" data-testid="chart-mcap-time">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={priceChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="marketCap" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.15} strokeWidth={2} name="Market Cap" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>

            {comparativeData.length > 0 && (
              <ChartCard>
                <ChartLabel text="SCOUT vs ETH Performance (Indexed to 100)" />
                <div className="h-60" data-testid="chart-comparative">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={comparativeData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                      <Line type="monotone" dataKey="scout" stroke="#10b981" strokeWidth={2} dot={false} name="SCOUT" />
                      <Line type="monotone" dataKey="eth" stroke="#6366f1" strokeWidth={2} dot={false} name="ETH" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}
          </div>
        )}

        {activeSection === "technical" && (
          <div className="space-y-6" data-testid="section-technical">
            <SectionTitle icon={Activity} title="Technical Indicators" description="MACD, Volume Profile, Bollinger context, drawdown metrics." />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard label="VWAP" value={historical?.vwap != null ? formatPrice(historical.vwap) : "—"} testId="stat-vwap" />
              <StatCard label="Price vs VWAP" value={historical?.priceVsVwap != null ? `${historical.priceVsVwap > 0 ? "+" : ""}${historical.priceVsVwap.toFixed(1)}%` : "—"} testId="stat-pvwap" />
              <StatCard label="Max Drawdown" value={historical?.maxDrawdown != null ? `${historical.maxDrawdown.toFixed(1)}%` : "—"} testId="stat-drawdown" />
              <StatCard label="Volatility" value={historical?.volatility != null ? `${historical.volatility.toFixed(1)}%` : "—"} testId="stat-volatility" />
            </div>

            {macdData.length > 0 && (
              <ChartCard>
                <ChartLabel text="MACD (12/26/9)" />
                <div className="h-64" data-testid="chart-macd">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={macdData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                      <Bar dataKey="histogram" name="Histogram">
                        {macdData.map((entry, i) => (
                          <Cell key={i} fill={entry.histogram >= 0 ? "#10b981" : "#ef4444"} opacity={0.6} />
                        ))}
                      </Bar>
                      <Line type="monotone" dataKey="macd" stroke="#3b82f6" strokeWidth={1.5} dot={false} name="MACD" />
                      <Line type="monotone" dataKey="signal" stroke="#f59e0b" strokeWidth={1.5} dot={false} name="Signal" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}

            {volumeProfileData.length > 0 && (
              <ChartCard>
                <ChartLabel text="Volume Profile by Price Level" />
                <div className="h-64" data-testid="chart-volume-profile">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={volumeProfileData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                      <YAxis type="category" dataKey="price" tick={{ fontSize: 9, fill: "var(--color-muted-foreground)" }} width={70} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="volume" fill="#8b5cf6" opacity={0.7} name="Volume" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}

            {betaData.length > 0 && (
              <ChartCard>
                <ChartLabel text="Builder Token Beta (vs SCOUT)" />
                <div className="h-56" data-testid="chart-beta">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={betaData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="beta" name="Beta">
                        {betaData.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="font-mono text-[10px] text-muted-foreground/40 mt-2">Beta &gt; 1 = more volatile than SCOUT. Beta &lt; 1 = less volatile.</p>
              </ChartCard>
            )}
          </div>
        )}

        {activeSection === "scouting" && (
          <div className="space-y-6" data-testid="section-scouting">
            <SectionTitle icon={Zap} title="Scouting Pipeline" description="Scout entries by status, score distribution, and conversion funnel." />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard label="Total Scouted" value={String(scouts.length)} testId="stat-total-scouted" />
              <StatCard label="Graduated" value={String(portfolio.length)} testId="stat-graduated" />
              <StatCard label="Conversion Rate" value={scouts.length > 0 ? `${((portfolio.length / scouts.length) * 100).toFixed(1)}%` : "—"} testId="stat-conversion" />
              <StatCard label="Avg Score" value={scouts.length > 0 ? (scouts.reduce((s, sc) => s + sc.score, 0) / scouts.length).toFixed(0) : "—"} testId="stat-avg-score" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ChartCard>
                <ChartLabel text="Pipeline Status Breakdown" />
                <div className="h-56" data-testid="chart-status-pie">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={scoutStatusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      >
                        {scoutStatusData.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>

              <ChartCard>
                <ChartLabel text="Score Distribution" />
                <div className="h-56" data-testid="chart-score-dist">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scoutScoreDistribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="range" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="count" name="Projects" fill="#10b981" opacity={0.8} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>

            <ChartCard>
              <ChartLabel text="Pipeline Funnel" />
              <div className="h-48" data-testid="chart-funnel">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pipelineFunnel} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                    <YAxis type="category" dataKey="stage" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} width={80} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="count" name="Count">
                      {pipelineFunnel.map((_, i) => (
                        <Cell key={i} fill={COLORS[i]} opacity={0.8} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>
        )}

        {activeSection === "liquidity" && (
          <div className="space-y-6" data-testid="section-liquidity">
            <SectionTitle icon={Droplets} title="Liquidity Analysis" description="Pool composition, liquidity flow, concentration metrics." />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard
                label="Liquidity Depth"
                value={analytics?.liquidityDepth != null ? `${(analytics.liquidityDepth * 100).toFixed(1)}%` : "—"}
                testId="stat-liq-depth"
              />
              <StatCard
                label="Vol/Liq Ratio"
                value={analytics?.volumeLiquidityRatio != null ? analytics.volumeLiquidityRatio.toFixed(2) : "—"}
                testId="stat-vol-liq"
              />
              <StatCard
                label="Buy Pressure 24h"
                value={analytics?.buyPressure.h24 != null ? `${(analytics.buyPressure.h24 * 100).toFixed(0)}%` : "—"}
                testId="stat-buy-pressure"
              />
              <StatCard
                label="Concentration (HHI)"
                value={analytics?.hhi != null ? analytics.hhi.toFixed(3) : "—"}
                sub={analytics?.concentrationRisk}
                testId="stat-hhi"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ChartCard>
                <ChartLabel text="Pool Composition" />
                <div className="h-56" data-testid="chart-pool-composition">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={poolPieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={75}
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        label={({ name, share }) => `${name} ${share?.toFixed(0)}%`}
                      >
                        {poolPieData.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>

              <ChartCard>
                <ChartLabel text="Liquidity Net Flow" />
                <div className="h-56" data-testid="chart-liq-flow">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={liquidityFlowData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                      <Bar dataKey="delta" name="Delta">
                        {liquidityFlowData.map((entry, i) => (
                          <Cell key={i} fill={entry.delta >= 0 ? "#10b981" : "#ef4444"} opacity={0.5} />
                        ))}
                      </Bar>
                      <Line type="monotone" dataKey="cumulative" stroke="#3b82f6" strokeWidth={2} dot={false} name="Cumulative" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>

            {analytics?.aggregateByQuote && analytics.aggregateByQuote.length > 0 && (
              <ChartCard>
                <ChartLabel text="Quote Token Breakdown" />
                <div className="h-52" data-testid="chart-quote-breakdown">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.aggregateByQuote}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="quote" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                      <Bar dataKey="totalLiquidity" fill="#8b5cf6" opacity={0.7} name="Liquidity" />
                      <Bar dataKey="totalVolume24h" fill="#f59e0b" opacity={0.7} name="Volume 24h" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}
          </div>
        )}

        {activeSection === "portfolio" && (
          <div className="space-y-6" data-testid="section-portfolio">
            <SectionTitle icon={BarChart3} title="Portfolio Composition" description="Builder tokens graduated through the pipeline, market data and allocation." />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <StatCard
                label="Portfolio Tokens"
                value={String(portfolioComposition.length)}
                testId="stat-portfolio-count"
              />
              <StatCard
                label="Total Market Cap"
                value={formatUsd(portfolioComposition.reduce((s, p) => s + p.value, 0))}
                testId="stat-portfolio-mcap"
              />
              <StatCard
                label="Token Velocity"
                value={historical?.tokenVelocity != null ? historical.tokenVelocity.toFixed(3) : "—"}
                testId="stat-velocity"
              />
            </div>

            {portfolioComposition.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ChartCard>
                  <ChartLabel text="Market Cap Distribution" />
                  <div className="h-56" data-testid="chart-portfolio-pie">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={portfolioComposition}
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={75}
                          paddingAngle={2}
                          dataKey="value"
                          nameKey="name"
                          label={({ name }) => name}
                        >
                          {portfolioComposition.map((_, i) => (
                            <Cell key={i} fill={COLORS[i % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                <ChartCard>
                  <ChartLabel text="24h Price Change by Token" />
                  <div className="h-56" data-testid="chart-portfolio-change">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={portfolioComposition.filter(p => p.change !== null).map(p => ({ ...p, change: p.change! }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                        <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => `${v}%`} />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="change" name="Change %">
                          {portfolioComposition.filter(p => p.change !== null).map((entry, i) => (
                            <Cell key={i} fill={entry.change! >= 0 ? "#10b981" : "#ef4444"} opacity={0.7} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              </div>
            )}

            {portfolio.length > 0 && (
              <ChartCard>
                <ChartLabel text="Portfolio Tokens Detail" />
                <div className="overflow-x-auto" data-testid="table-portfolio">
                  <table className="w-full font-mono text-xs">
                    <thead>
                      <tr className="border-b border-foreground/10">
                        <th className="text-left py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Token</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Price</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">MCap</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Vol 24h</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Liq</th>
                        <th className="text-right py-2 text-muted-foreground/60 uppercase tracking-wider text-[10px]">24h</th>
                      </tr>
                    </thead>
                    <tbody>
                      {portfolio.map((p, i) => (
                        <tr key={p.id} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-portfolio-${i}`}>
                          <td className="py-2 font-medium">${p.ticker} <span className="text-muted-foreground/50 font-normal">{p.name}</span></td>
                          <td className="py-2 text-right">{formatPrice(p.pair?.priceUsd)}</td>
                          <td className="py-2 text-right">{formatUsd(p.pair?.marketCap)}</td>
                          <td className="py-2 text-right">{formatUsd(p.pair?.volume?.h24)}</td>
                          <td className="py-2 text-right">{formatUsd(p.pair?.liquidity?.usd)}</td>
                          <td className={`py-2 text-right font-medium ${
                            (p.pair?.priceChange?.h24 ?? 0) >= 0 ? "text-green-500" : "text-red-500"
                          }`}>
                            {p.pair?.priceChange?.h24 != null ? `${p.pair.priceChange.h24 >= 0 ? "+" : ""}${p.pair.priceChange.h24.toFixed(1)}%` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ChartCard>
            )}
          </div>
        )}

        {activeSection === "revenue" && (
          <div className="space-y-6" data-testid="section-revenue">
            <SectionTitle icon={Users} title="Fee Revenue & Builder Economics" description="Trading fee generation, builder revenue share, ecosystem economics." />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard
                label="Daily Builder Revenue"
                value={formatUsd(builderRevenue?.totalDailyRevenue)}
                testId="stat-daily-revenue"
              />
              <StatCard
                label="Annualized Revenue"
                value={formatUsd(builderRevenue?.totalAnnualizedRevenue)}
                testId="stat-annual-revenue"
              />
              <StatCard
                label="SCOUT Daily Fees"
                value={formatUsd(builderRevenue?.scoutEcosystemDailyFees)}
                testId="stat-scout-fees"
              />
              <StatCard
                label="Builder Share"
                value={builderRevenue ? `${(builderRevenue.builderFeeShare * 100).toFixed(0)}%` : "—"}
                testId="stat-builder-share"
              />
            </div>

            {revenueBarData.length > 0 && (
              <ChartCard>
                <ChartLabel text="Daily Revenue by Builder Token" />
                <div className="h-64" data-testid="chart-revenue-bars">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueBarData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                      <Bar dataKey="daily" fill="#10b981" opacity={0.8} name="Daily Revenue" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}

            {feeChartData.length > 0 && (
              <ChartCard>
                <ChartLabel text="Cumulative Fee Revenue (SCOUT)" />
                <div className="h-56" data-testid="chart-cumulative-fees">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={feeChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => formatUsd(v)} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="cumulativeFees" stroke="#10b981" fill="#10b981" fillOpacity={0.15} strokeWidth={2} name="Cumulative Fees" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}

            {builderRevenue && builderRevenue.builders.length > 0 && (
              <ChartCard>
                <ChartLabel text="Builder Revenue Detail" />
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
              </ChartCard>
            )}
          </div>
        )}

        {activeSection === "builders" && (
          <div className="space-y-6" data-testid="section-builders">
            <SectionTitle icon={Users} title="Builder Intelligence" description="Score distribution, credential coverage, and builder-token correlation analysis." />

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              <StatCard label="Total Builders" value={String(intelligence?.totalBuilders ?? 0)} testId="stat-total-builders" />
              <StatCard label="With Tokens" value={String(intelligence?.totalWinners ?? 0)} testId="stat-with-tokens" />
              <StatCard label="Conversion" value={intelligence ? `${intelligence.conversionRate.toFixed(1)}%` : "—"} testId="stat-builder-conversion" />
              <StatCard label="Avg Score" value={intelligence ? intelligence.avgScore.toFixed(0) : "—"} testId="stat-builder-avg" />
              <StatCard label="Avg BQI" value={intelligence ? String(intelligence.avgBqi) : "—"} testId="stat-avg-bqi" />
              <StatCard label="Avg Predictive" value={intelligence ? String(intelligence.avgPredictiveScore) : "—"} testId="stat-avg-predictive" />
            </div>

            {builderScoreScatter.length > 0 && (
              <ChartCard>
                <ChartLabel text="Builder Score vs Token Volume — colored by archetype" />
                <div className="flex flex-wrap gap-3 mb-2 px-1">
                  {Object.entries(ARCHETYPE_COLORS).map(([name, color]) => (
                    <span key={name} className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                      <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: color }} />
                      {name}
                    </span>
                  ))}
                </div>
                <div className="h-64" data-testid="chart-builder-scatter">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis type="number" dataKey="score" name="Score" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} domain={[0, 100]} label={{ value: "Builder Score", position: "insideBottom", offset: -5, fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis type="number" dataKey="tokenVolume" name="24h Volume" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`} label={{ value: "Token 24h Volume ($)", angle: -90, position: "insideLeft", fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as typeof builderScoreScatter[0];
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium">{d?.name}</p>
                            <p className="text-muted-foreground">Score: {d?.score} | BQI: {d?.bqi} | Pred: {d?.predictive}</p>
                            <p className="text-muted-foreground">Archetype: {d?.archetype}</p>
                            <p className="text-muted-foreground">24h Volume: {d?.tokenVolume > 0 ? `$${d.tokenVolume.toLocaleString()}` : "No token"}</p>
                            <p className="text-muted-foreground">Role: {d?.role}</p>
                          </div>
                        );
                      }} />
                      <Scatter data={builderScoreScatter} name="Builders">
                        {builderScoreScatter.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}

            {intelligence?.archetypeDistribution && intelligence.archetypeDistribution.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ChartCard>
                  <ChartLabel text="Builder Archetype Distribution" />
                  <div className="h-64" data-testid="chart-archetype-pie">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={intelligence.archetypeDistribution} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                          {intelligence.archetypeDistribution.map((entry, i) => (
                            <Cell key={i} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0]?.payload as typeof intelligence.archetypeDistribution[0];
                          return (
                            <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                              <p className="font-medium">{d?.name}</p>
                              <p className="text-muted-foreground">{d?.count} builders ({d?.percent.toFixed(1)}%)</p>
                            </div>
                          );
                        }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                {intelligence.archetypeRadar.length > 0 && (
                  <ChartCard>
                    <ChartLabel text="Archetype Profiles — avg dimension scores" />
                    <div className="h-64" data-testid="chart-archetype-radar">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart cx="50%" cy="50%" outerRadius={80} data={[
                          { dimension: "Code", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.code])) },
                          { dimension: "Social", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.social])) },
                          { dimension: "Onchain", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.onchain])) },
                          { dimension: "Verify", ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.verification])) },
                        ]}>
                          <PolarGrid stroke="var(--color-muted-foreground)" opacity={0.15} />
                          <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                          <PolarRadiusAxis tick={{ fontSize: 8, fill: "var(--color-muted-foreground)" }} domain={[0, 100]} />
                          {intelligence.archetypeRadar.map(a => (
                            <Radar key={a.archetype} name={a.archetype} dataKey={a.archetype} stroke={a.color} fill={a.color} fillOpacity={0.15} />
                          ))}
                          <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                          <Tooltip contentStyle={{ fontSize: 10, fontFamily: "monospace" }} />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                  </ChartCard>
                )}
              </div>
            )}

            {credentialHeatData.length > 0 && (
              <ChartCard>
                <ChartLabel text="Credential-to-Success Correlation (success = token launched)" />
                <div className="h-72" data-testid="chart-credential-heatmap">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={credentialHeatData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} tickFormatter={v => `${v}%`} label={{ value: "Prevalence (%)", position: "insideBottom", offset: -5, fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis type="category" dataKey="credential" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={120} />
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as typeof credentialHeatData[0];
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium">{d?.credential}</p>
                            <p className="text-muted-foreground">In successful builders: {d?.successPercent.toFixed(0)}%</p>
                            <p className="text-muted-foreground">In non-successful: {d?.nonSuccessPercent.toFixed(0)}%</p>
                            <p className="text-muted-foreground">Lift ratio: {d?.liftRatio != null ? `${d.liftRatio.toFixed(1)}x` : "N/A"}</p>
                            <p className="text-muted-foreground">Total: {d?.totalCount} ({d?.totalPercent.toFixed(0)}%)</p>
                          </div>
                        );
                      }} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                      <Bar dataKey="successPercent" name="In Successful %" fill="#10b981" opacity={0.8} />
                      <Bar dataKey="nonSuccessPercent" name="In Non-Successful %" fill="#94a3b8" opacity={0.6} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}

            {intelligence?.credentialDepth && intelligence.credentialDepth.length > 0 && (
              <ChartCard>
                <ChartLabel text="Credential Depth — median values for builders with vs without tokens" />
                <div className="h-72" data-testid="chart-credential-depth">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={intelligence.credentialDepth} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis type="category" dataKey="credential" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} width={120} />
                      <Tooltip content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload as typeof intelligence.credentialDepth[0];
                        return (
                          <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
                            <p className="font-medium">{d?.credential}</p>
                            <p className="text-muted-foreground">Successful median: {d?.successMedian.toLocaleString()} (n={d?.successCount})</p>
                            <p className="text-muted-foreground">Non-successful median: {d?.nonSuccessMedian.toLocaleString()} (n={d?.nonSuccessCount})</p>
                            <p className="text-muted-foreground">Successful P75: {d?.successP75.toLocaleString()}</p>
                            <p className="text-muted-foreground">Non-successful P75: {d?.nonSuccessP75.toLocaleString()}</p>
                          </div>
                        );
                      }} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                      <Bar dataKey="successMedian" name="With Token (median)" fill="#10b981" opacity={0.8} />
                      <Bar dataKey="nonSuccessMedian" name="Without Token (median)" fill="#94a3b8" opacity={0.6} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}

            {intelligence?.correlationMatrix && intelligence.correlationLabels && intelligence.correlationLabels.length > 0 && (
              <ChartCard>
                <ChartLabel text="Cross-Credential Correlation Matrix (Pearson r)" />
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
              </ChartCard>
            )}

            {intelligence?.scoreHistogram && intelligence.scoreHistogram.length > 0 && (
              <ChartCard>
                <ChartLabel text="Builder Score Distribution (from scouted projects)" />
                <div className="h-48" data-testid="chart-builder-score-hist">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={intelligence.scoreHistogram}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-muted-foreground)" opacity={0.1} />
                      <XAxis dataKey="range" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="count" name="Projects" fill="#8b5cf6" opacity={0.8} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}
          </div>
        )}

        {activeSection === "hidden" && (
          <div className="space-y-6" data-testid="section-hidden">
            <SectionTitle icon={Filter} title="Hidden Potential Finder" description="High-scoring builders without tokens, high-engagement projects below threshold, and verified builders missing from pipeline." />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <StatCard label="High-Score No Token" value={String(intelligence?.hiddenPotential?.length ?? 0)} sub="Score ≥ 50, no token or scout" testId="stat-hidden-count" />
              <StatCard label="Below Threshold" value={String(intelligence?.highEngagementBelowThreshold?.length ?? 0)} sub="Score 40-69, still evaluating" testId="stat-below-threshold" />
              <StatCard label="Verified Not Scouted" value={String(intelligence?.highCredentialMissing?.length ?? 0)} sub="Human verified, not in pipeline" testId="stat-verified-missing" />
            </div>

            {intelligence?.hiddenPotential && intelligence.hiddenPotential.length > 0 && (
              <ChartCard>
                <ChartLabel text="High-Score Builders Without Tokens" />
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
                      {filteredHiddenPotential.map((b, i) => (
                        <tr key={i} className="border-b border-foreground/5 hover:bg-foreground/[0.02]" data-testid={`row-hidden-${i}`}>
                          <td className="py-2 font-medium">{b.name}</td>
                          <td className="py-2 text-right">
                            <span className={`font-medium ${b.predictiveScore >= 60 ? "text-green-500" : b.predictiveScore >= 30 ? "text-amber-500" : "text-muted-foreground"}`}>
                              {b.predictiveScore}
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            <span className={`font-medium ${b.builderQualityIndex >= 60 ? "text-green-500" : b.builderQualityIndex >= 30 ? "text-amber-500" : "text-muted-foreground"}`}>
                              {b.builderQualityIndex}
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            <span className={`font-medium ${b.score >= 80 ? "text-green-500" : b.score >= 60 ? "text-amber-500" : "text-muted-foreground"}`}>
                              {b.score}
                            </span>
                          </td>
                          <td className="py-2">
                            <span className="inline-flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ARCHETYPE_COLORS[b.archetype] || "#94a3b8" }} />
                              <span className="text-muted-foreground text-[10px]">{b.archetype}</span>
                            </span>
                          </td>
                          <td className="py-2 text-muted-foreground">{b.mainRole || "—"}</td>
                          <td className="py-2 text-center">{b.humanVerified ? "✓" : "—"}</td>
                          <td className="py-2 text-right text-muted-foreground">{b.githubContributions != null ? formatNum(b.githubContributions) : "—"}</td>
                          <td className="py-2 text-right text-muted-foreground">{b.githubStars != null ? formatNum(b.githubStars) : "—"}</td>
                          <td className="py-2 text-right text-muted-foreground">{b.farcasterFollowers != null ? formatNum(b.farcasterFollowers) : "—"}</td>
                          <td className="py-2 text-right text-muted-foreground">{b.contractsDeployed != null ? String(b.contractsDeployed) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ChartCard>
            )}

            {intelligence?.highEngagementBelowThreshold && intelligence.highEngagementBelowThreshold.length > 0 && (
              <ChartCard>
                <ChartLabel text="High-Engagement Projects Below Threshold" />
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
              </ChartCard>
            )}

            {intelligence?.highCredentialMissing && intelligence.highCredentialMissing.length > 0 && (
              <ChartCard>
                <ChartLabel text="Verified Builders Missing from Pipeline" />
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
              </ChartCard>
            )}
          </div>
        )}

        <footer className="border-t border-foreground/10 mt-12 py-6 text-center">
          <p className="font-mono text-[11px] text-muted-foreground/40">
            BuilderScout Intelligence Dashboard &mdash; Data from DexScreener &amp; on-chain snapshots
          </p>
        </footer>
      </div>
    </div>
  );
}
