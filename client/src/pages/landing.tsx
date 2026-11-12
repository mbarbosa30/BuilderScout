import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { smoothPath } from "@/lib/dashboard-utils";
import { useSiweSignIn } from "@/hooks/use-siwe-sign-in";
import { PublicNav, PublicFooter } from "@/components/public-nav";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Loader2, AlertCircle, Wallet, Flame, Lock, Gift, ArrowRight, Code2, Share2, Layers, ShieldCheck, Globe, Brain, Zap, Users, Activity, TrendingUp } from "lucide-react";
import { useAccount, useDisconnect } from "wagmi";
import { useAppKit } from "@reown/appkit/react";

interface MarketOverview {
  totalScoutLocked: number;
  totalBuilders: number;
  totalBuildersTracked: number;
  totalPositions: number;
  totalBurned: number;
  totalBuilderFees: number;
  volume24h: number;
  isStale?: boolean;
  topGainers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
  topLosers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
}

interface LeaderboardEntry {
  stats: {
    id: number;
    builderId: number;
    totalScoutLocked: number;
    totalShares: number;
    sharePrice: number;
    normalizedScore: number;
    backersCount: number;
  };
  builder: {
    id: number;
    displayName: string;
    imageUrl: string | null;
    score: number | null;
    bqiScore?: number | null;
    radarScore?: number | null;
    twitterHandle: string | null;
    mainRole: string | null;
    builderCode: string | null;
  };
  priceChange24h: number;
  sparkline7d: number[];
  talentScore: number;
  marketCap: number;
  volume24h: number;
  builderFeeEarned: number;
}

function MiniSparkline({ data, color = "#10b981", width = 48, height = 16 }: { data: number[]; color?: string; width?: number; height?: number }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((v - min) / range) * height;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="inline-block" role="img" aria-label="7-day market price trend">
      <path d={smoothPath(points)} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function formatScoutAmount(val: number | null | undefined): string {
  if (val == null) return "—";
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toFixed(0);
}

function LiveMetric({ label, value, detail, icon, accent = "text-foreground" }: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="min-w-0 border border-foreground/10 bg-background p-4 sm:p-5" data-testid={`metric-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
        <span className={accent}>{icon}</span>
      </div>
      <div className={`font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums ${accent}`}>{value}</div>
      <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground/70">{detail}</p>
    </div>
  );
}

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

interface CampaignConfig {
  enabled: boolean;
  totalAllocation: number;
  perUserAmount: number;
  totalClaimed: number;
  claimantCount: number;
  remaining: number;
}

export function CampaignStrip() {
  const { isAuthenticated, user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: campaign, isLoading, isError } = useQuery<CampaignConfig>({
    queryKey: ["/api/campaign/config"],
    queryFn: async () => {
      const res = await fetch("/api/campaign/config");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const { data: balance } = useQuery<{ balance: number; campaignBalance: number; vesting?: { vestedAmount: number; unvestedAmount: number; monthsElapsed: number; totalMonths: number; nextVestDate: string | null; fullyVested: boolean } }>({
    queryKey: ["/api/market/balance"],
    queryFn: async () => {
      const res = await fetch("/api/market/balance", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: isAuthenticated,
  });

  const hasClaimed = (balance?.campaignBalance ?? 0) > 0;

  const { data: eligibility, isLoading: eligibilityLoading } = useQuery<{ eligible: boolean; reason: string }>({
    queryKey: ["/api/campaign/eligibility"],
    queryFn: async () => {
      const res = await fetch("/api/campaign/eligibility", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: isAuthenticated && !!user?.emailVerified && campaign?.enabled === true && !hasClaimed,
    staleTime: 30000,
  });

  const claimCampaignMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/campaign/claim"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/campaign/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/campaign/eligibility"] });
      toast({ title: "100K Base market credits claimed!", description: "Your BuilderScout in-app credit budget for the Base market is now active." });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Claim failed";
      toast({ title: "Claim failed", description: msg, variant: "destructive" });
    },
  });

  if (isLoading || isError || !campaign) return null;

  if (!campaign.enabled) {
    return (
      <div className="border-b border-foreground/10 bg-foreground/[0.02]" data-testid="section-campaign">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-center gap-3 font-mono text-xs text-muted-foreground/60">
          <Gift className="h-3.5 w-3.5" />
          <span data-testid="text-campaign-ended">SCOUT Backing Budget campaign has ended</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`border-b border-foreground/10 sm:border-b ${hasClaimed ? "sm:border-primary/20 sm:bg-primary/[0.04]" : "sm:border-emerald-500/20 sm:bg-emerald-500/[0.04]"}`} data-testid="section-campaign">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2 sm:py-3">
        <div className="sm:hidden flex items-center justify-center gap-2 font-mono text-[10px] text-muted-foreground/50" data-testid="text-campaign-mobile">
          {hasClaimed ? (
            <a href="/market" className="hover:text-muted-foreground/70 transition-colors">
              {formatScoutAmount(balance?.vesting?.vestedAmount ?? 0)}/{formatScoutAmount(balance?.campaignBalance ?? 0)} Base market credits vested — <span className="underline">Back Builders</span>
            </a>
          ) : isAuthenticated && !user?.emailVerified ? (
            <a href="/portal" className="hover:text-muted-foreground/70 transition-colors">
              Free 100K Base market credits — <span className="underline">Verify email to claim</span>
            </a>
          ) : isAuthenticated && eligibility?.reason === "no_ml_score" ? (
              <span>Base market credits — eligibility score not yet computed</span>
          ) : isAuthenticated && (eligibility?.reason === "wallet_already_claimed") ? (
              <span>Base market credits — wallet already used for another account</span>
          ) : isAuthenticated && (eligibility?.reason === "campaign_ended") ? (
              <span>Base market-credit allocation fully distributed</span>
          ) : isAuthenticated && eligibility?.eligible ? (
            <button
              onClick={() => claimCampaignMutation.mutate()}
              disabled={claimCampaignMutation.isPending}
              className="hover:text-muted-foreground/70 transition-colors disabled:opacity-60"
            >
              {claimCampaignMutation.isPending ? "Claiming 100K Base market credits..." : <>Free 100K Base market credits — <span className="underline">Claim Now</span></>}
            </button>
          ) : isAuthenticated && eligibilityLoading ? (
              <span>Base market credits — checking eligibility...</span>
          ) : (
            <a href="/market" className="hover:text-muted-foreground/70 transition-colors">
              Free 100K Base market credits — <span className="underline">Connect wallet to claim</span>
            </a>
          )}
        </div>
        <div className="hidden sm:flex sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <Gift className={`h-3.5 w-3.5 ${hasClaimed ? "text-primary" : "text-emerald-500"}`} />
              <span className={`font-mono text-xs font-medium uppercase tracking-[0.1em] ${hasClaimed ? "text-primary" : "text-emerald-500"}`} data-testid="badge-campaign">
                {hasClaimed ? "Base Market Credit Active" : "Free 100K Base Market Credits"}
              </span>
            </div>
            <span className="text-foreground/15">|</span>
            <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground/70 min-w-0">
              {hasClaimed ? (
                <span data-testid="text-campaign-balance">
                  {formatScoutAmount(balance?.vesting?.vestedAmount ?? 0)} of {formatScoutAmount(balance?.campaignBalance ?? 0)} Base market credits vested
                  {balance?.vesting && !balance.vesting.fullyVested && (
                    <span className="text-muted-foreground/40 ml-1">({balance.vesting.monthsElapsed}/{balance.vesting.totalMonths} mo)</span>
                  )}
                </span>
              ) : (
                <span data-testid="text-campaign-description">BuilderScout in-app credits for backing builders in the Base market</span>
              )}
            </div>
          </div>
          {hasClaimed ? (
            <a
              href="/market"
              className="inline-flex items-center gap-1.5 shrink-0 font-mono text-xs font-medium text-primary hover:text-primary/80 transition-colors uppercase tracking-[0.1em] cursor-pointer"
              data-testid="button-campaign-cta"
            >
              Back Builders <ArrowRight className="h-3 w-3" />
            </a>
          ) : isAuthenticated && !user?.emailVerified ? (
            <a
              href="/portal"
              className="inline-flex items-center gap-1.5 shrink-0 font-mono text-xs font-medium text-amber-500 hover:text-amber-400 transition-colors uppercase tracking-[0.1em] cursor-pointer"
              data-testid="button-campaign-cta"
            >
              Verify Email <ArrowRight className="h-3 w-3" />
            </a>
          ) : isAuthenticated && eligibility?.reason === "no_ml_score" ? (
            <span className="inline-flex items-center shrink-0 font-mono text-xs text-muted-foreground/40 uppercase tracking-[0.1em]" data-testid="button-campaign-cta">
              Score pending
            </span>
          ) : isAuthenticated && eligibility?.reason === "wallet_already_claimed" ? (
            <span className="inline-flex items-center shrink-0 font-mono text-xs text-muted-foreground/40 uppercase tracking-[0.1em]" data-testid="button-campaign-cta">
              Wallet already used
            </span>
          ) : isAuthenticated && eligibility?.reason === "campaign_ended" ? (
            <span className="inline-flex items-center shrink-0 font-mono text-xs text-muted-foreground/40 uppercase tracking-[0.1em]" data-testid="button-campaign-cta">
              Fully distributed
            </span>
          ) : isAuthenticated && eligibility?.eligible ? (
            <button
              onClick={() => claimCampaignMutation.mutate()}
              disabled={claimCampaignMutation.isPending}
              className="inline-flex items-center gap-1.5 shrink-0 font-mono text-xs font-medium text-emerald-500 hover:text-emerald-400 transition-colors uppercase tracking-[0.1em] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              data-testid="button-campaign-cta"
            >
              {claimCampaignMutation.isPending ? (
                <><Loader2 className="h-3 w-3 animate-spin" /> Claiming...</>
              ) : (
                <>Claim Now <ArrowRight className="h-3 w-3" /></>
              )}
            </button>
          ) : isAuthenticated && eligibilityLoading ? (
            <span className="inline-flex items-center gap-1.5 shrink-0 font-mono text-xs text-muted-foreground/40 uppercase tracking-[0.1em]" data-testid="button-campaign-cta">
              <Loader2 className="h-3 w-3 animate-spin" /> Checking...
            </span>
          ) : (
            <a
              href="/market"
              className="inline-flex items-center gap-1.5 shrink-0 font-mono text-xs font-medium text-emerald-500 hover:text-emerald-400 transition-colors uppercase tracking-[0.1em] cursor-pointer"
              data-testid="button-campaign-cta"
            >
              Claim Credits <ArrowRight className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  usePageMeta({
    title: "BuilderScout — Intelligence for discovering builder potential",
    description: "Discover builders through public work, dated signals, and evidence-weighted scores. BQI and Talent Radar show trajectories, not calibrated success predictions.",
  });

  const { data: marketOverview } = useQuery<MarketOverview>({
    queryKey: ["/api/market/overview"],
    queryFn: async () => {
      const res = await fetch("/api/market/overview");
      if (!res.ok) throw new Error("Failed");
      return { ...await res.json(), isStale: res.headers.get("X-Data-Stale") === "true" };
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: archetypeData } = useQuery<{ archetypeDistribution: Array<{ name: string; count: number; percent: number; color: string }> }>({
    queryKey: ["/api/public/archetype-distribution"],
    queryFn: async () => {
      const res = await fetch("/api/public/archetype-distribution");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const { data: calibrationWeights } = useQuery<{
    bqiWeights: Record<string, number>;
    radarWeights: Record<string, number>;
    runAt: string | null;
    populationSize: number | null;
    isDefault: boolean;
    bqiIsDefault: boolean;
    radarIsDefault: boolean;
    bqiMaxProxyCorrelation: number;
    radarMaxProxyCorrelation: number;
  }>({
    queryKey: ["/api/public/calibration-weights"],
    queryFn: async () => {
      const res = await fetch("/api/public/calibration-weights");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    staleTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const { data: topBuilders = [], isError: topBuildersError } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/market/leaderboard", "landing"],
    queryFn: async () => {
      const res = await fetch("/api/market/leaderboard?limit=8");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState("");
  const [showEmailAuth, setShowEmailAuth] = useState(true);
  const { login, register, isLoggingIn, isRegistering, user, isAuthenticated } = useAuth();
  const isSubmitting = isLoggingIn || isRegistering;
  const isAuthenticatedBuilder = isAuthenticated && user?.role === "builder";

  const [, navigate] = useLocation();
  const { address, isConnected } = useAccount();
  const { open: openAppKit } = useAppKit();
  const { disconnect } = useDisconnect();

  const { signIn: handleWalletSign, isSigning, error: walletError, clearError: clearWalletError } = useSiweSignIn({
    onSuccess: (verifiedUser) => {
      if (verifiedUser?.needsOnboarding) {
        navigate("/onboarding");
      } else {
        navigate("/portal");
      }
    },
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    try {
      if (mode === "register") {
        const passwordBytes = new TextEncoder().encode(password).length;
        if (password.length < 12 || passwordBytes > 72) {
          throw new Error("Password must be at least 12 characters and no more than 72 bytes when encoded as UTF-8.");
        }
        await register({ email, password, firstName: firstName || undefined, lastName: lastName || undefined });
        navigate("/onboarding");
      } else {
        const signedInUser = await login({ email, password });
        navigate(signedInUser.isAdmin ? "/admin" : "/portal");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <PublicNav />

      <main className="pt-14">
        {/* Hero Section */}
        <section className="relative" data-testid="section-hero">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 md:py-16">
            <div className="max-w-4xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-6 sm:mb-8" data-testid="text-badge">Intelligence for discovering builder potential</p>
              <h1 className="text-[clamp(1.75rem,6vw,4.25rem)] font-light tracking-[-0.04em] leading-[1.15] mb-6 sm:mb-8" data-testid="text-headline">
                Discover talent<br />
                <span className="font-medium italic text-foreground/65">before the world notices.</span>
              </h1>
              <p className="text-sm sm:text-lg text-muted-foreground max-w-2xl mb-8 sm:mb-8 leading-relaxed" data-testid="text-subheadline">
                Look beyond follower counts. Explore the work, progress, and public signals behind emerging builders—and understand why they deserve a closer look.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-4 mb-8 sm:mb-8">
                <a href="/intelligence" className="px-5 py-3 border border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/8 transition-colors font-mono text-sm uppercase tracking-[0.1em] text-center" data-testid="button-hero-cta">
                  Explore builders
                </a>
                <a href="/how-it-works" className="h-10 sm:h-12 px-4 font-mono text-sm uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors inline-flex items-center justify-center border border-foreground/5 sm:border-0" data-testid="button-hero-market">
                  How the intelligence works
                </a>
              </div>

              <div className="border-t border-foreground/5 pt-5 sm:pt-6 space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground/70">
                  Part of Zeno Vision’s wider Surprise Intelligence ecosystem
                </p>
                <p className="text-[11px] text-muted-foreground/60 max-w-2xl">
                  BuilderScout’s evidence and ranking tools are live; direct Zeno and Offdiagonal data integrations remain planned, not operational.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-foreground/10 bg-foreground/[0.015]" aria-label="Live BuilderScout metrics" data-testid="section-live-metrics">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
            <div className="flex items-center justify-between gap-3 mb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-400">BuilderScout at a glance</p>
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground/60">
                <span className={`h-1.5 w-1.5 rounded-full ${marketOverview?.isStale ? "bg-amber-400" : marketOverview ? "bg-emerald-400" : "bg-muted-foreground/40"}`} />
                {marketOverview?.isStale ? "Market data cached" : marketOverview ? "Live market data" : "Loading live metrics"}
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
              <LiveMetric
                label="Builder profiles"
                value={marketOverview ? marketOverview.totalBuildersTracked.toLocaleString() : "—"}
                detail="Public profiles in the discovery universe"
                icon={<Users className="h-4 w-4" />}
                accent="text-sky-400"
              />
              <LiveMetric
                label="Scoring models"
                value="2"
                detail="BQI and Talent Radar; these rank evidence, not success probability"
                icon={<Brain className="h-4 w-4" />}
                accent="text-violet-400"
              />
              <LiveMetric
                label="SCOUT locked"
                value={marketOverview ? `${formatScoutAmount(marketOverview.totalScoutLocked)} SCOUT` : "—"}
                detail="In BuilderScout’s current Base market"
                icon={<Lock className="h-4 w-4" />}
                accent="text-emerald-400"
              />
              <LiveMetric
                label="SCOUT burned"
                value={marketOverview ? `${formatScoutAmount(marketOverview.totalBurned)} SCOUT` : "—"}
                detail="Cumulative burns from the current Base market"
                icon={<Flame className="h-4 w-4" />}
                accent="text-orange-400"
              />
            </div>
            <p className="mt-3 text-[10px] text-muted-foreground/60" data-testid="text-live-calibration-status">
              {calibrationWeights?.runAt
                ? `Latest calibration ${new Date(calibrationWeights.runAt).toLocaleDateString()} · ${calibrationWeights.populationSize?.toLocaleString() ?? "—"} builders · BQI ${calibrationWeights.bqiIsDefault ? "default" : "proxy-calibrated"} / Radar ${calibrationWeights.radarIsDefault ? "default" : "proxy-calibrated"}`
                : "Calibration status will appear when model data is available."}
            </p>
          </div>
        </section>

        <div className="border-y border-foreground/10 bg-emerald-500/[0.04]" data-testid="notice-scout-migration">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">SCOUT has project deployments on Solana, Base, and Celo. BuilderScout’s current market actions remain on its existing Base market contract.</span>
            <a href="/migration" className="font-medium text-emerald-400 hover:underline" data-testid="link-scout-migration">SCOUT network details →</a>
          </div>
        </div>

        <CampaignStrip />

        {/* Top Builders Leaderboard */}
        {(topBuilders.length > 0 || topBuildersError) && (
          <section className="border-t border-foreground/5" data-testid="section-top-builders">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-14">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="badge-top-builders">Base Market Leaders</p>
                </div>
                <a
                  href="/market"
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary hover:underline"
                  data-testid="link-top-builders-market"
                >
                  View Full Market &rarr;
                </a>
              </div>
              {topBuildersError && (
                <div className="text-center py-8" data-testid="error-top-builders">
                  <p className="font-mono text-sm text-red-400/60">Failed to load builders</p>
                </div>
              )}
              {/* Mobile card layout */}
              <div className="sm:hidden space-y-3" data-testid="cards-top-builders-mobile">
                {topBuilders.map((entry, i) => {
                  const pc = entry.priceChange24h ?? 0;
                  return (
                    <a
                      key={entry.builder.id}
                      href={`/builder/${entry.builder.id}`}
                      className="block border border-foreground/5 p-3 hover:bg-foreground/[0.02] transition-colors"
                      data-testid={`card-top-builder-mobile-${entry.builder.id}`}
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <span className="font-mono text-xs text-muted-foreground/40 w-5 shrink-0">{i + 1}</span>
                        {entry.builder.imageUrl ? (
                          <img src={entry.builder.imageUrl} alt="" className="h-8 w-8 rounded-full object-cover border border-foreground/10 shrink-0" />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-xs font-bold text-emerald-500 shrink-0">
                            {entry.builder.displayName.charAt(0)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-sm font-medium truncate">{entry.builder.displayName}</p>
                          {entry.builder.twitterHandle && (
                            <p className="font-mono text-[10px] text-muted-foreground/40 truncate">@{entry.builder.twitterHandle}</p>
                          )}
                        </div>
                        <span className="text-emerald-500 font-mono font-semibold text-sm" data-testid={`text-top-score-mobile-${entry.builder.id}`}>{entry.stats.normalizedScore.toFixed(1)}</span>
                      </div>
                      <div className="flex items-center justify-between pl-8 font-mono text-[11px] flex-wrap gap-y-1 min-w-0">
                        <span className="text-muted-foreground/60 whitespace-nowrap">BQI {entry.builder.bqiScore ?? "\u2014"}</span>
                        <span className="text-muted-foreground/60 whitespace-nowrap">Radar {entry.builder.radarScore ?? "\u2014"}</span>
                        <span className="text-muted-foreground/60">Price: <span className="text-foreground" data-testid={`text-top-price-mobile-${entry.builder.id}`}>{entry.stats.sharePrice.toFixed(4)}</span></span>
                        <span className={`font-medium ${pc >= 0 ? "text-green-500" : "text-red-500"}`} data-testid={`text-top-change-mobile-${entry.builder.id}`}>
                          {pc >= 0 ? "+" : ""}{pc.toFixed(1)}%
                        </span>
                        <span className="text-muted-foreground/60">{formatScoutAmount(entry.stats.totalScoutLocked)} locked</span>
                      </div>
                    </a>
                  );
                })}
              </div>

              {/* Desktop table layout */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full min-w-[900px] font-mono text-sm" data-testid="table-top-builders">
                  <thead>
                    <tr className="border-b border-foreground/5">
                      <th className="text-left py-2 pr-2 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium w-8 whitespace-nowrap">#</th>
                      <th className="text-left py-2 pr-4 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap">Builder</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap">Market Score</th>
                      <th title="Builder Quality Index, a weighted evidence score—not a success probability." className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap">BQI</th>
                      <th title="Talent Radar, a relative strength-and-momentum ranking—not a success probability." className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap">Radar</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap">Price</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap">24h</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap hidden md:table-cell">Locked</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap hidden md:table-cell">Backers</th>
                      <th className="text-right py-2 pl-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium whitespace-nowrap hidden lg:table-cell">7d</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topBuilders.map((entry, i) => {
                      const pc = entry.priceChange24h ?? 0;
                      return (
                        <tr
                          key={entry.builder.id}
                          className="border-b border-foreground/5 hover:bg-foreground/[0.02] transition-colors"
                          data-testid={`row-top-builder-${entry.builder.id}`}
                        >
                          <td className="py-2.5 pr-2 text-xs text-muted-foreground/40">{i + 1}</td>
                          <td className="py-2.5 pr-4">
                            <a href={`/builder/${entry.builder.id}`} className="flex items-center gap-2.5 hover:text-emerald-400 transition-colors" data-testid={`link-top-builder-${entry.builder.id}`}>
                              {entry.builder.imageUrl ? (
                                <img src={entry.builder.imageUrl} alt="" className="h-7 w-7 rounded-full object-cover border border-foreground/10 shrink-0" />
                              ) : (
                                <div className="h-7 w-7 rounded-full bg-emerald-500/20 flex items-center justify-center text-xs font-bold text-emerald-500 shrink-0">
                                  {entry.builder.displayName.charAt(0)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{entry.builder.displayName}</p>
                                {entry.builder.twitterHandle && (
                                  <p className="text-[10px] text-muted-foreground/40 truncate">@{entry.builder.twitterHandle}</p>
                                )}
                              </div>
                            </a>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="text-emerald-500 font-semibold" data-testid={`text-top-score-${entry.builder.id}`}>{entry.stats.normalizedScore.toFixed(1)}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right text-xs text-blue-400 tabular-nums whitespace-nowrap">{entry.builder.bqiScore ?? "\u2014"}</td>
                          <td className="py-2.5 px-3 text-right text-xs text-violet-400 tabular-nums whitespace-nowrap">{entry.builder.radarScore ?? "\u2014"}</td>
                          <td className="py-2.5 px-3 text-right text-xs" data-testid={`text-top-price-${entry.builder.id}`}>{entry.stats.sharePrice.toFixed(4)}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className={`text-xs font-medium ${pc >= 0 ? "text-green-500" : "text-red-500"}`} data-testid={`text-top-change-${entry.builder.id}`}>
                              {pc >= 0 ? "+" : ""}{pc.toFixed(1)}%
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right text-xs hidden md:table-cell" data-testid={`text-top-locked-${entry.builder.id}`}>{formatScoutAmount(entry.stats.totalScoutLocked)}</td>
                          <td className="py-2.5 px-3 text-right text-xs hidden md:table-cell" data-testid={`text-top-backers-${entry.builder.id}`}>{entry.stats.backersCount}</td>
                          <td className="py-2.5 pl-3 text-right hidden lg:table-cell">
                            {entry.sparkline7d && entry.sparkline7d.length > 1 && (
                              <MiniSparkline data={entry.sparkline7d} color={pc >= 0 ? "#10b981" : "#ef4444"} />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {marketOverview && (
          <section className="border-t border-foreground/5" data-testid="section-market-pulse">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-9 sm:py-12">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-400 mb-1">Live market pulse</p>
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">Real activity. Current totals.</h2>
                </div>
                <a href="/market" className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary hover:underline">Open market analytics →</a>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
                <LiveMetric
                  label="Market positions"
                  value={marketOverview.totalPositions.toLocaleString()}
                  detail={`${marketOverview.totalBuilders.toLocaleString()} builders currently backed`}
                  icon={<Activity className="h-4 w-4" />}
                  accent="text-sky-400"
                />
                <LiveMetric
                  label="SCOUT volume · 24h"
                  value={`${formatScoutAmount(marketOverview.volume24h)} SCOUT`}
                  detail="Locks and unlocks in the current market"
                  icon={<TrendingUp className="h-4 w-4" />}
                  accent="text-violet-400"
                />
                <LiveMetric
                  label="Builder fees earned"
                  value={`${formatScoutAmount(marketOverview.totalBuilderFees)} SCOUT`}
                  detail="Cumulative fees paid to builders"
                  icon={<Users className="h-4 w-4" />}
                  accent="text-emerald-400"
                />
                <div className="border border-foreground/10 bg-background p-4 sm:p-5" data-testid="chart-market-leader-trend">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Market leader · 7d</span>
                    {topBuilders[0] && (
                      <span className={`font-mono text-[10px] tabular-nums ${topBuilders[0].priceChange24h >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {topBuilders[0].priceChange24h >= 0 ? "+" : ""}{topBuilders[0].priceChange24h.toFixed(1)}% / 24h
                      </span>
                    )}
                  </div>
                  {topBuilders[0] ? (
                    <>
                      <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{topBuilders[0].builder.displayName}</p>
                          <p className="font-mono text-[10px] text-muted-foreground/60">{topBuilders[0].stats.sharePrice.toFixed(4)} current share price</p>
                        </div>
                        <MiniSparkline
                          data={topBuilders[0].sparkline7d}
                          width={92}
                          height={34}
                          color={topBuilders[0].priceChange24h >= 0 ? "#10b981" : "#ef4444"}
                        />
                      </div>
                      <p className="mt-3 text-[9px] text-muted-foreground/50">Share-price history for the current market leader; not token market price.</p>
                    </>
                  ) : (
                    <p className="py-2 text-xs text-muted-foreground">Market history is still collecting.</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border border-foreground/10 bg-foreground/[0.015] px-4 py-3 font-mono text-[10px] uppercase tracking-[0.1em]" data-testid="diagram-market-flow">
                <span className="text-emerald-400">Lock SCOUT</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground/50" />
                <span className="text-foreground/80">1% builder fee</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground/50" />
                <span className="text-foreground/80">Unlock position</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground/50" />
                <span className="text-orange-400">1% SCOUT burn</span>
                <span className="ml-auto normal-case tracking-normal text-muted-foreground/60">Current BuilderScout market mechanics only</span>
              </div>
            </div>
          </section>
        )}

        {/* Intelligence Engine */}
        <section className="border-t border-foreground/5" data-testid="section-intelligence">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-intelligence">Intelligence Engine</p>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-4" data-testid="text-intelligence-title">
              Potential has signals. We’re learning to read them.
            </h2>
            <p className="text-muted-foreground max-w-xl mb-8" data-testid="text-intelligence-description">
              A profile tells you where someone has been. Their work over time can reveal where they may be heading. BuilderScout brings available public evidence together to help communities discover builders and follow their progress.
            </p>

            {/* Live stats strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-foreground/5 bg-foreground/[0.02] px-4 py-3 mb-10 font-mono" data-testid="bar-intelligence-stats">
              <div><span className="block text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">BQI dimensions</span><span className="text-sm text-foreground">5 evidence families</span></div>
              <div><span className="block text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">Talent Radar</span><span className="text-sm text-foreground">4 trajectory signals</span></div>
              <div><span className="block text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">Calibration cohort</span><span className="text-sm text-foreground">{calibrationWeights?.populationSize?.toLocaleString() ?? "—"} builders</span></div>
              <div><span className="block text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">Connected sources</span><span className="text-sm text-foreground">Talent Protocol optional</span></div>
            </div>

            <p className="text-[10px] font-mono text-muted-foreground/60 mb-4">
              BQI weights use designed defaults unless source-activity proxy correlations clear the calibration gate. Proxy calibration is not future-outcome training; scores are not success probabilities. Missing signals are omitted, not scored as zero.
            </p>

            {/* BQI dimension grid */}
            {(() => {
              const w = calibrationWeights?.bqiWeights;
              const dims = [
                {
                  name: "Code Output",
                  calibKey: "code",
                  weight: w?.code != null ? `${Math.round(w.code * 100)}%` : "30%",
                  rawWeight: w?.code ?? 0.30,
                  icon: <Code2 className="h-4 w-4 text-blue-400" />,
                  color: "text-blue-400",
                  signals: ["Contributions", "Repository work", "Recent activity"],
                },
                {
                  name: "Ecosystem",
                  calibKey: "ecosystem",
                  weight: w?.ecosystem != null ? `${Math.round(w.ecosystem * 100)}%` : "10%",
                  rawWeight: w?.ecosystem ?? 0.10,
                  icon: <Globe className="h-4 w-4 text-teal-400" />,
                  color: "text-teal-400",
                  signals: ["ENS evidence", "LinkedIn verification", "Optional builder rewards"],
                },
                {
                  name: "Social Reach",
                  calibKey: "social",
                  weight: w?.social != null ? `${Math.round(w.social * 100)}%` : "25%",
                  rawWeight: w?.social ?? 0.25,
                  icon: <Share2 className="h-4 w-4 text-amber-400" />,
                  color: "text-amber-400",
                  signals: ["Twitter followers", "Like velocity", "Farcaster activity"],
                },
                {
                  name: "Onchain Activity",
                  calibKey: "onchain",
                  weight: w?.onchain != null ? `${Math.round(w.onchain * 100)}%` : "30%",
                  rawWeight: w?.onchain ?? 0.30,
                  icon: <Layers className="h-4 w-4 text-violet-400" />,
                  color: "text-violet-400",
                  signals: ["Supported-chain contracts", "Transaction activity", "Active projects"],
                },
                {
                  name: "Verification",
                  calibKey: "verification",
                  weight: w?.verification != null ? `${Math.round(w.verification * 100)}%` : "5%",
                  rawWeight: w?.verification ?? 0.05,
                  icon: <ShieldCheck className="h-4 w-4 text-emerald-400" />,
                  color: "text-emerald-400",
                  signals: ["Human verification", "Coinbase verification", "World ID"],
                },
              ].sort((a, b) => b.rawWeight - a.rawWeight);
              return (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-foreground/5 border border-foreground/5 mb-10" data-testid="grid-bqi-dimensions">
                  {dims.map((dim) => (
                    <div key={dim.name} className="bg-background p-4 sm:p-5 flex flex-col gap-2.5" data-testid={`card-dimension-${dim.calibKey}`}>
                      <div className="flex items-center justify-between">
                        {dim.icon}
                        <span className={`font-mono text-[10px] font-bold ${dim.color} border border-current/20 px-1.5 py-0.5 rounded`}>{dim.weight}</span>
                      </div>
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground/90">{dim.name}</p>
                      <ul className="space-y-1">
                        {dim.signals.map(s => (
                          <li key={s} className="text-[10px] text-muted-foreground/70 leading-snug">· {s}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Live model calibration and builder population charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-10">
              <div className="border border-foreground/5 bg-foreground/[0.02] p-5 flex flex-col" data-testid="chart-model-calibration">
                <div className="flex items-center gap-2 mb-1">
                  <Brain className="h-3.5 w-3.5 text-violet-400" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60">Live model diagnostics</p>
                </div>
                <p className="font-mono text-xs font-medium mb-1 text-foreground/80">BQI + Talent Radar</p>
                <p className="font-mono text-[9px] text-muted-foreground/50 mb-5">
                  {calibrationWeights?.runAt
                    ? `Last calibrated ${new Date(calibrationWeights.runAt).toLocaleDateString()} · ${calibrationWeights.populationSize?.toLocaleString() ?? "—"} builders`
                    : "Waiting for calibration data"}
                </p>
                <div className="space-y-4">
                  {[
                    { label: "BQI max proxy correlation", value: calibrationWeights?.bqiMaxProxyCorrelation ?? 0, isDefault: calibrationWeights?.bqiIsDefault, color: "#3b82f6" },
                    { label: "Radar max proxy correlation", value: calibrationWeights?.radarMaxProxyCorrelation ?? 0, isDefault: calibrationWeights?.radarIsDefault, color: "#8b5cf6" },
                  ].map((metric) => (
                    <div key={metric.label} data-testid={`metric-${metric.label.toLowerCase().replace(/\s+/g, "-")}`}>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-mono text-[10px] text-muted-foreground">{metric.label}</span>
                        <span className="font-mono text-[10px] tabular-nums text-foreground/80">
                          {metric.isDefault ? "default weights" : metric.value.toFixed(3)}
                        </span>
                      </div>
                      <div className="h-2 bg-foreground/10 overflow-hidden rounded-sm">
                        <div
                          className="h-full transition-all"
                          style={{ width: `${metric.isDefault ? 0 : Math.max(0, Math.min(100, metric.value * 100))}%`, backgroundColor: metric.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[9px] text-muted-foreground/50 mt-auto pt-5">
                  Proxy correlation measures fit to internal activity proxies—not future outcomes or success probability.
                </p>
              </div>

              <div className="border border-foreground/5 bg-foreground/[0.02] p-5" data-testid="chart-archetype-distribution">
                <div className="flex items-center justify-between gap-3 mb-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60">Live builder archetype mix</p>
                  <span className="font-mono text-[9px] text-muted-foreground/50">
                    {archetypeData?.archetypeDistribution.reduce((sum, item) => sum + item.count, 0).toLocaleString() ?? "—"} profiles
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground/50 mb-5">Share of profiles by current observed signal pattern.</p>
                <div className="space-y-3">
                  {(archetypeData?.archetypeDistribution ?? []).slice(0, 7).map((item) => (
                    <div key={item.name} data-testid={`bar-archetype-${item.name.toLowerCase().replace(/\s+/g, "-")}`}>
                      <div className="flex items-center justify-between gap-3 mb-1">
                        <span className="font-mono text-[10px] text-foreground/80">{item.name}</span>
                        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                          {item.count.toLocaleString()} · {item.percent.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-foreground/10 overflow-hidden rounded-sm">
                        <div className="h-full rounded-sm transition-all" style={{ width: `${Math.max(0, Math.min(100, item.percent))}%`, backgroundColor: item.color }} />
                      </div>
                    </div>
                  ))}
                  {!archetypeData?.archetypeDistribution.length && (
                    <p className="py-8 text-center text-xs text-muted-foreground">Population breakdown is loading.</p>
                  )}
                </div>
                <p className="text-[9px] text-muted-foreground/50 mt-5">Archetypes summarize available evidence; missing signals are not treated as low performance.</p>
              </div>
            </div>

            {/* Differentiation callout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-foreground/5 border border-foreground/5 mb-8" data-testid="section-differentiation">
              <div className="bg-background p-5">
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="h-3.5 w-3.5 text-emerald-400" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-400">Not follower counts</p>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">Inspect observed work and activity across supported public sources. Each signal has its own coverage and update schedule; missing information is not evidence of low potential.</p>
              </div>
              <div className="bg-background p-5">
                <div className="flex items-center gap-2 mb-2">
                  <Brain className="h-3.5 w-3.5 text-blue-400" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-blue-400">Not launchpad speculation</p>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">BQI summarizes available evidence and Talent Radar ranks relative trajectory. Both help prioritize research; neither predicts success or substitutes for reviewing the underlying evidence.</p>
              </div>
            </div>

            {/* Intelligence section CTAs */}
            <div className="flex flex-wrap items-center gap-6 border-t border-foreground/5 pt-6" data-testid="section-intelligence-ctas">
              <a href="/intelligence" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-intelligence-dashboard">
                Explore the Intelligence Dashboard →
              </a>
              <a href="/market" className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground hover:underline" data-testid="link-full-market">
                View full market →
              </a>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-foreground/5" data-testid="section-how-it-works">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-how-it-works">How It Works</p>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-4" data-testid="text-how-title">
              Discover promising builders early and follow their progress.
            </h2>
            <p className="text-muted-foreground max-w-lg mb-10 sm:mb-16" data-testid="text-how-description">
              Explore public evidence, compare builder trajectories, and decide which people deserve a closer look. Market participation is a separate feature.
            </p>

            <div className="space-y-0">
              {[
                {
                  step: "01",
                  title: "Discover",
                  description: "Explore public activity across code, social, verification, ecosystem, and supported-chain sources. Talent Protocol is optional; archetypes are descriptive aids, not score weights or predictions.",
                },
                {
                  step: "02",
                  title: "Evaluate",
                  description: "BQI summarizes available evidence across code, onchain activity, social, verification, and ecosystem dimensions. The Intelligence page shows score distributions, dimension profiles, trajectory rankings, and market comparisons.",
                },
                {
                  step: "03",
                  title: "Lock $SCOUT",
                  description: "Lock SCOUT in BuilderScout's Base market to back a builder. A 1% builder fee goes directly to the builder, and your remaining position is denominated in conviction units priced using the builder's market score ratio. Market backing changes market conviction; it does not increase a builder's weight in BQI or Talent Radar.",
                },
                {
                  step: "04",
                  title: "Grow Together",
                  description: "As market scores and pool shares change, conviction unit prices can rise or fall. The pool redistributes value between builders; a position can lose value as well as gain it. Market activity is separate from builder evidence and intelligence scores.",
                },
                {
                  step: "05",
                  title: "Unlock & Burn",
                  description: "Unlock anytime to receive SCOUT at the current Base market value. The Base market burns 1% of returned SCOUT on unlock; this reduces that contract's supply but does not guarantee price appreciation.",
                },
              ].map((item) => (
                <div key={item.step} className="border-t border-foreground/5 py-6 sm:py-8 flex items-start gap-4 sm:gap-8 md:gap-12" data-testid={`card-step-${item.step}`}>
                  <span className="font-mono text-2xl sm:text-3xl md:text-4xl font-bold text-foreground/15 shrink-0 w-10 sm:w-16">{item.step}</span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed max-w-md">{item.description}</p>
                  </div>
                </div>
              ))}
              <div className="border-t border-foreground/5 pt-6">
                <a href="/how-it-works" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-full">
                  Full walkthrough with worked examples →
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Economic Flywheel */}
        <section className="border-t border-foreground/5" data-testid="section-flywheel">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-flywheel">Economics</p>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-4" data-testid="text-flywheel-title">
              Locking funds builders. Unlocking burns supply.
            </h2>
            <p className="text-muted-foreground max-w-2xl mb-10 sm:mb-16" data-testid="text-flywheel-description">
              In BuilderScout's current Base market, each lock sends a fee to the builder and each unlock burns a portion of returned SCOUT. These Base-specific mechanics do not guarantee token appreciation or market returns on any chain.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              <div className="border-t border-foreground/5 py-6 sm:py-8 pr-0 sm:pr-8" data-testid="card-flywheel-demand">
                <div className="flex items-center gap-2 mb-3">
                  <Lock className="h-4 w-4 text-emerald-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500">Lock — Fund Builders</span>
                </div>
                <h3 className="text-sm font-semibold mb-2">Locking creates builder income</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Lock SCOUT in the Base market on a builder you believe in. 1% goes directly to them as income. The rest backs your position. Your position can gain or lose value as market scores and pool shares change.
                </p>
                <div className="mt-4 pt-4 border-t border-foreground/5 flex items-baseline gap-2 font-mono" data-testid="stat-fee-builder">
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Builder Fee</span>
                  <span className="text-lg font-bold text-emerald-500">1%</span>
                  <span className="text-[10px] text-muted-foreground">on every lock</span>
                </div>
              </div>
              <div className="border-t border-foreground/5 py-6 sm:py-8 pr-0 sm:pr-8" data-testid="card-flywheel-supply">
                <div className="flex items-center gap-2 mb-3">
                  <Flame className="h-4 w-4 text-orange-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-orange-500">Unlock — Burn Supply</span>
                </div>
                <h3 className="text-sm font-semibold mb-2">Every unlock permanently reduces supply</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  When you unlock, you receive SCOUT at the current Base market value. 1% is permanently burned under the existing Base market mechanic. A supply reduction does not guarantee higher market value.
                </p>
                <div className="mt-4 pt-4 border-t border-foreground/5 flex items-baseline gap-2 font-mono" data-testid="stat-fee-burn">
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Burn Rate</span>
                  <span className="text-lg font-bold text-orange-500">1%</span>
                  <span className="text-[10px] text-muted-foreground">on every unlock</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Auth Section */}
        <section id="auth" className="border-t border-foreground/5" data-testid="section-auth">
          <div className="max-w-md mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <div>
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold tracking-[-0.02em] mb-2" data-testid="text-auth-heading">
                  Join as a Builder
                </h2>
                <p className="text-sm text-muted-foreground" data-testid="text-auth-subtitle">
                  Create an account with email or connect a wallet. Talent Protocol is optional.
                </p>
              </div>

              <div className="p-6 border border-border bg-card">
                <h3 className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4" data-testid="text-auth-title">
                  Wallet Sign-In
                </h3>

                {walletError && (
                  <div className="flex items-center gap-2 p-3 mb-4 bg-destructive/10 text-destructive text-sm border border-destructive/20" data-testid="text-wallet-error">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {walletError}
                  </div>
                )}

                {isAuthenticatedBuilder ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 border border-primary/30 bg-primary/5">
                      <div className="flex items-center gap-2">
                        <Wallet className="h-4 w-4 text-primary" />
                        <span className="font-mono text-xs text-foreground" data-testid="text-wallet-address-authed">
                          {user?.walletAddress?.slice(0, 6)}...{user?.walletAddress?.slice(-4)}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary" data-testid="text-authenticated-badge">Connected</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href="/portal"
                        className="h-12 font-mono text-xs uppercase tracking-[0.1em] bg-primary text-primary-foreground hover:bg-primary/90 rounded-md inline-flex items-center justify-center gap-2 transition-colors"
                        data-testid="link-go-to-profile"
                      >
                        My Profile
                      </a>
                      <a
                        href="/market"
                        className="h-12 font-mono text-xs uppercase tracking-[0.1em] border border-border text-foreground hover:bg-muted rounded-md inline-flex items-center justify-center gap-2 transition-colors"
                        data-testid="link-go-to-market"
                      >
                        Market
                      </a>
                    </div>
                  </div>
                ) : !isConnected ? (
                  <div className="space-y-3">
                    <Button
                      onClick={() => openAppKit()}
                      className="w-full h-12 font-mono text-xs uppercase tracking-[0.1em]"
                      data-testid="button-connect-wallet"
                    >
                      <Wallet className="h-4 w-4 mr-2" />
                      Connect Wallet
                    </Button>
                    <p className="text-[11px] text-muted-foreground text-center leading-relaxed" data-testid="text-talent-recommendation">
                    You can join without Talent Protocol. Connect optional public sources later to improve evidence coverage when attribution is supported.{" "}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-3 border border-border bg-background">
                      <div className="flex items-center gap-2">
                        <Wallet className="h-4 w-4 text-primary" />
                        <span className="font-mono text-xs text-foreground" data-testid="text-wallet-address">
                          {address?.slice(0, 6)}...{address?.slice(-4)}
                        </span>
                      </div>
                      <button
                        onClick={() => { disconnect(); clearWalletError(); }}
                        className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                        data-testid="button-disconnect-wallet"
                      >
                        Disconnect
                      </button>
                    </div>
                    <Button
                      onClick={() => handleWalletSign().catch(() => {})}
                      disabled={isSigning}
                      className="w-full h-12 font-mono text-xs uppercase tracking-[0.1em]"
                      data-testid="button-sign-enter"
                    >
                      {isSigning ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          Verifying...
                        </>
                      ) : (
                        "Sign & Enter"
                      )}
                    </Button>
                  </div>
                )}
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setShowEmailAuth(!showEmailAuth)}
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                  data-testid="button-toggle-email-auth"
                >
                  {showEmailAuth ? "Hide email sign-in" : "Use email instead"} &rarr;
                </button>

                {showEmailAuth && (
                  <div className="mt-4 p-6 border border-border bg-card">
                    <h3 className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4" data-testid="text-email-auth-title">
                      {mode === "register" ? "Create your account" : "Sign in with email"}
                    </h3>

                    {error && (
                      <div className="flex items-center gap-2 p-3 mb-4 bg-destructive/10 text-destructive text-sm border border-destructive/20" data-testid="text-auth-error">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {error}
                      </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                      {mode === "register" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="firstName" className="font-mono text-[10px] uppercase tracking-[0.1em]">First name</Label>
                            <Input id="firstName" type="text" placeholder="John" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="h-9 font-mono text-sm" data-testid="input-first-name" />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="lastName" className="font-mono text-[10px] uppercase tracking-[0.1em]">Last name</Label>
                            <Input id="lastName" type="text" placeholder="Doe" value={lastName} onChange={(e) => setLastName(e.target.value)} className="h-9 font-mono text-sm" data-testid="input-last-name" />
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <Label htmlFor="email" className="font-mono text-[10px] uppercase tracking-[0.1em]">Email</Label>
                        <Input id="email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-9 font-mono text-sm" data-testid="input-email" />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="password" className="font-mono text-[10px] uppercase tracking-[0.1em]">Password</Label>
                        <Input id="password" type="password" placeholder={mode === "register" ? "12–72 characters; max 72 UTF-8 bytes" : "Enter your password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "register" ? 12 : undefined} maxLength={72} className="h-9" data-testid="input-password" />
                      </div>

                      <Button type="submit" disabled={isSubmitting} className="w-full h-10 font-mono text-xs uppercase tracking-[0.1em]" data-testid="button-submit-auth">
                        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        {mode === "register" ? "Create Account" : "Sign In"}
                      </Button>
                    </form>

                    <div className="mt-5 text-center text-sm">
                      <span className="text-muted-foreground">
                        {mode === "register" ? "Already have an account? " : "New to BuilderScout? "}
                      </span>
                      <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")} className="text-primary hover:underline font-medium" data-testid="button-toggle-auth-mode">
                        {mode === "login" ? "Create account" : "Sign in"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
