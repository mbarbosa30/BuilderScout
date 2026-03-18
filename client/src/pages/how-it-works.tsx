import { useState } from "react";
import { Sun, Moon, ArrowLeft, Lock, Flame, TrendingUp, TrendingDown, Users, BarChart3, ArrowRight, Coins, Radar, Brain, Camera, Menu, X } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";

function StepCard({ step, title, description, children }: { step: string; title: string; description: string; children?: React.ReactNode }) {
  return (
    <div className="border-t border-foreground/10 py-6 sm:py-10" data-testid={`card-hiw-step-${step}`}>
      <div className="flex items-start gap-4 sm:gap-6 md:gap-10">
        <span className="font-mono text-2xl sm:text-4xl md:text-5xl font-bold text-foreground/10 shrink-0 w-10 sm:w-16">{step}</span>
        <div className="flex-1 min-w-0">
          <h3 className="text-lg sm:text-xl font-semibold mb-3">{title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-xl mb-6">{description}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export default function HowItWorksPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  usePageMeta({
    title: "How It Works — BuilderScout Conviction Market",
    description: "Step-by-step guide to the BuilderScout conviction market on Base. Discover builders, lock $SCOUT, zero-sum score rebalancing, conviction units, fee flows, and unlock mechanics explained.",
    ogTitle: "How It Works — BuilderScout Conviction Market on Base",
    ogDescription: "One global pool, score-based pricing, zero-sum rebalancing. Step-by-step guide to locking SCOUT, earning conviction units, and profiting from builder growth.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <a href="/" className="font-mono text-xs uppercase tracking-[0.2em] font-bold" data-testid="link-hiw-home">BuilderScout</a>
            <span className="text-foreground/20 hidden sm:inline">|</span>
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hidden sm:inline" data-testid="text-hiw-label">How It Works</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="/market" className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-hiw-market">Market</a>
            <a href="/faq" className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-hiw-faq">FAQ</a>
            <a href="/whitepaper" className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-hiw-whitepaper">Whitepaper</a>
            <button
              onClick={() => {
                const isDark = document.documentElement.classList.toggle("dark");
                try { localStorage.setItem("theme", isDark ? "dark" : "light"); } catch {}
              }}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Toggle theme"
              data-testid="button-hiw-toggle-theme"
            >
              <Sun className="h-4 w-4 hidden dark:block" />
              <Moon className="h-4 w-4 block dark:hidden" />
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors sm:hidden"
              aria-label="Toggle menu"
              data-testid="button-hiw-mobile-menu"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-foreground/10 bg-background px-4 py-3 space-y-3" data-testid="nav-hiw-mobile-menu">
            <a href="/market" onClick={() => setMobileMenuOpen(false)} className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors py-2">Market</a>
            <a href="/faq" onClick={() => setMobileMenuOpen(false)} className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors py-2">FAQ</a>
            <a href="/whitepaper" onClick={() => setMobileMenuOpen(false)} className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors py-2">Whitepaper</a>
          </div>
        )}
      </nav>

      <main className="pt-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24">
          <a href="/" className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors mb-8" data-testid="link-hiw-back">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to BuilderScout
          </a>

          <div className="mb-10 sm:mb-16">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary mb-4" data-testid="text-hiw-badge">How It Works</p>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.1] mb-6" data-testid="text-hiw-title">
              The conviction market,<br />
              <span className="text-muted-foreground">step by step</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed" data-testid="text-hiw-subtitle">
              One global pool. Score-based pricing. Zero-sum rebalancing. Here's exactly how it works.
            </p>
          </div>

          {/* The Global Pool Concept */}
          <section className="mb-20" data-testid="section-hiw-pool">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">The Core Concept</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-4">One pool, many builders</h2>
            <p className="text-muted-foreground max-w-xl mb-8">
              All locked $SCOUT sits in a single global pool. Each builder has a share of that pool based on their score. When you back a builder, you're betting their share will grow.
            </p>
            <div className="border border-foreground/10 p-6" data-testid="diagram-hiw-pool">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Global Pool Structure</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-sm">
                <div className="border border-foreground/10 p-4 text-center">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-2">All Locked $SCOUT</p>
                  <p className="text-xl font-bold text-primary">Global Pool</p>
                  <p className="text-xs text-muted-foreground mt-1">Single shared pool</p>
                </div>
                <div className="border border-foreground/10 p-4 text-center">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-2">Per Builder</p>
                  <p className="text-xl font-bold text-foreground">Conviction Units</p>
                  <p className="text-xs text-muted-foreground mt-1">Your claim on that builder's share</p>
                </div>
                <div className="border border-foreground/10 p-4 text-center">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-2">Price Signal</p>
                  <p className="text-xl font-bold text-foreground">Score Ratio</p>
                  <p className="text-xs text-muted-foreground mt-1">normalizedScore / 100</p>
                </div>
              </div>
            </div>
          </section>

          {/* Step-by-Step */}
          <section className="mb-20" data-testid="section-hiw-steps">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Step by Step</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-2">From locking to earning</h2>

            <StepCard step="01" title="Discover builders" description="BuilderScout surfaces builders who are shipping real projects. Each builder is scored across multiple dimensions — code output, onchain activity, social engagement, and consistency. Three analytics layers work together to identify the most promising builders before the market catches on.">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                <div className="border border-foreground/10 p-3 text-center">
                  <BarChart3 className="h-4 w-4 mx-auto mb-1 text-primary" />
                  <p className="text-muted-foreground">Code Output</p>
                </div>
                <div className="border border-foreground/10 p-3 text-center">
                  <TrendingUp className="h-4 w-4 mx-auto mb-1 text-emerald-500" />
                  <p className="text-muted-foreground">Onchain Activity</p>
                </div>
                <div className="border border-foreground/10 p-3 text-center">
                  <Users className="h-4 w-4 mx-auto mb-1 text-blue-500" />
                  <p className="text-muted-foreground">Social Growth</p>
                </div>
                <div className="border border-foreground/10 p-3 text-center">
                  <Lock className="h-4 w-4 mx-auto mb-1 text-orange-500" />
                  <p className="text-muted-foreground">Consistency</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 font-mono text-xs" data-testid="panel-hiw-analytics">
                <div className="border border-foreground/10 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Radar className="h-3.5 w-3.5 text-violet-500" />
                    <p className="text-foreground font-medium">Talent Radar</p>
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">AI-powered predictive scoring that measures trajectory momentum, early signals, and cross-platform consistency to surface high-potential builders.</p>
                </div>
                <div className="border border-foreground/10 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Brain className="h-3.5 w-3.5 text-amber-500" />
                    <p className="text-foreground font-medium">Builder Quality Index</p>
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">Multi-dimensional scoring that classifies builders into archetypes — Full Stack, Code-First, Social Builder, Onchain Native, and Emerging.</p>
                </div>
                <div className="border border-foreground/10 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Camera className="h-3.5 w-3.5 text-blue-500" />
                    <p className="text-foreground font-medium">Snapshot Trajectories</p>
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">Daily data capture builds time-series profiles. Trend detection shows which builders are accelerating, plateauing, or declining across all metrics.</p>
                </div>
              </div>
            </StepCard>

            <StepCard step="02" title="Lock $SCOUT on a builder" description="Choose a builder and lock $SCOUT. A 1% builder fee goes directly to the builder as income. The remaining 99% enters the global pool, and you receive conviction units based on the builder's score ratio.">
              <div className="border border-foreground/10 p-5 font-mono text-sm space-y-3" data-testid="diagram-hiw-lock">
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Lock Formula</p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">You lock:</span>
                    <span className="text-foreground font-medium">100 $SCOUT</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Builder fee (1%):</span>
                    <span className="text-emerald-500 font-medium">1 $SCOUT to builder</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">To pool:</span>
                    <span className="text-foreground font-medium">99 $SCOUT</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Score ratio (score=80):</span>
                    <span className="text-foreground font-medium">0.80</span>
                  </div>
                  <div className="border-t border-foreground/10 pt-2 flex items-center gap-2">
                    <span className="text-muted-foreground">Conviction units:</span>
                    <span className="text-primary font-bold">99 / 0.80 = 123.75 units</span>
                  </div>
                </div>
              </div>
            </StepCard>

            <StepCard step="03" title="Scores change, value shifts" description="Builder scores update periodically based on new activity data. When scores change, the global pool automatically redistributes. Builders whose scores improve get a larger share of the pool — meaning your conviction units are worth more. Builders whose scores drop lose pool share.">
              <div className="border border-foreground/10 p-5 font-mono text-sm space-y-4" data-testid="diagram-hiw-rebalance">
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Zero-Sum Rebalancing Example</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="text-foreground font-medium flex items-center gap-2">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                      Builder A (score rises)
                    </p>
                    <p className="text-xs text-muted-foreground">Score: 60 → 80</p>
                    <p className="text-xs text-muted-foreground">Pool share increases</p>
                    <p className="text-xs text-emerald-500">Your units gain value</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-foreground font-medium flex items-center gap-2">
                      <TrendingDown className="h-3.5 w-3.5 text-red-500" />
                      Builder B (score drops)
                    </p>
                    <p className="text-xs text-muted-foreground">Score: 70 → 50</p>
                    <p className="text-xs text-muted-foreground">Pool share decreases</p>
                    <p className="text-xs text-red-500">Those units lose value</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground border-t border-foreground/10 pt-3">
                  Total pool stays the same. Value flows from declining builders to improving builders.
                </p>
              </div>
            </StepCard>

            <StepCard step="04" title="Unlock and collect" description="When you're ready to exit, unlock your conviction units. You receive $SCOUT based on the current share price (which reflects all score changes since you locked). A 1% burn is applied to the returned amount, permanently removing $SCOUT from circulation.">
              <div className="border border-foreground/10 p-5 font-mono text-sm space-y-3" data-testid="diagram-hiw-unlock">
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Unlock Example</p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Your units:</span>
                    <span className="text-foreground font-medium">123.75 units</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Current share price:</span>
                    <span className="text-foreground font-medium">1.05 $SCOUT</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Gross return:</span>
                    <span className="text-foreground font-medium">123.75 x 1.05 = 129.94 $SCOUT</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Burn (1%):</span>
                    <span className="text-orange-500 font-medium">1.30 $SCOUT burned</span>
                  </div>
                  <div className="border-t border-foreground/10 pt-2 flex items-center gap-2">
                    <span className="text-muted-foreground">You receive:</span>
                    <span className="text-primary font-bold">128.64 $SCOUT</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Profit:</span>
                    <span className="text-emerald-500 font-bold">+28.64 $SCOUT (locked 100)</span>
                  </div>
                </div>
              </div>
            </StepCard>
          </section>

          {/* Score Boosts */}
          <section className="mb-20" data-testid="section-hiw-boosts">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Score Influence</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-4">Lock activity & holdings boosts</h2>
            <p className="text-muted-foreground max-w-xl mb-8">
              Builder scores are influenced by two additional bounded factors that reward alignment between builders, backers, and the ecosystem.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              <div className="border border-foreground/10 p-6" data-testid="card-hiw-lock-boost">
                <div className="flex items-center gap-2 mb-4">
                  <Lock className="h-4 w-4 text-emerald-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500">Lock Activity Boost</span>
                </div>
                <p className="text-3xl font-bold text-emerald-500 mb-2">Up to +10</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Builders who attract more SCOUT locks relative to the global pool receive a score boost (max 10 points). Applied to the conviction component (55% weight). Decreases automatically when SCOUT is unlocked.
                </p>
              </div>
              <div className="border border-foreground/10 border-t-0 md:border-t md:border-l-0 p-6" data-testid="card-hiw-holdings-boost">
                <div className="flex items-center gap-2 mb-4">
                  <Coins className="h-4 w-4 text-primary" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-primary">Holdings Boost</span>
                </div>
                <p className="text-3xl font-bold text-primary mb-2">Up to +5</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Builders who hold $SCOUT themselves get a logarithmic score boost (max 5 points). 10,000+ SCOUT gives max boost. Applied to the intelligence component (45% weight). Rewards skin-in-the-game alignment.
                </p>
              </div>
            </div>
          </section>

          {/* Fee Flows */}
          <section className="mb-20" data-testid="section-hiw-fees">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Fee Structure</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-8">Where the fees go</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
              <div className="border border-foreground/10 p-6" data-testid="card-hiw-fee-lock">
                <div className="flex items-center gap-2 mb-4">
                  <Lock className="h-4 w-4 text-emerald-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500">On Lock (1%)</span>
                </div>
                <p className="text-3xl font-bold text-emerald-500 mb-2">Builder Income</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  1% of every lock goes directly to the builder's wallet. This creates a sustainable income stream — the more people back a builder, the more they earn. Builders are incentivized to keep shipping because their revenue depends on sustained conviction.
                </p>
              </div>
              <div className="border border-foreground/10 border-t-0 md:border-t md:border-l-0 p-6" data-testid="card-hiw-fee-unlock">
                <div className="flex items-center gap-2 mb-4">
                  <Flame className="h-4 w-4 text-orange-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-orange-500">On Unlock (1%)</span>
                </div>
                <p className="text-3xl font-bold text-orange-500 mb-2">Permanent Burn</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  1% of the $SCOUT returned on unlock is burned forever. No new $SCOUT is ever minted. Every exit reduces total supply, making remaining $SCOUT scarcer. Long-term holders benefit from natural deflation across every unlock in the system.
                </p>
              </div>
            </div>
          </section>

          {/* Worked Example */}
          <section className="mb-20" data-testid="section-hiw-example">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Worked Example</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-4">Early-bird advantage in action</h2>
            <p className="text-muted-foreground max-w-xl mb-8">
              This example shows how two backers of the same builder get different outcomes based on when they lock.
            </p>

            <div className="border border-foreground/10 p-6 font-mono text-sm space-y-6" data-testid="diagram-hiw-example">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-3">Setup</p>
                <p className="text-muted-foreground">Builder "Alice" — normalized score: 70 (scoreRatio = 0.70)</p>
                <p className="text-muted-foreground">Global pool: 10,000 $SCOUT across 5 builders</p>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-500 mb-3">Step 1: Early backer locks 100 $SCOUT</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>Builder fee: 1 $SCOUT to Alice</p>
                  <p>To pool: 99 $SCOUT</p>
                  <p>Units received: 99 / 0.70 = 141.43 units</p>
                  <p>Entry price: 0.70 per unit</p>
                </div>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-foreground mb-3">Step 2: Alice's score improves 70 → 85</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>New scoreRatio: 0.85</p>
                  <p>Alice's share of pool grows (other builders' shares shrink)</p>
                  <p>Pool redistributes — zero sum</p>
                </div>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-blue-500 mb-3">Step 3: Late backer locks 100 $SCOUT (after score rise)</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>Builder fee: 1 $SCOUT to Alice</p>
                  <p>To pool: 99 $SCOUT</p>
                  <p>Units received: 99 / 0.85 = 116.47 units (fewer units at higher price)</p>
                  <p>Entry price: 0.85 per unit</p>
                </div>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-primary mb-3">Result</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="border border-emerald-500/20 p-3">
                    <p className="text-emerald-500 font-medium mb-1">Early backer</p>
                    <p className="text-muted-foreground">141.43 units at entry price 0.70</p>
                    <p className="text-muted-foreground">Current price reflects score improvement</p>
                    <p className="text-emerald-500 mt-1">Profitable — bought cheap, value grew</p>
                  </div>
                  <div className="border border-foreground/10 p-3">
                    <p className="text-foreground font-medium mb-1">Late backer</p>
                    <p className="text-muted-foreground">116.47 units at entry price 0.85</p>
                    <p className="text-muted-foreground">Paid more per unit, needs further improvement</p>
                    <p className="text-muted-foreground mt-1">Needs Alice to keep improving to profit</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* CTA */}
          <div className="border border-foreground/10 p-6 sm:p-8 text-center" data-testid="card-hiw-cta">
            <h3 className="text-lg font-semibold mb-2">Ready to start?</h3>
            <p className="text-sm text-muted-foreground mb-6">Connect your wallet, explore builders, and lock $SCOUT on the ones you believe in.</p>
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
              <a href="/market" className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-cta-market">
                Enter Market <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <span className="text-foreground/20">|</span>
              <a href="/faq" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-cta-faq">Read FAQ</a>
              <span className="text-foreground/20">|</span>
              <a href="/whitepaper" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-cta-whitepaper">Whitepaper</a>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-foreground/10 py-6" data-testid="footer-hiw">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <span>
            BuilderScout by <a href="https://zeno.vision" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-hiw-footer-zeno">Zeno</a> &times; <a href="https://talent.app" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-hiw-footer-talent">Talent</a> &mdash; {new Date().getFullYear()}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <a href="/whitepaper" className="hover:text-foreground transition-colors" data-testid="link-hiw-footer-whitepaper">Whitepaper</a>
            <a href="/faq" className="hover:text-foreground transition-colors" data-testid="link-hiw-footer-faq">FAQ</a>
            <a href="/market" className="hover:text-foreground transition-colors" data-testid="link-hiw-footer-market">Market</a>
            <a href="https://x.com/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-hiw-footer-x">X</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
