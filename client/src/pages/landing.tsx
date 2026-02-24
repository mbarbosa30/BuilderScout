import { Button } from "@/components/ui/button";
import { Zap, BrainCircuit, Trophy, Shield, ArrowRight } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="fixed top-0 w-full z-50 border-b border-border/40 bg-background/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-6 w-6 text-emerald-400" />
            <span className="text-xl font-bold tracking-tight">ZenoScout</span>
          </div>
          <a href="/api/login" data-testid="link-login">
            <Button variant="default" size="sm" className="bg-emerald-500 hover:bg-emerald-600 text-black font-semibold">
              Sign In
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </a>
        </div>
      </nav>

      <main className="pt-16">
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-transparent to-cyan-500/5" />
          <div className="max-w-6xl mx-auto px-6 py-24 md:py-32 relative">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-sm font-medium mb-8" data-testid="text-badge">
                <Zap className="h-3.5 w-3.5" />
                Autonomous Token Scout
              </div>
              <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-tight mb-6 font-serif" data-testid="text-headline">
                AI-Powered Scouting
                <br />
                <span className="text-emerald-400">for Base Builders</span>
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10" data-testid="text-subheadline">
                ZenoScout monitors X/Twitter, evaluates promising builder projects with AI scoring, 
                and launches tokens via @bankrbot on Base — all from a single command center.
              </p>
              <a href="/api/login" data-testid="link-get-started">
                <Button size="lg" className="bg-emerald-500 hover:bg-emerald-600 text-black font-semibold text-lg px-8 py-6 rounded-xl shadow-lg shadow-emerald-500/20 transition-all hover:shadow-emerald-500/30 hover:scale-105">
                  Get Started
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </a>
            </div>
          </div>
        </section>

        <section className="py-20 border-t border-border/40">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-center mb-12 font-serif" data-testid="text-features-heading">
              Your AI Agent, Your Rules
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="group p-6 rounded-2xl border border-border/40 bg-card/50 hover:bg-card transition-colors" data-testid="card-feature-scout">
                <div className="h-12 w-12 rounded-xl bg-emerald-500/10 flex items-center justify-center mb-4">
                  <BrainCircuit className="h-6 w-6 text-emerald-400" />
                </div>
                <h3 className="text-lg font-semibold mb-2">AI Scouting</h3>
                <p className="text-muted-foreground text-sm">
                  Powered by xAI Grok, ZenoScout evaluates engagement, builder credibility, 
                  and technical merit to find the next breakout project.
                </p>
              </div>
              <div className="group p-6 rounded-2xl border border-border/40 bg-card/50 hover:bg-card transition-colors" data-testid="card-feature-launch">
                <div className="h-12 w-12 rounded-xl bg-cyan-500/10 flex items-center justify-center mb-4">
                  <Zap className="h-6 w-6 text-cyan-400" />
                </div>
                <h3 className="text-lg font-semibold mb-2">Auto Token Launch</h3>
                <p className="text-muted-foreground text-sm">
                  Qualified projects get launched via @bankrbot on Base with a single reply. 
                  Full control over thresholds and daily limits.
                </p>
              </div>
              <div className="group p-6 rounded-2xl border border-border/40 bg-card/50 hover:bg-card transition-colors" data-testid="card-feature-winners">
                <div className="h-12 w-12 rounded-xl bg-amber-500/10 flex items-center justify-center mb-4">
                  <Trophy className="h-6 w-6 text-amber-400" />
                </div>
                <h3 className="text-lg font-semibold mb-2">Winners Gallery</h3>
                <p className="text-muted-foreground text-sm">
                  Train ZenoScout by marking successful launches as references. 
                  The more examples, the sharper the scouting.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="py-12 border-t border-border/40">
          <div className="max-w-6xl mx-auto px-6 text-center">
            <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Shield className="h-4 w-4" />
              Secured with authentication — only authorized users can access the dashboard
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
