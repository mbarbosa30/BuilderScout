import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/use-auth";
import {
  Zap,
  BrainCircuit,
  Trophy,
  Shield,
  Loader2,
  AlertCircle,
  ArrowRight,
  Radar,
  TrendingUp,
  ChevronRight,
  Activity,
  Star,
  MessageSquare,
  BarChart3,
  FileSearch,
  Users,
  GitBranch,
  Link,
  Rocket,
  Coins,
  RefreshCw,
} from "lucide-react";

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

  const [mode, setMode] = useState<"login" | "register">(registrationOpen ? "register" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState("");

  const { login, register, isLoggingIn, isRegistering } = useAuth();
  const isSubmitting = isLoggingIn || isRegistering;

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
      <nav className="fixed top-0 w-full z-50 border-b border-border/40 bg-background/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-6 w-6 text-emerald-400" />
            <span className="text-xl font-bold tracking-tight" data-testid="text-logo">BuilderScout</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <button onClick={() => scrollTo("how-it-works")} className="hover:text-foreground transition-colors" data-testid="link-how-it-works">How It Works</button>
            <button onClick={() => scrollTo("features")} className="hover:text-foreground transition-colors" data-testid="link-features">Features</button>
            <Button size="sm" variant="outline" onClick={() => scrollTo("auth")} className="border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10" data-testid="button-nav-signin">
              Sign In
            </Button>
          </div>
          <Button size="sm" variant="outline" onClick={() => scrollTo("auth")} className="md:hidden border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10" data-testid="button-nav-signin-mobile">
            Sign In
          </Button>
        </div>
      </nav>

      <main className="pt-16">
        <section className="relative overflow-hidden" data-testid="section-hero">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-transparent to-cyan-500/5" />
          <div className="absolute top-20 left-1/4 w-72 h-72 bg-emerald-500/5 rounded-full blur-3xl" />
          <div className="absolute bottom-20 right-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl" />

          <div className="max-w-6xl mx-auto px-6 py-20 md:py-32 relative">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-sm font-medium mb-8" data-testid="text-badge">
                <Rocket className="h-3.5 w-3.5" />
                DeFi Builders Primitive on Base
              </div>
              <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-tight mb-6" data-testid="text-headline">
                Scout builders. Launch tokens.
                <br />
                <span className="text-emerald-400">Grow the $SCOUT index.</span>
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10" data-testid="text-subheadline">
                BuilderScout is an AI agent that discovers great builders on X, 
                launches tokens for their projects on Base via @bankrbot, and pairs 
                winners with $SCOUT — creating a builder index that earns LP fees 
                from every successful launch. Powered by Selfclaw and Talent Protocol.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
                <Button size="lg" onClick={() => scrollTo("auth")} className="bg-emerald-500 hover:bg-emerald-600 text-black font-semibold h-12 px-8" data-testid="button-hero-cta">
                  Get Started <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
                <Button size="lg" variant="outline" onClick={() => scrollTo("how-it-works")} className="h-12 px-8" data-testid="button-hero-learn">
                  See How It Works
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-6 max-w-lg mx-auto">
                <div className="text-center" data-testid="stat-scanning">
                  <div className="text-2xl font-bold text-emerald-400">24/7</div>
                  <div className="text-xs text-muted-foreground mt-1">Scouting Builders</div>
                </div>
                <div className="text-center" data-testid="stat-launches">
                  <div className="text-2xl font-bold text-cyan-400">Base</div>
                  <div className="text-xs text-muted-foreground mt-1">Token Launches</div>
                </div>
                <div className="text-center" data-testid="stat-scout">
                  <div className="text-2xl font-bold text-amber-400">$SCOUT</div>
                  <div className="text-xs text-muted-foreground mt-1">Builder Index</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <Separator className="opacity-30" />

        <section id="how-it-works" className="py-20 md:py-28" data-testid="section-how-it-works">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center mb-16">
              <Badge variant="outline" className="mb-4 text-emerald-400 border-emerald-500/30" data-testid="badge-how-it-works">How It Works</Badge>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4" data-testid="text-how-title">
                From builder to token in four steps
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto" data-testid="text-how-description">
                BuilderScout runs the full pipeline — from discovering builders on X to launching tokens and growing the $SCOUT index.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 md:gap-4">
              {[
                {
                  step: "01",
                  icon: Radar,
                  title: "Scout",
                  description: "AI monitors X around the clock for builders sharing projects. Every candidate is scored using Talent Protocol reputation data, on-chain credentials, and social signals.",
                  color: "text-emerald-400",
                  bg: "bg-emerald-500/10",
                  border: "border-emerald-500/20",
                },
                {
                  step: "02",
                  icon: BrainCircuit,
                  title: "Evaluate",
                  description: "Deep review of each builder's code quality, X engagement, on-chain credentials, and project traction. Only the best qualify for a token launch.",
                  color: "text-cyan-400",
                  bg: "bg-cyan-500/10",
                  border: "border-cyan-500/20",
                },
                {
                  step: "03",
                  icon: Rocket,
                  title: "Launch",
                  description: "Qualifying projects get a token created on Base via @bankrbot, replied directly on the builder's X post. Instant liquidity from day one.",
                  color: "text-violet-400",
                  bg: "bg-violet-500/10",
                  border: "border-violet-500/20",
                },
                {
                  step: "04",
                  icon: Coins,
                  title: "Grow",
                  description: "Successful launches that hit volume thresholds get paired with $SCOUT in liquidity pools — building a builder index that earns trading fees.",
                  color: "text-amber-400",
                  bg: "bg-amber-500/10",
                  border: "border-amber-500/20",
                },
              ].map((item, i) => (
                <div key={i} className="relative">
                  {i < 3 && (
                    <div className="hidden md:block absolute top-12 -right-2 z-10">
                      <ChevronRight className="h-4 w-4 text-muted-foreground/40" />
                    </div>
                  )}
                  <Card className={`border ${item.border} bg-card/50 h-full`} data-testid={`card-step-${item.step}`}>
                    <CardContent className="pt-6 pb-6">
                      <div className={`inline-flex items-center justify-center w-10 h-10 rounded-lg ${item.bg} mb-4`}>
                        <item.icon className={`h-5 w-5 ${item.color}`} />
                      </div>
                      <div className={`text-xs font-mono ${item.color} mb-2`}>Step {item.step}</div>
                      <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
                    </CardContent>
                  </Card>
                </div>
              ))}
            </div>
          </div>
        </section>

        <Separator className="opacity-30" />

        <section id="features" className="py-20 md:py-28 relative" data-testid="section-features">
          <div className="absolute inset-0 bg-gradient-to-b from-emerald-500/3 via-transparent to-transparent" />
          <div className="max-w-6xl mx-auto px-6 relative">
            <div className="text-center mb-16">
              <Badge variant="outline" className="mb-4 text-cyan-400 border-cyan-500/30" data-testid="badge-features">Features</Badge>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4" data-testid="text-features-title">
                The $SCOUT flywheel
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto" data-testid="text-features-description">
                A complete pipeline from builder discovery to token launches and LP fee collection — all powered by reputation data and AI.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: Rocket,
                  title: "Token Launches on Base",
                  description: "Qualifying projects get tokens launched automatically via @bankrbot on Base. The agent replies directly on the builder's X post with the new token.",
                  color: "text-emerald-400",
                },
                {
                  icon: Coins,
                  title: "$SCOUT Pairing",
                  description: "Successful token launches that hit volume thresholds get paired with $SCOUT in liquidity pools — making $SCOUT a builder index that grows with every win.",
                  color: "text-cyan-400",
                },
                {
                  icon: Star,
                  title: "Builder Reputation Scoring",
                  description: "Every builder is scored using Talent Protocol reputation data, on-chain credentials, verification status, and rank — a trust layer that goes beyond social metrics.",
                  color: "text-violet-400",
                },
                {
                  icon: RefreshCw,
                  title: "LP Fee Collection",
                  description: "Every $SCOUT liquidity pair earns trading fees. More successful launches mean more pairs, more volume, and more fees flowing back to $SCOUT holders.",
                  color: "text-teal-400",
                },
                {
                  icon: BrainCircuit,
                  title: "AI-Powered Evaluation",
                  description: "Deep review of code quality, X engagement, on-chain credentials, and project traction. Only builders who pass the quality threshold get a token launch.",
                  color: "text-sky-400",
                },
                {
                  icon: BarChart3,
                  title: "Live Market Dashboard",
                  description: "Track launched tokens with real-time price, volume, liquidity, and market cap data. Monitor which projects are on track for $SCOUT graduation.",
                  color: "text-amber-400",
                },
                {
                  icon: Radar,
                  title: "Autonomous Scouting",
                  description: "The agent continuously monitors X for builders sharing projects. No manual searching — BuilderScout finds the signal in the noise automatically.",
                  color: "text-pink-400",
                },
                {
                  icon: MessageSquare,
                  title: "Chat With Your Agent",
                  description: "Control BuilderScout in natural language. Trigger evaluations, check launch readiness, review the pipeline, or ask about $SCOUT performance.",
                  color: "text-rose-400",
                },
                {
                  icon: Trophy,
                  title: "Graduated Portfolio",
                  description: "Track projects that hit volume milestones and graduated to $SCOUT pairing. A growing portfolio of the best builder tokens on Base.",
                  color: "text-orange-400",
                },
              ].map((feature, i) => (
                <Card key={i} className="border-border/40 bg-card/50 hover:bg-card/80 transition-colors" data-testid={`card-feature-${i}`}>
                  <CardContent className="pt-6 pb-6">
                    <feature.icon className={`h-6 w-6 ${feature.color} mb-4`} />
                    <h3 className="text-base font-semibold mb-2">{feature.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <Separator className="opacity-30" />

        <section id="auth" className="py-20 md:py-28 relative" data-testid="section-auth">
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-500/5 via-transparent to-transparent" />
          <div className="max-w-6xl mx-auto px-6 relative">
            <div className="max-w-md mx-auto">
              <div className="text-center mb-8">
                <h2 className="text-3xl font-bold tracking-tight mb-3" data-testid="text-auth-heading">
                  {registrationOpen ? "Set up your dashboard" : "Sign in to your dashboard"}
                </h2>
                <p className="text-muted-foreground" data-testid="text-auth-subtitle">
                  {registrationOpen
                    ? "Create your admin account to start scouting."
                    : "Access your BuilderScout command center."}
                </p>
              </div>

              <div className="p-8 rounded-2xl border border-border/40 bg-card/80 backdrop-blur-sm shadow-xl">
                <h3 className="text-xl font-bold mb-1" data-testid="text-auth-title">
                  {mode === "register" ? (registrationOpen ? "Create admin account" : "Create account") : "Welcome back"}
                </h3>
                <p className="text-sm text-muted-foreground mb-6">
                  {mode === "register"
                    ? (registrationOpen ? "Set up your BuilderScout admin credentials" : "Get started with BuilderScout")
                    : "Sign in to your BuilderScout dashboard"}
                </p>

                {error && (
                  <div className="flex items-center gap-2 p-3 mb-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm" data-testid="text-auth-error">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === "register" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="firstName">First name</Label>
                        <Input
                          id="firstName"
                          type="text"
                          placeholder="John"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          data-testid="input-first-name"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="lastName">Last name</Label>
                        <Input
                          id="lastName"
                          type="text"
                          placeholder="Doe"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          data-testid="input-last-name"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      data-testid="input-email"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      type="password"
                      placeholder={mode === "register" ? "At least 6 characters" : "Enter your password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={mode === "register" ? 6 : undefined}
                      data-testid="input-password"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-emerald-500 hover:bg-emerald-600 text-black font-semibold h-11"
                    data-testid="button-submit-auth"
                  >
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    {mode === "register" ? (registrationOpen ? "Create Admin Account" : "Create Account") : "Sign In"}
                  </Button>
                </form>

                {!registrationOpen && (
                  <div className="mt-6 text-center text-sm">
                    <span className="text-muted-foreground">
                      Registration is by invite only.
                    </span>
                  </div>
                )}

                {registrationOpen && (
                  <div className="mt-6 text-center text-sm">
                    <span className="text-muted-foreground">Already have an account? </span>
                    <button
                      type="button"
                      onClick={() => setMode(mode === "login" ? "register" : "login")}
                      className="text-emerald-400 hover:underline font-medium"
                      data-testid="button-toggle-auth-mode"
                    >
                      {mode === "login" ? "Create account" : "Sign in"}
                    </button>
                  </div>
                )}

                <div className="mt-4 text-center">
                  <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Shield className="h-3 w-3" />
                    Secured with encrypted passwords
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/40 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-emerald-400" />
            <span className="font-medium text-foreground">BuilderScout</span>
            <span className="hidden sm:inline">by Selfclaw &times; Talent Protocol</span>
          </div>
          <div>&copy; {new Date().getFullYear()} Selfclaw. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
