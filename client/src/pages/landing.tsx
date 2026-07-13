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
import { Loader2, AlertCircle, Wallet, Flame, Lock, Gift, ArrowRight, Code2, Share2, Layers, ShieldCheck, Globe, Brain, Zap } from "lucide-react";
import { useAccount, useDisconnect } from "wagmi";
import { useAppKit } from "@reown/appkit/react";
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { ARCHETYPE_COLORS } from "@/lib/utils";

interface MarketOverview {
  totalScoutLocked: number;
  totalBuilders: number;
  totalBuildersTracked: number;
  totalPositions: number;
  totalBurned: number;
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

function MiniSparkline({ data, color = "#10b981" }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 48;
  const h = 16;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="inline-block">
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
      toast({ title: "100K SCOUT claimed!", description: "Your campaign SCOUT backing budget is now active." });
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
              {formatScoutAmount(balance?.vesting?.vestedAmount ?? 0)}/{formatScoutAmount(balance?.campaignBalance ?? 0)} SCOUT vested — <span className="underline">Back Builders</span>
            </a>
          ) : isAuthenticated && !user?.emailVerified ? (
            <a href="/portal" className="hover:text-muted-foreground/70 transition-colors">
              Free 100K $SCOUT — <span className="underline">Verify email to claim</span>
            </a>
          ) : isAuthenticated && eligibility?.reason === "no_talent_profile" ? (
            <a href="https://passport.talentprotocol.com" target="_blank" rel="noopener noreferrer" className="hover:text-muted-foreground/70 transition-colors">
              Free 100K $SCOUT — <span className="underline">Get Talent Passport</span>
            </a>
          ) : isAuthenticated && (eligibility?.reason === "wallet_already_claimed") ? (
            <span>100K SCOUT — wallet already used for another account</span>
          ) : isAuthenticated && (eligibility?.reason === "campaign_ended") ? (
            <span>SCOUT campaign allocation fully distributed</span>
          ) : isAuthenticated && eligibility?.eligible ? (
            <button
              onClick={() => claimCampaignMutation.mutate()}
              disabled={claimCampaignMutation.isPending}
              className="hover:text-muted-foreground/70 transition-colors disabled:opacity-60"
            >
              {claimCampaignMutation.isPending ? "Claiming 100K SCOUT..." : <>Free 100K $SCOUT — <span className="underline">Claim Now</span></>}
            </button>
          ) : isAuthenticated && eligibilityLoading ? (
            <span>Free 100K $SCOUT — checking eligibility...</span>
          ) : (
            <a href="/market" className="hover:text-muted-foreground/70 transition-colors">
              Free 100K $SCOUT — <span className="underline">Connect wallet to claim</span>
            </a>
          )}
        </div>
        <div className="hidden sm:flex sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <Gift className={`h-3.5 w-3.5 ${hasClaimed ? "text-primary" : "text-emerald-500"}`} />
              <span className={`font-mono text-xs font-medium uppercase tracking-[0.1em] ${hasClaimed ? "text-primary" : "text-emerald-500"}`} data-testid="badge-campaign">
                {hasClaimed ? "Budget Active" : "Free 100K $SCOUT"}
              </span>
            </div>
            <span className="text-foreground/15">|</span>
            <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground/70 min-w-0">
              {hasClaimed ? (
                <span data-testid="text-campaign-balance">
                  {formatScoutAmount(balance?.vesting?.vestedAmount ?? 0)} of {formatScoutAmount(balance?.campaignBalance ?? 0)} SCOUT vested
                  {balance?.vesting && !balance.vesting.fullyVested && (
                    <span className="text-muted-foreground/40 ml-1">({balance.vesting.monthsElapsed}/{balance.vesting.totalMonths} mo)</span>
                  )}
                </span>
              ) : (
                <span data-testid="text-campaign-description">Back the builders you believe in</span>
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
          ) : isAuthenticated && eligibility?.reason === "no_talent_profile" ? (
            <a
              href="https://passport.talentprotocol.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 shrink-0 font-mono text-xs font-medium text-emerald-500 hover:text-emerald-400 transition-colors uppercase tracking-[0.1em] cursor-pointer"
              data-testid="button-campaign-cta"
            >
              Get Passport <ArrowRight className="h-3 w-3" />
            </a>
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
              Claim Now <ArrowRight className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  usePageMeta({
    title: "BuilderScout — Builders Conviction Market on Base | Back Builders, Earn $SCOUT",
    description: "Lock $SCOUT on builders you believe in. Early backers of improving builders profit from the zero-sum global pool. AI-powered builder discovery, 1% builder fee, 1% deflationary burn. A DeFi primitive on Base by Zeno × Talent Protocol.",
  });

  const { data: regStatus } = useQuery<{ open: boolean }>({
    queryKey: ["/api/auth/registration-open"],
    queryFn: async () => {
      const res = await fetch("/api/auth/registration-open");
      return res.json();
    },
  });
  const registrationOpen = regStatus?.open ?? false;

  const { data: marketOverview } = useQuery<MarketOverview>({
    queryKey: ["/api/market/overview"],
    queryFn: async () => {
      const res = await fetch("/api/market/overview");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 120000,
  });

  const { data: archetypeData } = useQuery<{ archetypeDistribution: Array<{ name: string; count: number; percent: number; color: string }> }>({
    queryKey: ["/api/public/analytics-intelligence", "archetypes-landing"],
    queryFn: async () => {
      const res = await fetch("/api/public/analytics-intelligence");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    staleTime: 10 * 60 * 1000,
  });

  const { data: calibrationWeights } = useQuery<{ bqiWeights: Record<string, number>; runAt: string | null; isDefault: boolean }>({
    queryKey: ["/api/public/calibration-weights"],
    queryFn: async () => {
      const res = await fetch("/api/public/calibration-weights");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    staleTime: 60 * 60 * 1000,
  });

  const { data: topBuilders = [], isError: topBuildersError } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/market/leaderboard", "landing"],
    queryFn: async () => {
      const res = await fetch("/api/market/leaderboard?limit=8");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 120000,
  });

  const [mode, setMode] = useState<"login" | "register">(registrationOpen ? "register" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState("");
  const [showAdminLogin, setShowAdminLogin] = useState(false);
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
        await register({ email, password, firstName: firstName || undefined, lastName: lastName || undefined });
      } else {
        await login({ email, password });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <PublicNav />

      <main className="pt-14">
        {/* SCOUT Backing Budget Campaign Strip */}
        <CampaignStrip />

        {/* Hero Section */}
        <section className="relative" data-testid="section-hero">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20 md:py-28">
            <div className="max-w-4xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-6 sm:mb-8" data-testid="text-badge">DeFi Primitive for Builder Capital Allocation</p>
              <h1 className="text-[clamp(1.75rem,6vw,4.25rem)] font-light tracking-[-0.04em] leading-[1.15] mb-6 sm:mb-8" data-testid="text-headline">
                Back Builders,<br />
                <span className="font-medium italic text-foreground/65">with Conviction.</span>
              </h1>
              <p className="text-sm sm:text-lg text-muted-foreground max-w-2xl mb-8 sm:mb-12 leading-relaxed" data-testid="text-subheadline">
                The first DeFi primitive to back builders with data. Lock $SCOUT on builders you believe in — when they improve, your position grows. Powered by a 4-layer intelligence engine scoring 351+ builders daily across code, onchain, and social signals.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-4 mb-10 sm:mb-14">
                <button onClick={() => scrollTo("auth")} className="px-5 py-2.5 border border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/8 transition-colors font-mono text-sm uppercase tracking-[0.1em] w-full sm:w-auto" data-testid="button-hero-cta">
                  Get Started
                </button>
                <a href="/market" className="h-10 sm:h-12 px-4 font-mono text-sm uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors inline-flex items-center justify-center border border-foreground/5 sm:border-0" data-testid="button-hero-market">
                  Enter Market
                </a>
              </div>

              <div className="flex flex-wrap items-baseline gap-6 sm:gap-0 font-mono border-t border-foreground/5 pt-5 sm:pt-6">
                <div className="sm:pr-8" data-testid="stat-total-locked">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground/80 mb-1">SCOUT Locked</p>
                  <span className="text-lg sm:text-2xl font-bold text-foreground">{formatScoutAmount(marketOverview?.totalScoutLocked)}</span>
                </div>
                <span className="text-foreground/15 hidden sm:inline self-center">|</span>
                <div className="sm:px-8" data-testid="stat-scout-burned">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground/80 mb-1">SCOUT Burned</p>
                  <span className="text-lg sm:text-2xl font-bold text-foreground">{formatScoutAmount(marketOverview?.totalBurned)}</span>
                </div>
                <span className="text-foreground/15 hidden sm:inline self-center">|</span>
                <div className="sm:px-8" data-testid="stat-builders-tracked">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground/80 mb-1">Builders Tracked</p>
                  <span className="text-lg sm:text-2xl font-bold text-foreground">{marketOverview?.totalBuildersTracked ?? "—"}</span>
                </div>
                <span className="text-foreground/15 hidden sm:inline self-center">|</span>
                <div className="sm:px-8" data-testid="stat-active-builders">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground/80 mb-1">In Market</p>
                  <span className="text-lg sm:text-2xl font-bold text-foreground">{marketOverview?.totalBuilders ?? "—"}</span>
                </div>
                <span className="text-foreground/15 hidden sm:inline self-center">|</span>
                <div className="sm:pl-8" data-testid="stat-positions">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground/80 mb-1">Positions</p>
                  <span className="text-lg sm:text-2xl font-bold text-foreground">{marketOverview?.totalPositions ?? "—"}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Top Builders Leaderboard */}
        {(topBuilders.length > 0 || topBuildersError) && (
          <section className="border-t border-foreground/5" data-testid="section-top-builders">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-14">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="badge-top-builders">Top Builders</p>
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
                <table className="w-full font-mono text-sm" data-testid="table-top-builders">
                  <thead>
                    <tr className="border-b border-foreground/5">
                      <th className="text-left py-2 pr-2 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium w-8">#</th>
                      <th className="text-left py-2 pr-4 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium">Builder</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium">Score</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium">Price</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium">24h</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium hidden md:table-cell">Locked</th>
                      <th className="text-right py-2 px-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium hidden md:table-cell">Backers</th>
                      <th className="text-right py-2 pl-3 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-medium hidden lg:table-cell">7d</th>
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

        {/* Intelligence Engine */}
        <section className="border-t border-foreground/5" data-testid="section-intelligence">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-intelligence">Intelligence Engine</p>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-4" data-testid="text-intelligence-title">
              How we score builders
            </h2>
            <p className="text-muted-foreground max-w-xl mb-8" data-testid="text-intelligence-description">
              Every builder is evaluated across 5 independent dimensions using 24+ live signals updated daily.
            </p>

            {/* Live stats strip */}
            <div className="flex flex-wrap gap-x-6 gap-y-1.5 font-mono text-[11px] border border-foreground/5 bg-foreground/[0.02] px-4 py-3 mb-10" data-testid="bar-intelligence-stats">
              <span className="text-muted-foreground/70">
                <span className="text-foreground font-medium" data-testid="stat-intel-tracked">{marketOverview?.totalBuildersTracked ?? "—"}</span> builders tracked
              </span>
              <span className="text-foreground/15 hidden sm:inline self-center">·</span>
              <span className="text-muted-foreground/70"><span className="text-foreground font-medium">24+</span> signals per builder</span>
              <span className="text-foreground/15 hidden sm:inline self-center">·</span>
              <span className="text-muted-foreground/70">Updated daily</span>
              <span className="text-foreground/15 hidden sm:inline self-center">·</span>
              <span className="text-muted-foreground/70">Powered by <span className="text-foreground/90">Grok AI</span> + <span className="text-foreground/90">Talent Protocol</span></span>
            </div>

            {/* BQI dimension grid */}
            {(() => {
              const w = calibrationWeights?.bqiWeights;
              const dims = [
                {
                  name: "Code Output",
                  calibKey: "code",
                  weight: w?.code != null ? `${Math.round(w.code * 100)}%` : "30%",
                  rawWeight: w?.code ?? 0.301,
                  icon: <Code2 className="h-4 w-4 text-blue-400" />,
                  color: "text-blue-400",
                  signals: ["GitHub commits", "Crypto repo work", "30d contribution velocity"],
                },
                {
                  name: "Ecosystem",
                  calibKey: "ecosystem",
                  weight: w?.ecosystem != null ? `${Math.round(w.ecosystem * 100)}%` : "28%",
                  rawWeight: w?.ecosystem ?? 0.281,
                  icon: <Globe className="h-4 w-4 text-teal-400" />,
                  color: "text-teal-400",
                  signals: ["Builder rewards", "Protocol integrations", "Ecosystem contributions"],
                },
                {
                  name: "Social Reach",
                  calibKey: "social",
                  weight: w?.social != null ? `${Math.round(w.social * 100)}%` : "19%",
                  rawWeight: w?.social ?? 0.190,
                  icon: <Share2 className="h-4 w-4 text-amber-400" />,
                  color: "text-amber-400",
                  signals: ["Twitter followers", "Like velocity", "Farcaster activity"],
                },
                {
                  name: "Onchain Activity",
                  calibKey: "onchain",
                  weight: w?.onchain != null ? `${Math.round(w.onchain * 100)}%` : "16%",
                  rawWeight: w?.onchain ?? 0.155,
                  icon: <Layers className="h-4 w-4 text-violet-400" />,
                  color: "text-violet-400",
                  signals: ["Contracts deployed", "Base deployments", "Contract transaction volume"],
                },
                {
                  name: "Verification",
                  calibKey: "verification",
                  weight: w?.verification != null ? `${Math.round(w.verification * 100)}%` : "7%",
                  rawWeight: w?.verification ?? 0.074,
                  icon: <ShieldCheck className="h-4 w-4 text-emerald-400" />,
                  color: "text-emerald-400",
                  signals: ["Coinbase verified", "World ID", "Talent Passport"],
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

            {/* Radar chart + Archetypes side by side */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-10">
              {/* Sample radar */}
              <div className="border border-foreground/5 bg-foreground/[0.02] p-5 flex flex-col" data-testid="card-radar-example">
                <div className="flex items-center gap-2 mb-1">
                  <Brain className="h-3.5 w-3.5 text-muted-foreground/50" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60">Example profile</p>
                </div>
                <p className="font-mono text-xs font-medium mb-4 text-foreground/80">Alex.eth — Onchain Native</p>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={[
                      { dim: "Code", val: 78 },
                      { dim: "Social", val: 52 },
                      { dim: "Onchain", val: 88 },
                      { dim: "Verify", val: 65 },
                      { dim: "Ecosystem", val: 71 },
                    ]} margin={{ top: 5, right: 20, bottom: 5, left: 20 }}>
                      <PolarGrid stroke="var(--color-foreground)" opacity={0.07} />
                      <PolarAngleAxis dataKey="dim" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)", fontFamily: "monospace" }} />
                      <PolarRadiusAxis tick={false} axisLine={false} domain={[0, 100]} />
                      <Radar dataKey="val" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.18} strokeWidth={1.5} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-[10px] text-muted-foreground/40 font-mono mt-2 text-center">Real builder profiles show this breakdown in the Market</p>
              </div>

              {/* Archetype pills */}
              <div className="flex flex-col justify-center" data-testid="section-archetypes">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-1">Builder Archetypes</p>
                <p className="text-xs text-muted-foreground/60 mb-4">Every builder is classified based on their signal profile.</p>
                <div className="space-y-2">
                  {[
                    { name: "Onchain Native", desc: "Contracts deployed, Base ecosystem activity, on-chain volume" },
                    { name: "Social Builder", desc: "High engagement rate, growing Twitter velocity, Farcaster presence" },
                    { name: "Emerging", desc: "Early-stage — signals accumulating, high upside potential" },
                    { name: "Code-First", desc: "Deep technical output, active GitHub, crypto repo commits" },
                    { name: "Full Stack", desc: "Balanced across all dimensions — code, onchain, and social" },
                    { name: "Open Source Maintainer", desc: "Sustained open source output, high repo stars and forks" },
                  ].map(a => {
                    const liveCount = archetypeData?.archetypeDistribution?.find(d => d.name === a.name)?.count;
                    return (
                      <div key={a.name} className="flex items-start gap-3" data-testid={`pill-archetype-${a.name.toLowerCase().replace(/\s+/g, "-")}`}>
                        <span className="w-2 h-2 rounded-full flex-shrink-0 mt-1.5" style={{ backgroundColor: ARCHETYPE_COLORS[a.name] ?? "#94a3b8" }} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-[11px] font-semibold text-foreground/90">{a.name}</span>
                            {liveCount != null && (
                              <span className="font-mono text-[10px] text-muted-foreground/50">{liveCount} builders</span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground/70 leading-snug">{a.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Differentiation callout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-foreground/5 border border-foreground/5 mb-8" data-testid="section-differentiation">
              <div className="bg-background p-5">
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="h-3.5 w-3.5 text-emerald-400" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-400">Not follower counts</p>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">Actual builder output — GitHub commits, smart contract deployments, Base ecosystem contributions, and velocity signals updated every 24h.</p>
              </div>
              <div className="bg-background p-5">
                <div className="flex items-center gap-2 mb-2">
                  <Brain className="h-3.5 w-3.5 text-blue-400" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-blue-400">Not launchpad speculation</p>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">Conviction backed by data — a 5-dimension BQI score, Talent Protocol credentials, and Grok AI scouting that surfaces builders before the crowd.</p>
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
              Back builders. Earn from their growth.
            </h2>
            <p className="text-muted-foreground max-w-lg mb-10 sm:mb-16" data-testid="text-how-description">
              Find promising builders, lock $SCOUT on them, and watch your position grow as they ship and improve.
            </p>

            <div className="space-y-0">
              {[
                {
                  step: "01",
                  title: "Discover",
                  description: "Grok AI and Talent Protocol scan 351+ builders across GitHub, Base, Farcaster, and X daily. Each builder is classified into an archetype — Code-First, Onchain Native, Social Builder, and more — so you find the right type to back.",
                },
                {
                  step: "02",
                  title: "Evaluate",
                  description: "Every builder gets a Builder Quality Index (BQI) across 5 dimensions: Code Output, Onchain Activity, Social Reach, Verification, and Ecosystem. 24+ live signals. The Intelligence page shows score trajectories, dimension scatter, and hidden-potential rankings.",
                },
                {
                  step: "03",
                  title: "Lock $SCOUT",
                  description: "Lock $SCOUT on a builder you believe in. 1% goes directly to the builder as income. Your position is denominated in conviction units priced by the builder's score ratio — locking early at a lower score means more units per SCOUT. Locking also signals the intelligence engine: builders with more SCOUT locked get analyzed first and carry more weight in model training.",
                },
                {
                  step: "04",
                  title: "Grow Together",
                  description: "As a builder's BQI improves, their conviction unit price rises and yours are worth more. The pool is zero-sum: improving builders gain share from declining ones. Early backers of rising builders profit the most. The more the community backs a builder, the more data the model collects on them — your conviction actively improves their measurement.",
                },
                {
                  step: "05",
                  title: "Unlock & Burn",
                  description: "Unlock anytime to receive $SCOUT at the current value. 1% is permanently burned on every unlock — reducing total supply and making remaining $SCOUT scarcer as the ecosystem grows.",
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
              Every lock sends income directly to the builder. Every unlock permanently removes $SCOUT from supply. The more the ecosystem grows, the more builders earn and the scarcer $SCOUT becomes.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              <div className="border-t border-foreground/5 py-6 sm:py-8 pr-0 sm:pr-8" data-testid="card-flywheel-demand">
                <div className="flex items-center gap-2 mb-3">
                  <Lock className="h-4 w-4 text-emerald-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500">Lock — Fund Builders</span>
                </div>
                <h3 className="text-sm font-semibold mb-2">Locking creates builder income</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Lock $SCOUT on a builder you believe in. 1% goes directly to them as income. The rest backs your position. When the builder improves, your position grows — early backers benefit the most.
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
                  When you unlock, you receive $SCOUT at the current value. 1% is permanently burned. No new $SCOUT is ever minted — supply only decreases. Long-term holders benefit from natural deflation.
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
                  Connect your wallet to get started.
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
                      We recommend setting up your{" "}
                      <a href="https://www.talent.app" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground transition-colors" data-testid="link-talent-protocol">
                        Talent Protocol
                      </a>{" "}
                      profile first. Your builder score and credentials will be auto-linked on sign-in.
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
                  onClick={() => setShowAdminLogin(!showAdminLogin)}
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                  data-testid="button-toggle-admin-login"
                >
                  Admin access &rarr;
                </button>

                {showAdminLogin && (
                  <div className="mt-4 p-6 border border-border bg-card">
                    <h3 className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4" data-testid="text-admin-auth-title">
                      {mode === "register" ? (registrationOpen ? "Create admin account" : "Create account") : "Admin Login"}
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
                        <Input id="password" type="password" placeholder={mode === "register" ? "At least 6 characters" : "Enter your password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "register" ? 6 : undefined} className="h-9" data-testid="input-password" />
                      </div>

                      <Button type="submit" disabled={isSubmitting} className="w-full h-10 font-mono text-xs uppercase tracking-[0.1em]" data-testid="button-submit-auth">
                        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        {mode === "register" ? (registrationOpen ? "Create Admin Account" : "Create Account") : "Sign In"}
                      </Button>
                    </form>

                    {!registrationOpen && (
                      <p className="mt-5 text-center font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                        Registration is by invite only.
                      </p>
                    )}

                    {registrationOpen && (
                      <div className="mt-5 text-center text-sm">
                        <span className="text-muted-foreground">Already have an account? </span>
                        <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")} className="text-primary hover:underline font-medium" data-testid="button-toggle-auth-mode">
                          {mode === "login" ? "Create account" : "Sign in"}
                        </button>
                      </div>
                    )}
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
