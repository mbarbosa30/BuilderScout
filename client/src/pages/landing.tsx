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
      <nav className="fixed top-0 w-full z-50 bg-background/95 backdrop-blur-sm border-b border-border/40">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <span className="text-base font-semibold tracking-tight" data-testid="text-logo">BuilderScout</span>
          <div className="flex items-center gap-5 text-sm">
            <button onClick={() => scrollTo("how-it-works")} className="text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-how-it-works">How It Works</button>
            <button onClick={() => scrollTo("auth")} className="text-foreground font-medium hover:text-primary transition-colors" data-testid="button-nav-signin">Sign In</button>
          </div>
        </div>
      </nav>

      <main className="pt-14">
        <section className="relative" data-testid="section-hero">
          <div className="max-w-5xl mx-auto px-6 py-24 md:py-36">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-primary mb-4 tracking-wide" data-testid="text-badge">DeFi Builders Primitive on Base</p>
              <h1 className="text-4xl md:text-[3.5rem] font-bold tracking-tight leading-[1.1] mb-6" data-testid="text-headline">
                Scout builders.<br />
                Launch tokens.<br />
                <span className="text-primary">Grow the index.</span>
              </h1>
              <p className="text-lg text-muted-foreground max-w-lg mb-10 leading-relaxed" data-testid="text-subheadline">
                An AI agent that discovers great builders on X, launches tokens for their projects on Base, and pairs winners with $SCOUT.
              </p>
              <div className="flex items-center gap-4 mb-20">
                <Button size="lg" onClick={() => scrollTo("auth")} className="h-11 px-6 font-medium" data-testid="button-hero-cta">
                  Get Started
                </Button>
                <Button size="lg" variant="ghost" onClick={() => scrollTo("how-it-works")} className="h-11 px-6 text-muted-foreground" data-testid="button-hero-learn">
                  How It Works
                </Button>
              </div>

              <div className="flex items-center gap-10 text-sm">
                <div data-testid="stat-scanning">
                  <span className="font-mono font-semibold text-foreground text-lg">24/7</span>
                  <span className="text-muted-foreground ml-2">Scouting</span>
                </div>
                <div className="w-px h-5 bg-border" />
                <div data-testid="stat-launches">
                  <span className="font-mono font-semibold text-foreground text-lg">Base</span>
                  <span className="text-muted-foreground ml-2">Launches</span>
                </div>
                <div className="w-px h-5 bg-border" />
                <div data-testid="stat-scout">
                  <span className="font-mono font-semibold text-primary text-lg">$SCOUT</span>
                  <span className="text-muted-foreground ml-2">Index</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="py-20 md:py-28 border-t border-border/40" data-testid="section-how-it-works">
          <div className="max-w-5xl mx-auto px-6">
            <p className="text-sm font-medium text-primary mb-3" data-testid="badge-how-it-works">How It Works</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight mb-3" data-testid="text-how-title">
              From builder to token in four steps
            </h2>
            <p className="text-muted-foreground max-w-lg mb-12" data-testid="text-how-description">
              The full pipeline — from discovering builders on X to launching tokens and growing the $SCOUT index.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-8 md:gap-6">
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
                <div key={item.step} data-testid={`card-step-${item.step}`}>
                  <span className="font-mono text-xs text-primary font-medium">{item.step}</span>
                  <h3 className="text-lg font-semibold mt-1 mb-2">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="py-20 md:py-28 border-t border-border/40" data-testid="section-features">
          <div className="max-w-5xl mx-auto px-6">
            <p className="text-sm font-medium text-primary mb-3" data-testid="badge-features">Features</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight mb-3" data-testid="text-features-title">
              The $SCOUT flywheel
            </h2>
            <p className="text-muted-foreground max-w-lg mb-12" data-testid="text-features-description">
              A complete pipeline from builder discovery to token launches and LP fee collection.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  title: "Token Launches on Base",
                  description: "Qualifying projects get tokens launched via @bankrbot on Base. The agent replies directly on the builder's post.",
                },
                {
                  title: "$SCOUT Pairing",
                  description: "Successful launches that hit volume targets pair with $SCOUT in liquidity pools — growing the builder index.",
                },
                {
                  title: "Builder Reputation Scoring",
                  description: "Scored using Talent Protocol reputation, on-chain credentials, verification status, and rank position.",
                },
                {
                  title: "LP Fee Collection",
                  description: "Every $SCOUT pair earns trading fees. More launches, more pairs, more volume, more fees.",
                },
                {
                  title: "AI-Powered Evaluation",
                  description: "Deep review of code quality, engagement, credentials, and project traction. Quality threshold enforced.",
                },
                {
                  title: "Live Market Dashboard",
                  description: "Track launched tokens with real-time price, volume, liquidity data. Monitor graduation progress.",
                },
              ].map((feature, i) => (
                <div key={i} className="group" data-testid={`card-feature-${i}`}>
                  <div className="flex items-start gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold mb-1">{feature.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="auth" className="py-20 md:py-28 border-t border-border/40" data-testid="section-auth">
          <div className="max-w-5xl mx-auto px-6">
            <div className="max-w-sm mx-auto">
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold tracking-tight mb-2" data-testid="text-auth-heading">
                  {registrationOpen ? "Set up your dashboard" : "Sign in"}
                </h2>
                <p className="text-sm text-muted-foreground" data-testid="text-auth-subtitle">
                  {registrationOpen
                    ? "Create your admin account to start scouting."
                    : "Access your BuilderScout dashboard."}
                </p>
              </div>

              <div className="p-6 rounded-lg border border-border/60 bg-card shadow-sm">
                <h3 className="text-base font-semibold mb-1" data-testid="text-auth-title">
                  {mode === "register" ? (registrationOpen ? "Create admin account" : "Create account") : "Welcome back"}
                </h3>
                <p className="text-sm text-muted-foreground mb-5">
                  {mode === "register"
                    ? (registrationOpen ? "Set up your admin credentials" : "Get started with BuilderScout")
                    : "Sign in to continue"}
                </p>

                {error && (
                  <div className="flex items-center gap-2 p-3 mb-4 rounded-md bg-destructive/10 text-destructive text-sm" data-testid="text-auth-error">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === "register" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="firstName" className="text-xs">First name</Label>
                        <Input id="firstName" type="text" placeholder="John" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="h-9" data-testid="input-first-name" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="lastName" className="text-xs">Last name</Label>
                        <Input id="lastName" type="text" placeholder="Doe" value={lastName} onChange={(e) => setLastName(e.target.value)} className="h-9" data-testid="input-last-name" />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs">Email</Label>
                    <Input id="email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-9" data-testid="input-email" />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password" className="text-xs">Password</Label>
                    <Input id="password" type="password" placeholder={mode === "register" ? "At least 6 characters" : "Enter your password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "register" ? 6 : undefined} className="h-9" data-testid="input-password" />
                  </div>

                  <Button type="submit" disabled={isSubmitting} className="w-full h-10 font-medium" data-testid="button-submit-auth">
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    {mode === "register" ? (registrationOpen ? "Create Admin Account" : "Create Account") : "Sign In"}
                  </Button>
                </form>

                {!registrationOpen && (
                  <p className="mt-5 text-center text-xs text-muted-foreground">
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

      <footer className="border-t border-border/40 py-6">
        <div className="max-w-5xl mx-auto px-6 text-center text-sm text-muted-foreground">
          BuilderScout by Selfclaw &times; Talent Protocol &mdash; &copy; {new Date().getFullYear()}
        </div>
      </footer>
    </div>
  );
}
