import { ArrowLeft, Lock, Flame, TrendingUp, TrendingDown, Users, BarChart3, ArrowRight, Coins, Radar, Brain, Camera, Zap, GitBranch } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";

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
  usePageMeta({
    title: "How BuilderScout Works — Builder Intelligence and SCOUT",
    description: "Learn how BuilderScout organizes public builder evidence, BQI, and Talent Radar. Its active conviction market is a separate Base-specific feature.",
    ogTitle: "How BuilderScout Works",
    ogDescription: "Builder discovery through public evidence, with a separate Base-specific SCOUT market.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <PublicNav currentPage="How It Works" />

      <main className="pt-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24">
          <a href="/" className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors mb-8" data-testid="link-hiw-back">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to BuilderScout
          </a>

          <div className="mb-10 sm:mb-16">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary mb-4" data-testid="text-hiw-badge">How It Works</p>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.1] mb-6" data-testid="text-hiw-title">
              Discover builders through evidence.<br />
              <span className="text-foreground/65">Market participation is separate.</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed" data-testid="text-hiw-subtitle">
              BuilderScout helps communities examine public work, progress, and signals behind emerging builders. BQI and Talent Radar are research tools, not success probabilities; public profiles do not require a wallet.
            </p>
            <p className="mt-4 max-w-2xl text-xs leading-5 text-muted-foreground">
              SCOUT has project-provided token deployments on Solana, Base, and Celo. The market section below describes a separate Base-only feature.{" "}
              <a href="/migration" className="text-primary hover:underline">View the chain addresses</a>.
            </p>
          </div>

          <section className="mb-20" data-testid="section-intelligence-workflow">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Builder Intelligence</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-4">From public evidence to a useful shortlist</h2>
            <p className="text-muted-foreground max-w-2xl mb-8">
              The system organizes available evidence for discovery. It does not treat social reach, a token, or one data provider as a measure of a builder’s worth.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { step: "1", title: "Collect evidence", body: "Connect public work and activity to builder profiles where identity can be matched. Sources update on different schedules; missing data is not a negative signal." },
                { step: "2", title: "Summarize with BQI", body: "BQI combines the evidence available for a profile. Missing metrics are omitted rather than scored as zero; coverage should be considered alongside the score." },
                { step: "3", title: "Compare trajectories", body: "Talent Radar ranks builders relative to the observed population using current strength and change over time. It is a relative ranking, not a probability of success." },
                { step: "4", title: "Review the evidence", body: "Use source details, history, and model-status notes to decide what deserves a closer look. Proxy calibration is not training on future outcomes." },
              ].map((item) => (
                <div key={item.step} className="border border-foreground/10 p-5" data-testid={`intelligence-step-${item.step}`}>
                  <p className="font-mono text-lg font-bold text-primary mb-2">{item.step}</p>
                  <h3 className="font-medium mb-2">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-5">
              Talent Protocol is an optional source, not a signup requirement. For source lineage, API/MCP status, and model limitations, see the <a href="/developers" className="text-primary hover:underline">API &amp; Models page</a>.
            </p>
          </section>

          {/* The Global Pool Concept */}
          <section className="mb-20" data-testid="section-hiw-pool">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Separate Feature · Active Base Market</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-4">One pool, many builders</h2>
            <p className="text-muted-foreground max-w-xl mb-8">
              All SCOUT locked through BuilderScout's current Base market sits in one shared pool. Each builder has a share based on their market score; backing a builder gives you conviction units tied to that share.
            </p>
            <div className="border border-foreground/10 p-6" data-testid="diagram-hiw-pool">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Global Pool Structure</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-sm">
                <div className="border border-foreground/10 p-4 text-center">
                  <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-2">All Locked $SCOUT</p>
                  <p className="text-xl font-bold text-primary">Global Pool</p>
                  <p className="text-xs text-muted-foreground mt-1">Single shared pool</p>
                </div>
                <div className="border border-foreground/10 p-4 text-center">
                  <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-2">Per Builder</p>
                  <p className="text-xl font-bold text-foreground">Conviction Units</p>
                  <p className="text-xs text-muted-foreground mt-1">Your claim on that builder's share</p>
                </div>
                <div className="border border-foreground/10 p-4 text-center">
                  <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-2">Price Signal</p>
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

            <StepCard step="01" title="Discover builders" description="Explore builder profiles, recorded activity, and available score histories. BQI and Talent Radar can help you research builders, but neither guarantees market performance.">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-xs mb-4">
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
                <div className="border border-foreground/10 p-3 text-center">
                  <Zap className="h-4 w-4 mx-auto mb-1 text-amber-500" />
                  <p className="text-muted-foreground">Twitter Velocity</p>
                </div>
                <div className="border border-foreground/10 p-3 text-center">
                  <GitBranch className="h-4 w-4 mx-auto mb-1 text-violet-500" />
                  <p className="text-muted-foreground">GitHub 30d</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 font-mono text-xs" data-testid="panel-hiw-analytics">
                <div className="border border-foreground/10 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Radar className="h-3.5 w-3.5 text-violet-500" />
                    <p className="text-foreground font-medium">Talent Radar</p>
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">A relative ranking based on current strength, trajectory momentum, early signals, and consistency. It is not a calibrated probability model.</p>
                </div>
                <div className="border border-foreground/10 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Brain className="h-3.5 w-3.5 text-amber-500" />
                    <p className="text-foreground font-medium">Builder Quality Index</p>
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">Weighted multi-signal scoring across code, ecosystem, social, onchain activity, and verification. Calibration uses proxy correlations, not future 30-day outcomes.</p>
                </div>
                <div className="border border-foreground/10 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Camera className="h-3.5 w-3.5 text-blue-500" />
                    <p className="text-foreground font-medium">Snapshot Trajectories</p>
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">Dated snapshots can show how recorded metrics change. A trend is shown only when enough history is available; missing history is not treated as low potential.</p>
                </div>
              </div>

              <div className="mt-4 border border-foreground/10 p-4" data-testid="panel-hiw-archetypes">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-3">Builder Classifications — every builder gets both</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
                  <div>
                    <p className="text-foreground/60 mb-2 text-[10px] uppercase tracking-wider">Shape Archetypes (BQI-derived)</p>
                    <div className="space-y-1">
                      {[
                        ["text-emerald-500", "Full Stack", "Balanced across code, onchain, and social"],
                        ["text-blue-500", "Code-First", "Highest dimension is code output"],
                        ["text-amber-500", "Social Builder", "Strongest in social metrics"],
                        ["text-violet-500", "Onchain Native", "Leading dimension is onchain activity"],
                        ["text-teal-500", "Open Source Maintainer", "High stars and repo count"],
                        ["text-lime-500", "Consistent Shipper", "Steady cadence across all dimensions"],
                        ["text-gray-400", "Emerging", "Developing — classified as data accumulates"],
                      ].map(([color, name, desc]) => (
                        <div key={name as string} className="flex items-start gap-1.5 text-muted-foreground/70">
                          <span className={`${color} shrink-0 font-medium`}>·</span>
                          <span><span className="text-foreground/80">{name as string}</span> — {desc as string}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-foreground/60 mb-2 text-[10px] uppercase tracking-wider">Domain Tags (GitHub analysis)</p>
                    <div className="space-y-1">
                      {[
                        ["#8b5cf6", "AI Builder", "ML models, LLM integrations, AI-native apps"],
                        ["#10b981", "DeFi Protocol", "AMMs, lending, yield strategies"],
                        ["#ec4899", "NFT/GameFi", "NFT collections, on-chain games"],
                        ["#0ea5e9", "Infrastructure", "RPCs, indexers, developer tooling"],
                        ["#f59e0b", "Data/Analytics", "Dashboards, data pipelines, on-chain data"],
                        ["#ef4444", "Security", "Audits, formal verification, security tooling"],
                      ].map(([color, name, desc]) => (
                        <div key={name as string} className="flex items-start gap-1.5 text-muted-foreground/70">
                          <span className="w-2 h-2 rounded-full mt-0.5 shrink-0" style={{ backgroundColor: color as string }} />
                          <span><span className="font-medium" style={{ color: color as string }}>{name as string}</span> — {desc as string}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </StepCard>

            <StepCard step="02" title="Lock SCOUT on a builder in the Base market" description="Choose a builder and lock SCOUT through BuilderScout's Base market. A 1% builder fee goes directly to the builder as income. The remaining 99% enters the global pool, and you receive conviction units based on the builder's score ratio.">
              <div className="border border-foreground/10 p-5 font-mono text-sm space-y-3" data-testid="diagram-hiw-lock">
                <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Lock Formula</p>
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

            <StepCard step="03" title="Scores change, value shifts" description="Builder market scores update as activity and conviction data change. The global pool redistributes; a builder's share and your position value can rise or fall as market scores shift.">
              <div className="border border-foreground/10 p-5 font-mono text-sm space-y-4" data-testid="diagram-hiw-rebalance">
                <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Zero-Sum Rebalancing Example</p>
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
                <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Unlock Example</p>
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
                  <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-emerald-500">Lock Activity Boost</span>
                </div>
                <p className="text-3xl font-bold text-emerald-500 mb-2">Up to +10</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Builders who attract more SCOUT locks relative to the global pool receive a score boost (max 10 points). Applied to the conviction component (55% weight). Decreases automatically when SCOUT is unlocked.
                </p>
              </div>
              <div className="border border-foreground/10 border-t-0 md:border-t md:border-l-0 p-6" data-testid="card-hiw-holdings-boost">
                <div className="flex items-center gap-2 mb-4">
                  <Coins className="h-4 w-4 text-primary" />
                  <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-primary">Holdings Boost</span>
                </div>
                <p className="text-3xl font-bold text-primary mb-2">Up to +5</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Builders who hold SCOUT in the Base market themselves can receive a logarithmic score boost (capped at 5 points). The boost scales with their holdings relative to the amount locked on that builder, subject to a minimum reference amount.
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
                  <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-emerald-500">On Lock (1%)</span>
                </div>
                <p className="text-3xl font-bold text-emerald-500 mb-2">Builder Income</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  1% of every lock goes directly to the builder's wallet. This creates a sustainable income stream — the more people back a builder, the more they earn. Builders are incentivized to keep shipping because their revenue depends on sustained conviction.
                </p>
              </div>
              <div className="border border-foreground/10 border-t-0 md:border-t md:border-l-0 p-6" data-testid="card-hiw-fee-unlock">
                <div className="flex items-center gap-2 mb-4">
                  <Flame className="h-4 w-4 text-orange-500" />
                  <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-orange-500">On Unlock (1%)</span>
                </div>
                <p className="text-3xl font-bold text-orange-500 mb-2">Permanent Burn</p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  In BuilderScout's current Base market, 1% of returned SCOUT is burned on unlock. This reduces that contract's supply but does not guarantee a higher market value.
                </p>
              </div>
            </div>
          </section>

          {/* Worked Example */}
          <section className="mb-20" data-testid="section-hiw-example">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Worked Example</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em] mb-4">Early-bird advantage in action</h2>
            <p className="text-muted-foreground max-w-xl mb-8">
              This simplified example shows how two backers can receive different conviction units based on when they lock. Actual outcomes also depend on all builders' score changes, pool composition, fees, and burns; profit is not guaranteed.
            </p>

            <div className="border border-foreground/10 p-6 font-mono text-sm space-y-6" data-testid="diagram-hiw-example">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-3">Setup</p>
                <p className="text-muted-foreground">Builder "Alice" — normalized score: 70 (scoreRatio = 0.70)</p>
                <p className="text-muted-foreground">Global pool: 10,000 $SCOUT across 5 builders</p>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-emerald-500 mb-3">Step 1: Early backer locks 100 $SCOUT</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>Builder fee: 1 $SCOUT to Alice</p>
                  <p>To pool: 99 $SCOUT</p>
                  <p>Units received: 99 / 0.70 = 141.43 units</p>
                  <p>Entry price: 0.70 per unit</p>
                </div>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-foreground mb-3">Step 2: Alice's score improves 70 → 85</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>New scoreRatio: 0.85</p>
                  <p>Alice's share of pool grows (other builders' shares shrink)</p>
                  <p>Pool redistributes — zero sum</p>
                </div>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-blue-500 mb-3">Step 3: Late backer locks 100 $SCOUT (after score rise)</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>Builder fee: 1 $SCOUT to Alice</p>
                  <p>To pool: 99 $SCOUT</p>
                  <p>Units received: 99 / 0.85 = 116.47 units (fewer units at higher price)</p>
                  <p>Entry price: 0.85 per unit</p>
                </div>
              </div>

              <div className="border-t border-foreground/10 pt-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-primary mb-3">Result</p>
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
                Open Base market <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <span className="text-foreground/20">|</span>
              <a href="/migration" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-cta-migration">SCOUT network addresses</a>
              <span className="text-foreground/20">|</span>
              <a href="/faq" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-cta-faq">Read FAQ</a>
              <span className="text-foreground/20">|</span>
              <a href="/whitepaper" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-hiw-cta-whitepaper">Whitepaper</a>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
