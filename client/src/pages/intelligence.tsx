import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { PublicNav, PublicFooter } from "@/components/public-nav";
import { usePageMeta } from "@/hooks/use-page-meta";
import { ScoringMethodology } from "@/components/dashboard/scoring-methodology";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip,
  PieChart, Pie, Cell, ScatterChart, Scatter,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Legend,
  LineChart, Line, ReferenceLine,
} from "recharts";
import { Brain, TrendingUp, Zap, Target, Users, Star, Activity, Layers, ChevronRight, Github, Twitter, Lock, Flame } from "lucide-react";

const ARCHETYPE_COLORS: Record<string, string> = {
  "Code-First": "#3b82f6",
  "Social Builder": "#f59e0b",
  "Onchain Native": "#8b5cf6",
  "Full Stack": "#10b981",
  "Emerging": "#94a3b8",
};

const CHART_BG = "border border-foreground/10 bg-foreground/[0.015]";
const MONO = "font-mono text-[11px] uppercase tracking-[0.12em]";

function StatCard({ label, value, sub, accent, icon }: {
  label: string; value: string | number; sub?: string; accent?: string; icon?: React.ReactNode;
}) {
  return (
    <div className={`border p-4 ${accent ? `border-${accent}/30 bg-${accent}/5` : "border-foreground/10"}`} data-testid={`stat-intel-${label.toLowerCase().replace(/\s/g, "-")}`}>
      {icon && <div className="mb-2 text-muted-foreground">{icon}</div>}
      <p className={`${MONO} text-muted-foreground mb-1`}>{label}</p>
      <p className={`font-mono text-2xl font-bold ${accent ? `text-${accent}` : "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

function SectionHeader({ label, title, sub }: { label: string; title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <p className={`${MONO} text-primary mb-1`}>{label}</p>
      <h2 className="text-2xl font-bold tracking-[-0.02em]">{title}</h2>
      {sub && <p className="text-sm text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

function WeightBar({ segments }: { segments: { label: string; weight: number; color: string }[] }) {
  return (
    <div className="space-y-1.5">
      <div className="flex h-2 w-full overflow-hidden rounded-sm">
        {segments.map((s, i) => (
          <div key={i} style={{ width: `${s.weight * 100}%`, backgroundColor: s.color }} title={`${s.label} ${Math.round(s.weight * 100)}%`} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
        {segments.map((s, i) => (
          <span key={i} className="flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
            <span className="w-1.5 h-1.5 rounded-sm inline-block" style={{ backgroundColor: s.color }} />
            {s.label} {Math.round(s.weight * 100)}%
          </span>
        ))}
      </div>
    </div>
  );
}

const MODEL_STACK = [
  {
    layer: "Layer 1", label: "BQI — Builder Quality Index", score: "0–100",
    desc: "A weighted score summarizing available evidence across five dimensions. Active weights are proxy-calibrated; this score is not trained on the prospective 30-day outcome target or expressed as a success probability.",
    color: "#3b82f6",
    segments: [
      { label: "Code", weight: 0.30, color: "#3b82f6" },
      { label: "Social", weight: 0.25, color: "#f59e0b" },
      { label: "Onchain", weight: 0.30, color: "#8b5cf6" },
      { label: "Verify", weight: 0.05, color: "#10b981" },
      { label: "Ecosystem", weight: 0.10, color: "#14b8a6" },
    ],
  },
  {
    layer: "Layer 2", label: "Talent Radar — Relative Ranking", score: "0–100",
    desc: "A relative ranking built from current strength, trajectory momentum, early signals, and consistency. It is a prioritization signal, not a probability of future success.",
    color: "#8b5cf6",
    segments: [
      { label: "Strength", weight: 0.30, color: "#8b5cf6" },
      { label: "Momentum", weight: 0.30, color: "#a78bfa" },
      { label: "Early Signal", weight: 0.25, color: "#c4b5fd" },
      { label: "Consistency", weight: 0.15, color: "#ddd6fe" },
    ],
  },
  {
    layer: "Layer 3", label: "Legacy BIS — Builder Intelligence Score", score: "historical composite",
    desc: "A historical composite formulation combining quality, trajectory, talent data, and growth. It is shown for context and is not a current trained outcome model.",
    color: "#10b981",
    segments: [
      { label: "Talent Protocol", weight: 0.15, color: "#06b6d4" },
      { label: "BQI Now", weight: 0.25, color: "#3b82f6" },
      { label: "BQI Trend", weight: 0.15, color: "#60a5fa" },
      { label: "Radar", weight: 0.30, color: "#8b5cf6" },
      { label: "Growth", weight: 0.15, color: "#10b981" },
    ],
  },
  {
    layer: "Layer 4", label: "Market Conviction", score: "active market score",
    desc: "A separate market formula combines conviction (55%) and an intelligence component (45%) for SCOUT pricing. Market participation is not a model-training target.",
    color: "#f59e0b",
    segments: [
      { label: "Conviction Share", weight: 0.55, color: "#f59e0b" },
      { label: "Intelligence (BIS)", weight: 0.45, color: "#10b981" },
    ],
  },
];

interface AnalyticsData {
  totalBuilders: number;
  totalWinners: number;
  scoredBuilderCount: number;
  avgBqi: number;
  scoreDistribution: Array<{
    name: string; builderQualityIndex: number;
    archetype: string;
  }>;
  archetypeDistribution: Array<{ name: string; count: number; percent: number; color: string }>;
  archetypeRadar: Array<{ archetype: string; code: number; social: number; onchain: number; verification: number; ecosystem: number; color: string }>;
  credentialSuccessCorrelation: Array<{ credential: string; liftRatio: number | null; successPercent: number; nonSuccessPercent: number; totalCount: number }>;
  unbackedBuilders: Array<{ id: number; name: string; builderQualityIndex: number; archetype: string; twitterHandle: string | null; githubHandle: string | null }>;
}

interface RadarStar {
  builderId: number; builderName: string; twitterHandle: string | null;
  radarScore: number;
  trajectoryPotentialScore?: number | null;
  trajectoryPotentialModelVersion?: string | null;
  highPotential: boolean; topFactors: string[];
  components: { currentStrength: number; trajectoryMomentum: number; earlySignalScore: number; consistencyScore: number; trajectoryPotential?: number };
  daysSinceFirstSeen: number; snapshotCount: number;
}

interface ScatterPoint {
  builderId: number; name: string; bqi: number; radarScore: number;
  archetype: string; color: string; highPotential: boolean;
}

interface CalibrationRun {
  runAt: string;
  populationSize: number;
  bqiWeights: Record<string, number>;
  radarWeights: Record<string, number>;
  correlationMatrix: Array<{ row: string; col: string; value: number }> | Record<string, Record<string, number>>;
  notes: string | null;
}

interface CoverageSignal { key: string; label: string; count: number; pct: number; }

interface ModelData {
  calibrationHistory: CalibrationRun[];
  calibrationLastUpdatedAt: string | null;
  scorePublication?: {
    total: number;
    bqiScored: number;
    radarScored: number;
    covered: number;
    pending: number;
    failed: number;
    latestCalibrationId: number | null;
    appliedCalibrationId: number | null;
    calibrationRunAt: string | null;
    status: string;
  };
  trajectoryModel?: {
    status: string;
    activeModelVersion: string | null;
    trainedAt: string | null;
    trainingPairs: number | null;
    trainingEntities: number | null;
    target: string | null;
    lastEvaluatedAt: string | null;
    matchedPairs: number;
    trainPairs: number;
    testPairs: number;
    testEntities: number;
    promotionBlockers: string[];
  };
  dataCoverage: { total: number; signals: CoverageSignal[]; lastUpdatedAt: string };
  divergence: { id: number; name: string; twitterHandle: string | null; bis: number; radarScore: number; conviction: number; archetype: string }[];
  bqiFollowup: {
    hasEnoughData: boolean;
    threshold: number;
    cycles: Array<{
      runAt: string;
      cohortSize: number;
      withFollowup: number;
      improved: number;
      observedImprovementPct: number | null;
      daysElapsed: number;
      timeElapsedPct: number;
      coverageScore: number;
      trackingProgressPct: number;
      isComplete: boolean;
    }>;
    currentObservedImprovementPct: number | null;
    currentCohortSize: number;
    currentImproved: number;
    sparkline: Array<number | null>;
    lastUpdatedAt: string;
  };
  generatedAt: string;
}

function MiniBar({ value, color, label }: { value: number; color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[9px] font-mono text-muted-foreground w-14 shrink-0 truncate">{label}</span>
      <div className="flex-1 h-1.5 bg-foreground/10 rounded-sm overflow-hidden">
        <div className="h-full rounded-sm transition-all" style={{ width: `${Math.min(100, value)}%`, backgroundColor: color }} />
      </div>
      <span className="text-[9px] font-mono text-muted-foreground w-6 text-right">{value}</span>
    </div>
  );
}

interface CalibrationWeights {
  bqiWeights: Record<string, number>;
  radarWeights: Record<string, number>;
  runAt: string | null;
  populationSize: number | null;
  notes: string | null;
  isDefault: boolean;
  bqiIsDefault: boolean;
  radarIsDefault: boolean;
  bqiMaxProxyCorrelation: number;
  radarMaxProxyCorrelation: number;
}

interface MarketOverview {
  totalScoutLocked: number;
  totalBurned: number;
}

function formatScoutAmount(value: number | undefined): string {
  if (value == null) return "—";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

const DIM_META: Record<string, { label: string; color: string }> = {
  code:         { label: "Code",         color: "#3b82f6" },
  ecosystem:    { label: "Ecosystem",    color: "#14b8a6" },
  social:       { label: "Social",       color: "#f59e0b" },
  onchain:      { label: "Onchain",      color: "#8b5cf6" },
  verification: { label: "Verify",       color: "#10b981" },
};

export default function IntelligencePage() {
  usePageMeta({
    title: "Builder Intelligence — BuilderScout",
    description: "Explore builder score distributions, archetypes, rankings, signal coverage, and historical market comparisons. Scores are not success probabilities.",
  });

  const { data: intelligence } = useQuery<AnalyticsData>({
    queryKey: ["/api/public/analytics-intelligence"],
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    refetchOnMount: "always",
  });

  const { data: calibration } = useQuery<CalibrationWeights>({
    queryKey: ["/api/public/calibration-weights"],
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: radarData } = useQuery<{ risingStars: RadarStar[] }>({
    queryKey: ["/api/talent-radar"],
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: scatterData } = useQuery<{ scatter: ScatterPoint[]; highPotentialCount: number }>({
    queryKey: ["/api/public/intelligence-scatter"],
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: modelData } = useQuery<ModelData>({
    queryKey: ["/api/public/intelligence-models"],
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: marketOverview } = useQuery<MarketOverview>({
    queryKey: ["/api/market/overview"],
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
  });

  const hasActiveTrajectoryModel =
    modelData?.trajectoryModel?.status === "active" &&
    Boolean(modelData.trajectoryModel.activeModelVersion);

  // Build live BQI weight segments sorted by weight desc from calibration API
  const liveBqiSegments = useMemo(() => {
    const weights = calibration?.bqiWeights ?? MODEL_STACK[0].segments.reduce((acc, s) => ({ ...acc, [s.label.toLowerCase()]: s.weight }), {} as Record<string, number>);
    return Object.entries(weights)
      .sort(([, a], [, b]) => b - a)
      .map(([key, weight]) => {
        const meta = DIM_META[key] ?? { label: key, color: "#94a3b8" };
        return { label: meta.label, weight, color: meta.color };
      });
  }, [calibration]);

  const liveRadarSegments = useMemo(() => {
    const weights = calibration?.radarWeights ?? {
      currentStrength: 0.30,
      trajectoryMomentum: 0.30,
      earlySignalScore: 0.25,
      consistencyScore: 0.15,
    };
    const labels: Record<string, string> = {
      currentStrength: "Strength",
      trajectoryMomentum: "Momentum",
      earlySignalScore: "Early Signal",
      consistencyScore: "Consistency",
    };
    const colors: Record<string, string> = {
      currentStrength: "#8b5cf6",
      trajectoryMomentum: "#a78bfa",
      earlySignalScore: "#c4b5fd",
      consistencyScore: "#ddd6fe",
    };
    return Object.entries(weights)
      .sort(([, a], [, b]) => b - a)
      .map(([key, weight]) => ({
        label: labels[key] ?? key,
        weight,
        color: colors[key] ?? "#94a3b8",
      }));
  }, [calibration]);

  const calibrationAge = useMemo(() => {
    if (!calibration?.runAt) return null;
    const ms = Date.now() - new Date(calibration.runAt).getTime();
    const days = Math.floor(ms / 86400000);
    if (days === 0) return "today";
    if (days === 1) return "1 day ago";
    return `${days} days ago`;
  }, [calibration]);

  const bqiHistogram = useMemo(() => {
    if (!intelligence?.scoreDistribution) return [];
    const buckets = Array.from({ length: 10 }, (_, i) => ({
      range: `${i * 10}–${i * 10 + 9}`,
      count: 0,
    }));
    for (const d of intelligence.scoreDistribution) {
      const idx = Math.min(9, Math.floor(d.builderQualityIndex / 10));
      buckets[idx].count++;
    }
    return buckets;
  }, [intelligence]);

  const liftData = useMemo(() => {
    if (!intelligence?.credentialSuccessCorrelation) return [];
    const LABELS: Record<string, string> = {
      "github_contributions": "GH Contributions", "github_stars": "GH Stars",
      "farcaster_followers": "Farcaster Followers", "onchain_mainnet_contracts_deployed": "Contracts Deployed",
      "onchain_total_contract_tx": "Contract TXs", "github_repositories": "GH Repos",
      "github_crypto_repo_commits": "Crypto Commits", "base_mainnet_contracts_deployed": "Contract Deployments",
      "human_checkmark": "Human Verified", "linkedin_verification": "LinkedIn", "ens_ownership": "ENS Owner",
      "farcaster_casts": "FC Casts",
    };
    return intelligence.credentialSuccessCorrelation
      .filter(c => c.liftRatio != null && c.liftRatio > 0)
      .slice(0, 8)
      .map(c => ({
        credential: LABELS[c.credential] || c.credential,
        lift: Math.round((c.liftRatio ?? 0) * 10) / 10,
        successPct: Math.round(c.successPercent),
      }));
  }, [intelligence]);

  const topHidden = intelligence?.unbackedBuilders?.slice(0, 8) ?? [];
  const topRising = radarData?.risingStars?.slice(0, 10) ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav currentPage="Intelligence" />
      <div className="pt-14">

        {/* ── Hero ───────────────────────────────────────── */}
        <div className="border-b border-foreground/10 bg-foreground/[0.015]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
            <div className="flex items-center gap-2 mb-3">
              <Brain className="h-5 w-5 text-primary" />
              <p className={`${MONO} text-primary`}>Builder Intelligence</p>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] mb-3">
              Find Builders Through Their Evidence
            </h1>
            <p className="text-muted-foreground text-sm max-w-xl mb-8">
              Explore dated public signals, weighted BQI scores, and relative Talent Radar rankings. SCOUT market activity is a separate, network-specific feature; none of these scores is a success forecast.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              <StatCard label="Builders Tracked" value={intelligence?.totalBuilders?.toLocaleString() ?? "—"} icon={<Users className="h-4 w-4" />} />
              <StatCard
                label="Active score and ranking models"
                value={hasActiveTrajectoryModel ? "3" : "2"}
                sub={hasActiveTrajectoryModel
                  ? "BQI + Radar + P30D forecaster; see validation status below"
                  : "BQI + Radar; P30D outcomes are accumulating, not validated forecasts"}
                icon={<Brain className="h-4 w-4" />}
              />
              <StatCard label="Avg stored BQI" value={intelligence?.avgBqi ?? "—"} sub={intelligence ? `${intelligence.scoredBuilderCount.toLocaleString()} stored scores` : undefined} icon={<Activity className="h-4 w-4" />} />
              <StatCard label="Rising Stars" value={scatterData?.highPotentialCount ?? radarData?.risingStars?.length ?? "—"} sub="high Radar band" icon={<Star className="h-4 w-4" />} />
              <StatCard label="SCOUT Locked" value={marketOverview ? `${formatScoutAmount(marketOverview.totalScoutLocked)} SCOUT` : "—"} sub="Activity in BuilderScout's current market" icon={<Lock className="h-4 w-4" />} />
              <StatCard label="SCOUT Burned" value={marketOverview ? `${formatScoutAmount(marketOverview.totalBurned)} SCOUT` : "—"} sub="Cumulative unlock burns in this market" icon={<Flame className="h-4 w-4" />} />
              <StatCard label="Historical launch records" value={intelligence?.totalWinners ?? "—"} sub="dataset labels, not model outcomes" icon={<Zap className="h-4 w-4" />} />
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-16">

          {/* ── Population Overview ─────────────────────────── */}
          <section data-testid="section-population">
            <SectionHeader
              label="Population Distribution"
              title="BQI Score Bands & Archetypes"
              sub="Distribution of stored BQI scores and descriptive builder classifications; score bands are not success tiers."
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`${CHART_BG} p-4`} data-testid="chart-bqi-histogram">
                <p className={`${MONO} text-muted-foreground mb-3`}>BQI Score Distribution</p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bqiHistogram} margin={{ top: 5, right: 5, bottom: 5, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.05} />
                      <XAxis dataKey="range" tick={{ fontSize: 10, fill: "#94a3b8" }} tickMargin={8} />
                      <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} width={38} />
                      <Tooltip
                        contentStyle={{ fontSize: 11, fontFamily: "monospace", backgroundColor: "#0f1117", border: "1px solid rgba(148,163,184,0.15)", color: "#e2e8f0" }}
                        labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#94a3b8" }}
                        formatter={(v: number) => [v, "builders"]}
                      />
                      <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                        {bqiHistogram.map((_, i) => (
                          <Cell key={i} fill={i < 3 ? "#94a3b8" : i < 6 ? "#3b82f6" : i < 8 ? "#8b5cf6" : "#10b981"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {intelligence?.archetypeDistribution && intelligence.archetypeDistribution.length > 0 && (
                <div className={`${CHART_BG} p-4`} data-testid="chart-archetype-donut">
                  <p className={`${MONO} text-muted-foreground mb-3`}>Archetype Breakdown</p>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={intelligence.archetypeDistribution}
                          dataKey="count" nameKey="name"
                          cx="50%" cy="43%" innerRadius={38} outerRadius={68}
                          paddingAngle={2}
                          label={false}
                          labelLine={false}
                        >
                          {intelligence.archetypeDistribution.map((e, i) => (
                            <Cell key={i} fill={ARCHETYPE_COLORS[e.name] || e.color || "#94a3b8"} stroke="var(--background)" strokeWidth={2} />
                          ))}
                        </Pie>
                        <Legend
                          verticalAlign="bottom"
                          align="center"
                          iconSize={7}
                          wrapperStyle={{ fontSize: 9, fontFamily: "monospace", color: "#94a3b8", lineHeight: "18px" }}
                        />
                        <Tooltip
                          contentStyle={{ fontSize: 11, fontFamily: "monospace", backgroundColor: "#0f1117", border: "1px solid rgba(148,163,184,0.15)", color: "#e2e8f0" }}
                          labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#94a3b8" }}
                          formatter={(v: number, _, p: any) => [`${v} builders (${p.payload.percent.toFixed(1)}%)`, p.payload.name]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* ── Archetype DNA ───────────────────────────────── */}
          {intelligence?.archetypeRadar && intelligence.archetypeRadar.length > 0 && (
            <section data-testid="section-archetype-dna">
              <SectionHeader
                label="Archetype Profiles"
                title="Dimension DNA by Archetype"
                sub="Average scoring dimensions for each builder archetype. Each archetype has a distinct fingerprint."
              />
              <div className={`${CHART_BG} p-4`}>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius={100} data={[
                      { dim: "Code",     ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.code])) },
                      { dim: "Social",   ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.social])) },
                      { dim: "Onchain",  ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.onchain])) },
                      { dim: "Verify",   ...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.verification])) },
                      { dim: "Ecosystem",...Object.fromEntries(intelligence.archetypeRadar.map(a => [a.archetype, a.ecosystem])) },
                    ]}>
                      <PolarGrid stroke="currentColor" opacity={0.1} />
                      <PolarAngleAxis dataKey="dim" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                          <PolarRadiusAxis tick={{ fontSize: 10, fill: "#94a3b8" }} domain={[0, 100]} />
                      {intelligence.archetypeRadar.map(a => (
                        <Radar key={a.archetype} name={a.archetype} dataKey={a.archetype}
                          stroke={ARCHETYPE_COLORS[a.archetype] || a.color}
                          fill={ARCHETYPE_COLORS[a.archetype] || a.color}
                          fillOpacity={0.12}
                        />
                      ))}
                      <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#94a3b8" }} />
                      <Tooltip contentStyle={{ fontSize: 10, fontFamily: "monospace", backgroundColor: "#0f1117", border: "1px solid rgba(148,163,184,0.15)", color: "#e2e8f0" }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#94a3b8" }} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          )}
          {intelligence && intelligence.archetypeRadar?.length === 0 && (
            <section data-testid="section-archetype-dna-unavailable">
              <SectionHeader
                label="Archetype detail"
                title="Dimension comparison not available"
                sub="Current score records do not retain the component values needed for a truthful archetype radar chart. The page does not substitute zeroes for missing dimensions."
              />
            </section>
          )}

          {/* ── Model Stack ────────────────────────────────── */}
          <section data-testid="section-model-stack">
            <SectionHeader
              label="Scoring Architecture"
              title="Scoring and Market Signal Layers"
              sub="BQI and Talent Radar are separate discovery outputs. The optional market uses its own 55/45 formula; participation and proxy calibration are not future-outcome training."
            />
            <div className="space-y-2">
              {MODEL_STACK.map((layer, i) => (
                <div key={i} className={`${CHART_BG} p-4 flex flex-col sm:flex-row sm:items-start gap-4`} data-testid={`card-layer-${i + 1}`}>
                  <div className="shrink-0 sm:w-48">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 border rounded-sm" style={{ borderColor: `${layer.color}40`, color: layer.color, backgroundColor: `${layer.color}10` }}>{layer.layer}</span>
                      {i < 2 && calibration && (
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-sm border ${
                          (i === 0 ? calibration.bqiIsDefault : calibration.radarIsDefault)
                            ? "text-amber-400/70 border-amber-400/20"
                            : "text-muted-foreground/60 border-foreground/10"
                        }`}>
                          {(i === 0 ? calibration.bqiIsDefault : calibration.radarIsDefault)
                            ? "design defaults"
                            : `proxy-calibrated ${calibrationAge}`}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs font-semibold leading-tight mt-1">{layer.label}</p>
                    <p className="text-[10px] font-mono text-muted-foreground mt-0.5">Score: {layer.score}</p>
                    {i === 0 && calibration?.populationSize && (
                      <p className="text-[9px] font-mono text-muted-foreground/50 mt-0.5">n={calibration.populationSize} builders</p>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <p className="text-xs text-muted-foreground leading-relaxed">{layer.desc}</p>
                    <WeightBar segments={i === 0 ? liveBqiSegments : i === 1 ? liveRadarSegments : layer.segments} />
                  </div>
                  {i < MODEL_STACK.length - 1 && (
                    <div className="sm:hidden flex justify-center text-muted-foreground/40">
                      <ChevronRight className="h-4 w-4 rotate-90" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* ── BQI × Radar Scatter ─────────────────────────── */}
          {scatterData && scatterData.scatter.length > 0 && (
            <section data-testid="section-scatter">
              <SectionHeader
                label="Signal Matrix"
                title="BQI × Talent Radar — Quality vs Trajectory"
                sub="Each dot is a builder. BQI summarizes weighted evidence; Talent Radar provides a relative trajectory ranking. Neither axis is a probability."
              />
              <div className={`${CHART_BG} p-4`}>
                <div className="flex flex-wrap gap-3 mb-3 px-1">
                  {Object.entries(ARCHETYPE_COLORS).map(([name, color]) => (
                    <span key={name} className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                      <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: color }} />
                      {name}
                    </span>
                  ))}
                  <span className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 ml-auto">
                    <span className="w-2 h-2 rounded-full inline-block bg-emerald-400" />
                    high Radar band
                  </span>
                </div>
                <div className="h-80" data-testid="chart-bqi-radar-scatter">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 20, bottom: 30, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.05} />
                      <XAxis type="number" dataKey="bqi" name="BQI" domain={[0, 100]} tickCount={6}
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                        label={{ value: "BQI · quality", position: "insideBottom", offset: -18, fontSize: 10, fill: "#94a3b8" }}
                      />
                      <YAxis type="number" dataKey="radarScore" name="Radar Score" domain={[0, 100]}
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                        label={{ value: "Radar · relative trajectory", angle: -90, position: "insideLeft", offset: 10, fontSize: 10, fill: "#94a3b8" }}
                        width={55}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0]?.payload as ScatterPoint;
                          return (
                            <div className="bg-background/95 border border-foreground/10 p-3 text-xs font-mono shadow-lg backdrop-blur-sm space-y-1">
                              <p className="font-semibold">{d?.name}</p>
                              <p className="text-muted-foreground flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: d?.color }} />
                                {d?.archetype}
                              </p>
                              <p className="text-muted-foreground">BQI: <span className="text-foreground">{d?.bqi}</span> | Radar: <span className="text-foreground">{d?.radarScore}</span></p>
                              {d?.highPotential && <p className="text-emerald-400 font-medium">High Radar band</p>}
                            </div>
                          );
                        }}
                      />
                      <Scatter data={scatterData.scatter} name="Builders">
                        {scatterData.scatter.map((entry, i) => (
                          <Cell
                            key={i}
                            fill={entry.highPotential ? "#10b981" : entry.color}
                            opacity={entry.highPotential ? 0.95 : 0.5}
                            stroke={entry.highPotential ? "#10b981" : "none"}
                            strokeWidth={entry.highPotential ? 1 : 0}
                          />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          )}

          {/* ── Rising Stars ────────────────────────────────── */}
          {topRising.length > 0 && (
            <section data-testid="section-rising-stars">
              <SectionHeader
                label="Talent Radar"
                title="Radar Leaders"
                sub="Ranked by Talent Radar, a relative assessment of current strength, trajectory momentum, early signals, and consistency."
              />
              <div className="space-y-2">
                {topRising.map((star, i) => (
                  <div key={star.builderId} className={`${CHART_BG} p-4 flex flex-col sm:flex-row sm:items-center gap-4`} data-testid={`card-rising-${star.builderId}`}>
                    <div className="flex items-center gap-3 sm:w-48 shrink-0">
                      <span className="font-mono text-xs text-muted-foreground w-4 shrink-0">{i + 1}</span>
                      <div className="min-w-0">
                        <a href={`/builder/${star.builderId}`} className="font-mono text-xs font-semibold hover:text-primary transition-colors truncate block">
                          {star.builderName}
                        </a>
                        {star.twitterHandle && (
                          <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Twitter className="h-2.5 w-2.5" />@{star.twitterHandle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-center">
                        <p className="font-mono text-lg font-bold text-violet-400">{star.radarScore}</p>
                        <p className="text-[9px] font-mono text-muted-foreground">RADAR</p>
                      </div>
                      <div className="text-center">
                        <p className="text-[9px] font-mono text-muted-foreground">{star.snapshotCount} snapshots</p>
                        <p className="text-[9px] font-mono text-muted-foreground mt-0.5">{star.daysSinceFirstSeen} days tracked</p>
                      </div>
                    </div>

                    <div className="flex-1 space-y-1.5">
                      <MiniBar value={star.components.currentStrength} color="#3b82f6" label="Strength" />
                      <MiniBar value={star.components.trajectoryMomentum} color="#8b5cf6" label="Momentum" />
                      <MiniBar value={star.components.earlySignalScore} color="#f59e0b" label="Early Signal" />
                      <MiniBar value={star.components.consistencyScore} color="#10b981" label="Consistency" />
                      {star.trajectoryPotentialScore != null && (
                        <MiniBar value={star.trajectoryPotentialScore} color="#06b6d4" label="30d Growth Forecast" />
                      )}
                    </div>

                    {star.topFactors.length > 0 && (
                      <div className="sm:w-40 shrink-0">
                        <p className="text-[9px] font-mono text-muted-foreground mb-1">Top factors</p>
                        <div className="flex flex-wrap gap-1">
                          {star.topFactors.slice(0, 3).map((f, fi) => (
                            <span key={fi} className="text-[9px] font-mono px-1 py-0.5 border border-foreground/10 bg-foreground/[0.03] rounded-sm text-muted-foreground">
                              {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── Credential Signal Lift ──────────────────────── */}
          {liftData.length > 0 && (
            <section data-testid="section-lift">
              <SectionHeader
                label="Observed Associations"
                title="Credential Differences in Token-Launch Cohorts"
                sub="Descriptive comparison of observed launch rates in this dataset. It is not causal evidence or a forecast; cohort size and selection effects matter."
              />
              <div className={`${CHART_BG} p-4`}>
                <div className="h-64" data-testid="chart-credential-lift">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={liftData} layout="vertical" margin={{ top: 5, right: 60, bottom: 5, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.05} horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: "#94a3b8" }} tickFormatter={(v) => `${v}x`} domain={[0, "dataMax + 0.5"]} />
                      <YAxis type="category" dataKey="credential" tick={{ fontSize: 10, fill: "#94a3b8" }} width={120} />
                      <Tooltip
                        contentStyle={{ fontSize: 11, fontFamily: "monospace", backgroundColor: "#0f1117", border: "1px solid rgba(148,163,184,0.15)", color: "#e2e8f0" }}
                        labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#94a3b8" }}
                        formatter={(v: number) => [`${v}x`, "Observed rate vs. baseline"]}
                      />
                      <Bar dataKey="lift" radius={[0, 2, 2, 0]} label={{ position: "right", fontSize: 10, fill: "#94a3b8", formatter: (v: number) => `${v}x` }}>
                        {liftData.map((_, i) => (
                          <Cell key={i} fill={i < 3 ? "#10b981" : i < 6 ? "#3b82f6" : "#94a3b8"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          )}

          {/* ── Hidden Potential ────────────────────────────── */}
          {topHidden.length > 0 && (
            <section data-testid="section-hidden">
              <SectionHeader
                label="Unbacked Builders"
                title="Unbacked Builders to Explore"
                sub="Profiles above the BQI threshold without a matching token or scout record in this dataset. BQI is a prioritization score, not a prediction."
              />
              <div className="space-y-2">
                {topHidden.map((b, i) => (
                  <div key={b.id} className={`${CHART_BG} p-3 flex items-center gap-3`} data-testid={`row-hidden-${b.id}`}>
                    <span className="font-mono text-xs text-muted-foreground w-5 text-right shrink-0">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <a href={`/builder/${b.id}`} className="font-mono text-xs font-semibold hover:text-primary transition-colors">
                          {b.name}
                        </a>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 border border-foreground/10 rounded-sm text-muted-foreground" style={{ borderColor: `${ARCHETYPE_COLORS[b.archetype] || "#94a3b8"}40`, color: ARCHETYPE_COLORS[b.archetype] || "#94a3b8" }}>
                          {b.archetype}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 flex-wrap">
                        {b.twitterHandle && <span className="text-[9px] font-mono text-muted-foreground flex items-center gap-1"><Twitter className="h-2.5 w-2.5" />@{b.twitterHandle}</span>}
                        {b.githubHandle && <span className="text-[9px] font-mono text-muted-foreground flex items-center gap-1"><Github className="h-2.5 w-2.5" />{b.githubHandle}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold text-blue-400">{b.builderQualityIndex}</p>
                        <p className="text-[9px] font-mono text-muted-foreground">BQI</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── Model Performance ───────────────────────────── */}
          <section data-testid="section-model-performance">
            <SectionHeader
              label="Model Performance"
              title="Calibration & Signal Monitoring"
              sub="Proxy-weight history, data coverage, descriptive 90-day BQI follow-up, and differences between model scores and market conviction. These diagnostics do not establish calibrated success probabilities."
            />
            {modelData?.generatedAt && (
              <p className="text-[9px] font-mono text-muted-foreground mb-4 -mt-2">
                Data checked {new Date(modelData.generatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · charts refresh every 5 minutes while this page is open
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4" data-testid="model-operation-status">
              <div className={`${CHART_BG} p-4`}>
                <p className={`${MONO} text-muted-foreground mb-2`}>Roster Score Publication</p>
                <p className="text-lg font-semibold" data-testid="score-publication-coverage">
                  {modelData?.scorePublication
                    ? `${modelData.scorePublication.covered.toLocaleString()} / ${modelData.scorePublication.total.toLocaleString()}`
                    : "Loading status"}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {modelData?.scorePublication?.status === "published"
                    ? "BQI and Radar use the latest published calibration."
                    : modelData?.scorePublication
                      ? `${modelData.scorePublication.pending.toLocaleString()} pending · ${modelData.scorePublication.failed.toLocaleString()} failed`
                      : "Checking current score coverage."}
                </p>
              </div>

              <div className={`${CHART_BG} p-4`}>
                <p className={`${MONO} text-muted-foreground mb-2`}>Proxy-Weight Calibration</p>
                <p className="text-sm font-semibold" data-testid="calibration-freshness">
                  {modelData?.calibrationLastUpdatedAt
                    ? new Date(modelData.calibrationLastUpdatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
                    : "No calibration run"}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  Global evidence-weight adjustment; rate-limited to one run per 72 hours. This is not future-outcome training.
                </p>
              </div>

              <div className={`${CHART_BG} p-4`}>
                <p className={`${MONO} text-muted-foreground mb-2`}>30-Day Growth Model</p>
                <p className="text-sm font-semibold" data-testid="trajectory-model-status">
                  {modelData?.trajectoryModel?.status === "active"
                    ? "Promoted model active"
                    : modelData?.trajectoryModel?.status === "candidate_evaluated"
                      ? "Research candidate only"
                      : "No evaluation recorded"}
                </p>
                {modelData?.trajectoryModel ? (
                  <>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {modelData.trajectoryModel.activeModelVersion
                        ? `${modelData.trajectoryModel.trainingPairs?.toLocaleString() ?? "—"} mature pairs · ${modelData.trajectoryModel.trainingEntities?.toLocaleString() ?? "—"} builders`
                        : `${modelData.trajectoryModel.trainPairs.toLocaleString()} train / ${modelData.trajectoryModel.testPairs.toLocaleString()} held-out pairs · ${modelData.trajectoryModel.testEntities.toLocaleString()} test builders`}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {modelData.trajectoryModel.promotionBlockers.length
                        ? modelData.trajectoryModel.promotionBlockers.slice(0, 2).join("; ")
                        : modelData.trajectoryModel.status === "active"
                          ? `Trained ${modelData.trajectoryModel.trainedAt ? new Date(modelData.trajectoryModel.trainedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "date unavailable"}`
                          : `Last evaluation ${modelData.trajectoryModel.lastEvaluatedAt ? new Date(modelData.trajectoryModel.lastEvaluatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "not recorded"}`}
                    </p>
                  </>
                ) : (
                  <p className="text-[10px] text-muted-foreground mt-1">Checking the pooled training candidate and promotion gates.</p>
                )}
                <p className="text-[9px] text-muted-foreground mt-2">
                  One pooled model, not a separate trained model per builder. Forecasts appear only after promotion.
                </p>
              </div>
            </div>

            {/* Descriptive follow-up + calibration history */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div className={`${CHART_BG} p-4 flex flex-col`} data-testid="chart-bqi-followup">
                <p className={`${MONO} text-muted-foreground mb-1`}>90-Day BQI Follow-up</p>
                {modelData?.bqiFollowup?.lastUpdatedAt && (
                  <p className="text-[9px] font-mono text-muted-foreground mb-3">
                    Updated {new Date(modelData.bqiFollowup.lastUpdatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </p>
                )}
                <p className="mb-3 text-[9px] leading-4 text-muted-foreground">
                  Share of observed high-Radar builders with follow-up whose BQI rose by at least 5 points; this is descriptive tracking, not model recall or a success probability.
                </p>
                {!modelData?.bqiFollowup ? (
                  <div className="flex-1 flex items-center justify-center">
                    <p className="text-xs font-mono text-muted-foreground">Loading…</p>
                  </div>
                ) : (() => {
                  const pr = modelData.bqiFollowup;
                  const latest = pr.cycles[0];
                  const noCohort = pr.cycles.every((c: any) => c.cohortSize === 0);

                  const trackingPct: number = latest?.trackingProgressPct ?? 0;
                  const trackingLabel = `${trackingPct}% tracked`;
                  const trackingColor = trackingPct >= 85 ? "text-emerald-400" : trackingPct >= 60 ? "text-blue-400" : trackingPct >= 30 ? "text-yellow-400" : "text-amber-500";
                  const trackingBarColor = trackingPct >= 85 ? "#10b981" : trackingPct >= 60 ? "#3b82f6" : trackingPct >= 30 ? "#eab308" : "#f59e0b";

                  if (noCohort) return (
                    <div className="flex-1 flex flex-col justify-center gap-2">
                      <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                        No qualifying cohort yet — no builders above the Radar threshold have baseline snapshots near this observation window.
                      </p>
                      <p className="text-[9px] font-mono text-muted-foreground">The cohort requires a baseline snapshot and a later BQI observation.</p>
                    </div>
                  );

                  return (
                    <div className="flex flex-col gap-3 flex-1">
                      {/* Headline descriptive follow-up rate + tracking status */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-4xl font-mono font-bold tabular-nums leading-none" data-testid="text-observed-improvement-pct">
                            {pr.currentObservedImprovementPct !== null ? `${pr.currentObservedImprovementPct}%` : "—"}
                          </p>
                          <p className="text-[10px] font-mono text-muted-foreground mt-1">
                            {pr.currentImproved} of {pr.currentCohortSize} with follow-up improved ≥5 BQI points
                          </p>
                        </div>
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border mt-0.5 shrink-0 ${trackingColor} border-current/30`}>
                          {trackingLabel}
                        </span>
                      </div>

                      {/* Observation-window and follow-up coverage */}
                      <div className="space-y-1.5">
                        <div>
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="text-[8px] font-mono text-muted-foreground">Window × data tracked</span>
                            <span className="text-[8px] font-mono text-muted-foreground">{trackingPct}%</span>
                          </div>
                          <div className="h-1 rounded-full bg-white/5 overflow-hidden">
                            <div className="h-full rounded-full transition-all" style={{ width: `${trackingPct}%`, backgroundColor: trackingBarColor }} />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-[8px] font-mono text-muted-foreground">Time</span>
                              <span className="text-[8px] font-mono text-muted-foreground">{latest?.timeElapsedPct ?? 0}%</span>
                            </div>
                            <div className="h-0.5 rounded-full bg-white/5 overflow-hidden">
                              <div className="h-full rounded-full bg-blue-500/50 transition-all" style={{ width: `${latest?.timeElapsedPct ?? 0}%` }} />
                            </div>
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-[8px] font-mono text-muted-foreground">Coverage</span>
                              <span className="text-[8px] font-mono text-muted-foreground">{latest?.coverageScore ?? 0}%</span>
                            </div>
                            <div className="h-0.5 rounded-full bg-white/5 overflow-hidden">
                              <div className="h-full rounded-full bg-purple-500/50 transition-all" style={{ width: `${latest?.coverageScore ?? 0}%` }} />
                            </div>
                          </div>
                        </div>
                        <p className="text-[8px] font-mono text-muted-foreground">
                          {latest?.daysElapsed ?? 0}d elapsed · {latest?.isComplete ? "window complete" : `${90 - (latest?.daysElapsed ?? 0)}d remaining`} · {latest?.withFollowup ?? 0}/{latest?.cohortSize ?? 0} builders with data
                        </p>
                      </div>

                      {/* Sparkline — cycles with cohort data */}
                      {(() => {
                        const sparkData = pr.cycles
                          .filter((c: any) => c.cohortSize > 0)
                          .map((c: any, i: number) => ({ cycle: `C${i + 1}`, improvement: c.observedImprovementPct ?? 0 }));
                        if (sparkData.length < 2) return (
                          <p className="text-[8px] font-mono text-muted-foreground mt-auto">
                            {pr.cycles.length} calibration cycle{pr.cycles.length !== 1 ? "s" : ""} · more cycles needed for trend
                          </p>
                        );
                        return (
                          <div className="h-14 mt-auto">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={sparkData} margin={{ top: 4, right: 4, bottom: 4, left: -20 }}>
                                <YAxis domain={[0, 100]} hide />
                                <Tooltip
                                  contentStyle={{ fontSize: 10, fontFamily: "monospace", backgroundColor: "#0f1117", border: "1px solid rgba(148,163,184,0.15)", color: "#e2e8f0" }}
                                  labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#94a3b8" }}
                                  formatter={(v: number) => [`${v}%`, "BQI follow-up rate"]}
                                />
                              <Line type="monotone" dataKey="improvement" stroke="#10b981" strokeWidth={2} dot={{ r: 3, fill: "#10b981" }} />
                            </LineChart>
                          </ResponsiveContainer>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}
              </div>

              {/* Calibration History — spans 2 cols */}
              <div className="md:col-span-2">
                <div className="flex items-baseline justify-between mb-1">
                  <p className={`${MONO} text-muted-foreground`}>BQI Proxy-Weight History ({modelData?.calibrationHistory?.length ?? 0} runs)</p>
                  {modelData?.calibrationLastUpdatedAt && (
                    <p className="text-[9px] font-mono text-muted-foreground">
                      Last run {new Date(modelData.calibrationLastUpdatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  )}
                </div>
                {(modelData?.calibrationHistory?.length ?? 0) < 2 ? (
                  <div className={`${CHART_BG} p-8 flex items-center justify-center`} data-testid="chart-calibration-empty">
                    <p className="text-xs font-mono text-muted-foreground">No calibration history yet — run model calibration at least twice to see weight drift.</p>
                  </div>
                ) : (
                  <div className={`${CHART_BG} p-4`} data-testid="chart-calibration-history">
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={[...(modelData?.calibrationHistory ?? [])].reverse().map((c, i) => ({
                            run: `Run ${i + 1}`,
                            date: new Date(c.runAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
                            Code: Math.round(c.bqiWeights?.code ?? 0),
                            Social: Math.round(c.bqiWeights?.social ?? 0),
                            Onchain: Math.round(c.bqiWeights?.onchain ?? 0),
                            Verify: Math.round(c.bqiWeights?.verification ?? 0),
                            Ecosystem: Math.round(c.bqiWeights?.ecosystem ?? 0),
                          }))}
                          margin={{ top: 5, right: 20, bottom: 5, left: -10 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.05} />
                          <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={18} tick={{ fontSize: 9, fill: "#94a3b8" }} />
                          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 9, fill: "#94a3b8" }} tickFormatter={v => `${v}%`} />
                          <Tooltip
                            contentStyle={{ fontSize: 11, fontFamily: "monospace", backgroundColor: "#0f1117", border: "1px solid rgba(148,163,184,0.15)", color: "#e2e8f0" }}
                            labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#94a3b8" }}
                            formatter={(v: number, name: string) => [`${v}%`, name]}
                          />
                          <Legend wrapperStyle={{ fontSize: 10, fontFamily: "monospace", color: "#94a3b8" }} />
                          <Line type="monotone" dataKey="Code" stroke="#3b82f6" strokeWidth={1.5} dot={{ r: 2 }} />
                          <Line type="monotone" dataKey="Social" stroke="#f59e0b" strokeWidth={1.5} dot={{ r: 2 }} />
                          <Line type="monotone" dataKey="Onchain" stroke="#8b5cf6" strokeWidth={1.5} dot={{ r: 2 }} />
                          <Line type="monotone" dataKey="Verify" stroke="#10b981" strokeWidth={1.5} dot={{ r: 2 }} />
                          <Line type="monotone" dataKey="Ecosystem" stroke="#14b8a6" strokeWidth={1.5} dot={{ r: 2 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Signal Effectiveness Heatmap + Data Coverage side by side */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              {/* Signal Effectiveness */}
              <div className={`${CHART_BG} p-4`} data-testid="chart-signal-effectiveness">
                <div className="flex items-baseline justify-between mb-3">
                  <p className={`${MONO} text-muted-foreground`}>Signal Correlation Matrix</p>
                  {modelData?.calibrationLastUpdatedAt && (
                    <p className="text-[9px] font-mono text-muted-foreground">
                      {new Date(modelData.calibrationLastUpdatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </p>
                  )}
                </div>
                {!modelData?.calibrationHistory?.length ? (
                  <div className="h-48 flex items-center justify-center">
                    <p className="text-xs font-mono text-muted-foreground">No calibration data yet.</p>
                  </div>
                ) : (() => {
                  const latest = modelData.calibrationHistory[0];
                  const rawMatrix = latest?.correlationMatrix;
                  const matrixArr: Array<{row: string; col: string; value: number}> = Array.isArray(rawMatrix)
                    ? rawMatrix as Array<{row: string; col: string; value: number}>
                    : Object.entries(rawMatrix as Record<string, Record<string, number>>).flatMap(([r, cols]) =>
                        Object.entries(cols).map(([c, v]) => ({ row: r, col: c, value: v }))
                      );
                  const rowKeys = Array.from(new Set(matrixArr.map(e => e.row))).slice(0, 6);
                  const colKeys = Array.from(new Set(matrixArr.map(e => e.col))).slice(0, 6);
                  if (rowKeys.length === 0) return (
                    <div className="h-48 flex items-center justify-center">
                      <p className="text-xs font-mono text-muted-foreground">No correlation data in latest run.</p>
                    </div>
                  );
                  const lookup = new Map(matrixArr.map(e => [`${e.row}::${e.col}`, e.value]));
                  const shortLabel = (s: string) => s.length > 8 ? s.slice(0, 7) + "…" : s;
                  const getColor = (v: number) => {
                    const abs = Math.abs(v);
                    if (abs >= 0.7) return v > 0 ? "#10b981" : "#ef4444";
                    if (abs >= 0.4) return v > 0 ? "#3b82f6" : "#f59e0b";
                    return "#94a3b8";
                  };
                  return (
                    <>
                      <p className="mb-2 text-[9px] leading-4 text-muted-foreground">Pairwise signal correlations are descriptive diagnostics, not causal effects or predictive importance.</p>
                      <div className="space-y-1">
                      {rowKeys.map(rowKey => (
                        <div key={rowKey} className="flex items-center gap-1">
                          <span className="text-[9px] font-mono text-muted-foreground w-16 shrink-0 truncate" title={rowKey}>{shortLabel(rowKey)}</span>
                          <div className="flex gap-0.5 flex-1">
                            {colKeys.map(colKey => {
                              const v = lookup.get(`${rowKey}::${colKey}`) ?? 0;
                              const rounded = Math.round(v * 100) / 100;
                              return (
                                <div
                                  key={colKey}
                                  className="flex-1 h-6 flex items-center justify-center text-[8px] font-mono rounded-sm"
                                  style={{ backgroundColor: `${getColor(v)}22`, color: getColor(v), border: `1px solid ${getColor(v)}33` }}
                                  title={`${rowKey} × ${colKey}: ${rounded}`}
                                >
                                  {rounded.toFixed(1)}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-0.5 mt-1 ml-[4.5rem]">
                        {colKeys.map(k => (
                          <div key={k} className="flex-1 text-center text-[8px] font-mono text-muted-foreground truncate" title={k}>{shortLabel(k)}</div>
                        ))}
                      </div>
                    </div>
                    </>
                  );
                })()}
              </div>

              {/* Data Coverage */}
              <div className={`${CHART_BG} p-4`} data-testid="chart-data-coverage">
                <div className="flex items-baseline justify-between mb-3">
                  <p className={`${MONO} text-muted-foreground`}>
                    Data Coverage
                    {modelData?.dataCoverage?.total ? <span className="ml-2 normal-case text-foreground/50">({modelData.dataCoverage.total.toLocaleString()} builders)</span> : null}
                  </p>
                  {modelData?.dataCoverage?.lastUpdatedAt && (
                    <p className="text-[9px] font-mono text-muted-foreground">
                      {new Date(modelData.dataCoverage.lastUpdatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </p>
                  )}
                </div>
                {!modelData?.dataCoverage?.signals?.length ? (
                  <div className="h-48 flex items-center justify-center">
                    <p className="text-xs font-mono text-muted-foreground">Loading…</p>
                  </div>
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={modelData.dataCoverage.signals} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.05} horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 9, fill: "#94a3b8" }} tickFormatter={v => `${v}%`} domain={[0, 100]} />
                        <YAxis type="category" dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} width={150} />
                        <Tooltip
                          contentStyle={{ fontSize: 11, fontFamily: "monospace", backgroundColor: "#0f1117", border: "1px solid rgba(148,163,184,0.15)", color: "#e2e8f0" }}
                          labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#94a3b8" }}
                          formatter={(v: number, _name: string, props: any) => [`${v}% (${props.payload.count} builders)`, "Coverage"]}
                        />
                        <Bar dataKey="pct" radius={[0, 2, 2, 0]} label={{ position: "right", fontSize: 9, fill: "#94a3b8", formatter: (v: number) => `${v}%` }}>
                          {modelData.dataCoverage.signals.map((s) => (
                            <Cell key={s.key} fill={s.pct >= 70 ? "#10b981" : s.pct >= 30 ? "#f59e0b" : "#ef4444"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* BIS vs Conviction Divergence */}
            {(modelData?.divergence?.length ?? 0) > 0 && (() => {
              const divData = modelData!.divergence;
              // Top-5 "market leads" = conviction > BIS by largest delta
              const marketLeads = [...divData]
                .filter(d => d.conviction > d.bis)
                .sort((a, b) => (b.conviction - b.bis) - (a.conviction - a.bis))
                .slice(0, 5);
              return (
                <div className={`${CHART_BG} p-4`} data-testid="chart-bis-conviction">
                  <div className="flex items-baseline justify-between mb-1">
                    <p className={`${MONO} text-muted-foreground`}>Historical BIS vs Market Conviction</p>
                    {modelData?.generatedAt && (
                      <p className="text-[9px] font-mono text-muted-foreground">
                        {new Date(modelData.generatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </p>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground mb-3">Historical composite score (x) vs legacy market conviction share (y). Market activity is not a builder-quality measure.</p>
                  <div className="h-72 relative">
                    {/* Quadrant labels rendered as absolutely-positioned text over the chart */}
                    <div className="absolute inset-0 pointer-events-none z-10" style={{ paddingLeft: 60, paddingBottom: 40, paddingTop: 10, paddingRight: 20 }}>
                      <div className="relative w-full h-full text-[9px] font-mono opacity-40">
                        <span className="absolute top-1 left-2">Market Leads</span>
                        <span className="absolute top-1 right-2 text-right">Aligned High</span>
                        <span className="absolute bottom-1 left-2">Both Weak</span>
                        <span className="absolute bottom-1 right-2 text-right">Model Leads</span>
                      </div>
                    </div>
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 10, right: 20, bottom: 30, left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.05} />
                        <XAxis type="number" dataKey="bis" name="BIS" domain={[0, 100]} tickCount={6}
                          tick={{ fontSize: 10, fill: "#94a3b8" }}
                          label={{ value: "Builder Intelligence Score (BIS)", position: "insideBottom", offset: -18, fontSize: 10, fill: "#94a3b8" }}
                        />
                        <YAxis type="number" dataKey="conviction" name="Conviction" domain={[0, 100]}
                          tick={{ fontSize: 10, fill: "#94a3b8" }}
                          label={{ value: "Conviction %", angle: -90, position: "insideLeft", offset: 10, fontSize: 10, fill: "#94a3b8" }}
                          width={60}
                        />
                        <ReferenceLine
                          segment={[{ x: 0, y: 0 }, { x: 100, y: 100 }]}
                          stroke="#94a3b8" strokeDasharray="4 4" strokeOpacity={0.35}
                        />
                        <ReferenceLine x={50} stroke="#94a3b8" strokeDasharray="2 4" strokeOpacity={0.2} />
                        <ReferenceLine y={50} stroke="#94a3b8" strokeDasharray="2 4" strokeOpacity={0.2} />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const d = payload[0]?.payload as { name: string; bis: number; conviction: number; archetype: string; radarScore: number };
                            const delta = d.conviction - d.bis;
                            const lead = delta > 5 ? "Market leads model" : delta < -5 ? "Model leads market" : "Aligned";
                            return (
                              <div className="bg-background/95 border border-foreground/10 p-2 text-xs font-mono shadow-lg space-y-0.5">
                                <p className="font-semibold truncate max-w-[160px]">{d?.name}</p>
                                <p className="text-muted-foreground">BIS: <span className="text-foreground">{d?.bis}</span> | Conv: <span className="text-foreground">{d?.conviction}%</span></p>
                                <p className="text-muted-foreground">Archetype: <span style={{ color: ARCHETYPE_COLORS[d.archetype] || "#94a3b8" }}>{d.archetype}</span></p>
                                <p className={delta > 5 ? "text-amber-400" : delta < -5 ? "text-blue-400" : "text-emerald-400"}>{lead} ({delta > 0 ? "+" : ""}{delta})</p>
                              </div>
                            );
                          }}
                        />
                        <Scatter data={divData} name="Builders">
                          {divData.map((entry, i) => (
                            <Cell key={i} fill={ARCHETYPE_COLORS[entry.archetype] || "#94a3b8"} opacity={0.7} />
                          ))}
                        </Scatter>
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Archetype legend */}
                  <div className="flex flex-wrap gap-3 mt-2 mb-3 justify-center">
                    {Object.entries(ARCHETYPE_COLORS).map(([archetype, color]) => (
                      <span key={archetype} className="flex items-center gap-1 text-[9px] font-mono text-muted-foreground">
                        <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: color }} />
                        {archetype}
                      </span>
                    ))}
                  </div>

                  {/* Top-5 "Market Leads" builders */}
                  {marketLeads.length > 0 && (
                    <div className="border-t border-foreground/5 pt-3">
                      <p className={`${MONO} text-muted-foreground mb-2`}>Top Market-Leads-Model Builders</p>
                      <div className="space-y-1">
                        {marketLeads.map((d) => (
                          <div key={d.id} className="flex items-center justify-between text-[10px] font-mono" data-testid={`row-market-lead-${d.id}`}>
                            <a
                              href={`/builder/${d.id}`}
                              className="text-amber-400 hover:underline truncate max-w-[160px]"
                            >
                              {d.name || d.twitterHandle || `Builder ${d.id}`}
                            </a>
                            <div className="flex items-center gap-3 text-muted-foreground shrink-0">
                              <span>BIS <span className="text-foreground">{d.bis}</span></span>
                              <span>Conv <span className="text-foreground">{d.conviction}%</span></span>
                              <span className="text-amber-400">+{d.conviction - d.bis} ahead</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </section>

          {/* ── Methodology ─────────────────────────────────── */}
          <section data-testid="section-methodology">
            <SectionHeader
              label="Full Methodology"
              title="Scoring Model Reference"
              sub="Complete breakdown of every formula, weight, and dimension in the BuilderScout scoring system."
            />
            <ScoringMethodology />
          </section>

        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
