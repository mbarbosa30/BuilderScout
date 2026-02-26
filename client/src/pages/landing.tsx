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
  Search,
  BarChart3,
  MessageSquare,
  Users,
  ArrowRight,
  Radar,
  Rocket,
  TrendingUp,
  Eye,
  ChevronRight,
  Activity,
  Star,
  Globe,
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
            <button onClick={() => scrollTo("integrations")} className="hover:text-foreground transition-colors" data-testid="link-integrations">Integrations</button>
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
                <Activity className="h-3.5 w-3.5" />
                Autonomous Token Scout for Base
              </div>
              <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-tight mb-6" data-testid="text-headline">
                Find promising builders.
                <br />
                <span className="text-emerald-400">Launch tokens before anyone else.</span>
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10" data-testid="text-subheadline">
                BuilderScout is an AI agent that monitors X for high-quality builder projects, 
                scores them with Grok AI and Talent Protocol reputation data, and tracks launched 
                tokens with live market data from DexScreener — all on autopilot.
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
                  <div className="text-xs text-muted-foreground mt-1">Scanning X</div>
                </div>
                <div className="text-center" data-testid="stat-scoring">
                  <div className="text-2xl font-bold text-cyan-400">AI</div>
                  <div className="text-xs text-muted-foreground mt-1">Scored Projects</div>
                </div>
                <div className="text-center" data-testid="stat-tracking">
                  <div className="text-2xl font-bold text-amber-400">Live</div>
                  <div className="text-xs text-muted-foreground mt-1">Token Tracking</div>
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
                From tweet to token in four steps
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                BuilderScout runs an automated pipeline that turns promising builder activity on X into tracked token launches on Base.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 md:gap-4">
              {[
                {
                  step: "01",
                  icon: Radar,
                  title: "Monitor X",
                  description: "Continuously scans tweets from followed accounts and keyword searches to surface builder projects in AI, crypto, and web3.",
                  color: "text-emerald-400",
                  bg: "bg-emerald-500/10",
                  border: "border-emerald-500/20",
                },
                {
                  step: "02",
                  icon: BrainCircuit,
                  title: "AI Scoring",
                  description: "Each project is evaluated by Grok AI on substance, credibility, traction, and relevance. Only high-scoring projects make the cut.",
                  color: "text-cyan-400",
                  bg: "bg-cyan-500/10",
                  border: "border-cyan-500/20",
                },
                {
                  step: "03",
                  icon: Rocket,
                  title: "Token Launch",
                  description: "Qualifying projects get tokens launched via @bankrbot on Base — the fastest path from discovery to on-chain representation.",
                  color: "text-violet-400",
                  bg: "bg-violet-500/10",
                  border: "border-violet-500/20",
                },
                {
                  step: "04",
                  icon: TrendingUp,
                  title: "Track Performance",
                  description: "Live price, volume, liquidity, and market cap data from DexScreener. Monitor every launched token from one dashboard.",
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
                Everything you need to scout and launch
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                A complete command center for discovering, evaluating, and tracking builder projects across the Base ecosystem.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: BrainCircuit,
                  title: "Grok AI Evaluation",
                  description: "Every scouted project is scored across four dimensions: technical substance, builder credibility, community traction, and crypto relevance. The AI provides a 0–100 score with detailed reasoning.",
                  color: "text-emerald-400",
                },
                {
                  icon: Star,
                  title: "Talent Protocol Scores",
                  description: "Builder reputation is enriched with Talent Protocol data — on-chain credentials, builder scores, and identity verification add a trust layer beyond what's visible on X.",
                  color: "text-cyan-400",
                },
                {
                  icon: BarChart3,
                  title: "Live Token Dashboard",
                  description: "Track every launched token with real-time data from DexScreener: price, 24h volume, liquidity, market cap, and price change percentages — refreshed every 60 seconds.",
                  color: "text-amber-400",
                },
                {
                  icon: Eye,
                  title: "Auto-Follow Scanning",
                  description: "BuilderScout automatically monitors tweets from every account it follows on X. Follow new builders, and they're instantly added to the scanning pipeline.",
                  color: "text-violet-400",
                },
                {
                  icon: MessageSquare,
                  title: "Chat With Your Agent",
                  description: "Ask BuilderScout questions in natural language. Adjust strategy, request scans, review scouted projects, or get explanations of scoring decisions — all through conversation.",
                  color: "text-rose-400",
                },
                {
                  icon: Trophy,
                  title: "Winners Gallery",
                  description: "Mark successful launches and build a reference library of winning projects. Use past winners to refine the AI's understanding of what makes a great builder project.",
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

        <section id="integrations" className="py-20 md:py-28" data-testid="section-integrations">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center mb-16">
              <Badge variant="outline" className="mb-4 text-violet-400 border-violet-500/30" data-testid="badge-integrations">Integrations</Badge>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4" data-testid="text-integrations-title">
                Built on proven infrastructure
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                BuilderScout connects to the tools and protocols that matter — no custom pipelines or manual data entry required.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 max-w-3xl mx-auto">
              {[
                { name: "xAI Grok", desc: "AI Scoring", icon: BrainCircuit, color: "text-emerald-400" },
                { name: "X / Twitter", desc: "Social Monitoring", icon: Search, color: "text-sky-400" },
                { name: "Talent Protocol", desc: "Builder Reputation", icon: Users, color: "text-cyan-400" },
                { name: "DexScreener", desc: "Market Data", icon: BarChart3, color: "text-amber-400" },
                { name: "Base Chain", desc: "Token Launches", icon: Globe, color: "text-violet-400" },
              ].map((item, i) => (
                <div key={i} className="flex flex-col items-center text-center p-5 rounded-xl border border-border/40 bg-card/30 hover:bg-card/60 transition-colors" data-testid={`card-integration-${i}`}>
                  <div className="w-10 h-10 rounded-lg bg-secondary/50 flex items-center justify-center mb-3">
                    <item.icon className={`h-5 w-5 ${item.color}`} />
                  </div>
                  <div className="text-sm font-medium">{item.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{item.desc}</div>
                </div>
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
                <p className="text-muted-foreground">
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
            <span className="hidden sm:inline">by Zeno Vision</span>
          </div>
          <div>&copy; {new Date().getFullYear()} Zeno Vision. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
