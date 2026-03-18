import { useState } from "react";
import { Sun, Moon, ArrowLeft, ChevronDown, Menu, X } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";

const FAQ_ITEMS = [
  {
    q: "What is $SCOUT?",
    a: "$SCOUT is a builder index token on Base (ERC-20). It powers the BuilderScout conviction market — a single global pool where backers lock $SCOUT on builders they believe in. The token connects every builder in the ecosystem through one shared economy.",
  },
  {
    q: "How does the conviction market work?",
    a: "All locked $SCOUT goes into one global pool. When you lock on a builder, you receive conviction units priced by that builder's score ratio (their normalized score divided by 100). If a builder's score improves relative to others, the value of your conviction units increases. If it drops, the value decreases. It's a zero-sum market — early backers of improving builders profit, while late or wrong backers lose proportionally.",
  },
  {
    q: "What are conviction units?",
    a: "Conviction units represent your share of a builder's portion of the global pool. When you lock $SCOUT, you receive units calculated as: units = amountToPool / scoreRatio. The scoreRatio is the builder's normalized score divided by 100 (minimum 0.01). Builders with higher scores have higher score ratios, so you get fewer units per $SCOUT — but each unit represents a larger slice of the pool.",
  },
  {
    q: "How do I profit from locking $SCOUT?",
    a: "You profit when a builder you backed improves their score relative to other builders. Since the pool is zero-sum, score improvements shift value from declining builders to improving builders. If you locked early on a builder whose score later rises, your conviction units are worth more $SCOUT than you originally locked. The key is identifying builders with upward trajectory before the market catches up.",
  },
  {
    q: "Can I lose money?",
    a: "Yes. The conviction market is zero-sum. When scores are redistributed, value flows from declining builders to improving ones. If the builder you backed drops in score relative to others, your conviction units lose value. You may receive less $SCOUT back than you locked. Additionally, the 1% builder fee on lock and 1% burn on unlock mean you need your builder to outperform just to break even.",
  },
  {
    q: "What happens when a builder's score changes?",
    a: "When scores update, the global pool is redistributed proportionally. Each builder's share of the pool is recalculated based on their new score ratio relative to all other builders. This means value shifts in real-time — builders whose scores improve gain pool share, and builders whose scores decline lose pool share. Your conviction units don't change in quantity, but their value (share price) changes.",
  },
  {
    q: "What is the score ratio?",
    a: "The score ratio is a builder's normalized score divided by 100, with a minimum of 0.01. It determines the price of conviction units. A builder with a normalized score of 80 has a score ratio of 0.80. A higher score ratio means each conviction unit costs more $SCOUT, but represents a proportionally larger claim on the pool.",
  },
  {
    q: "What are the fees?",
    a: "There are two fees. On every lock (buy), a 1% builder fee is deducted and sent directly to the builder's wallet as income. On every unlock (sell), 1% of the returned $SCOUT is permanently burned, reducing total supply. These fees mean you need your position to appreciate by roughly 2% just to break even.",
  },
  {
    q: "Is this a zero-sum game?",
    a: "Yes, the conviction market is zero-sum by design. The total pool is conserved (minus fees and burns). When scores change, value is redistributed — improving builders gain at the expense of declining builders. This is intentional: it rewards skill in identifying quality builders and creates a genuine market signal. Early, correct conviction is rewarded. Late or wrong conviction loses value.",
  },
  {
    q: "What is the burn and why does it matter?",
    a: "When you unlock conviction units, 1% of the $SCOUT returned to you is permanently burned — removed from circulation forever. This makes $SCOUT deflationary. There are no emissions, no inflation, no new tokens minted. Every unlock reduces total supply, which benefits all remaining $SCOUT holders over time.",
  },
  {
    q: "How is a builder's score calculated?",
    a: "Builder scores combine multiple signals: the Builder Intelligence Score (blending Builder Quality Index, Talent Radar predictions, and Talent Protocol reputation), conviction unit share (55% weight), and score growth trends. The BQI classifies builders into archetypes like Shipping Machine or Community Builder based on code output, onchain activity, social engagement, and consistency.",
  },
  {
    q: "How often do scores update?",
    a: "Scores are recalculated periodically based on new data from multiple sources — GitHub activity, onchain deployments, social engagement, and Talent Protocol credentials. When scores update, the global pool automatically redistributes to reflect the new score ratios. Snapshot data is collected to track trajectory over time.",
  },
  {
    q: "What is graduation?",
    a: "Graduation is when a builder who has demonstrated sustained quality launches their own token through Bankr. Graduated builder tokens are paired with $SCOUT in LP pools, creating a direct economic link between every successful builder and the broader $SCOUT ecosystem.",
  },
  {
    q: "What is the Builder Intelligence Score?",
    a: "The Builder Intelligence Score is a composite metric that blends the Builder Quality Index (archetype classification based on multi-dimensional builder evaluation), Talent Radar predictions (AI-powered trajectory analysis), Talent Protocol reputation score, and snapshot-based growth trends. It provides a holistic view of builder quality, trajectory, and market perception.",
  },
  {
    q: "How does the global pool differ from per-builder pools?",
    a: "In the previous model, each builder had an isolated bonding curve pool. The global pool model puts all locked $SCOUT into one shared pool. This enables zero-sum dynamics where score changes redistribute value across all builders simultaneously. It also means the pool has deeper liquidity and more accurate price discovery, since all builders compete in the same market.",
  },
  {
    q: "What is early-mover advantage?",
    a: "When you lock on a builder whose score later improves, you bought conviction units at a lower price. As the builder's share of the global pool grows (from score improvements), your units become worth more. Early backers who correctly identify rising builders profit from the value that shifts away from declining builders. This is the core incentive — do your research, back early, and benefit from being right.",
  },
  {
    q: "How do builders earn income?",
    a: "In the conviction market, builders earn a 1% fee on every lock, which flows directly to the builder's wallet. The more people who lock on a builder, the more income they generate. Graduated builders also earn additional income from DEX swap fees on their Bankr-launched token pairs. This creates a sustainable revenue stream tied to community conviction, not one-time grants.",
  },
  {
    q: "What is the Talent Radar?",
    a: "The Talent Radar is an AI-powered predictive model that analyzes builder trajectory across multiple dimensions — code output, onchain deployments, social growth, and consistency. It identifies high-potential builders before the broader market recognizes them, helping backers make more informed conviction decisions.",
  },
  {
    q: "Does locking activity affect a builder's score?",
    a: "Yes. Builders who attract a larger share of the global pool receive a bounded lock activity boost to their composite score. The boost is proportional to the builder's percentage of the total pool (capped at 10 points). This means popular builders get a slight scoring advantage, but the cap prevents whales from dominating. The boost applies to the conviction component (55% weight) and automatically decreases when SCOUT is unlocked.",
  },
  {
    q: "Does holding $SCOUT help a builder's score?",
    a: "Yes. Builders who hold $SCOUT themselves receive a bounded holdings boost to their composite score (capped at 5 points). The boost uses a logarithmic scale — holding 500 SCOUT gives +0.4, 1,000 gives +0.7, 5,000 gives +2.9, and 10,000+ gives the maximum +5.0. This rewards builders who have skin in the game without allowing massive holdings to dominate the score. The boost applies to the intelligence component (45% weight).",
  },
  {
    q: "Was $SCOUT a fair launch?",
    a: "$SCOUT was launched through Bankr as a community-driven fair launch with locked liquidity on Base. There were no private rounds, no pre-sales, no team allocations, and no insider advantages. Every participant had equal access from day one. The liquidity is permanently locked, ensuring the trading pool cannot be drained — reinforcing the trust and fairness that the conviction market is built on.",
  },
  {
    q: "How do I get started?",
    a: "Connect your wallet (Base network) on the BuilderScout homepage. You'll be signed in via SIWE (Sign-In With Ethereum). Once connected, visit the Market page to explore builders, review their scores and trajectories, and lock $SCOUT on the ones you believe in. We recommend checking builder profiles, Talent Radar predictions, and score trends before making conviction decisions.",
  },
  {
    q: "What wallet do I need?",
    a: "You need an Ethereum-compatible wallet that supports the Base network — such as MetaMask, Coinbase Wallet, or Rainbow. Make sure you have $SCOUT tokens in your wallet on Base to participate in the conviction market. You can acquire $SCOUT on decentralized exchanges like Uniswap on Base.",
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  usePageMeta({
    title: "FAQ — BuilderScout Conviction Market",
    description: "Frequently asked questions about the BuilderScout conviction market on Base. How $SCOUT locking works, conviction units, zero-sum scoring, builder fees, deflationary burn, and how to get started.",
    ogTitle: "FAQ — BuilderScout Conviction Market on Base",
    ogDescription: "Everything you need to know about $SCOUT: conviction locking, zero-sum pool mechanics, builder fees, deflationary burn, score ratios, and early-mover advantage.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <a href="/" className="font-mono text-xs uppercase tracking-[0.2em] font-bold" data-testid="link-faq-home">BuilderScout</a>
            <span className="text-foreground/20 hidden sm:inline">|</span>
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hidden sm:inline" data-testid="text-faq-label">FAQ</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="/market" className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-faq-market">Market</a>
            <a href="/how-it-works" className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-faq-hiw">How It Works</a>
            <a href="/whitepaper" className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors hidden sm:block" data-testid="link-faq-whitepaper">Whitepaper</a>
            <button
              onClick={() => {
                const isDark = document.documentElement.classList.toggle("dark");
                try { localStorage.setItem("theme", isDark ? "dark" : "light"); } catch {}
              }}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Toggle theme"
              data-testid="button-faq-toggle-theme"
            >
              <Sun className="h-4 w-4 hidden dark:block" />
              <Moon className="h-4 w-4 block dark:hidden" />
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors sm:hidden"
              aria-label="Toggle menu"
              data-testid="button-faq-mobile-menu"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-foreground/10 bg-background px-4 py-3 space-y-3" data-testid="nav-faq-mobile-menu">
            <a href="/market" onClick={() => setMobileMenuOpen(false)} className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors py-2">Market</a>
            <a href="/how-it-works" onClick={() => setMobileMenuOpen(false)} className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors py-2">How It Works</a>
            <a href="/whitepaper" onClick={() => setMobileMenuOpen(false)} className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors py-2">Whitepaper</a>
          </div>
        )}
      </nav>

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
              <a href="/market" className="font-mono text-[11px] uppercase tracking-[0.1em] text-primary hover:underline" data-testid="link-faq-cta-market">Enter Market</a>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-foreground/10 py-6" data-testid="footer-faq">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <span>
            BuilderScout by <a href="https://zeno.vision" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-faq-footer-zeno">Zeno</a> &times; <a href="https://talent.app" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-faq-footer-talent">Talent</a> &mdash; {new Date().getFullYear()}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <a href="/whitepaper" className="hover:text-foreground transition-colors" data-testid="link-faq-footer-whitepaper">Whitepaper</a>
            <a href="/how-it-works" className="hover:text-foreground transition-colors" data-testid="link-faq-footer-hiw">How It Works</a>
            <a href="/market" className="hover:text-foreground transition-colors" data-testid="link-faq-footer-market">Market</a>
            <a href="https://x.com/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-faq-footer-x">X</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
