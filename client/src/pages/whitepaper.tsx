import { useState, useEffect, useRef } from "react";
import { ArrowLeft, Lock, Flame, TrendingUp, Users, BarChart3, Coins, Shield, GitBranch, Vote, Zap } from "lucide-react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "fair-launch", label: "Base Launch History" },
  { id: "problem", label: "The Problem" },
  { id: "mechanism", label: "The Mechanism" },
  { id: "score-boosts", label: "Score Influence" },
  { id: "tokenomics", label: "Tokenomics & Fees" },
  { id: "flywheel", label: "Economic Flywheel" },
  { id: "builder-alignment", label: "Builder & Backer Alignment" },
  { id: "analytics", label: "Scoring Methodology · Legacy" },
  { id: "index", label: "$SCOUT as Index" },
  { id: "builder-codes", label: "Builder Codes" },
  { id: "governance", label: "Governance & Future" },
] as const;

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function Formula({ tex, display = true, className = "" }: { tex: string; display?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) {
      katex.render(tex, ref.current, {
        displayMode: display,
        throwOnError: false,
        trust: false,
      });
    }
  }, [tex, display]);

  if (display) {
    return (
      <div
        className={`my-5 py-4 px-6 border border-foreground/[0.12] bg-foreground/[0.02] rounded overflow-x-auto ${className}`}
        data-testid="formula-block"
      >
        <div ref={ref} className="text-center" />
      </div>
    );
  }
  return <span ref={ref} className={className} />;
}

function SectionAnchor({ id, icon, title, children }: { id: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 pb-16 border-b border-foreground/10" data-testid={`section-wp-${id}`}>
      <div className="flex items-center gap-3 mb-6">
        <div className="h-8 w-8 flex items-center justify-center border border-foreground/10 text-primary">
          {icon}
        </div>
        <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.02em]">{title}</h2>
      </div>
      <div className="prose-content space-y-4 text-[15px] leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

export default function WhitepaperPage() {
  usePageMeta({
    title: "BuilderScout Whitepaper — Builder Intelligence and SCOUT",
    description: "BuilderScout is a chain-agnostic intelligence product for discovering builders through public evidence. Its active SCOUT conviction market is a separate Base-specific feature.",
    ogTitle: "BuilderScout Whitepaper — Builder Intelligence and SCOUT",
    ogDescription: "BuilderScout's chain-agnostic intelligence product, with a separate active Base-specific SCOUT market.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <PublicNav currentPage="Whitepaper" />

      <main className="pt-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24">
          <a href="/" className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors mb-8" data-testid="link-wp-back">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to BuilderScout
          </a>

          <div className="mb-10 sm:mb-16">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary mb-4" data-testid="text-wp-badge">BuilderScout Whitepaper</p>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.1] mb-6" data-testid="text-wp-title">
              BuilderScout<br />
              <span className="text-foreground/65">Intelligence and SCOUT</span>
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed" data-testid="text-wp-subtitle">
              This document describes BuilderScout's intelligence product and its separate current Base market mechanics. Project-provided SCOUT deployments on Solana, Base, and Celo are not all connected to the market actions described here.
            </p>
            <div className="mt-5 rounded-lg border border-amber-300/20 bg-amber-300/[0.03] p-4 text-xs leading-5 text-muted-foreground" data-testid="notice-legacy-whitepaper">
              The current market uses a separate existing Base contract. Project-provided SCOUT addresses on Solana, Base, and Celo—and the distinction from this market contract—are listed on the{" "}
              <a href="/migration" className="font-medium text-amber-200 hover:underline">SCOUT Networks page</a>.
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-8 lg:gap-16">
            <aside className="lg:w-56 shrink-0 lg:sticky lg:top-20 lg:self-start" data-testid="nav-wp-toc">
              <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Contents</p>
              <nav className="flex flex-wrap gap-x-4 gap-y-1 lg:flex-col lg:gap-x-0 lg:space-y-1">
                {SECTIONS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => scrollToSection(s.id)}
                    className="text-left font-mono text-[11px] py-1.5 text-muted-foreground hover:text-foreground transition-colors"
                    data-testid={`link-toc-${s.id}`}
                  >
                    {s.label}
                  </button>
                ))}
              </nav>
            </aside>

            <div className="flex-1 min-w-0 space-y-16">
              <SectionAnchor id="overview" icon={<Coins className="h-4 w-4" />} title="Overview">
                <p className="text-foreground font-medium">
                  BuilderScout is a chain-agnostic intelligence product. SCOUT has project-provided token deployments on Solana, Base, and Celo; the current BuilderScout conviction market is a separate, Base-specific feature.
                </p>
                <p>
                  BuilderScout helps people discover emerging builders by examining available public evidence and progress over time. BQI summarizes available evidence and Talent Radar provides a relative ranking; neither is a probability of success.
                </p>
                <p>
                  Separately, the active Base market lets participants express community conviction by locking SCOUT. Its market score affects market pricing and pool allocation, not BQI or Talent Radar. Market positions can lose value; a token burn does not guarantee price appreciation or benefit any holder.
                </p>
                <p>
                  Every lock expresses conviction and, in this Base market, sends a 1% fee to the builder. Market locks can influence the market score and pool allocation, but do not raise BQI or Talent Radar. Backers can lose value, and no market outcome is guaranteed.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-chain">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Chain</p>
                    <p className="font-mono text-sm font-medium text-foreground">Base-specific market</p>
                  </div>
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-standard">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Standard</p>
                    <p className="font-mono text-sm font-medium text-foreground">ERC-20</p>
                  </div>
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-launch">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Launch</p>
                    <p className="font-mono text-sm font-medium text-primary">Fair Launch</p>
                  </div>
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-liquidity">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
                    <p className="font-mono text-sm font-medium text-emerald-500">Locked</p>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="fair-launch" icon={<Shield className="h-4 w-4" />} title="Base Launch History · Project-Stated">
                <p className="text-foreground font-medium">
                  Earlier project materials described the Base market deployment as a Bankr fair launch with locked liquidity.
                </p>
                <p>
                  This section records that historical description, not independent verification of allocations, participant access, or current liquidity status. It does not establish the launch terms or current state of the separately listed Solana and Celo deployments.
                </p>
                <p>
                  The prior launch description referenced Bankr as the distribution mechanism. A historical liquidity-lock claim does not prove current pool conditions or eliminate market risk.
                </p>
                <div className="border border-foreground/10 p-6 space-y-4" data-testid="diagram-wp-fair-launch">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Previously Stated Base Launch Properties</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-sm">
                    <div className="space-y-1">
                      <p className="text-primary font-medium">Access</p>
                      <p className="text-muted-foreground text-xs">Earlier materials described an open, community-driven launch; allocation details are not verified here.</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-emerald-500 font-medium">Liquidity</p>
                      <p className="text-muted-foreground text-xs">Earlier materials described locked liquidity; current lock status is not verified here.</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-foreground font-medium">Distribution</p>
                      <p className="text-muted-foreground text-xs">Launch and allocation claims apply only to the historical Base market deployment and are not independently verified here.</p>
                    </div>
                  </div>
                </div>
                <p>
                  These historical launch notes do not describe the Solana or Celo contracts and do not guarantee liquidity, equal access, or market outcomes.
                </p>
              </SectionAnchor>

              <SectionAnchor id="problem" icon={<Users className="h-4 w-4" />} title="The Problem">
                <p className="text-foreground font-medium">
                  Builder sustainability is broken. Attention-based funding doesn't reward sustained effort.
                </p>
                <p>
                  The crypto ecosystem has a builder problem. Talented developers, designers, and founders launch projects, gain initial attention, and then face the same challenge: how to sustain their work beyond the hype cycle. Grants are one-time. Token launches often reward speculators over builders. Social attention is fleeting.
                </p>
                <p>
                  The current model is backwards — builders create value, but the economic flows rarely reach them. Speculation captures the upside while builders bear the cost of sustained development. There's no mechanism that connects ongoing community conviction with ongoing builder income.
                </p>
                <p>
                  What's missing is a market primitive that aligns incentives: where backing a builder generates their income, where exiting reduces supply rather than creating sell pressure, and where the quality of work — not the volume of speculation — determines outcomes.
                </p>
              </SectionAnchor>

              <SectionAnchor id="mechanism" icon={<TrendingUp className="h-4 w-4" />} title="The Mechanism: Global Pool Conviction Market">
                <p className="text-foreground font-medium">
                  All locked $SCOUT sits in a single global pool. Conviction units are priced by builder score ratios. Score changes redistribute value — zero-sum.
                </p>
                <p>
                  Unlike per-builder isolated pools, BuilderScout uses a single global pool. When you lock $SCOUT on a builder, you receive conviction units priced by the builder's score ratio. The core formulas:
                </p>

                <Formula tex={"\\text{scoreRatio} = \\max\\!\\left(0.01,\\;\\frac{\\text{normalizedScore}}{100}\\right)"} />
                <Formula tex={"\\text{units} = \\frac{\\text{amountToPool}}{\\text{scoreRatio}}"} />

                <p>
                  Builders with higher scores have higher score ratios, so each unit costs more — but represents a proportionally larger claim on the pool.
                </p>
                <p>
                  When builder scores change, the entire pool is redistributed proportionally. Each builder's share of the pool is recalculated based on their score ratio relative to all other builders:
                </p>

                <Formula tex={"\\text{totalCV} = \\sum_{i}\\;\\text{units}_i \\times \\text{scoreRatio}_i"} />
                <Formula tex={"\\text{builderShare}_i = \\frac{\\text{units}_i \\times \\text{scoreRatio}_i}{\\text{totalCV}} \\times \\text{pool}"} />
                <Formula tex={"\\text{sharePrice}_i = \\frac{\\text{builderShare}_i}{\\text{totalShares}_i}"} />

                <p>
                  This creates zero-sum dynamics: improving builders gain pool share at the expense of declining builders. Your conviction units don't change in quantity, but their value (share price) shifts with every score update.
                </p>

                <div className="border border-foreground/10 p-6 space-y-4 font-mono text-sm" data-testid="diagram-wp-global-pool">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Global Pool Mechanics</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <p className="text-emerald-500 font-medium">Lock $SCOUT</p>
                      <p className="text-muted-foreground text-xs">1% builder fee → builder wallet</p>
                      <p className="text-muted-foreground text-xs">99% → global pool</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-foreground font-medium">Score Redistribution</p>
                      <p className="text-muted-foreground text-xs">Zero-sum: total pool conserved</p>
                      <p className="text-muted-foreground text-xs">Value flows to improving builders</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-orange-500 font-medium">Unlock Units</p>
                      <p className="text-muted-foreground text-xs">1% of return burned permanently</p>
                    </div>
                  </div>
                </div>

                <Formula tex={"\\text{grossReturn} = \\text{units} \\times \\text{sharePrice}"} />
                <Formula tex={"\\text{netReturn} = \\text{grossReturn} \\times 0.99 \\quad \\text{(1\\% burned)}"} />

                <p>
                  The global pool model means every builder competes in the same market. There's no order book manipulation, no market makers — just a mathematical relationship between builder scores and pool distribution. Early backers of builders whose scores later improve profit from the zero-sum redistribution. Late backers or backers of declining builders lose proportionally.
                </p>

                <div className="border border-foreground/10 p-6 space-y-5 font-mono text-sm" data-testid="diagram-wp-worked-example">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Worked Example — Zero-Sum Value Transfer</p>

                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p className="text-foreground font-medium mb-2">Setup: Two builders, two backers</p>
                    <p>Builder A: normalizedScore = 60 → scoreRatio = 0.60</p>
                    <p>Builder B: normalizedScore = 40 → scoreRatio = 0.40</p>
                    <p>Global pool: empty</p>
                  </div>

                  <div className="border-t border-foreground/10 pt-4 space-y-2 text-xs text-muted-foreground">
                    <p className="text-emerald-500 font-medium mb-2">Step 1: Alice locks 100 SCOUT on Builder A</p>
                    <p>Builder fee: 1 SCOUT → Builder A's wallet</p>
                    <p>To pool: 99 SCOUT</p>
                    <Formula tex={"\\text{units} = \\frac{99}{0.60} = 165.00 \\;\\text{conviction units}"} display={false} className="block mt-1" />
                    <p className="mt-1">Global pool: 99 SCOUT</p>
                  </div>

                  <div className="border-t border-foreground/10 pt-4 space-y-2 text-xs text-muted-foreground">
                    <p className="text-blue-500 font-medium mb-2">Step 2: Bob locks 100 SCOUT on Builder B</p>
                    <p>Builder fee: 1 SCOUT → Builder B's wallet</p>
                    <p>To pool: 99 SCOUT</p>
                    <Formula tex={"\\text{units} = \\frac{99}{0.40} = 247.50 \\;\\text{conviction units}"} display={false} className="block mt-1" />
                    <p className="mt-1">Global pool: 198 SCOUT</p>
                  </div>

                  <div className="border-t border-foreground/10 pt-4 space-y-2 text-xs text-muted-foreground">
                    <p className="text-foreground font-medium mb-2">Pool distribution (before score change)</p>
                    <Formula tex={"\\text{totalCV} = (165 \\times 0.60) + (247.50 \\times 0.40) = 99 + 99 = 198"} display={false} className="block" />
                    <Formula tex={"\\text{A share} = \\frac{99}{198} \\times 198 = 99\\;\\text{SCOUT} \\;\\;\\Rightarrow\\;\\; \\text{sharePrice} = \\frac{99}{165} = 0.60"} display={false} className="block mt-1" />
                    <Formula tex={"\\text{B share} = \\frac{99}{198} \\times 198 = 99\\;\\text{SCOUT} \\;\\;\\Rightarrow\\;\\; \\text{sharePrice} = \\frac{99}{247.50} = 0.40"} display={false} className="block mt-1" />
                    <p className="italic mt-2">Both positions at breakeven (ignoring the 1% lock fee).</p>
                  </div>

                  <div className="border-t border-foreground/10 pt-4 space-y-2 text-xs text-muted-foreground">
                    <p className="text-foreground font-medium mb-2">Step 3: Scores update — Builder A rises, Builder B drops</p>
                    <p>Builder A: 60 → 80 (scoreRatio = 0.80)</p>
                    <p>Builder B: 40 → 20 (scoreRatio = 0.20)</p>
                    <Formula tex={"\\text{totalCV} = (165 \\times 0.80) + (247.50 \\times 0.20) = 132 + 49.50 = 181.50"} display={false} className="block mt-1" />
                    <Formula tex={"\\text{A share} = \\frac{132}{181.50} \\times 198 = 143.97\\;\\text{SCOUT}"} display={false} className="block mt-1 text-emerald-500" />
                    <Formula tex={"\\text{B share} = \\frac{49.50}{181.50} \\times 198 = 54.03\\;\\text{SCOUT}"} display={false} className="block mt-1 text-red-500" />
                    <p className="mt-1">Pool total: 143.97 + 54.03 = 198 SCOUT (conserved)</p>
                  </div>

                  <div className="border-t border-foreground/10 pt-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="border border-emerald-500/20 p-3 space-y-1">
                        <p className="text-emerald-500 font-medium">Alice (backed Builder A)</p>
                        <p className="text-muted-foreground">Locked: 100 SCOUT (99 to pool after fee)</p>
                        <p className="text-muted-foreground">Current value: 143.97 SCOUT</p>
                        <p className="text-emerald-500">Gain: +44.97 SCOUT (+45.4%)</p>
                      </div>
                      <div className="border border-red-500/20 p-3 space-y-1">
                        <p className="text-red-500 font-medium">Bob (backed Builder B)</p>
                        <p className="text-muted-foreground">Locked: 100 SCOUT (99 to pool after fee)</p>
                        <p className="text-muted-foreground">Current value: 54.03 SCOUT</p>
                        <p className="text-red-500">Loss: -44.97 SCOUT (-45.4%)</p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3 italic">
                      Alice's gain equals Bob's loss — zero-sum. The total pool (198 SCOUT) is perfectly conserved. Value shifted from the declining builder to the improving one.
                    </p>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="score-boosts" icon={<Zap className="h-4 w-4" />} title="Score Influence: Lock Activity & Holdings Boosts">
                <p className="text-foreground font-medium">
                  Builder scores are influenced by two additional factors: the level of locking activity on a builder, and how much $SCOUT the builder themselves holds.
                </p>
                <p>
                  Beyond the base composite score (conviction unit share + Builder Intelligence Score), two bounded boost factors reward alignment between builders, their backers, and the ecosystem.
                </p>

                <div className="border border-foreground/10 p-6 space-y-6" data-testid="diagram-wp-lock-boost">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-500 mb-3">Lock Activity Boost</p>
                    <p className="text-sm text-muted-foreground mb-3">
                      Builders who attract a larger share of the global pool receive a score boost, reflecting the community's collective conviction. The boost is proportional to the builder's share of the total pool, capped to prevent manipulation:
                    </p>
                    <Formula tex={"\\text{lockPct} = \\frac{\\text{builderScoutLocked}}{\\text{globalPool}} \\times 100"} />
                    <Formula tex={"\\text{lockActivityBoost} = \\min\\!\\left(10,\\;\\text{lockPct} \\times 0.1\\right)"} />
                    <p className="text-xs text-muted-foreground mt-2">
                      Maximum boost: 10 points. Applied to the conviction component (55% weight side). A builder with 2% of the global pool receives approximately a 0.2-point boost. This automatically decreases when SCOUT is unlocked from the builder.
                    </p>
                  </div>

                  <div className="border-t border-foreground/10 pt-6">
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary mb-3">Builder SCOUT Holdings Boost</p>
                    <p className="text-sm text-muted-foreground mb-3">
                      Builders who hold $SCOUT themselves demonstrate skin-in-the-game alignment with the ecosystem. The boost uses a logarithmic scale with a <span className="text-foreground font-medium">dynamic reference amount</span> — the total SCOUT currently locked on that builder. This means the bar rises naturally as a builder attracts more backing, requiring proportionally larger personal holdings to reach maximum boost:
                    </p>
                    <Formula tex={"\\text{ref} = \\max\\!\\left(1{,}000,\\;\\text{totalScoutLocked}\\right)"} />
                    <Formula tex={"\\text{holdingsBoost} = \\min\\!\\left(5,\\;\\log_2\\!\\left(1 + \\frac{\\text{holdings}}{\\text{ref}}\\right) \\times 5\\right)"} />
                    <p className="text-sm text-muted-foreground mt-3 mb-3">
                      The reference floor of 1,000 SCOUT ensures new builders with little backing can still earn a meaningful boost from modest holdings. As community conviction grows, the builder must maintain proportional skin-in-the-game.
                    </p>
                    <div className="mt-4 space-y-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60">Example: Builder with 50,000 SCOUT locked</p>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-xs text-center">
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">0 SCOUT</p>
                          <p className="font-medium">+0.0</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">5,000</p>
                          <p className="font-medium">+0.7</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">10,000</p>
                          <p className="font-medium">+1.3</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">25,000</p>
                          <p className="font-medium">+3.0</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">50,000+</p>
                          <p className="font-medium text-primary">+5.0 max</p>
                        </div>
                      </div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 mt-3">Example: Builder with 5,000 SCOUT locked</p>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-xs text-center">
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">0 SCOUT</p>
                          <p className="font-medium">+0.0</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">500</p>
                          <p className="font-medium">+0.7</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">1,000</p>
                          <p className="font-medium">+1.3</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">2,500</p>
                          <p className="font-medium">+3.0</p>
                        </div>
                        <div className="border border-foreground/10 p-2">
                          <p className="text-muted-foreground/60">5,000+</p>
                          <p className="font-medium text-primary">+5.0 max</p>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      Maximum boost: 5 points. Applied to the intelligence component (45% weight side). The dynamic reference ensures the boost scales proportionally — a builder with 500K SCOUT locked needs 500K in personal holdings to max out, while a new builder with 2K locked only needs 2K.
                    </p>
                  </div>
                </div>

                <p>
                  The final composite score formula, incorporating both boosts:
                </p>
                <Formula tex={"\\text{compositeScore} = (\\text{convictionPct} + \\text{lockActivityBoost}) \\times 0.55 + (\\text{bisPct} + \\text{holdingsBoost}) \\times 0.45"} />
                <p>
                  Both boosts are strictly bounded (10 and 5 points respectively) to ensure they influence — but never dominate — the overall scoring. The primary drivers remain conviction unit share and the Builder Intelligence Score.
                </p>
              </SectionAnchor>

              <SectionAnchor id="tokenomics" icon={<BarChart3 className="h-4 w-4" />} title="Tokenomics & Fee Structure">
                <p className="text-foreground font-medium">
                  Two fee mechanisms create a self-reinforcing economic loop within the conviction market.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border border-foreground/10" data-testid="diagram-wp-fees">
                  <div className="p-6 border-b md:border-b-0 md:border-r border-foreground/10">
                    <div className="flex items-center gap-2 mb-3">
                      <Lock className="h-4 w-4 text-emerald-500" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500">Builder Fee</span>
                    </div>
                    <p className="text-3xl font-bold text-foreground mb-2">1%</p>
                    <p className="text-sm text-muted-foreground">
                      Applied on every lock (buy). Flows directly to the builder as income. Creates a sustainable revenue stream tied to community conviction.
                    </p>
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-2 mb-3">
                      <Flame className="h-4 w-4 text-orange-500" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-orange-500">Burn Rate</span>
                    </div>
                    <p className="text-3xl font-bold text-foreground mb-2">1%</p>
                    <p className="text-sm text-muted-foreground">
                      Applied on every unlock (sell). Permanently removes $SCOUT from circulation. Supply only ever decreases — no inflation, no emissions.
                    </p>
                  </div>
                </div>

                <div className="border border-foreground/10 p-6 space-y-3" data-testid="diagram-wp-fee-flow">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Fee Flow Summary</p>
                  <div className="space-y-2 font-mono text-sm">
                    <div className="flex items-center gap-3">
                      <span className="w-2 h-2 bg-emerald-500 shrink-0" />
                      <span className="text-muted-foreground">Lock SCOUT on builder</span>
                      <span className="text-foreground/20 flex-1 border-b border-dashed border-foreground/10" />
                      <span className="text-emerald-500">1% → Builder wallet</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="w-2 h-2 bg-orange-500 shrink-0" />
                      <span className="text-muted-foreground">Unlock shares</span>
                      <span className="text-foreground/20 flex-1 border-b border-dashed border-foreground/10" />
                      <span className="text-orange-500">1% → Burned forever</span>
                    </div>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="flywheel" icon={<TrendingUp className="h-4 w-4" />} title="Economic Flywheel">
                <p className="text-foreground font-medium">
                  A self-reinforcing loop where demand funds builders and supply reduction benefits holders.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="border border-foreground/10 p-6" data-testid="card-wp-demand">
                    <div className="flex items-center gap-2 mb-4">
                      <Lock className="h-4 w-4 text-emerald-500" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500">Demand Side</span>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-500 font-mono mt-0.5">1.</span>
                        <p className="text-muted-foreground">Users lock $SCOUT on builders they believe in</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-500 font-mono mt-0.5">2.</span>
                        <p className="text-muted-foreground">1% fee flows directly to the builder as income</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-500 font-mono mt-0.5">3.</span>
                        <p className="text-muted-foreground">Builder is incentivized to keep shipping quality work</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-500 font-mono mt-0.5">4.</span>
                        <p className="text-muted-foreground">Quality attracts more conviction — share price rises</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-500 font-mono mt-0.5">5.</span>
                        <p className="text-muted-foreground">More locking increases builder income — virtuous cycle</p>
                      </div>
                    </div>
                  </div>

                  <div className="border border-foreground/10 p-6" data-testid="card-wp-supply">
                    <div className="flex items-center gap-2 mb-4">
                      <Flame className="h-4 w-4 text-orange-500" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-orange-500">Supply Side</span>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">1.</span>
                        <p className="text-muted-foreground">User unlocks conviction — sells shares back to pool</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">2.</span>
                        <p className="text-muted-foreground">1% of returned $SCOUT is permanently burned</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">3.</span>
                        <p className="text-muted-foreground">Total $SCOUT supply decreases — never increases</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">4.</span>
                        <p className="text-muted-foreground">Remaining holders benefit from reduced circulation</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">5.</span>
                        <p className="text-muted-foreground">Only genuine conviction stays — weak hands are naturally filtered</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border border-foreground/10 p-6" data-testid="card-wp-net-effect">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Net Effect</p>
                  <p className="text-sm text-muted-foreground">
                    The flywheel creates an environment where the only way to support a builder is to add demand (locking), and the only way to exit reduces supply (burning). There are no emissions, no inflationary rewards, no yield farming. Every economic action either funds a builder or makes the token scarcer. The system converges toward genuine conviction — builders who ship consistently attract sustained backing, and holders who believe in the ecosystem benefit from natural deflation.
                  </p>
                </div>
              </SectionAnchor>

              <SectionAnchor id="builder-alignment" icon={<Users className="h-4 w-4" />} title="Builder & Backer Incentive Alignment">
                <p className="text-foreground font-medium">
                  Locking $SCOUT creates a three-way benefit: builders earn income, backers gain upside exposure, and conviction directly shapes builder rankings.
                </p>
                <p>
                  Traditional token models pay builders through allocations that they sell into the market — misaligning incentives. BuilderScout flips this: builders earn income continuously from the conviction of their backers. The more people lock $SCOUT on a builder, the more income that builder generates.
                </p>
                <p>
                  This means a builder's income is directly proportional to the community's sustained belief in their work. If a builder stops shipping, conviction drops, fewer people lock, and income decreases. If they ship consistently, conviction grows, more people lock, and income increases. The market becomes the performance review.
                </p>

                <div className="border border-foreground/10 p-6 space-y-4" data-testid="diagram-wp-income">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Builder Income Sources</p>
                  <div className="space-y-3 font-mono text-sm">
                    <div className="flex items-start gap-3">
                      <span className="text-emerald-500 font-medium shrink-0">Conviction Fees</span>
                      <p className="text-muted-foreground">1% of every $SCOUT locked on you goes directly to your wallet. Scales with community belief.</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="text-foreground font-medium shrink-0">Share Price</span>
                      <p className="text-muted-foreground">As your share price rises, your pool's notional value increases — signaling market-recognized builder quality.</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="text-muted-foreground/70 font-medium shrink-0">Token Fees</span>
                      <p className="text-muted-foreground">Graduated builders earn additional income from DEX swap fees on their Bankr-launched token pairs.</p>
                    </div>
                  </div>
                </div>

                <p className="text-foreground font-medium">
                  Backers aren't passive — locking $SCOUT gives them direct support, upside exposure, and score influence.
                </p>
                <p>
                  Backing a builder isn't charity and it isn't speculation. It's an aligned economic action where the backer supports the builder's work, gains exposure to their improvement trajectory, and directly influences their market position. The system is designed so that when builders ship, both sides win.
                </p>

                <div className="border border-foreground/10 p-6 space-y-4" data-testid="diagram-wp-backer-value">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">What Each Side Gets</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 font-mono text-sm">
                    <div className="space-y-3">
                      <p className="text-emerald-500 font-medium">What builders get</p>
                      <div className="space-y-2 text-xs text-muted-foreground">
                        <p>1% fee income on every lock — scales with community belief</p>
                        <p>Score boost from lock activity — up to +10 points</p>
                        <p>Market signal of quality — sustained conviction validates their work</p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <p className="text-primary font-medium">What backers get</p>
                      <div className="space-y-2 text-xs text-muted-foreground">
                        <p>Upside exposure — if the builder improves, conviction units gain value through zero-sum redistribution</p>
                        <p>Score influence — each lock raises the builder's score via Lock Activity Boost, improving their pool share</p>
                        <p>Early-mover advantage — locking before scores rise means cheaper units and greater upside</p>
                      </div>
                    </div>
                  </div>
                </div>

                <p>
                  This creates a reinforcing loop: backers lock $SCOUT on builders they believe in, which boosts the builder's score, which increases their pool share, which makes the backer's position more valuable — all while the builder earns fee income to sustain their work. The only way to profit as a backer is to identify builders who will keep improving. The only way to earn as a builder is to keep shipping.
                </p>
              </SectionAnchor>

              <SectionAnchor id="analytics" icon={<BarChart3 className="h-4 w-4" />} title="Intelligence Models and Market Scoring">
                <p className="text-foreground font-medium">
                  BuilderScout intelligence and the Base conviction market are separate systems.
                </p>
                <p>
                  The active Base market score blends 55% conviction and 45% relative Builder Intelligence Score (BIS), adds capped lock-activity and holdings boosts, then normalizes across market participants. It is used for Base market pricing and pool allocation; it is not a training target, a forecast, or a score used by BQI/Talent Radar.
                </p>
                <div className="rounded border border-foreground/10 bg-foreground/[0.02] p-3 text-xs text-muted-foreground" data-testid="box-live-market-formula">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] mb-1 text-foreground/75">Active market formula · Base only</p>
                  <p>Raw score = 0.55 × (conviction share + lock-activity boost) + 0.45 × (relative BIS + holdings boost). The raw scores are normalized across the market; score changes can affect market prices and pool allocation.</p>
                </div>
                <p>
                  Earlier materials described Talent Radar, BQI, provider data, and snapshot trajectories as one predictive stack. Today, BQI is an evidence-weighted score and its weights may be calibrated against a current-activity proxy; Talent Radar is a relative ranking. Neither is trained or evaluated as a future-success probability. See the <a href="/developers" className="text-primary hover:underline">API &amp; Models page</a> for current methods, data lineage, versions, and evaluation status.
                </p>
                <p className="rounded border border-amber-300/15 bg-amber-300/[0.03] p-3 text-xs text-muted-foreground">
                  The detailed component weights and formulas below describe earlier model designs. They are retained as historical documentation, not as production specifications or evidence of forecast confidence. The separate Base market formula above is active.
                </p>

                <div className="space-y-6">
                  <div className="border border-foreground/10 p-5" data-testid="card-wp-talent-radar">
                    <h4 className="font-mono text-sm font-medium text-foreground mb-3">Talent Radar</h4>
                    <p className="text-sm text-muted-foreground mb-3">
                      Legacy materials described a 0–100 score from strength, trajectory, early-signal, and consistency components. The current Talent Radar output is a ranking assessment, not a success-probability model. These old weights and descriptions are retained only as historical documentation:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                      <div className="border border-foreground/5 p-3" data-testid="card-wp-radar-strength">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500 mb-1">Current Strength (30%)</p>
                        <p className="text-xs text-muted-foreground">
                          Raw capability right now — GitHub contributions, stars, onchain contracts deployed, contract transactions, and Farcaster followers. Each metric is measured against growth targets calibrated to the builder's age in the system. Exceeding 200% of target means maximum credit.
                        </p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="card-wp-radar-trajectory">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-blue-500 mb-1">Trajectory Momentum (30%)</p>
                        <p className="text-xs text-muted-foreground">
                          Rate of change across metrics over time — are they accelerating or plateauing? Computed as the daily growth rate normalized against expected velocity. A builder whose GitHub contributions are growing 3x faster than average gets a high trajectory score even if absolute numbers are still modest.
                        </p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="card-wp-radar-early">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-orange-500 mb-1">Early Signal Score (25%)</p>
                        <p className="text-xs text-muted-foreground">
                          Detects builders showing promise before they have a track record. Penalizes based on days since first seen — the earlier a builder shows strong metrics, the higher this score. A builder hitting milestones in their first week scores higher than one reaching the same milestones after a month.
                        </p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="card-wp-radar-consistency">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-violet-500 mb-1">Consistency Score (15%)</p>
                        <p className="text-xs text-muted-foreground">
                          Earlier design notes used a default for builders with fewer than two snapshots. That default is not a calibrated confidence estimate.
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      Snapshot count and data coverage are not forecast confidence. No probability distribution or confidence interval is published for the current scores.
                    </p>
                  </div>

                  <div className="border border-foreground/10 p-5" data-testid="card-wp-bqi">
                    <h4 className="font-mono text-sm font-medium text-foreground mb-3">Builder Quality Index (BQI)</h4>
                    <p className="text-sm text-muted-foreground mb-3">
                      The legacy market design described a 0–100 weighted score across five dimensions. Current active weights and methods are documented in the live model registry; this historical table should not be interpreted as the current production specification.
                    </p>

                    <div className="border border-foreground/5 rounded overflow-hidden mb-4" data-testid="table-wp-bqi-dimensions">
                      <table className="w-full font-mono text-xs">
                        <thead>
                          <tr className="border-b border-foreground/5 bg-foreground/[0.02]">
                            <th className="text-left px-3 py-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground/50 font-medium">Dimension</th>
                            <th className="text-right px-3 py-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground/50 font-medium">Weight</th>
                            <th className="text-left px-3 py-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground/50 font-medium hidden sm:table-cell">Example Signals</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-foreground/5">
                            <td className="px-3 py-2 text-blue-400 font-medium">Code Output</td>
                            <td className="px-3 py-2 text-right text-foreground font-bold">30%</td>
                            <td className="px-3 py-2 text-muted-foreground/70 hidden sm:table-cell">GitHub contributions, repos, stars, crypto commits, 7d activity</td>
                          </tr>
                          <tr className="border-b border-foreground/5">
                            <td className="px-3 py-2 text-amber-400 font-medium">Social Reach</td>
                            <td className="px-3 py-2 text-right text-foreground font-bold">25%</td>
                            <td className="px-3 py-2 text-muted-foreground/70 hidden sm:table-cell">Farcaster followers &amp; casts, GitHub followers, Twitter presence</td>
                          </tr>
                          <tr className="border-b border-foreground/5">
                            <td className="px-3 py-2 text-violet-400 font-medium">Onchain Activity</td>
                            <td className="px-3 py-2 text-right text-foreground font-bold">30%</td>
                            <td className="px-3 py-2 text-muted-foreground/70 hidden sm:table-cell">Contracts deployed, tx volume, active contracts on Base &amp; mainnet</td>
                          </tr>
                          <tr className="border-b border-foreground/5">
                            <td className="px-3 py-2 text-emerald-400 font-medium">Verification</td>
                            <td className="px-3 py-2 text-right text-foreground font-bold">5%</td>
                            <td className="px-3 py-2 text-muted-foreground/70 hidden sm:table-cell">Coinbase verified, World ID, self-attestation</td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-primary font-medium">Ecosystem Fit</td>
                            <td className="px-3 py-2 text-right text-foreground font-bold">10%</td>
                            <td className="px-3 py-2 text-muted-foreground/70 hidden sm:table-cell">ENS ownership, builder rewards earned, LinkedIn verification</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div className="border border-foreground/5 p-3 mb-4 space-y-1.5" data-testid="card-wp-velocity-signals">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-primary mb-2">Velocity Signals</p>
                      <p className="text-xs text-muted-foreground">
                        The Social and Code dimensions now incorporate <span className="text-foreground font-medium">rate-of-change metrics</span> — not just static credential counts. Three velocity signals capture momentum:
                      </p>
                      <div className="space-y-1.5 mt-2 font-mono text-xs">
                        <div className="flex items-start gap-2 text-muted-foreground">
                          <span className="text-amber-400 shrink-0">→</span>
                          <p><span className="text-foreground/80 font-medium">Twitter Engagement Velocity</span> — likes-per-tweet and retweet rate over a rolling window, measuring social acceleration rather than follower count alone.</p>
                        </div>
                        <div className="flex items-start gap-2 text-muted-foreground">
                          <span className="text-amber-400 shrink-0">→</span>
                          <p><span className="text-foreground/80 font-medium">Momentum (likes/week)</span> — weekly engagement rate as a leading indicator of social growth before follower counts move.</p>
                        </div>
                        <div className="flex items-start gap-2 text-muted-foreground">
                          <span className="text-blue-400 shrink-0">→</span>
                          <p><span className="text-foreground/80 font-medium">GitHub 30d Contributions</span> — rolling 30-day commit cadence, rewarding builders who ship consistently rather than in sporadic bursts.</p>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground mb-3">
                      BQI classifies every builder into a <span className="text-foreground font-medium">shape archetype</span> (based on strongest BQI dimension) and a <span className="text-foreground font-medium">domain tag</span> (based on repository topic analysis). Every builder gets both classifications.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs mb-3" data-testid="card-wp-shape-archetypes">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/50 col-span-full mb-1">Shape Archetypes (BQI-derived)</p>
                      {[
                        { num: "01", color: "text-emerald-500", name: "Full Stack", desc: "Balanced across all dimensions — code, onchain, and social all above threshold." },
                        { num: "02", color: "text-blue-500", name: "Code-First", desc: "Highest dimension is code output — GitHub contributions, repos, stars, Base commits." },
                        { num: "03", color: "text-amber-500", name: "Social Builder", desc: "Strongest in social metrics — Farcaster, GitHub followers, Twitter presence." },
                        { num: "04", color: "text-violet-500", name: "Onchain Native", desc: "Leading dimension is onchain activity — contract deployments, Base tx volume." },
                        { num: "05", color: "text-teal-500", name: "Open Source Maintainer", desc: "High stars and repo count signal maintained, community-adopted open source work." },
                        { num: "06", color: "text-lime-500", name: "Consistent Shipper", desc: "Steady contribution cadence across all dimensions without a single dominant spike." },
                        { num: "07", color: "text-gray-400", name: "Emerging", desc: "New builders with developing profiles; graduate to a shape archetype as data accumulates." },
                      ].map(a => (
                        <div key={a.num} className="border border-foreground/5 p-2.5 flex items-start gap-2">
                          <span className={`${a.color} shrink-0`}>{a.num}</span>
                          <div>
                            <p className="text-foreground font-medium">{a.name}</p>
                            <p className="text-muted-foreground/70">{a.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs" data-testid="card-wp-domain-archetypes">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/50 col-span-full mb-1">Domain Tags (GitHub repository analysis)</p>
                      {[
                        { color: "#8b5cf6", name: "AI Builder", desc: "Ships ML models, LLM integrations, or AI-native applications." },
                        { color: "#10b981", name: "DeFi Protocol", desc: "Builds AMMs, lending protocols, yield strategies, or DeFi primitives." },
                        { color: "#ec4899", name: "NFT/GameFi", desc: "Creates NFT collections, on-chain games, or digital asset marketplaces." },
                        { color: "#0ea5e9", name: "Infrastructure", desc: "Works on RPCs, indexers, developer tooling, or protocol infrastructure." },
                        { color: "#f59e0b", name: "Data/Analytics", desc: "Builds analytics dashboards, data pipelines, or on-chain data tools." },
                        { color: "#ef4444", name: "Security", desc: "Focuses on audits, formal verification, or security tooling." },
                      ].map(d => (
                        <div key={d.name} className="border border-foreground/5 p-2.5 flex items-start gap-2">
                          <span className="w-2 h-2 rounded-full mt-1 shrink-0" style={{ backgroundColor: d.color }} />
                          <div>
                            <p className="font-medium" style={{ color: d.color }}>{d.name}</p>
                            <p className="text-muted-foreground/70">{d.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border border-foreground/10 p-5" data-testid="card-wp-snapshots">
                    <h4 className="font-mono text-sm font-medium text-foreground mb-3">Snapshot Trajectories</h4>
                    <p className="text-sm text-muted-foreground mb-3">
                      Dated snapshots can support time-series analysis where coverage exists. Collection times and source availability vary; missing history is not a low-potential finding:
                    </p>
                    <div className="space-y-2 mt-3 font-mono text-xs">
                      <div className="flex items-start gap-2 text-muted-foreground">
                        <span className="text-foreground/30 shrink-0">&mdash;</span>
                        <p><span className="text-foreground/80 font-medium">Growth factor analysis</span> — Compares first and latest snapshots across 7 dimensions (GitHub contributions, stars, Farcaster followers, contract transactions, contracts deployed, Talent score, BQI). The ratio of improving dimensions determines growth momentum.</p>
                      </div>
                      <div className="flex items-start gap-2 text-muted-foreground">
                        <span className="text-foreground/30 shrink-0">&mdash;</span>
                        <p><span className="text-foreground/80 font-medium">Archetype evolution</span> — Tracks how a builder's classification changes over time. A builder shifting from Social Builder to Full Stack signals increasing capability breadth.</p>
                      </div>
                      <div className="flex items-start gap-2 text-muted-foreground">
                        <span className="text-foreground/30 shrink-0">&mdash;</span>
                        <p><span className="text-foreground/80 font-medium">Score trajectory sparklines</span> — Visual 7-day and 30-day trendlines for BQI, Talent score, and individual metrics. Backers can see at a glance whether a builder is trending up, plateauing, or declining.</p>
                      </div>
                      <div className="flex items-start gap-2 text-muted-foreground">
                        <span className="text-foreground/30 shrink-0">&mdash;</span>
                        <p><span className="text-foreground/80 font-medium">History coverage</span> — Additional snapshots add historical observations, but snapshot count alone does not establish calibrated prediction confidence.</p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      Earlier market versions described a composite Builder Intelligence Score (BIS). That historical composite and market-feedback loop are separate from current BQI/Talent Radar outputs; current status is listed on the Developers page.
                    </p>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="index" icon={<Coins className="h-4 w-4" />} title="$SCOUT as Builder Index">
                <p className="text-foreground font-medium">
                  One token. Exposure to the entire builder ecosystem. Every graduated builder success flows back to $SCOUT.
                </p>
                <p>
                  $SCOUT functions as an index token for the builder ecosystem. When builders graduate from the conviction market and launch their own tokens via Bankr, those tokens are paired with $SCOUT in LP pools. This creates a direct economic link between every graduated builder's success and the $SCOUT token itself.
                </p>
                <p>
                  Holding $SCOUT gives you indirect exposure to the collective output of all builders in the ecosystem. As builders succeed and their tokens gain traction, trading volume generates fees that flow back through the $SCOUT economy. The more builders that graduate successfully, the more valuable the index becomes.
                </p>

                <div className="border border-foreground/10 p-6" data-testid="diagram-wp-index">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-4">Index Mechanism</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-sm">
                    <div className="space-y-2">
                      <p className="text-foreground font-medium">Builder Graduation</p>
                      <p className="text-muted-foreground text-xs">Builder reaches conviction threshold → launches their own token via Bankr → paired with $SCOUT in LP pool</p>
                    </div>
                    <div className="space-y-2">
                      <p className="text-foreground font-medium">Fee Feedback Loop</p>
                      <p className="text-muted-foreground text-xs">Trading on builder token ↔ $SCOUT pair → Bankr swap fees → builder income + LP rewards → $SCOUT demand</p>
                    </div>
                  </div>
                </div>

                <div className="border border-primary/20 bg-primary/5 p-5" data-testid="card-wp-scout-ca">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary mb-2">Existing BuilderScout Base Market Contract</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="font-mono text-sm text-foreground break-all" data-testid="text-wp-scout-address">0x8fe435d4F6900BbBe6b48431B91833f69BeaCba3</code>
                    <a
                      href="https://basescan.org/token/0x8fe435d4F6900BbBe6b48431B91833f69BeaCba3"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] uppercase tracking-[0.15em] text-primary hover:text-primary/80 transition-colors shrink-0"
                      data-testid="link-wp-scout-basescan"
                    >
                      View on BaseScan
                    </a>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    This is the separate 18-decimal contract currently used by BuilderScout's Base market. It differs from the project-provided Base SCOUT deployment listed on the SCOUT Networks page; market and account behavior have not been redirected.
                  </p>
                </div>
              </SectionAnchor>

              <SectionAnchor id="builder-codes" icon={<GitBranch className="h-4 w-4" />} title="Builder Codes (ERC-8021)">
                <p className="text-foreground font-medium">
                  Onchain attribution that links every transaction to the builder who earns it.
                </p>
                <p>
                  Builder Codes are onchain identifiers following the ERC-8021 standard. Every builder in the ecosystem is assigned a unique Builder Code that is embedded in all transactions related to their work — conviction locks, fee distributions, and token launches.
                </p>
                <p>
                  This creates a transparent, verifiable record of builder contributions and earnings. Anyone can audit the flow of fees from conviction locks to builder wallets. Builder Codes also serve as portable reputation — a builder's onchain track record is permanent and composable with other protocols.
                </p>

                <div className="border border-foreground/10 p-6 space-y-3" data-testid="diagram-wp-codes">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">ERC-8021 Builder Code</p>
                  <div className="font-mono text-sm space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Unique ID</span>
                      <span className="text-muted-foreground">→ Assigned per builder, recorded onchain</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Attribution</span>
                      <span className="text-muted-foreground">→ Embedded in conviction & fee transactions</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Composable</span>
                      <span className="text-muted-foreground">→ Portable reputation across protocols</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Transparent</span>
                      <span className="text-muted-foreground">→ Auditable fee flow from lock to builder</span>
                    </div>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="governance" icon={<Vote className="h-4 w-4" />} title="Governance & Future">
                <p className="text-foreground font-medium">
                  The path to community-driven governance and protocol evolution.
                </p>
                <p>
                  BuilderScout is designed to progressively decentralize. The current implementation establishes the core economic primitives — conviction locking, fee flows, and burn mechanics — with a centralized admin for bootstrapping and parameter tuning.
                </p>
                <p>
                  Future governance mechanisms will enable $SCOUT holders and active backers to participate in protocol decisions: adjusting fee parameters, approving new builder eligibility criteria, modifying score calculation weights, and directing ecosystem development funding. The conviction market itself provides a natural governance signal — builders with the most locked conviction have the strongest community mandate.
                </p>

                <div className="border border-dashed border-foreground/10 p-6" data-testid="card-wp-roadmap">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-3">Future Development</p>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>• Onchain governance contracts for fee parameter voting</p>
                    <p>• Builder eligibility DAO with conviction-weighted voting</p>
                    <p>• Cross-chain expansion of the conviction market</p>
                    <p>• Protocol revenue sharing with long-term $SCOUT stakers</p>
                    <p>• Integration with additional builder reputation sources</p>
                  </div>
                </div>
              </SectionAnchor>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
