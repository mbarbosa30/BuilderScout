import { useState, useEffect, useRef } from "react";
import { ArrowLeft, Lock, Flame, TrendingUp, Users, BarChart3, Coins, Shield, GitBranch, Vote, Zap, Radar } from "lucide-react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "fair-launch", label: "Networks & Scope" },
  { id: "problem", label: "The Problem" },
  { id: "discovery", label: "Builder Intelligence" },
  { id: "analytics", label: "Data, Models & Evaluation" },
  { id: "mechanism", label: "Base Market Mechanics" },
  { id: "score-boosts", label: "Market Score Inputs" },
  { id: "tokenomics", label: "Base Market Fees" },
  { id: "flywheel", label: "Market Risks" },
  { id: "builder-alignment", label: "Builder & Backer Roles" },
  { id: "index", label: "SCOUT Networks" },
  { id: "builder-codes", label: "Evidence Lineage" },
  { id: "governance", label: "Scope & Limitations" },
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
      description: "BuilderScout discovers and measures builder progress using evidence from multiple public sources. Its SCOUT deployments span Solana, Base, and Celo; the current market is a separate Base feature.",
    ogTitle: "BuilderScout Whitepaper — Builder Intelligence and SCOUT",
      ogDescription: "Builder discovery and progress intelligence across public data sources, with SCOUT deployments on Solana, Base, and Celo.",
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
              BuilderScout is a chain-agnostic builder intelligence product: it organizes public evidence to help people discover builders and understand progress over time.
            </p>
            <div className="mt-5 rounded-lg border border-sky-300/20 bg-sky-300/[0.03] p-4 text-xs leading-5 text-muted-foreground" data-testid="notice-legacy-whitepaper">
              SCOUT has project deployments on Solana, Base, and Celo. BuilderScout's current lock/unlock market is a separate Base-only integration; it does not define the intelligence product or change its builder rankings.{" "}
              <a href="/migration" className="font-medium text-sky-200 hover:underline">See network and contract references</a>.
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
                  BuilderScout is a chain-agnostic system for builder discovery, progress measurement, and evidence review.
                </p>
                <p>
                  The platform connects identity-linked public signals, normalizes evidence by source and coverage, and presents a Builder Quality Index (BQI), Talent Radar rankings, and experimental trajectory research. These are decision-support tools—not guarantees or probabilities of success.
                </p>
                <p>
                  SCOUT is deployed on Solana, Base, and Celo. The current BuilderScout market operates on Base through a separate contract. Market participation is optional and does not affect signup, BQI, or Talent Radar.
                </p>
                <p>
                  Scores depend on the evidence available at a given time. Source gaps, identity-matching errors, collection cadence, and population changes can affect comparisons. Review source coverage and current model status alongside every ranking.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-chain">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Product</p>
                    <p className="font-mono text-sm font-medium text-foreground">Chain-agnostic</p>
                  </div>
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-standard">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Core outputs</p>
                    <p className="font-mono text-sm font-medium text-foreground">BQI · Radar</p>
                  </div>
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-launch">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">SCOUT networks</p>
                    <p className="font-mono text-sm font-medium text-primary">SOL · Base · Celo</p>
                  </div>
                  <div className="border border-foreground/10 p-4" data-testid="stat-wp-liquidity">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Market</p>
                    <p className="font-mono text-sm font-medium text-emerald-500">Base-only feature</p>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="fair-launch" icon={<Shield className="h-4 w-4" />} title="SCOUT Networks & Product Scope">
                <p className="text-foreground font-medium">
                  BuilderScout is not a chain-specific product. The SCOUT token has deployments on Solana, Base, and Celo; the intelligence system is designed around builder evidence, not one network.
                </p>
                <p>
                  The current BuilderScout lock/unlock market is a separate Base-specific feature. Its market contract is distinct from the project-provided Base token address, and it is not currently a Solana or Celo market. Do not assume that tokens on different networks are bridged, interchangeable, or governed by one contract.
                </p>
                <p>
                  The <a href="/migration" className="text-primary hover:underline">SCOUT Networks page</a> lists the project token references and the separate Base market contract. Those references identify deployments; they do not independently verify liquidity, market value, or current contract balances.
                </p>
                <div className="border border-foreground/10 p-6 space-y-4" data-testid="diagram-wp-fair-launch">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Product and Token Boundaries</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-sm">
                    <div className="space-y-1">
                      <p className="text-primary font-medium">Builder intelligence</p>
                      <p className="text-muted-foreground text-xs">Chain-agnostic product; public profiles do not require SCOUT or a wallet.</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-emerald-500 font-medium">SCOUT deployments</p>
                      <p className="text-muted-foreground text-xs">Solana, Base, and Celo token references are documented separately.</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-foreground font-medium">Current market</p>
                      <p className="text-muted-foreground text-xs">A separate Base feature; market activity does not alter discovery scores.</p>
                    </div>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="problem" icon={<Users className="h-4 w-4" />} title="The Problem">
                <p className="text-foreground font-medium">
                  Builder discovery is fragmented. Useful evidence is spread across platforms, changes at different rates, and is difficult to compare fairly.
                </p>
                <p>
                  A large audience or a single credential is not the same as durable progress. New builders can be overlooked, while stale or incomplete profiles can appear stronger or weaker than the evidence supports.
                </p>
                <p>
                  BuilderScout brings identity-linked public signals into one research surface, makes coverage and source lineage visible, and tracks how evidence changes over time. The goal is to help people form better shortlists—not to declare who will succeed.
                </p>
              </SectionAnchor>

              <SectionAnchor id="discovery" icon={<Radar className="h-4 w-4" />} title="Builder Intelligence: Evidence to Discovery">
                <p className="text-foreground font-medium">
                  BuilderScout turns scattered public evidence into a transparent, time-aware research workflow.
                </p>
                <p>
                  The platform links public identities to builder profiles, records source-level observations, and presents evidence coverage beside scores. It aims to reduce research friction while leaving interpretation and decisions with people.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="diagram-wp-intelligence-pipeline">
                  {[
                    { step: "01", title: "Resolve identity", body: "Use declared or verified profile links to connect builders with public accounts. Uncertain matches should remain uncertain rather than being silently treated as fact." },
                    { step: "02", title: "Gather varied evidence", body: "Organize available code, social, onchain, adoption, and optional reputation signals. No single provider is required for account access." },
                    { step: "03", title: "Normalize with coverage", body: "Compare metrics with their source and availability context. Missing or stale evidence is not automatically a zero or a negative performance judgment." },
                    { step: "04", title: "Track change over time", body: "Snapshots support progress analysis. Forecasts are experimental until they pass prospective, time-separated evaluation and promotion checks." },
                  ].map(item => (
                    <div key={item.step} className="border border-foreground/10 p-5">
                      <p className="font-mono text-xs text-primary mb-2">{item.step}</p>
                      <h3 className="font-medium text-foreground mb-2">{item.title}</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Current source coverage, model versions, and evaluation status are shown on the live <a href="/developers" className="text-primary hover:underline">API &amp; Models page</a>. A ranking is relative to the observed population and is not a probability of success.
                </p>
              </SectionAnchor>

              <SectionAnchor id="mechanism" icon={<TrendingUp className="h-4 w-4" />} title="Current Base Market Mechanics">
                <p className="text-foreground font-medium">
                  This section describes one optional feature, not BuilderScout's core intelligence product: the current Base market uses a shared pool and its own market score.
                </p>
                <p>
                  In that Base market, locking SCOUT on a builder creates conviction units according to the market score ratio. The formulas below describe the market contract's accounting model; they do not describe BQI or Talent Radar and do not predict returns:
                </p>

                <Formula tex={"\\text{scoreRatio} = \\max\\!\\left(0.01,\\;\\frac{\\text{normalizedScore}}{100}\\right)"} />
                <Formula tex={"\\text{units} = \\frac{\\text{amountToPool}}{\\text{scoreRatio}}"} />

                <p>
                  A higher market score ratio changes the unit calculation and pool allocation. This is a market mechanism, not a measure of a builder's worth or future success.
                </p>
                <p>
                  When the market score changes, the pool allocation is recalculated across market participants:
                </p>

                <Formula tex={"\\text{totalCV} = \\sum_{i}\\;\\text{units}_i \\times \\text{scoreRatio}_i"} />
                <Formula tex={"\\text{builderShare}_i = \\frac{\\text{units}_i \\times \\text{scoreRatio}_i}{\\text{totalCV}} \\times \\text{pool}"} />
                <Formula tex={"\\text{sharePrice}_i = \\frac{\\text{builderShare}_i}{\\text{totalShares}_i}"} />

                <p>
                  The pool model reallocates value among market positions. Units and their displayed value can move differently; fees, score updates, and pool composition affect outcomes. Losses are possible.
                </p>

                <div className="border border-foreground/10 p-6 space-y-4 font-mono text-sm" data-testid="diagram-wp-global-pool">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">Base Market Mechanics</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <p className="text-emerald-500 font-medium">Lock $SCOUT</p>
                      <p className="text-muted-foreground text-xs">1% builder fee → builder wallet</p>
                      <p className="text-muted-foreground text-xs">99% → global pool</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-foreground font-medium">Score Redistribution</p>
                      <p className="text-muted-foreground text-xs">Allocation follows the market formula</p>
                      <p className="text-muted-foreground text-xs">Not a builder-quality guarantee</p>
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
                  All positions in this Base market share its pool mechanics. A formula does not remove contract, liquidity, market, or model risk. Past score changes do not guarantee gains, and users can lose SCOUT value.
                </p>

                <div className="border border-foreground/10 p-6 space-y-5 font-mono text-sm" data-testid="diagram-wp-worked-example">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Illustrative Example — Not a Return Forecast</p>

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
                    <p className="italic mt-2">Illustrative accounting only; fees and actual contract behavior affect realized results.</p>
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
                      This simplified example isolates a score-ratio change. It excludes fees, timing, all other contract conditions, and market risk; it is not a profit forecast.
                    </p>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="score-boosts" icon={<Zap className="h-4 w-4" />} title="Base Market Score Inputs">
                <p className="text-foreground font-medium">
                  Market participation and a builder's SCOUT holdings are not inputs to BQI or Talent Radar.
                </p>
                <p>
                  The Base market maintains a separate market score for its own pool allocation. Its current calculation includes market activity and BuilderScout intelligence inputs, as documented in the live market interface. That market score does not feed back into discovery rankings.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="diagram-wp-market-score-boundary">
                  <div className="border border-foreground/10 p-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-primary mb-2">Builder intelligence</p>
                    <p className="text-sm text-muted-foreground">BQI and Talent Radar use builder evidence and measured progress. They do not reward token ownership or locking activity.</p>
                  </div>
                  <div className="border border-foreground/10 p-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-sky-300 mb-2">Base market</p>
                    <p className="text-sm text-muted-foreground">The market score is an operational allocation input for that market only. It is not a forecast or a quality verdict.</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Market weighting and transaction behavior can change independently of the intelligence models. Consult the live market interface and contract references for current market details.
                </p>
              </SectionAnchor>

              <SectionAnchor id="tokenomics" icon={<BarChart3 className="h-4 w-4" />} title="Base Market Fees">
                <p className="text-foreground font-medium">
                  These fee descriptions apply only to BuilderScout's current Base market implementation. They do not define total SCOUT supply across networks.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border border-foreground/10" data-testid="diagram-wp-fees">
                  <div className="p-6 border-b md:border-b-0 md:border-r border-foreground/10">
                    <div className="flex items-center gap-2 mb-3">
                      <Lock className="h-4 w-4 text-emerald-500" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500">Builder Fee</span>
                    </div>
                    <p className="text-3xl font-bold text-foreground mb-2">1%</p>
                    <p className="text-sm text-muted-foreground">
                      The current Base market routes this fee to the builder wallet when a lock is completed. Actual builder income depends on market activity and transaction completion.
                    </p>
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-2 mb-3">
                      <Flame className="h-4 w-4 text-orange-500" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-orange-500">Burn Rate</span>
                    </div>
                    <p className="text-3xl font-bold text-foreground mb-2">1%</p>
                    <p className="text-sm text-muted-foreground">
                      The current Base market burns this portion on unlock. This statement is limited to that contract; it does not establish aggregate supply changes across Solana, Base, and Celo or guarantee any price effect.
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
                      <span className="text-orange-500">1% → Base market burn</span>
                    </div>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="flywheel" icon={<TrendingUp className="h-4 w-4" />} title="Market Risks & Limits">
                <p className="text-foreground font-medium">
                  Market incentives can support builders, but they do not make the market self-correcting or guarantee that holders benefit.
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
                        <p className="text-muted-foreground">Market activity may create a fee flow; it does not certify work quality</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-500 font-mono mt-0.5">4.</span>
                        <p className="text-muted-foreground">Market prices and allocations can move in either direction</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-emerald-500 font-mono mt-0.5">5.</span>
                        <p className="text-muted-foreground">Builder fees vary with completed market activity</p>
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
                        <p className="text-muted-foreground">The Base market burns its stated unlock fee</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">3.</span>
                        <p className="text-muted-foreground">This does not define total supply across networks</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">4.</span>
                        <p className="text-muted-foreground">A burn does not guarantee a higher price or holder benefit</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-orange-500 font-mono mt-0.5">5.</span>
                        <p className="text-muted-foreground">Participants can still lose value or be unable to exit as expected</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border border-foreground/10 p-6" data-testid="card-wp-net-effect">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Net Effect</p>
                  <p className="text-sm text-muted-foreground">
                    The Base market is optional and carries smart-contract, liquidity, market, and model risk. A fee paid to a builder is not guaranteed income; a burn does not guarantee appreciation. SCOUT deployments on different networks have separate contract state, and this market does not aggregate or bridge them.
                  </p>
                </div>
              </SectionAnchor>

              <SectionAnchor id="builder-alignment" icon={<Users className="h-4 w-4" />} title="Builder & Backer Roles">
                <p className="text-foreground font-medium">
                  The intelligence product and the optional Base market serve different roles and carry different risks.
                </p>
                <p>
                  BuilderScout's core value is evidence organization and builder discovery. A separate Base market lets participants express market conviction. That activity may generate a fee for a builder under the current market rules, but it is not a reliable or guaranteed source of income.
                </p>
                <p>
                  Market participation is not a performance review. Builder progress is assessed through available public evidence, while the market score is used only by the Base market and should not be treated as a builder-quality signal.
                </p>

                <div className="border border-foreground/10 p-6 space-y-4" data-testid="diagram-wp-income">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Builder Income Sources</p>
                  <div className="space-y-3 font-mono text-sm">
                    <div className="flex items-start gap-3">
                      <span className="text-emerald-500 font-medium shrink-0">Conviction Fees</span>
                      <p className="text-muted-foreground">A fee may be routed on completed Base market locks under current market rules.</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="text-foreground font-medium shrink-0">Market allocation</span>
                      <p className="text-muted-foreground">Market share changes reflect the separate market formula, not verified builder quality.</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="text-muted-foreground/70 font-medium shrink-0">No guarantee</span>
                      <p className="text-muted-foreground">Market activity, fees, liquidity, and user outcomes can vary; there is no promised income or return.</p>
                    </div>
                  </div>
                </div>

                <p className="text-foreground font-medium">
                  Market participation is optional and is not required to use BuilderScout's research features.
                </p>
                <p>
                  Anyone choosing to participate should assess the contract, fees, liquidity, and token-network distinction independently. A ranking, forecast, or market score cannot establish future results.
                </p>

                <div className="border border-foreground/10 p-6 space-y-4" data-testid="diagram-wp-backer-value">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">What Each Side Gets</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 font-mono text-sm">
                    <div className="space-y-3">
                      <p className="text-emerald-500 font-medium">What builders get</p>
                      <div className="space-y-2 text-xs text-muted-foreground">
                        <p>Possible Base market fee flow under current contract rules</p>
                        <p>Market allocation is separate from BQI and Talent Radar</p>
                        <p>No guaranteed income, price, or liquidity outcome</p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <p className="text-primary font-medium">What backers get</p>
                      <div className="space-y-2 text-xs text-muted-foreground">
                        <p>Optional exposure to a market position whose value can rise or fall</p>
                        <p>Market activity can affect market allocation, not discovery rankings</p>
                        <p>Fees, timing, pool changes, and contract behavior affect outcomes</p>
                      </div>
                    </div>
                  </div>
                </div>

                <p>
                  BuilderScout does not promise that builder progress will translate into market gains, or that market demand reflects durable progress. Keep research outputs and market decisions separate.
                </p>
              </SectionAnchor>

              <SectionAnchor id="analytics" icon={<BarChart3 className="h-4 w-4" />} title="Data, Models & Evaluation">
                <p className="text-foreground font-medium">
                  BuilderScout's intelligence pipeline is separate from the Base market and is designed to make evidence, coverage, and model status inspectable.
                </p>
                <p>
                  The active Base market uses a distinct score for its own pricing and pool allocation. Its current formula blends 55% conviction share with 45% relative Builder Intelligence Score, applies bounded market-activity and builder-SCOUT-balance boosts, and normalizes across market participants. These market inputs do not alter BQI or Talent Radar.
                </p>
                <div className="rounded border border-foreground/10 bg-foreground/[0.02] p-3 text-xs text-muted-foreground" data-testid="box-live-market-formula">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] mb-1 text-foreground/75">Active market formula · Base only</p>
                  <p>Raw score = 0.55 × (conviction share + market lock-activity boost) + 0.45 × (relative BIS + Base-market builder SCOUT-balance boost). The raw scores are normalized across this market only.</p>
                </div>
                <p>
                  Builder Quality Index (BQI) summarizes available evidence with coverage-aware scoring. Talent Radar ranks builders relative to the observed population using strength and time-series signals. Neither is a probability of future success, and neither includes SCOUT balances or market activity.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" data-testid="cards-wp-active-models">
                  <div className="border border-foreground/10 p-4">
                    <h3 className="font-mono text-xs uppercase tracking-wider text-emerald-300 mb-2">BQI</h3>
                    <p className="text-sm text-muted-foreground">Evidence-weighted builder profile score. Missing signals and uneven source coverage should be read alongside the score.</p>
                  </div>
                  <div className="border border-foreground/10 p-4">
                    <h3 className="font-mono text-xs uppercase tracking-wider text-sky-300 mb-2">Talent Radar</h3>
                    <p className="text-sm text-muted-foreground">Relative discovery ranking across the observed builder population—not a success label or a market score.</p>
                  </div>
                  <div className="border border-foreground/10 p-4">
                    <h3 className="font-mono text-xs uppercase tracking-wider text-violet-300 mb-2">Trajectory research</h3>
                    <p className="text-sm text-muted-foreground">A separate 30-day activity-growth forecast is experimental and appears only when a candidate passes temporal validation and promotion gates.</p>
                  </div>
                </div>
                <p>
                  The forecast target is change in observable cross-source activity, not builder success, investment return, or token price. Evaluation uses time-separated data and should report sample size, coverage, and error. A forecast may be unavailable when evidence is insufficient. See the live <a href="/developers" className="text-primary hover:underline">API &amp; Models page</a> for active versions, lineage, and current evaluation status.
                </p>
                <p className="rounded border border-amber-300/15 bg-amber-300/[0.03] p-3 text-xs text-muted-foreground">
                  Avoid relying on static weight tables: the live model registry is the source of truth for active versions and calibration. The historical design notes below are archived and are not production specifications.
                </p>

                <details className="group rounded border border-foreground/10 p-4" data-testid="details-wp-legacy-models">
                  <summary className="cursor-pointer font-mono text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground">
                    Show archived model designs (not current production weights)
                  </summary>
                  <div className="space-y-6 pt-5">
                  <div className="border border-foreground/10 p-5" data-testid="card-wp-talent-radar">
                    <h4 className="font-mono text-sm font-medium text-foreground mb-3">Talent Radar</h4>
                    <p className="text-sm text-muted-foreground mb-3">
                      Legacy materials described a 0–100 score from strength, trajectory, early-signal, and consistency components. The current Talent Radar output is a ranking assessment, not a success-probability model. These old weights and descriptions are retained only as historical documentation:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                      <div className="border border-foreground/5 p-3" data-testid="card-wp-radar-strength">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-500 mb-1">Legacy Strength (30%)</p>
                        <p className="text-xs text-muted-foreground">
                          Raw capability right now — GitHub contributions, stars, onchain contracts deployed, contract transactions, and Farcaster followers. Each metric is measured against growth targets calibrated to the builder's age in the system. Exceeding 200% of target means maximum credit.
                        </p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="card-wp-radar-trajectory">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-blue-500 mb-1">Legacy Trajectory Momentum (30%)</p>
                        <p className="text-xs text-muted-foreground">
                          Rate of change across metrics over time — are they accelerating or plateauing? Computed as the daily growth rate normalized against expected velocity. A builder whose GitHub contributions are growing 3x faster than average gets a high trajectory score even if absolute numbers are still modest.
                        </p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="card-wp-radar-early">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-orange-500 mb-1">Legacy Early Signal Score (25%)</p>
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
                </details>
              </SectionAnchor>

              <SectionAnchor id="index" icon={<Coins className="h-4 w-4" />} title="SCOUT Networks">
                <p className="text-foreground font-medium">
                  SCOUT is present on Solana, Base, and Celo. BuilderScout's current market uses a separate Base contract.
                </p>
                <p>
                  Do not treat SCOUT as an index of builders or assume that activity, liquidity, governance, or supply on one network automatically applies to another. No builder project token launch or revenue-sharing relationship is implied by a SCOUT address.
                </p>
                <div className="border border-primary/20 bg-primary/[0.03] p-5" data-testid="card-wp-scout-ca">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary mb-2">Verified address references</p>
                  <p className="text-sm text-muted-foreground">
                    Use the <a href="/migration" className="text-primary hover:underline">SCOUT Networks page</a> for the current project token addresses and the distinct Base market contract. Verify network and address before any transaction.
                  </p>
                </div>
              </SectionAnchor>

              <SectionAnchor id="builder-codes" icon={<GitBranch className="h-4 w-4" />} title="Evidence Lineage">
                <p className="text-foreground font-medium">
                  A score is only useful when people can understand which evidence supports it and where that evidence came from.
                </p>
                <p>
                  BuilderScout records source identity, collection status, observation times, and feature values for model analysis. Provider connections are optional, and a Talent Protocol account is not required to register or use the platform.
                </p>
                <p>
                  Identity links are not all equally certain. Declared handles, verified links, source errors, stale observations, and missing values should be interpreted separately. The public API and read-only MCP expose only the records and fields documented on the developer page.
                </p>

                <div className="border border-foreground/10 p-6 space-y-3" data-testid="diagram-wp-codes">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Evidence Record</p>
                  <div className="font-mono text-sm space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Identity</span>
                      <span className="text-muted-foreground">→ Which account or wallet was linked</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Source</span>
                      <span className="text-muted-foreground">→ Where the observation originated</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Time</span>
                      <span className="text-muted-foreground">→ When it was observed and refreshed</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-primary">Coverage</span>
                      <span className="text-muted-foreground">→ What is available, missing, or stale</span>
                    </div>
                  </div>
                </div>
              </SectionAnchor>

              <SectionAnchor id="governance" icon={<Vote className="h-4 w-4" />} title="Scope & Limitations">
                <p className="text-foreground font-medium">
                  BuilderScout is a research and discovery system; this document does not promise governance features, market returns, or universal data coverage.
                </p>
                <p>
                  Public platforms change their APIs, data can be incomplete or inaccurate, and identity matches can be wrong. Rankings depend on the observed population and available evidence, so scores are not directly comparable across every context or time period.
                </p>
                <p>
                  Forecasts are limited to the explicit target and evaluation window shown in the model registry. They do not measure a builder's intrinsic worth, guarantee progress, or forecast market performance. The Base market is an optional, separate feature and carries independent contract and liquidity risk.
                </p>

                <div className="border border-dashed border-foreground/10 p-6" data-testid="card-wp-roadmap">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-3">What this paper does not claim</p>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>• A builder must hold SCOUT or connect a paid reputation provider</p>
                    <p>• The current market operates on Solana or Celo</p>
                    <p>• Rankings are success probabilities or investment advice</p>
                    <p>• A burn, fee, or score increase guarantees appreciation or income</p>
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
