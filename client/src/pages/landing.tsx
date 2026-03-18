import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";
import { Loader2, AlertCircle, TrendingUp, TrendingDown, Wallet, Flame, Lock, Users, Gift, ArrowRight } from "lucide-react";
import { useAccount, useDisconnect, useSignMessage } from "wagmi";
import { useAppKit } from "@reown/appkit/react";

interface ScoutSummary {
  price: string | null;
  priceChange24h: number | null;
  volume24h: number;
  liquidity: number;
  marketCap: number | null;
}

interface MarketOverview {
  totalScoutLocked: number;
  totalBuilders: number;
  totalPositions: number;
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
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function formatTickerUsd(val: number | null | undefined): string {
  if (val == null) return "—";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

function formatTickerPrice(val: string | null | undefined): string {
  if (!val) return "—";
  const num = parseFloat(val);
  if (num < 0.0001) return `$${num.toExponential(2)}`;
  if (num < 1) return `$${num.toFixed(6)}`;
  return `$${num.toFixed(2)}`;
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
  const { isAuthenticated } = useAuth();
  const { data: campaign, isLoading, isError } = useQuery<CampaignConfig>({
    queryKey: ["/api/campaign/config"],
    queryFn: async () => {
      const res = await fetch("/api/campaign/config");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const { data: balance } = useQuery<{ balance: number; campaignBalance: number }>({
    queryKey: ["/api/market/balance"],
    queryFn: async () => {
      const res = await fetch("/api/market/balance", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: isAuthenticated,
  });

  const hasClaimed = (balance?.campaignBalance ?? 0) > 0;

  if (isLoading || isError || !campaign) return null;

  const claimedPct = campaign.totalAllocation > 0
    ? Math.min((campaign.totalClaimed / campaign.totalAllocation) * 100, 100)
    : 0;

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
    <div className={`border-b ${hasClaimed ? "border-primary/20 bg-primary/[0.04]" : "border-emerald-500/20 bg-emerald-500/[0.04]"}`} data-testid="section-campaign">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <Gift className={`h-3.5 w-3.5 ${hasClaimed ? "text-primary" : "text-emerald-500"}`} />
              <span className={`font-mono text-sm sm:text-xs font-semibold sm:font-medium uppercase tracking-[0.1em] ${hasClaimed ? "text-primary" : "text-emerald-500"}`} data-testid="badge-campaign">
                {hasClaimed ? "Budget Active" : "100K SCOUT Budget"}
              </span>
            </div>
            <span className="text-foreground/15 hidden sm:inline">|</span>
            <div className="hidden sm:flex items-center gap-3 font-mono text-[11px] text-muted-foreground/70 min-w-0">
              {hasClaimed ? (
                <span data-testid="text-campaign-balance">{formatScoutAmount(balance?.campaignBalance ?? 0)} SCOUT backing budget</span>
              ) : (
                <>
                  <span data-testid="text-campaign-claimants">{campaign.claimantCount.toLocaleString()} claimed</span>
                  <div className="flex items-center gap-2 flex-1 max-w-[140px]">
                    <div className="h-1 flex-1 bg-foreground/10 rounded-full overflow-hidden" data-testid="progress-campaign">
                      <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${claimedPct}%` }} />
                    </div>
                    <span className="text-[10px] text-muted-foreground/50" data-testid="text-campaign-pct">{claimedPct.toFixed(0)}%</span>
                  </div>
                  <span data-testid="text-campaign-remaining">{formatScoutAmount(campaign.remaining)} left</span>
                </>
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
        {!hasClaimed && (
          <div className="sm:hidden flex items-center gap-2 mt-1 font-mono text-[10px] text-muted-foreground/50">
            <span className="shrink-0" data-testid="text-campaign-claimants-mobile">{campaign.claimantCount.toLocaleString()} claimed</span>
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <div className="h-1 flex-1 bg-foreground/10 rounded-full overflow-hidden" data-testid="progress-campaign-mobile">
                <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${claimedPct}%` }} />
              </div>
              <span className="shrink-0">{claimedPct.toFixed(0)}%</span>
            </div>
            <span className="shrink-0" data-testid="text-campaign-remaining-mobile">{formatScoutAmount(campaign.remaining)} left</span>
          </div>
        )}
        {hasClaimed && (
          <div className="sm:hidden mt-1 font-mono text-[11px] text-muted-foreground/70" data-testid="text-campaign-balance-mobile">
            {formatScoutAmount(balance?.campaignBalance ?? 0)} SCOUT backing budget
          </div>
        )}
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

  const { data: scoutSummary } = useQuery<ScoutSummary>({
    queryKey: ["/api/scout-token/summary"],
    queryFn: async () => {
      const res = await fetch("/api/scout-token/summary");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const { data: platformStats } = useQuery<{ buildersTracked: number; builderCodes: number; tokensLaunched: number; verifiedAgents: number }>({
    queryKey: ["/api/public/stats"],
    queryFn: async () => {
      const res = await fetch("/api/public/stats");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const { data: marketOverview } = useQuery<MarketOverview>({
    queryKey: ["/api/market/overview"],
    queryFn: async () => {
      const res = await fetch("/api/market/overview");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 120000,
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
  const [walletError, setWalletError] = useState("");
  const [isSigning, setIsSigning] = useState(false);

  const { login, register, isLoggingIn, isRegistering, user, isAuthenticated } = useAuth();
  const isSubmitting = isLoggingIn || isRegistering;
  const isAuthenticatedBuilder = isAuthenticated && user?.role === "builder";

  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { address, isConnected } = useAccount();
  const { open: openAppKit } = useAppKit();
  const { disconnect } = useDisconnect();
  const { signMessageAsync } = useSignMessage();

  async function handleWalletSign() {
    if (!address) return;
    setWalletError("");
    setIsSigning(true);
    try {
      const nonceRes = await fetch("/api/auth/nonce", { credentials: "include" });
      if (!nonceRes.ok) throw new Error("Failed to get nonce");
      const { nonce } = await nonceRes.json();
      const domain = window.location.host;
      const message = `BuilderScout wants you to sign in with your Ethereum account:\n${address}\n\nSign in to BuilderScout\n\nURI: ${window.location.origin}\nVersion: 1\nChain ID: 8453\nNonce: ${nonce}`;
      const signature = await signMessageAsync({ message });
      const verifyRes = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ walletAddress: address, signature, domain }),
      });
      if (!verifyRes.ok) {
        const err = await verifyRes.json();
        throw new Error(err.message || "Wallet verification failed");
      }
      const verifiedUser = await verifyRes.json();
      queryClient.setQueryData(["/api/auth/user"], verifiedUser);
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      if (verifiedUser?.needsOnboarding) {
        navigate("/onboarding");
      } else {
        navigate("/portal");
      }
    } catch (err: unknown) {
      setWalletError(err instanceof Error ? err.message : "Signing failed");
    } finally {
      setIsSigning(false);
    }
  }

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
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-6 sm:mb-8" data-testid="text-badge">Builders Infrastructure &middot; DeFi Primitive</p>
              <h1 className="text-[clamp(1.75rem,6vw,4.25rem)] font-bold tracking-[-0.04em] leading-[1.15] mb-6 sm:mb-8" data-testid="text-headline">
                The Prediction Market<br />
                <span className="font-mono text-primary">for Human Potential.</span>
              </h1>
              <p className="text-sm sm:text-lg text-muted-foreground max-w-3xl mb-8 sm:mb-12 leading-relaxed" data-testid="text-subheadline">
                Lock $SCOUT on builders you believe in. When they ship, grow, and improve — your position grows too. Fees fund builders directly, every unlock burns supply.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-4 mb-10 sm:mb-14">
                <Button size="lg" onClick={() => scrollTo("auth")} className="h-12 px-8 font-mono text-sm uppercase tracking-[0.1em] w-full sm:w-auto" data-testid="button-hero-cta">
                  Get Started
                </Button>
                <a href="/market" className="h-10 sm:h-12 px-4 font-mono text-sm uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors inline-flex items-center justify-center border border-foreground/15 sm:border-0" data-testid="button-hero-market">
                  Enter Market
                </a>
                <button onClick={() => scrollTo("how-it-works")} className="h-12 px-4 font-mono text-sm uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="button-hero-learn">
                  Learn More
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 sm:gap-0 font-mono text-sm border-t border-foreground/15 pt-5 sm:pt-6">
                <div className="pr-4 sm:pr-8" data-testid="stat-conviction">
                  <span className="text-base sm:text-2xl font-bold text-foreground">Conviction</span>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70 ml-1.5 sm:ml-3">Market</span>
                </div>
                <span className="text-foreground/35 mx-0 hidden sm:inline">|</span>
                <div className="px-0 sm:px-8" data-testid="stat-analytics">
                  <span className="text-base sm:text-2xl font-bold text-foreground">Predictive</span>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70 ml-1.5 sm:ml-3">Analytics</span>
                </div>
                <span className="text-foreground/35 mx-0 hidden sm:inline">|</span>
                <div className="pl-0 sm:pl-8" data-testid="stat-scout">
                  <a href="https://dexscreener.com/base/0xd67ac74cf4cec1f54fb529c66a1be3ab97a00aa7727d7b56ac19834c1fecbb9f" target="_blank" rel="noopener noreferrer" className="text-base sm:text-2xl font-bold text-primary hover:underline" data-testid="link-hero-scout-dex">$SCOUT</a>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70 ml-1.5 sm:ml-3">Builder Index</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Market + Platform Traction Stats */}
        <section className="border-t border-foreground/15" data-testid="section-traction">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-14">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground/80 mb-6" data-testid="badge-traction">Live Market</p>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-baseline gap-4 sm:gap-0 font-mono">
              <div className="sm:pr-10" data-testid="stat-total-locked">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70 mb-1">SCOUT Locked</p>
                <span className="text-lg sm:text-2xl md:text-3xl font-bold text-foreground">{formatScoutAmount(marketOverview?.totalScoutLocked)}</span>
              </div>
              <span className="text-foreground/35 hidden sm:inline self-center">|</span>
              <div className="sm:px-10" data-testid="stat-active-builders">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70 mb-1">Active Builders</p>
                <span className="text-lg sm:text-2xl md:text-3xl font-bold text-foreground">{marketOverview?.totalBuilders ?? "—"}</span>
              </div>
              <span className="text-foreground/35 hidden sm:inline self-center">|</span>
              <div className="sm:px-10" data-testid="stat-positions">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70 mb-1">Active Positions</p>
                <span className="text-lg sm:text-2xl md:text-3xl font-bold text-foreground">{marketOverview?.totalPositions ?? "—"}</span>
              </div>
              <span className="text-foreground/35 hidden sm:inline self-center">|</span>
              <div className="sm:pl-10" data-testid="stat-builders-tracked">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/70 mb-1">Builders Tracked</p>
                <span className="text-lg sm:text-2xl md:text-3xl font-bold text-foreground">{platformStats?.buildersTracked ?? "—"}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Top Builders Leaderboard */}
        {(topBuilders.length > 0 || topBuildersError) && (
          <section className="border-t border-foreground/15" data-testid="section-top-builders">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-14">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <Users className="h-4 w-4 text-emerald-500" />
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
                      className="block border border-foreground/10 p-3 hover:bg-foreground/[0.02] transition-colors"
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
                    <tr className="border-b border-foreground/10">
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

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-foreground/15" data-testid="section-how-it-works">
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
                  description: "BuilderScout surfaces builders who are shipping real projects. Reputation verified through Talent Protocol credentials, onchain activity, and AI-powered predictions — not follower counts.",
                },
                {
                  step: "02",
                  title: "Evaluate",
                  description: "Each builder has a score reflecting code output, onchain deployments, social growth, and consistency. Higher-scored builders have proven more — backing them early at lower scores gives you more upside.",
                },
                {
                  step: "03",
                  title: "Lock $SCOUT",
                  description: "Lock $SCOUT on a builder you believe in. A 1% fee goes directly to the builder as income. The rest backs your position — the earlier you lock, the more you benefit from their growth.",
                },
                {
                  step: "04",
                  title: "Grow Together",
                  description: "When builder scores improve, your position is worth more. The market rewards those who spotted talent early. Builders who decline lose value — conviction has to be earned.",
                },
                {
                  step: "05",
                  title: "Unlock & Burn",
                  description: "Unlock anytime to receive $SCOUT at the current value. 1% is permanently burned on every unlock — reducing total supply and making remaining $SCOUT scarcer over time.",
                },
              ].map((item) => (
                <div key={item.step} className="border-t border-foreground/10 py-6 sm:py-8 flex items-start gap-4 sm:gap-8 md:gap-12" data-testid={`card-step-${item.step}`}>
                  <span className="font-mono text-2xl sm:text-3xl md:text-4xl font-bold text-foreground/15 shrink-0 w-10 sm:w-16">{item.step}</span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed max-w-md">{item.description}</p>
                  </div>
                </div>
              ))}
              <div className="border-t border-foreground/10 pt-6">
                <a href="/how-it-works" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-full">
                  Full walkthrough with worked examples →
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Economic Flywheel */}
        <section className="border-t border-foreground/15" data-testid="section-flywheel">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-flywheel">Economics</p>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-4" data-testid="text-flywheel-title">
              Locking funds builders. Unlocking burns supply.
            </h2>
            <p className="text-muted-foreground max-w-2xl mb-10 sm:mb-16" data-testid="text-flywheel-description">
              Every lock sends income directly to the builder. Every unlock permanently removes $SCOUT from supply. The more the ecosystem grows, the more builders earn and the scarcer $SCOUT becomes.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              <div className="border-t border-foreground/10 py-6 sm:py-8 pr-0 sm:pr-8" data-testid="card-flywheel-demand">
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
              <div className="border-t border-foreground/10 py-6 sm:py-8 pr-0 sm:pr-8" data-testid="card-flywheel-supply">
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

        {/* Capabilities */}
        <section id="features" className="border-t border-foreground/15" data-testid="section-features">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-features">Capabilities</p>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-10 sm:mb-16" data-testid="text-features-title">
              Intelligence meets conviction
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              {[
                {
                  label: "CONVICTION",
                  title: "Conviction Market",
                  description: "Lock $SCOUT on builders you believe in. As they grow and improve, your position grows too. The market rewards those who spot talent early.",
                },
                {
                  label: "ANALYTICS",
                  title: "Talent Radar Predictions",
                  description: "AI-powered scoring tracks code output, onchain deployments, social growth, and consistency. Identify high-potential builders before the crowd.",
                },
                {
                  label: "TRENDS",
                  title: "Builder Trends",
                  description: "Sparklines, leaderboards, and heatmaps. Track momentum shifts in real-time across the entire builder ecosystem.",
                },
                {
                  label: "BURNS",
                  title: "Deflationary Supply",
                  description: "1% of $SCOUT is permanently burned on every unlock. No inflation, no emissions — supply only ever decreases.",
                },
                {
                  label: "FEES",
                  title: "Builder Income",
                  description: "1% fee on every lock flows directly to the builder. Trading fees generate ongoing income — builders sustain themselves through community backing.",
                },
                {
                  label: "INDEX",
                  title: "$SCOUT Builder Index",
                  description: "One token, exposure to the entire builder ecosystem. Builder tokens are paired with $SCOUT — connecting every success back to the collective.",
                },
                {
                  label: "REPUTATION",
                  title: "Real Credentials",
                  description: "Talent Protocol reputation, GitHub activity, onchain deployments, and Farcaster presence. Real code, real credentials — not vanity metrics.",
                },
                {
                  label: "ONCHAIN",
                  title: "ERC-8021 Builder Codes",
                  description: "Every transaction carries builder attribution via Base Builder Codes. Fully onchain identity linking trading activity to the builders who earn from it.",
                },
              ].map((feature, i) => (
                <div key={i} className="border-t border-foreground/10 py-6 pr-0 sm:pr-8" data-testid={`card-feature-${i}`}>
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{feature.label}</span>
                  <h3 className="text-sm font-semibold mt-1 mb-1.5">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* $SCOUT Live Metrics */}
        <section className="border-t border-foreground/15" data-testid="section-scout-metrics">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-14">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="badge-metrics">$SCOUT Live</p>
              <div className="flex items-center gap-4">
                <a
                  href="/market"
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                  data-testid="link-metrics-conviction-market"
                >
                  Conviction Market &rarr;
                </a>
                <a
                  href="/scout"
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                  data-testid="link-metrics-scout-analytics"
                >
                  Analytics &rarr;
                </a>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-baseline gap-4 sm:gap-0 font-mono">
              <div className="sm:pr-10" data-testid="stat-scout-price">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Price</p>
                <div className="flex items-baseline gap-1 sm:gap-2 flex-wrap">
                  <span className="text-lg sm:text-2xl md:text-3xl font-bold text-foreground break-all">
                    {scoutSummary ? formatTickerPrice(scoutSummary.price) : "—"}
                  </span>
                  {scoutSummary?.priceChange24h != null && (
                    <span className={`text-xs font-medium inline-flex items-center gap-0.5 ${scoutSummary.priceChange24h >= 0 ? "text-green-600" : "text-red-600"}`} data-testid="text-scout-price-change">
                      {scoutSummary.priceChange24h >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {scoutSummary.priceChange24h >= 0 ? "+" : ""}{scoutSummary.priceChange24h.toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>
              <span className="text-foreground/35 hidden sm:inline self-center">|</span>
              <div className="sm:px-10" data-testid="stat-scout-volume">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Volume</p>
                <span className="text-lg sm:text-xl md:text-2xl font-bold text-foreground">{scoutSummary ? formatTickerUsd(scoutSummary.volume24h) : "—"}</span>
              </div>
              <span className="text-foreground/35 hidden sm:inline self-center">|</span>
              <div className="sm:px-10" data-testid="stat-scout-liquidity">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
                <span className="text-lg sm:text-xl md:text-2xl font-bold text-foreground">{scoutSummary ? formatTickerUsd(scoutSummary.liquidity) : "—"}</span>
              </div>
              <span className="text-foreground/35 hidden sm:inline self-center">|</span>
              <div className="sm:pl-10" data-testid="stat-scout-mcap">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Cap</p>
                <span className="text-lg sm:text-xl md:text-2xl font-bold text-foreground">{scoutSummary ? formatTickerUsd(scoutSummary.marketCap) : "—"}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Auth Section */}
        <section id="auth" className="border-t border-foreground/15" data-testid="section-auth">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-20">
            <div>
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold tracking-[-0.02em] mb-2" data-testid="text-auth-heading">
                  Join as a Builder
                </h2>
                <p className="text-sm text-muted-foreground" data-testid="text-auth-subtitle">
                  Follow these steps to maximize your visibility and start earning.
                </p>
              </div>

              <div className="flex flex-col md:flex-row gap-6">
              <div className="flex-1 border border-border bg-card p-5" data-testid="section-get-started-guide">
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Recommended Path</p>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { step: "1", title: "Build your Talent Protocol profile", desc: "Create your profile at talent.app and connect your wallet.", url: "https://www.talent.app" },
                    { step: "2", title: "Connect here with that wallet", desc: "Sign in here with the same wallet. Your score and credentials link automatically." },
                    { step: "3", title: "Create your builder code", desc: "Auto-generated on sign-in with a Talent-linked wallet." },
                    { step: "4", title: "Add projects & link tokens", desc: "Add your projects and deployed tokens to enrich your profile." },
                  ].map((item) => (
                    <div key={item.step} className="border border-border/50 rounded-md p-3 flex flex-col gap-2" data-testid={`guide-step-${item.step}`}>
                      <span className="font-mono text-sm font-bold text-emerald-500">{item.step}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {item.title}
                          {item.url && (
                            <a href={item.url} target="_blank" rel="noopener noreferrer" className="ml-1.5 text-emerald-500 hover:text-emerald-400 transition-colors font-mono text-[10px] uppercase tracking-[0.1em]" data-testid={`link-guide-step-${item.step}`}>
                              Go →
                            </a>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="w-full md:w-80 shrink-0">
              <div className="p-6 border border-border bg-card h-full">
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
                        data-testid="link-go-to-portal"
                      >
                        My Portal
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
                        onClick={() => { disconnect(); setWalletError(""); }}
                        className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                        data-testid="button-disconnect-wallet"
                      >
                        Disconnect
                      </button>
                    </div>
                    <Button
                      onClick={handleWalletSign}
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
              </div>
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
