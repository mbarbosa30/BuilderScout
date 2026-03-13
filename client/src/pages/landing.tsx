import { useState, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { Loader2, AlertCircle, Sun, Moon, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { useAccount, useConnect, useDisconnect, useSignMessage } from "wagmi";
import { injected } from "wagmi/connectors";

interface ScoutSummary {
  price: string | null;
  priceChange24h: number | null;
  volume24h: number;
  liquidity: number;
  marketCap: number | null;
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

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function Landing() {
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

  const [mode, setMode] = useState<"login" | "register">(registrationOpen ? "register" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState("");
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [walletError, setWalletError] = useState("");
  const [isSigning, setIsSigning] = useState(false);
  const justConnectedRef = useRef(false);
  const prevConnectedRef = useRef(false);

  const { login, register, isLoggingIn, isRegistering } = useAuth();
  const isSubmitting = isLoggingIn || isRegistering;

  const queryClient = useQueryClient();
  const { address, isConnected } = useAccount();
  const { connect, isPending: isConnecting } = useConnect();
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
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    } catch (err: any) {
      setWalletError(err.message || "Signing failed");
    } finally {
      setIsSigning(false);
    }
  }

  useEffect(() => {
    if (isConnected && address && !prevConnectedRef.current) {
      justConnectedRef.current = true;
    }
    prevConnectedRef.current = isConnected;
  }, [isConnected, address]);

  useEffect(() => {
    if (justConnectedRef.current && isConnected && address && !isSigning) {
      justConnectedRef.current = false;
      handleWalletSign();
    }
  }, [isConnected, address]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    try {
      if (mode === "register") {
        await register({ email, password, firstName: firstName || undefined, lastName: lastName || undefined });
      } else {
        await login({ email, password });
      }
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/10">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-[0.2em] font-bold" data-testid="text-logo">BuilderScout</span>
          <div className="flex items-center gap-4">
            <button onClick={() => scrollTo("how-it-works")} className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-how-it-works">How It Works</button>
            <Button
              size="sm"
              onClick={() => {
                if (!isConnected) {
                  connect({ connector: injected() });
                } else {
                  scrollTo("auth");
                }
              }}
              disabled={isConnecting}
              className="h-8 px-4 font-mono text-[10px] uppercase tracking-[0.1em]"
              data-testid="button-nav-connect"
            >
              {isConnecting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <Wallet className="h-3.5 w-3.5 mr-1.5" />
              )}
              {isConnected ? `${address?.slice(0, 6)}...${address?.slice(-4)}` : "Connect"}
            </Button>
            <button
              onClick={() => {
                const isDark = document.documentElement.classList.toggle('dark');
                try { localStorage.setItem('theme', isDark ? 'dark' : 'light'); } catch {}
              }}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Toggle theme"
              data-testid="button-toggle-theme"
            >
              <Sun className="h-4 w-4 hidden dark:block" />
              <Moon className="h-4 w-4 block dark:hidden" />
            </button>
          </div>
        </div>
      </nav>

      <main className="pt-14">
        <section className="relative" data-testid="section-hero">
          <div className="max-w-5xl mx-auto px-6 py-28 md:py-40">
            <div className="max-w-3xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-8" data-testid="text-badge">Builders Infrastructure DeFi Primitive</p>
              <h1 className="text-5xl md:text-[4.5rem] font-bold tracking-[-0.03em] leading-[1.05] mb-8" data-testid="text-headline">
                Scout builders.<br />
                Bootstrap tokenomics.<br />
                <span className="font-mono text-primary">Empower missions.</span>
              </h1>
              <p className="text-lg text-muted-foreground max-w-3xl mb-12 leading-relaxed" data-testid="text-subheadline">
                Scout intelligence infrastructure that identifies great builders and triggers community-driven fair token launches. Unlocking new income streams and powering a collective builder success index.
              </p>
              <div className="flex items-center gap-4 mb-24">
                <Button size="lg" onClick={() => scrollTo("auth")} className="h-12 px-8 font-mono text-sm uppercase tracking-[0.1em]" data-testid="button-hero-cta">
                  Get Started
                </Button>
                <button onClick={() => scrollTo("how-it-works")} className="h-12 px-4 font-mono text-sm uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors" data-testid="button-hero-learn">
                  Learn More
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 sm:gap-0 font-mono text-sm border-t border-foreground/10 pt-6">
                <div className="pr-4 sm:pr-8" data-testid="stat-scanning">
                  <span className="text-xl sm:text-2xl font-bold text-foreground">Potential</span>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground ml-2 sm:ml-3">Based</span>
                </div>
                <span className="text-foreground/20 mx-0 hidden sm:inline">|</span>
                <div className="px-0 sm:px-8" data-testid="stat-launches">
                  <span className="text-xl sm:text-2xl font-bold text-foreground">Fair</span>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground ml-2 sm:ml-3">Launch</span>
                </div>
                <span className="text-foreground/20 mx-0 hidden sm:inline">|</span>
                <div className="pl-0 sm:pl-8" data-testid="stat-scout">
                  <a href="https://dexscreener.com/base/0xd67ac74cf4cec1f54fb529c66a1be3ab97a00aa7727d7b56ac19834c1fecbb9f" target="_blank" rel="noopener noreferrer" className="text-xl sm:text-2xl font-bold text-primary hover:underline">$SCOUT</a>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground ml-2 sm:ml-3">Builder Index</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-foreground/10" data-testid="section-traction">
          <div className="max-w-5xl mx-auto px-6 py-12 md:py-16">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-6" data-testid="badge-traction">Platform Traction</p>
            <div className="flex flex-wrap items-baseline gap-6 sm:gap-0 font-mono">
              <div className="pr-6 sm:pr-10" data-testid="stat-builders-tracked">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Builders Tracked</p>
                <span className="text-2xl sm:text-3xl font-bold text-foreground">{platformStats?.buildersTracked ?? "—"}</span>
              </div>
              <span className="text-foreground/20 hidden sm:inline self-center">|</span>
              <div className="px-0 sm:px-10" data-testid="stat-builder-codes">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Builder Codes</p>
                <span className="text-2xl sm:text-3xl font-bold text-foreground">{platformStats?.builderCodes ?? "—"}</span>
              </div>
              <span className="text-foreground/20 hidden sm:inline self-center">|</span>
              <div className="px-0 sm:px-10" data-testid="stat-tokens-launched">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Tokens Launched</p>
                <span className="text-2xl sm:text-3xl font-bold text-foreground">{platformStats?.tokensLaunched ?? "—"}</span>
              </div>
              <span className="text-foreground/20 hidden sm:inline self-center">|</span>
              <div className="pl-0 sm:pl-10" data-testid="stat-verified-agents">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Verified Agents</p>
                <span className="text-2xl sm:text-3xl font-bold text-foreground">{platformStats?.verifiedAgents ?? "—"}</span>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-foreground/10" data-testid="section-how-it-works">
          <div className="max-w-5xl mx-auto px-6 py-20 md:py-28">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-how-it-works">Pipeline</p>
            <h2 className="text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-4" data-testid="text-how-title">
              From builder to self-sustainable
            </h2>
            <p className="text-muted-foreground max-w-lg mb-16" data-testid="text-how-description">
              Five steps. Potential-based. Community-driven.
            </p>

            <div className="space-y-0">
              {[
                {
                  step: "01",
                  title: "Scout",
                  description: "BuilderScout surfaces builders on X who are shipping real projects. Reputation verified through Talent Protocol credentials and onchain activity — not follower counts.",
                },
                {
                  step: "02",
                  title: "Evaluate",
                  description: "Deep review of code quality, builder reputation, community engagement, and project traction. Potential-based — only genuine builders qualify.",
                },
                {
                  step: "03",
                  title: "Launch",
                  description: "Community-driven fair token launch through Bankr. The builder gets a tradeable token and an ongoing income stream from trading fees from day one.",
                },
                {
                  step: "04",
                  title: "Support",
                  description: "Community supports the builder by participating. The market reacts in real-time to innovation and growth. Trading fees flow continuously — builders become self-sustainable.",
                },
                {
                  step: "05",
                  title: "Graduate",
                  description: "Tokens that prove real traction graduate to Coinbase Token Manager for enterprise-grade vesting, community airdrops, and $SCOUT LP pairing — connecting every successful builder to the broader ecosystem.",
                },
              ].map((item) => (
                <div key={item.step} className="border-t border-foreground/10 py-8 flex items-start gap-8 md:gap-12" data-testid={`card-step-${item.step}`}>
                  <span className="font-mono text-3xl md:text-4xl font-bold text-foreground/15 shrink-0 w-16">{item.step}</span>
                  <div>
                    <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed max-w-md">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="border-t border-foreground/10" data-testid="section-features">
          <div className="max-w-5xl mx-auto px-6 py-20 md:py-28">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-features">Capabilities</p>
            <h2 className="text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-16" data-testid="text-features-title">
              Built for builders
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              {[
                {
                  label: "LAUNCHES",
                  title: "Fair Community Launches",
                  description: "Promising builders get community-driven fair token launches through Bankr. No presale, no insiders — just builders and their communities.",
                },
                {
                  label: "PAIRING",
                  title: "$SCOUT Ecosystem",
                  description: "Successful launches are paired with $SCOUT, powering performance correlation and exposure to a builders treasury through an index.",
                },
                {
                  label: "REPUTATION",
                  title: "Potential-Based Scoring",
                  description: "Real credentials, real code, real engagement. Talent Protocol reputation and onchain activity — not vanity metrics or follower counts.",
                },
                {
                  label: "FEES",
                  title: "Builder Sustainability",
                  description: "Trading fees flow back to builders initiatives. Every trade supports the mission — turning innovation into community-driven income streams.",
                },
                {
                  label: "AI",
                  title: "Quality-Gated",
                  description: "AI evaluation protects builders and community. Only genuine projects with real traction qualify — maintaining trust in the ecosystem.",
                },
                {
                  label: "MARKET",
                  title: "Real-Time Signal",
                  description: "Price and volume reflect builder innovation, growth, and community engagement in real-time. The market becomes the feedback loop.",
                },
                {
                  label: "ONCHAIN",
                  title: "ERC-8021 Builder Codes",
                  description: "Every transaction carries builder attribution via Base Builder Codes. Fully onchain identity — linking trading activity directly to the builders who earn it.",
                },
                {
                  label: "LIFECYCLE",
                  title: "Token Manager Integration",
                  description: "Graduated tokens enter Coinbase Token Manager for enterprise-grade vesting schedules, community airdrops to thousands of supporters, and compliance-ready distribution.",
                },
              ].map((feature, i) => (
                <div key={i} className="border-t border-foreground/10 py-6 pr-8" data-testid={`card-feature-${i}`}>
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{feature.label}</span>
                  <h3 className="text-sm font-semibold mt-1 mb-1.5">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-foreground/10" data-testid="section-scout-metrics">
          <div className="max-w-5xl mx-auto px-6 py-12 md:py-16">
            <div className="flex items-center justify-between mb-6">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="badge-metrics">$SCOUT Live</p>
              <a
                href="/scout"
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                data-testid="link-metrics-scout-analytics"
              >
                Analytics &rarr;
              </a>
            </div>
            <div className="flex flex-wrap items-baseline gap-6 sm:gap-0 font-mono">
              <div className="pr-6 sm:pr-10" data-testid="stat-scout-price">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Price</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-bold text-foreground">
                    {scoutSummary ? formatTickerPrice(scoutSummary.price) : "—"}
                  </span>
                  {scoutSummary?.priceChange24h != null && (
                    <span className={`text-xs font-medium inline-flex items-center gap-0.5 ${scoutSummary.priceChange24h >= 0 ? "text-green-600" : "text-red-600"}`}>
                      {scoutSummary.priceChange24h >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {scoutSummary.priceChange24h >= 0 ? "+" : ""}{scoutSummary.priceChange24h.toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>
              <span className="text-foreground/20 hidden sm:inline self-center">|</span>
              <div className="px-0 sm:px-10" data-testid="stat-scout-volume">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Volume</p>
                <span className="text-xl sm:text-2xl font-bold text-foreground">{scoutSummary ? formatTickerUsd(scoutSummary.volume24h) : "—"}</span>
              </div>
              <span className="text-foreground/20 hidden sm:inline self-center">|</span>
              <div className="px-0 sm:px-10" data-testid="stat-scout-liquidity">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
                <span className="text-xl sm:text-2xl font-bold text-foreground">{scoutSummary ? formatTickerUsd(scoutSummary.liquidity) : "—"}</span>
              </div>
              <span className="text-foreground/20 hidden sm:inline self-center">|</span>
              <div className="pl-0 sm:pl-10" data-testid="stat-scout-mcap">
                <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Cap</p>
                <span className="text-xl sm:text-2xl font-bold text-foreground">{scoutSummary ? formatTickerUsd(scoutSummary.marketCap) : "—"}</span>
              </div>
            </div>
          </div>
        </section>

        <section id="auth" className="border-t border-foreground/10" data-testid="section-auth">
          <div className="max-w-5xl mx-auto px-6 py-20 md:py-28">
            <div className="max-w-sm mx-auto">
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold tracking-[-0.02em] mb-2" data-testid="text-auth-heading">
                  Join as a Builder
                </h2>
                <p className="text-sm text-muted-foreground" data-testid="text-auth-subtitle">
                  Connect your wallet to get started. Your Talent Protocol profile will be auto-linked.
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

                {!isConnected ? (
                  <div className="space-y-3">
                    <Button
                      onClick={() => connect({ connector: injected() })}
                      disabled={isConnecting}
                      className="w-full h-12 font-mono text-xs uppercase tracking-[0.1em]"
                      data-testid="button-connect-wallet"
                    >
                      {isConnecting ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <Wallet className="h-4 w-4 mr-2" />
                      )}
                      Connect Wallet
                    </Button>
                    <p className="text-[11px] text-muted-foreground text-center leading-relaxed" data-testid="text-talent-recommendation">
                      We recommend setting up your{" "}
                      <a href="https://www.talent.app" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground transition-colors">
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

      <footer className="border-t border-foreground/10 py-6">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <span>
            BuilderScout by <a href="https://zeno.vision" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Zeno</a> &times; <a href="https://talent.app" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Talent</a> &mdash; {new Date().getFullYear()}
          </span>
          <div className="flex items-center gap-4">
            <a href="https://x.com/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-x">X</a>
            <a href="https://t.me/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-telegram">Telegram</a>
            <a href="https://dexscreener.com/base/0xd67ac74cf4cec1f54fb529c66a1be3ab97a00aa7727d7b56ac19834c1fecbb9f" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-dexscreener">DexScreener</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
