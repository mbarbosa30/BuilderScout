import { useState } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";

const FAQ_ITEMS = [
  {
    q: "What is $SCOUT?",
    a: "Legacy SCOUT on Base (ERC-20) powers the existing BuilderScout conviction market. A separate new SCOUT token is on Solana; the migration page explains the project-stated transition and which milestones remain unconfirmed.",
  },
  {
    q: "How does the conviction market work?",
    a: "In the legacy Base market, locked SCOUT backs positions in a shared pool. When you lock on a builder, you receive conviction units priced using that builder's market score ratio. As market scores and pool shares change, the value of a position can rise or fall. This is not a guaranteed return.",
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
    a: "When the legacy market score changes, pool shares and conviction-unit prices can change. Your unit count stays the same, but its market value may rise or fall. This market activity is distinct from current BQI and Talent Radar assessments.",
  },
  {
    q: "What is the score ratio?",
    a: "The legacy market uses a builder's normalized market score divided by 100, with a minimum of 0.01, to price conviction units. For example, a normalized market score of 80 gives a score ratio of 0.80. This is a market-pricing input, not a success probability.",
  },
  {
    q: "What are the fees?",
    a: "In the existing Base market, a 1% fee on each lock goes to the builder and 1% of returned SCOUT is burned on each unlock. Market price changes also affect your outcome, so fees do not imply a fixed break-even threshold.",
  },
  {
    q: "Is this a zero-sum game?",
    a: "The legacy market redistributes pool share as market scores change, less fees and burns. A builder position can gain or lose value; past score movement does not guarantee future results.",
  },
  {
    q: "What is the burn and why does it matter?",
    a: "In the legacy Base market, 1% of returned SCOUT is burned on unlock. This describes the existing Base market mechanic only; it does not describe the new Solana token's supply or distribution.",
  },
  {
    q: "How is a builder's score calculated?",
    a: "BQI is a weighted score and Talent Radar is a relative trajectory ranking. The legacy market also has its own normalized score and conviction data for pricing positions. These are distinct measures; current builder assessments are not calibrated probabilities of success.",
  },
  {
    q: "How often do scores update?",
    a: "Builder assessments update as source data and scheduled scoring runs change. Legacy market prices update through their own scoring and market activity. Snapshot history can show recorded changes over time.",
  },
  {
    q: "What is graduation?",
    a: "Graduation has been described as a future builder-token launch path. Current graduation and liquidity milestones are not confirmed here. It is separate from the new Solana SCOUT migration; see the migration page for status.",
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
    a: "In the legacy Base market, the builder receives a 1% fee from each lock on them. Any additional revenue from future token launches or DEX fees depends on separate launches and is not guaranteed.",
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
    a: "Locking affects legacy Base market positions and conviction data. It does not directly change current BQI or Talent Radar scores; market popularity should not be read as builder quality.",
  },
  {
    q: "Does holding $SCOUT help a builder's score?",
    a: "No. Holding either token does not directly change current BQI or Talent Radar. Legacy market balances and current builder assessments are separate.",
  },
  {
    q: "Was $SCOUT a fair launch?",
    a: "The project has previously described legacy SCOUT as a fair launch. This FAQ does not independently verify historical allocations or current liquidity status. The new Solana token is separate; consult official project information before making a transaction.",
  },
  {
    q: "How do I get started?",
    a: "Public pages do not require a wallet. To use existing market features, connect a wallet on Base, review the legacy market terms, and explore builders. Any market position can lose value.",
  },
  {
    q: "What wallet do I need?",
    a: "A wallet that supports Base is needed only for features that require a wallet, such as legacy market transactions. The new SCOUT token is on Solana and is separate. Check the migration page and official instructions before transferring tokens.",
  },
  {
    q: "Where can I see the new Solana SCOUT address?",
    a: "The migration page lists the project-supplied Solana mint and public explorer links, separately from the legacy Base token contract and deposit wallet.",
  },
  {
    q: "Are the migration snapshot and distributions complete?",
    a: "The migration page distinguishes project-stated dates and terms from milestones that are not yet confirmed. It does not show a personal eligibility checker or claim status.",
  },
  {
    q: "Does a 1:1 migration mean equal market value?",
    a: "No. The project-stated ratio is by token quantity only; it does not guarantee equal market value. Check the current official instructions before taking action.",
  },
  {
    q: "Are campaign credits automatically eligible for migration?",
    a: "No eligibility is inferred here. Campaign credits, wallet balances, and locked market positions are distinct; consult the migration page and current official instructions.",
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
    title: "FAQ — BuilderScout Market and SCOUT Migration",
    description: "How the legacy Base conviction market works, how current builder scores differ from market activity, and where to find new Solana SCOUT migration information.",
    ogTitle: "FAQ — BuilderScout Market and SCOUT Migration",
    ogDescription: "Market mechanics for legacy Base SCOUT, builder score limits, and the separate Solana SCOUT transition.",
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
              Everything you need<br />
              <span className="text-muted-foreground">to know about $SCOUT</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed" data-testid="text-faq-subtitle">
              How the conviction market works, what the fees are, how builders earn, and what makes this different.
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
              <a href="/migration" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-faq-cta-migration">SCOUT Migration</a>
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
