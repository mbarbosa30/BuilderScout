import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { Loader2, AlertCircle } from "lucide-react";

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
      <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/10">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-[0.2em] font-bold" data-testid="text-logo">BuilderScout</span>
          <div className="flex items-center gap-6">
            <button onClick={() => scrollTo("how-it-works")} className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-how-it-works">How It Works</button>
            <button onClick={() => scrollTo("auth")} className="font-mono text-[11px] uppercase tracking-[0.1em] text-foreground hover:text-primary transition-colors" data-testid="button-nav-signin">Sign In</button>
          </div>
        </div>
      </nav>

      <main className="pt-14">
        <section className="relative" data-testid="section-hero">
          <div className="max-w-5xl mx-auto px-6 py-28 md:py-40">
            <div className="max-w-3xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-8" data-testid="text-badge">DeFi Builders Primitive on Base</p>
              <h1 className="text-5xl md:text-[4.5rem] font-bold tracking-[-0.03em] leading-[1.05] mb-8" data-testid="text-headline">
                Scout builders.<br />
                Launch tokens.<br />
                <span className="font-mono text-primary">Grow the index.</span>
              </h1>
              <p className="text-lg text-muted-foreground max-w-lg mb-12 leading-relaxed" data-testid="text-subheadline">
                An AI agent that discovers great builders on X, launches tokens for their projects on Base, and pairs winners with $SCOUT.
              </p>
              <div className="flex items-center gap-4 mb-24">
                <Button size="lg" onClick={() => scrollTo("auth")} className="h-12 px-8 font-mono text-sm uppercase tracking-[0.1em]" data-testid="button-hero-cta">
                  Get Started
                </Button>
                <button onClick={() => scrollTo("how-it-works")} className="h-12 px-4 font-mono text-sm uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors" data-testid="button-hero-learn">
                  Learn More
                </button>
              </div>

              <div className="flex items-center gap-0 font-mono text-sm border-t border-foreground/10 pt-6">
                <div className="pr-8" data-testid="stat-scanning">
                  <span className="text-2xl font-bold text-foreground">24/7</span>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground ml-3">Scouting</span>
                </div>
                <span className="text-foreground/20 mx-0">|</span>
                <div className="px-8" data-testid="stat-launches">
                  <span className="text-2xl font-bold text-foreground">Base</span>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground ml-3">Launches</span>
                </div>
                <span className="text-foreground/20 mx-0">|</span>
                <div className="pl-8" data-testid="stat-scout">
                  <span className="text-2xl font-bold text-primary">$SCOUT</span>
                  <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground ml-3">Index</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-foreground/10" data-testid="section-how-it-works">
          <div className="max-w-5xl mx-auto px-6 py-20 md:py-28">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4" data-testid="badge-how-it-works">Pipeline</p>
            <h2 className="text-3xl md:text-4xl font-bold tracking-[-0.02em] mb-4" data-testid="text-how-title">
              From builder to token
            </h2>
            <p className="text-muted-foreground max-w-lg mb-16" data-testid="text-how-description">
              Four steps. Fully automated. Quality-gated.
            </p>

            <div className="space-y-0">
              {[
                {
                  step: "01",
                  title: "Scout",
                  description: "AI monitors X for builders sharing projects. Scored using Talent Protocol reputation data and on-chain credentials.",
                },
                {
                  step: "02",
                  title: "Evaluate",
                  description: "Deep review of code quality, engagement, credentials, and traction. Only the best qualify for launch.",
                },
                {
                  step: "03",
                  title: "Launch",
                  description: "Token created on Base via @bankrbot, replied on the builder's post. Instant liquidity from day one.",
                },
                {
                  step: "04",
                  title: "Grow",
                  description: "Projects hitting volume thresholds pair with $SCOUT in liquidity pools — building the builder index.",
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
              The $SCOUT flywheel
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              {[
                {
                  label: "LAUNCHES",
                  title: "Token Launches on Base",
                  description: "Qualifying projects get tokens launched via @bankrbot on Base. The agent replies directly on the builder's post.",
                },
                {
                  label: "PAIRING",
                  title: "$SCOUT Pairing",
                  description: "Successful launches that hit volume targets pair with $SCOUT in liquidity pools — growing the builder index.",
                },
                {
                  label: "REPUTATION",
                  title: "Builder Reputation Scoring",
                  description: "Scored using Talent Protocol reputation, on-chain credentials, verification status, and rank position.",
                },
                {
                  label: "FEES",
                  title: "LP Fee Collection",
                  description: "Every $SCOUT pair earns trading fees. More launches, more pairs, more volume, more fees.",
                },
                {
                  label: "AI",
                  title: "AI-Powered Evaluation",
                  description: "Deep review of code quality, engagement, credentials, and project traction. Quality threshold enforced.",
                },
                {
                  label: "DASHBOARD",
                  title: "Live Market Dashboard",
                  description: "Track launched tokens with real-time price, volume, liquidity data. Monitor graduation progress.",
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

        <section id="auth" className="border-t border-foreground/10" data-testid="section-auth">
          <div className="max-w-5xl mx-auto px-6 py-20 md:py-28">
            <div className="max-w-sm mx-auto">
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold tracking-[-0.02em] mb-2" data-testid="text-auth-heading">
                  {registrationOpen ? "Set up your dashboard" : "Sign in"}
                </h2>
                <p className="text-sm text-muted-foreground" data-testid="text-auth-subtitle">
                  {registrationOpen
                    ? "Create your admin account to start scouting."
                    : "Access your BuilderScout dashboard."}
                </p>
              </div>

              <div className="p-6 border border-border bg-card">
                <h3 className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4" data-testid="text-auth-title">
                  {mode === "register" ? (registrationOpen ? "Create admin account" : "Create account") : "Welcome back"}
                </h3>

                {error && (
                  <div className="flex items-center gap-2 p-3 mb-4 bg-destructive/10 text-destructive text-sm border border-destructive/20" data-testid="text-auth-error">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === "register" && (
                    <div className="grid grid-cols-2 gap-3">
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
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-foreground/10 py-6">
        <div className="max-w-5xl mx-auto px-6 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          BuilderScout by Selfclaw &times; Talent Protocol &mdash; {new Date().getFullYear()}
        </div>
      </footer>
    </div>
  );
}
