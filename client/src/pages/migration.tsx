import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Info } from "lucide-react";
import { PublicFooter, PublicNav } from "@/components/public-nav";
import { usePageMeta } from "@/hooks/use-page-meta";
import {
  LEGACY_SCOUT_BASE_DEPOSIT_WALLET,
  LEGACY_SCOUT_BASE_TOKEN,
  NEW_SCOUT_SOLANA_MINT,
  SCOUT_EXPLORERS,
  copyAddressToClipboard,
} from "@/lib/scout-migration";

function CopyAddress({ address, label }: { address: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await copyAddressToClipboard(address);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    window.setTimeout(() => setStatus("idle"), 1800);
  }

  return (
    <div className="mt-3 rounded-lg border border-foreground/10 bg-background/70 p-3">
      <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <code className="mt-2 block break-all font-mono text-xs leading-5 text-foreground">{address}</code>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-foreground/15 px-2.5 text-[11px] hover:bg-foreground/5"
        >
          {status === "copied" ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
          {status === "copied" ? "Copied" : "Copy address"}
        </button>
        <span role="status" aria-live="polite" className="text-[10px] text-muted-foreground">
          {status === "failed" ? "Clipboard unavailable; select and copy the address above." : ""}
        </span>
      </div>
    </div>
  );
}

const milestones = [
  {
    title: "Snapshot",
    status: "Time announced: November 9, 2026 at 09:00 UTC. Snapshot completion is not confirmed from live records here.",
    detail: "The project brief says qualifying locked builder-market positions are included. Holders of those locked positions do not need to withdraw or send them separately.",
    source: "Project-supplied timing and eligibility",
  },
  {
    title: "Legacy deposits",
    status: "The project states that legacy deposits are open to the Base wallet shown below.",
    detail: "A deposit registers a pending claim; it is not an instant swap. Confirm the current instructions through an official project channel before sending.",
    source: "Project-supplied instructions",
  },
  {
    title: "New token launch",
    status: "A public Raydium pair for the Solana mint was observed.",
    detail: "This verifies a public market listing, not that migration claims, bridging, or distributions are operating.",
    source: "Public pair checked November 9, 2026 at 22:33 UTC",
  },
  {
    title: "Graduation",
    status: "Not yet confirmed.",
    detail: "No completion date or graduation status is asserted on this page.",
    source: "No verified status available",
  },
  {
    title: "Base/Celo bridging",
    status: "Not yet confirmed.",
    detail: "The required bridging infrastructure and its completion status have not been verified here.",
    source: "No verified status available",
  },
  {
    title: "Replacement-token distributions",
    status: "Not yet confirmed.",
    detail: "The project describes releases over up to 12 weeks with a non-linear schedule after graduation and required bridging. The event that starts that period and the detailed schedule are unpublished. FCFS concerns processing order, not a reduction in an eligible holder’s stated entitlement.",
    source: "Project-supplied plan; start event and schedule pending",
  },
];

function MilestoneCard({ index, title, status, detail, source }: {
  index: number; title: string; status: string; detail: string; source: string;
}) {
  return (
    <article className="relative rounded-xl border border-foreground/10 bg-card/30 p-5">
      <span className="absolute -left-[1.65rem] top-5 flex h-6 w-6 items-center justify-center rounded-full border border-foreground/15 bg-background font-mono text-[10px] text-muted-foreground">
        {index}
      </span>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-2 text-sm font-medium text-foreground/90">{status}</p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
      <p className="mt-3 font-mono text-[9px] uppercase tracking-wider text-muted-foreground/60">{source}</p>
    </article>
  );
}

export default function MigrationPage() {
  usePageMeta({
    title: "SCOUT Migration — Solana and Legacy Base | BuilderScout",
    description: "See the project-stated transition steps for new Solana SCOUT and legacy Base holders. Unconfirmed migration milestones are labeled clearly.",
    ogTitle: "SCOUT Migration — BuilderScout",
    ogDescription: "New SCOUT on Solana, legacy SCOUT on Base, and the project-stated transition steps for holders.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav currentPage="Migration" />
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-24 sm:px-6">
        <a href="/" className="mb-8 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> BuilderScout
        </a>

        <header className="max-w-3xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-300">Token transition</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">New SCOUT on Solana. Legacy SCOUT remains on Base.</h1>
          <p className="mt-5 text-sm leading-6 text-muted-foreground">
            This page separates the new token identity from the existing Base market and summarizes the project-stated route for legacy holders. Depositing registers a pending claim; it is not an instant swap. No wallet connection is needed to read these instructions.
          </p>
        </header>

        <section className="mt-9 grid gap-4 md:grid-cols-2" aria-label="SCOUT token identities">
          <article className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.04] p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">SCOUT · Solana · New token</p>
                <h2 className="mt-2 text-lg font-semibold">New SCOUT</h2>
              </div>
              <span className="rounded-full border border-emerald-300/20 px-2 py-1 font-mono text-[9px] uppercase text-emerald-200">Solana</span>
            </div>
            <CopyAddress address={NEW_SCOUT_SOLANA_MINT} label="Solana mint address" />
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              <a href={SCOUT_EXPLORERS.newSolanaToken} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-300 hover:underline">
                Inspect token on Solscan <ExternalLink className="h-3 w-3" />
              </a>
              <a href={SCOUT_EXPLORERS.newSolanaMarket} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                View observed Raydium pair <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
              Project-confirmed launch via Raydium LaunchLab. The public pair was observed at the check time above. No trade or swap action is initiated from this page.
            </p>
          </article>

          <article className="rounded-xl border border-foreground/10 bg-card/30 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Legacy SCOUT · Base</p>
                <h2 className="mt-2 text-lg font-semibold">Existing token and market</h2>
              </div>
              <span className="rounded-full border border-foreground/10 px-2 py-1 font-mono text-[9px] uppercase text-muted-foreground">Base · ERC-20</span>
            </div>
            <CopyAddress address={LEGACY_SCOUT_BASE_TOKEN} label="Legacy Base token contract" />
            <a href={SCOUT_EXPLORERS.legacyBaseToken} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              Inspect legacy token on BaseScan <ExternalLink className="h-3 w-3" />
            </a>
            <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
              The existing market, accounts, balances, deposits, withdrawals, and historical records remain tied to legacy Base SCOUT. The new Solana token is not wired into those actions.
            </p>
          </article>
        </section>

        <section className="mt-10" aria-labelledby="migration-sequence">
          <div className="mb-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-violet-300">Transition sequence</p>
            <h2 id="migration-sequence" className="mt-2 text-2xl font-semibold">What happens, and what is still unconfirmed</h2>
          </div>
          <ol className="ml-3 space-y-3 border-l border-foreground/10 pl-6">
            {milestones.map((item, index) => <li key={item.title}><MilestoneCard index={index + 1} {...item} /></li>)}
          </ol>
        </section>

        <section className="mt-10 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-xl border border-foreground/10 p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-sky-300" />
              <h2 className="text-base font-semibold">What the stated exchange means</h2>
            </div>
            <ul className="mt-4 space-y-3 text-xs leading-5 text-muted-foreground">
              <li>Eligible wallet holders are expected to surrender legacy SCOUT to register a claim, according to the project brief.</li>
              <li>The intended exchange is one eligible legacy SCOUT for one new SCOUT by token quantity. It is not a promise of equal market value.</li>
              <li>Qualifying locked builder-market positions at the stated snapshot are included; the brief says those holders do not need to withdraw or transfer those positions separately.</li>
              <li>Wallet balances, locked positions, and campaign credits are separate. Existing 100K-SCOUT campaign credits are not automatically classified as migration-eligible.</li>
            </ul>
            <p className="mt-4 border-t border-foreground/10 pt-4 text-[10px] leading-4 text-muted-foreground">
              The eligibility and exchange terms above are project-supplied. No claim checker, balance lookup, transaction, or distribution backend is available on this page.
            </p>
          </div>

          <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.03] p-5 sm:p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200">Legacy deposit destination</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Project-stated Base deposit wallet. Verify the current official instructions before transferring; transfers may be irreversible.</p>
            <CopyAddress address={LEGACY_SCOUT_BASE_DEPOSIT_WALLET} label="Legacy exchange deposit wallet · Base" />
            <a href={SCOUT_EXPLORERS.legacyBaseDepositWallet} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-amber-200 hover:underline">
              Inspect deposit wallet on BaseScan <ExternalLink className="h-3 w-3" />
            </a>
            <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
              This address is a deposit wallet, not the legacy token contract and not the new Solana mint. This site does not request or submit a deposit.
            </p>
          </div>
        </section>

        <section className="mt-8 rounded-xl border border-violet-300/15 bg-violet-300/[0.025] p-5 sm:p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-violet-200">Proposed economics · not verified as deployed</p>
          <h2 className="mt-2 text-base font-semibold">Separate proposed reserves from live settings</h2>
          <div className="mt-3 grid gap-4 text-xs leading-5 text-muted-foreground md:grid-cols-2">
            <div>
              <p>
                The project has described a reserve intended for legacy-holder distributions, ZENO purchases, and SCOUT/ZENO liquidity—not simply personal team compensation. Previous messaging referred to up to 30% of supply, but the deployed allocation, beneficiaries, cliff, and unlock configuration have not been verified here.
              </p>
              <p className="mt-3">The launchpad reserve unlock schedule is separate from the holder-distribution schedule. Exact deployed settings remain awaiting confirmation.</p>
            </div>
            <div>
              <p>
                SCOUT/ZENO liquidity, a proposed 1% pool fee, community treasury, and AI-assisted allocation remain plans until each is implemented and verified. Total pool fees are not the same as revenue received by a treasury.
              </p>
              <p className="mt-3">No redeemable index-fund structure, automatic revenue right, or live treasury allocation is claimed.</p>
            </div>
          </div>
        </section>

        <aside className="mt-8 rounded-xl border border-foreground/10 p-5">
          <h2 className="text-sm font-semibold">Details still awaiting confirmation</h2>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Graduation, the Base/Celo bridge, distribution start event, exact release schedule, and operational reserve allocations have not been verified here. No completion dates, percentages, countdown, market value, or personal eligibility status are inferred.
          </p>
          <a href="/faq" className="mt-4 inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline">
            Read the FAQ <ArrowRight className="h-3 w-3" />
          </a>
        </aside>
      </main>
      <PublicFooter />
    </div>
  );
}
