import { useState } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";

const FAQ_ITEMS = [
  {
    q: "What is BuilderScout?",
    a: "BuilderScout is a chain-agnostic builder intelligence product that helps communities discover emerging builders by examining public work, progress, and available signals. BQI and Talent Radar support research; neither predicts success. Its active SCOUT conviction market is a separate Base-specific feature.",
  },
  {
    q: "What is $SCOUT?",
    a: "SCOUT has project-provided token addresses on Solana, Base, and Celo. BuilderScout's current conviction market and swap use a separate existing Base contract; the network page lists all three deployments and explains this distinction.",
  },
  {
    q: "How does the conviction market work?",
    a: "In BuilderScout's current Base market, locked SCOUT backs positions in a shared pool. When you lock on a builder, you receive conviction units priced using that builder's market score ratio. As market scores and pool shares change, the value of a position can rise or fall. This is not a guaranteed return.",
  },
  {
    q: "What are conviction units?",
    a: "Conviction units represent your share of a builder's portion of the global pool. When you lock $SCOUT, you receive units calculated as: units = amountToPool / scoreRatio. The scoreRatio is the builder's normalized score divided by 100 (minimum 0.01). Builders with higher scores have higher score ratios, so you get fewer units per $SCOUT — but each unit represents a larger slice of the pool.",
  },
  {
    q: "How do I profit from locking $SCOUT?",
    a: "There is no guaranteed profit. A position may gain or lose SCOUT as market scores and pool shares change; fees also apply. Builder evidence and scores can inform research, but they do not predict a market return.",
  },
  {
    q: "Can I lose money?",
    a: "Yes. Your position can be worth less SCOUT than you locked, and fees apply: a 1% builder fee on locks and a 1% burn on unlocks. Market prices and outcomes are not guaranteed.",
  },
  {
    q: "What happens when a builder's score changes?",
    a: "When the Base market score changes, pool shares and conviction-unit prices can change. Your unit count stays the same, but its market value may rise or fall. This market activity is distinct from current BQI and Talent Radar assessments.",
  },
  {
    q: "What is the score ratio?",
    a: "BuilderScout's Base market uses a builder's normalized market score divided by 100, with a minimum of 0.01, to price conviction units. For example, a normalized market score of 80 gives a score ratio of 0.80. This is a market-pricing input, not a success probability.",
  },
  {
    q: "What are the fees?",
    a: "In the existing Base market, a 1% fee on each lock goes to the builder and 1% of returned SCOUT is burned on each unlock. Market price changes also affect your outcome, so fees do not imply a fixed break-even threshold.",
  },
  {
    q: "Is this a zero-sum game?",
    a: "The Base market redistributes pool share as market scores change, less fees and burns. A builder position can gain or lose value; past score movement does not guarantee future results.",
  },
  {
    q: "What is the burn and why does it matter?",
    a: "BuilderScout's current Base market burns 1% of returned SCOUT on unlock. This describes that Base market contract only; it does not establish the supply, distribution, or behavior of the Solana or Celo deployments.",
  },
  {
    q: "How is a builder's score calculated?",
    a: "BQI is a weighted score and Talent Radar is a relative trajectory ranking. The Base market also has its own normalized score and conviction data for pricing positions. These are distinct measures; current builder assessments are not calibrated probabilities of success.",
  },
  {
    q: "How often do scores update?",
    a: "Builder assessments update as source data and scheduled scoring runs change. Base market prices update through their own scoring and market activity. Snapshot history can show recorded changes over time.",
  },
  {
    q: "What is graduation?",
    a: "Graduation has been described as a future builder-token launch path. Current graduation and liquidity milestones are not confirmed here. It is separate from the SCOUT token deployments listed on the networks page.",
  },
  {
    q: "What is the Builder Intelligence Score?",
    a: "BIS is a historical composite described in earlier market materials. The current public model status, active BQI and Talent Radar methods, and evaluation limits are documented on the API & Models page.",
  },
  {
    q: "How does the global pool differ from per-builder pools?",
    a: "In the previous model, each builder had an isolated bonding curve pool. The global pool model puts all locked $SCOUT into one shared pool. This enables zero-sum dynamics where score changes redistribute value across all builders simultaneously. It also means the pool has deeper liquidity and more accurate price discovery, since all builders compete in the same market.",
  },
  {
    q: "What is early-mover advantage?",
    a: "A lower entry price may mean more conviction units, but outcomes depend on later market scores and pool shares. Positions can lose value; early participation does not guarantee profit.",
  },
  {
    q: "How do builders earn income?",
    a: "In BuilderScout's current Base market, the builder receives a 1% fee from each lock on them. Any additional revenue from future token launches or DEX fees depends on separate launches and is not guaranteed.",
  },
  {
    q: "What is the Talent Radar?",
    a: "Talent Radar is a relative ranking based on available strength, trajectory, early-signal, and consistency data. It is not a calibrated probability of success or a guarantee that a builder will outperform the market.",
  },
  {
    q: "Do I need Talent Protocol to sign up or log in?",
    a: "No. Talent Protocol is optional. Public pages and account access do not require a Talent Protocol account; a wallet is needed only for features that explicitly require one, such as existing Base market transactions.",
  },
  {
    q: "Where can developers inspect the data and models?",
    a: "The Developers page documents the public data API, read-only MCP, model status, and evaluation limits. It distinguishes current BQI and Talent Radar outputs from research-only future-outcome candidates.",
  },
  {
    q: "Does locking activity affect a builder's score?",
    a: "Locking affects Base market positions and conviction data. It does not directly change current BQI or Talent Radar scores; market popularity should not be read as builder quality.",
  },
  {
    q: "Does holding $SCOUT help a builder's score?",
    a: "No. Holding SCOUT on any listed chain does not directly change current BQI or Talent Radar. Base market balances and current builder assessments are separate.",
  },
  {
    q: "Was $SCOUT a fair launch?",
    a: "Earlier project materials described a Base SCOUT deployment as a fair launch. This FAQ does not independently verify its allocation or current liquidity, and that description does not establish launch terms for the Solana or Celo deployments.",
  },
  {
    q: "How do I get started?",
    a: "Public pages do not require a wallet. To use BuilderScout's current market features, connect a wallet on Base and review the market terms. Any market position can lose value.",
  },
  {
    q: "What wallet do I need?",
    a: "A wallet that supports Base is needed for BuilderScout's current market transactions. The site does not currently execute market actions or aggregate balances on Solana or Celo.",
  },
  {
    q: "Where can I find SCOUT on each chain?",
    a: "The SCOUT Networks page lists the project-provided Solana, Base, and Celo addresses with chain-specific explorer links. BuilderScout's current Base market uses a separate existing Base contract, which is identified there too.",
  },
  {
    q: "Are balances shared across chains?",
    a: "No shared balance, bridge, or cross-chain market action is provided by BuilderScout. The addresses identify chain-specific deployments only.",
  },
  {
    q: "Does a token address confirm a migration?",
    a: "No. A token address identifies a deployment; it does not confirm a bridge, migration, equal value, shared balances, or a claim process. Earlier transition materials are not current transaction guidance.",
  },
  {
    q: "Are campaign credits on a chain?",
    a: "Campaign credits are BuilderScout account records, not an on-chain balance on the Solana, Base, or Celo deployments. They are separate from market positions and wallet holdings.",
  },
];

function FaqItem({ q, a, isOpen, onToggle }: { q: string; a: string; isOpen: boolean; onToggle: () => void }) {
  return (
    <div className="border-t border-foreground/10" data-testid={`faq-item-${q.slice(0, 20).replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`}>
      <button
        onClick={onToggle}
        className="w-full flex items-start justify-between gap-4 py-6 text-left group"
        data-testid={`button-faq-toggle-${q.slice(0, 20).replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`}
      >
        <span className="text-[15px] font-medium text-foreground group-hover:text-primary transition-colors">{q}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 mt-1 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen && (
        <p className="text-sm text-muted-foreground leading-relaxed pb-6 pr-8">{a}</p>
      )}
    </div>
  );
}

export default function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  usePageMeta({
    title: "FAQ — BuilderScout Intelligence and SCOUT",
    description: "Answers about BuilderScout's chain-agnostic builder intelligence, evidence and model limitations, optional data sources, and its separate Base market.",
    ogTitle: "FAQ — BuilderScout Intelligence and SCOUT",
    ogDescription: "Builder discovery, model limits, optional sources, and the separate Base market.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <PublicNav currentPage="FAQ" />

      <main className="pt-14">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24">
          <a href="/" className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors mb-8" data-testid="link-faq-back">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to BuilderScout
          </a>

          <div className="mb-10 sm:mb-12">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary mb-4" data-testid="text-faq-badge">Frequently Asked Questions</p>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.1] mb-6" data-testid="text-faq-title">
              BuilderScout<br />
              <span className="text-muted-foreground">intelligence and SCOUT</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed" data-testid="text-faq-subtitle">
              How public evidence, BQI, and Talent Radar work—and how the separate Base market differs from builder intelligence.
            </p>
          </div>

          <div className="mb-8">
            {FAQ_ITEMS.map((item, i) => (
              <FaqItem
                key={i}
                q={item.q}
                a={item.a}
                isOpen={openIndex === i}
                onToggle={() => setOpenIndex(openIndex === i ? null : i)}
              />
            ))}
            <div className="border-t border-foreground/10" />
          </div>

          <div className="border border-foreground/10 p-6 sm:p-8 text-center" data-testid="card-faq-cta">
            <h3 className="text-lg font-semibold mb-2">Still have questions?</h3>
            <p className="text-sm text-muted-foreground mb-6">Read the full whitepaper or explore the market to see it in action.</p>
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
              <a href="/whitepaper" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-faq-cta-whitepaper">Read Whitepaper</a>
              <span className="text-foreground/20">|</span>
              <a href="/how-it-works" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-faq-cta-hiw">How It Works</a>
              <span className="text-foreground/20">|</span>
              <a href="/migration" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-faq-cta-migration">SCOUT Networks</a>
              <span className="text-foreground/20">|</span>
              <a href="/market" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-faq-cta-market">Enter Market</a>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
