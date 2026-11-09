import { useState } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";

const FAQ_ITEMS = [
  {
    q: "What does BuilderScout do?",
    a: "BuilderScout helps people discover builders earlier, examine public evidence of their work, and follow recorded progress over time. A score or ranking is one signal to inspect, not a guarantee of future success.",
  },
  {
    q: "What do BQI and Talent Radar mean?",
    a: "BQI is a weighted multi-signal score. Talent Radar is a ranked assessment of current strength, trajectory momentum, early signals, and consistency. Neither is a calibrated probability of success; missing evidence is not automatically a negative signal.",
  },
  {
    q: "Are the current scores trained on future outcomes?",
    a: "The active BQI uses weighted scoring with proxy-calibrated weights, not training on the prospective 30-day target. Talent Radar is a ranking, not a probability model. Any future-outcome model remains research-only until it passes the published evaluation gates. See API & Models for live status and limitations.",
  },
  {
    q: "What is the new SCOUT token?",
    a: "The new SCOUT token is on Solana. It is separate from legacy SCOUT on Base. The migration page shows the project-supplied mint, public explorer links, and which transition milestones are still unconfirmed.",
  },
  {
    q: "What is legacy SCOUT on Base?",
    a: "Legacy SCOUT is the existing Base ERC-20 used by the legacy market and its associated balance, deposit, withdrawal, and historical-record features. Those features remain on Base; the new Solana token is not wired into them.",
  },
  {
    q: "What are the stated migration steps?",
    a: "The project describes a snapshot, legacy deposits, the new Solana launch, graduation, Base/Celo bridging, and replacement-token distributions. The snapshot time and eligibility terms are project-supplied; graduation, bridge completion, and distributions are marked not yet confirmed unless verified status is published.",
  },
  {
    q: "Do locked positions need to be withdrawn?",
    a: "According to the project-supplied migration terms, qualifying locked builder-market positions at the stated snapshot are included, and holders do not need to withdraw or send those positions separately. Check the migration page and current official instructions before acting.",
  },
  {
    q: "Does one legacy SCOUT equal one new SCOUT?",
    a: "The project states an intended one-for-one exchange by eligible token quantity. That ratio does not promise equal market value. A deposit registers a pending claim; it is not an instant swap. Distribution timing and the event that starts the announced period are not confirmed.",
  },
  {
    q: "Are campaign credits included in migration claims?",
    a: "Not automatically. Campaign credits, wallet balances, and locked positions are separate. The migration page does not classify the existing 100K-SCOUT campaign as eligible, and there is no personal claim checker on the site.",
  },
  {
    q: "Do I need a wallet or Talent Protocol account to browse?",
    a: "No. Public builder intelligence and the API & Models page can be viewed without a wallet. Talent Protocol is optional for signup and login. Wallet access is used only for features that explicitly require it, such as existing Base market transactions.",
  },
  {
    q: "How does BuilderScout connect to Zeno Vision?",
    a: "BuilderScout focuses on builder discovery and domain-specific intelligence; its public data API and read-only MCP are live. The intended wider roles are Offdiagonal for structured evidence, Surprise Intelligence for learning from forecast histories, Zeno’s agent team for research perspectives, and ZENO / Zeno Paradox for the shared coordination layer being developed. These are not claims of live integrations. SCOUT and ZENO are different tokens.",
  },
  {
    q: "Where can developers inspect the data and models?",
    a: "The Developers page documents the public corpus API, read-only MCP, model registry, evaluation reports, and data limitations. It distinguishes live records from research candidates and does not publish unsupported confidence estimates.",
  },
];

function FaqItem({ q, a, isOpen, onToggle }: { q: string; a: string; isOpen: boolean; onToggle: () => void }) {
  const id = q.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <div className="border-t border-foreground/10" data-testid={`faq-item-${id}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="group flex w-full items-start justify-between gap-4 py-5 text-left"
        data-testid={`button-faq-toggle-${id}`}
      >
        <span className="text-sm font-medium text-foreground group-hover:text-primary">{q}</span>
        <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen && <p className="whitespace-pre-line pb-5 pr-8 text-sm leading-6 text-muted-foreground">{a}</p>}
    </div>
  );
}

export default function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  usePageMeta({
    title: "FAQ — BuilderScout Intelligence and SCOUT Migration",
    description: "Understand BuilderScout’s public builder evidence, scores and model limits, the new Solana SCOUT token, and the legacy Base transition.",
    ogTitle: "BuilderScout FAQ — Intelligence and SCOUT Migration",
    ogDescription: "Clear answers about builder evidence, model limits, new Solana SCOUT, and legacy Base migration milestones.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav currentPage="FAQ" />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <a href="/" className="mb-8 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> Back to BuilderScout
        </a>
        <div className="mb-9">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Frequently asked questions</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">BuilderScout, clearly explained</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">
            Builder intelligence, the limits of today’s scores, and the separate paths for new Solana SCOUT and legacy Base SCOUT.
          </p>
        </div>
        <div>
          {FAQ_ITEMS.map((item, i) => (
            <FaqItem
              key={item.q}
              q={item.q}
              a={item.a}
              isOpen={openIndex === i}
              onToggle={() => setOpenIndex(openIndex === i ? null : i)}
            />
          ))}
          <div className="border-t border-foreground/10" />
        </div>
        <div className="mt-9 rounded-xl border border-foreground/10 p-5">
          <h2 className="text-base font-semibold">Explore the details</h2>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">Inspect the model evidence, read the migration instructions, or review legacy Base market mechanics.</p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <a href="/migration" className="text-primary hover:underline" data-testid="link-faq-cta-migration">Migration details</a>
            <a href="/developers" className="text-primary hover:underline" data-testid="link-faq-cta-developers">API &amp; Models</a>
            <a href="/whitepaper" className="text-primary hover:underline" data-testid="link-faq-cta-whitepaper">Legacy Base whitepaper</a>
            <a href="/market" className="text-primary hover:underline" data-testid="link-faq-cta-market">Legacy Base market</a>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
