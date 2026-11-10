import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Info } from "lucide-react";
import { PublicFooter, PublicNav } from "@/components/public-nav";
import { usePageMeta } from "@/hooks/use-page-meta";
import {
  BUILDERSCOUT_BASE_MARKET_TOKEN,
  BUILDERSCOUT_BASE_MARKET_TOKEN_EXPLORER,
  SCOUT_CHAIN_ADDRESSES,
  copyAddressToClipboard,
} from "@/lib/scout-networks";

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

export default function MigrationPage() {
  usePageMeta({
    title: "SCOUT Networks — Solana, Base, and Celo | BuilderScout",
    description: "Find the project-provided SCOUT token addresses on Solana, Base, and Celo. BuilderScout's current conviction market remains Base-specific.",
    ogTitle: "SCOUT Networks — BuilderScout",
    ogDescription: "SCOUT contract references across Solana, Base, and Celo, with a clear distinction between token deployments and current BuilderScout features.",
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav currentPage="SCOUT Networks" />
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-24 sm:px-6">
        <a href="/" className="mb-8 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> BuilderScout
        </a>

        <header className="max-w-3xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-300">SCOUT networks</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">SCOUT on Solana, Base, and Celo</h1>
          <p className="mt-5 text-sm leading-6 text-muted-foreground">
            These are the project-provided token addresses for each network. A contract or mint on one chain is not an in-app bridge or proof that balances, liquidity, or token behavior are shared across chains.
          </p>
        </header>

        <section className="mt-9 grid gap-4 md:grid-cols-3" aria-label="SCOUT token addresses">
          {SCOUT_CHAIN_ADDRESSES.map((token) => (
            <article key={token.chain} className="rounded-xl border border-foreground/10 bg-card/30 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">SCOUT · {token.chain}</p>
                  <h2 className="mt-2 text-lg font-semibold">{token.chain}</h2>
                </div>
                <span className="rounded-full border border-foreground/10 px-2 py-1 font-mono text-[9px] uppercase text-muted-foreground">{token.standard}</span>
              </div>
              <CopyAddress address={token.address} label={`${token.chain} SCOUT address`} />
              <a href={token.explorerUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline">
                {token.explorerLabel} <ExternalLink className="h-3 w-3" />
              </a>
            </article>
          ))}
        </section>

        <section className="mt-10 rounded-xl border border-sky-300/20 bg-sky-300/[0.03] p-5 sm:p-6" aria-labelledby="builderscout-base-market">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-sky-200">Current BuilderScout integration</p>
              <h2 id="builderscout-base-market" className="mt-2 text-xl font-semibold">The conviction market runs on Base</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                BuilderScout's current market, account balances, deposits, withdrawals, rewards, and swap use the existing Base market contract shown below. The live public market API reports this 18-decimal contract; it is distinct from the project-provided Base deployment listed above, which has 6 decimals. No transaction target or historical balance has been changed.
              </p>
              <CopyAddress address={BUILDERSCOUT_BASE_MARKET_TOKEN} label="Existing BuilderScout Base market contract" />
              <a href={BUILDERSCOUT_BASE_MARKET_TOKEN_EXPLORER} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-sky-200 hover:underline">
                Inspect current market contract on BaseScan <ExternalLink className="h-3 w-3" />
              </a>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Solana and Celo are listed here for token identification only. BuilderScout does not currently execute market transactions, aggregate balances, or bridge tokens on those networks.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-8 rounded-xl border border-foreground/10 p-5 sm:p-6" aria-labelledby="previous-transition">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Historical project information</p>
          <h2 id="previous-transition" className="mt-2 text-base font-semibold">Earlier transition instructions are not current transaction guidance</h2>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Previous BuilderScout materials described a holder snapshot, Base deposit process, bridge, and token-quantity exchange. Their current status and eligibility have not been verified here. This page does not accept deposits, check claims, or confirm that a bridge or distribution is active. Do not send tokens based on archived instructions.
          </p>
        </section>

        <div className="mt-8 flex flex-wrap gap-4">
          <a href="/market" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            Open the Base market <ArrowRight className="h-3 w-3" />
          </a>
          <a href="/how-it-works" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
            How the market works <ArrowRight className="h-3 w-3" />
          </a>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
