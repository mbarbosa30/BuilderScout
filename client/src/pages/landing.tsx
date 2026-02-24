import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { Zap, BrainCircuit, Trophy, Shield, Loader2, AlertCircle } from "lucide-react";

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
      if (registrationOpen || mode === "register") {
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
            <span className="text-xl font-bold tracking-tight">BuilderScout</span>
          </div>
        </div>
      </nav>

      <main className="pt-16">
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-transparent to-cyan-500/5" />
          <div className="max-w-6xl mx-auto px-6 py-16 md:py-24 relative">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-sm font-medium mb-8" data-testid="text-badge">
                  <Zap className="h-3.5 w-3.5" />
                  Autonomous Token Scout
                </div>
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-6 font-serif" data-testid="text-headline">
                  AI-Powered Scouting
                  <br />
                  <span className="text-emerald-400">for Base Builders</span>
                </h1>
                <p className="text-lg text-muted-foreground max-w-xl mb-8" data-testid="text-subheadline">
                  BuilderScout monitors X/Twitter, evaluates promising builder projects with AI scoring, 
                  and launches tokens via @bankrbot on Base.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex items-start gap-3 p-3 rounded-xl border border-border/40 bg-card/50" data-testid="card-feature-scout">
                    <BrainCircuit className="h-5 w-5 text-emerald-400 mt-0.5 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold">AI Scouting</h3>
                      <p className="text-muted-foreground text-xs">Powered by xAI Grok</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 rounded-xl border border-border/40 bg-card/50" data-testid="card-feature-launch">
                    <Zap className="h-5 w-5 text-cyan-400 mt-0.5 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold">Auto Launch</h3>
                      <p className="text-muted-foreground text-xs">via @bankrbot on Base</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 rounded-xl border border-border/40 bg-card/50" data-testid="card-feature-winners">
                    <Trophy className="h-5 w-5 text-amber-400 mt-0.5 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold">Winners Gallery</h3>
                      <p className="text-muted-foreground text-xs">Train your AI agent</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="w-full max-w-md mx-auto lg:mx-0">
                <div className="p-8 rounded-2xl border border-border/40 bg-card/80 backdrop-blur-sm shadow-xl">
                  <h2 className="text-2xl font-bold mb-1" data-testid="text-auth-title">
                    {registrationOpen ? "Create your admin account" : mode === "login" ? "Welcome back" : "Create account"}
                  </h2>
                  <p className="text-sm text-muted-foreground mb-6">
                    {registrationOpen ? "Set up your BuilderScout admin credentials" : mode === "login" ? "Sign in to your BuilderScout dashboard" : "Get started with BuilderScout"}
                  </p>

                  {error && (
                    <div className="flex items-center gap-2 p-3 mb-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm" data-testid="text-auth-error">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-4">
                    {(registrationOpen || mode === "register") && (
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
                      {registrationOpen ? "Create Admin Account" : mode === "login" ? "Sign In" : "Create Account"}
                    </Button>
                  </form>

                  {!registrationOpen && (
                    <div className="mt-6 text-center text-sm">
                      <span className="text-muted-foreground">
                        Registration is by invite only.
                      </span>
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
          </div>
        </section>
      </main>

      <footer className="border-t border-border/40 py-8">
        <div className="max-w-6xl mx-auto px-6 text-center text-sm text-muted-foreground">
          &copy; {new Date().getFullYear()} Zeno Vision. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
