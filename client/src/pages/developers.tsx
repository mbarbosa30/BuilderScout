import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  Check,
  Copy,
  Database,
  GitBranch,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicNav, PublicFooter } from "@/components/public-nav";

const API_ROOT = "/api/corpus/v1";

async function fetchJson(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-md border border-foreground/10 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:border-emerald-400/40 hover:text-foreground"
    >
      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function Endpoint({ method, path, detail }: { method: string; path: string; detail: string }) {
  return (
    <div className="grid gap-2 border-b border-foreground/5 py-4 sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:gap-4">
      <span className="h-fit rounded bg-emerald-400/10 px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-emerald-300">{method}</span>
      <div className="min-w-0">
        <code className="break-all font-mono text-xs text-foreground">{path}</code>
        <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

export default function DevelopersPage() {
  usePageMeta({
    title: "Developer API & Models | BuilderScout",
    description: "Inspect BuilderScout's public data API, read-only MCP, source lineage, active BQI and Talent Radar methods, research forecasts, and evaluation limits.",
  });
  const metaQuery = useQuery({ queryKey: ["developers-corpus-meta"], queryFn: () => fetchJson(`${API_ROOT}/meta`) });
  const manifestQuery = useQuery({ queryKey: ["developers-corpus-manifest"], queryFn: () => fetchJson(`${API_ROOT}/manifest`) });
  const modelsQuery = useQuery({ queryKey: ["developers-corpus-models"], queryFn: () => fetchJson(`${API_ROOT}/models`) });
  const evaluationQuery = useQuery({ queryKey: ["developers-corpus-evaluation"], queryFn: () => fetchJson(`${API_ROOT}/evaluation`) });
  const manifest = manifestQuery.data;
  const evaluation = evaluationQuery.data;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav currentPage="Developers" />
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-24 sm:px-6">
        <div className="mb-12 max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-300">
            <Terminal className="h-3.5 w-3.5" />
            Data, models &amp; agent access
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Build with the evidence.</h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
            Inspect public builder evidence, score history, model status, and research-only forecast records through the REST API or read-only MCP.
            Model claims stay tied to what the recorded data can support.
          </p>
        </div>

        <section className="mb-12 grid gap-3 sm:grid-cols-3" aria-label="Live corpus status">
          <div className="rounded-xl border border-foreground/10 bg-card/40 p-5">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              <Database className="h-3.5 w-3.5" /> Corpus entities
            </div>
            <div className="mt-3 text-3xl font-semibold tabular-nums">
              {manifestQuery.isLoading ? "—" : (manifest?.corpus?.entity_count ?? "Unavailable")}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Public builder aggregates</p>
          </div>
          <div className="rounded-xl border border-foreground/10 bg-card/40 p-5">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              <GitBranch className="h-3.5 w-3.5" /> Recorded point forecasts
            </div>
            <div className="mt-3 text-3xl font-semibold tabular-nums">
              {manifestQuery.isLoading ? "—" : (manifest?.corpus?.forecast_count ?? "Unavailable")}
            </div>
              <p className="mt-1 text-xs text-muted-foreground">
              {manifest?.snapshot?.frozen ? "Frozen snapshot" : "Research records; live corpus is not a frozen release"}
            </p>
          </div>
          <div className="rounded-xl border border-foreground/10 bg-card/40 p-5">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              <Activity className="h-3.5 w-3.5" /> Evaluation
            </div>
            <div className="mt-3 text-lg font-semibold">
              {evaluationQuery.isLoading ? "Loading" : (evaluation?.status?.replaceAll("_", " ") ?? "Unavailable")}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {evaluation?.dataset?.test_pairs ?? 0} held-out pairs · no automatic model promotion
            </p>
          </div>
        </section>

        {(metaQuery.isError || manifestQuery.isError || modelsQuery.isError || evaluationQuery.isError) && (
          <div role="status" className="mb-8 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-200">
            Some live status could not be loaded. The endpoint reference below remains available.
          </div>
        )}

        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,0.8fr)]">
          <div className="space-y-12">
            <section>
              <div className="mb-2 flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-300" />
                <h2 className="text-lg font-semibold">Read-only REST API</h2>
              </div>
            <p className="mb-4 text-xs leading-6 text-muted-foreground">
              Base path <code className="rounded bg-foreground/5 px-1.5 py-0.5 text-foreground">{API_ROOT}</code>.
              Public read access; opaque cursors bind to the entity and time filters used to create them.
              </p>
              <div className="rounded-xl border border-foreground/10 px-4">
                <Endpoint method="GET" path={`${API_ROOT}/meta`} detail="Version, channels, units, availability rules, license, and readiness." />
                <Endpoint method="GET" path={`${API_ROOT}/capabilities`} detail="Machine-readable access rules, cadence, pagination, and forecast contract." />
                <Endpoint method="GET" path={`${API_ROOT}/entities?cursor=…&limit=100`} detail="Stable builder entities; use the returned next_cursor until terminal is true." />
                <Endpoint method="GET" path={`${API_ROOT}/observations?entity=builder:123&since=2026-01-01T00:00:00Z`} detail="Append-only observations with sanitized public aggregate channels." />
                <Endpoint method="GET" path={`${API_ROOT}/models`} detail="Active BQI and Talent Radar status, calibration context, lineage coverage, methods, and limitations." />
                <Endpoint method="GET" path={`${API_ROOT}/forecasts?entity=builder:123`} detail="Recorded P30D BQI point forecasts, including research candidates; inspect model status and evaluation before use." />
                <Endpoint method="GET" path={`${API_ROOT}/outcomes?entity=builder:123`} detail="Observed BuilderScout score outcomes with event time, availability time, and revision." />
                <Endpoint method="GET" path={`${API_ROOT}/evaluation`} detail="Chronological holdout report: current BQI, persistence baseline, and research-only ridge candidate." />
                <Endpoint method="GET" path={`${API_ROOT}/manifest`} detail="Live counts, lineage coverage, data permissions, and snapshot-freeze status." />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`${API_ROOT}/meta`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-foreground/10 px-3 py-2 text-xs text-muted-foreground hover:text-foreground">
                  Open live metadata <ArrowUpRight className="h-3 w-3" />
                </a>
                <a href="/llms.txt" className="inline-flex items-center gap-1 rounded-md border border-foreground/10 px-3 py-2 text-xs text-muted-foreground hover:text-foreground">
                  Read llms.txt <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center gap-2">
                <Terminal className="h-4 w-4 text-emerald-300" />
                <h2 className="text-lg font-semibold">MCP for agents</h2>
              </div>
              <p className="mb-4 text-xs leading-6 text-muted-foreground">
                A stateless, read-only Model Context Protocol endpoint exposes the same corpus as tools. Connect an MCP client to:
              </p>
              <div className="rounded-xl border border-foreground/10 bg-black/20 p-4">
                <div className="mb-3 flex justify-end">
                  <CopyButton value={'{"mcpServers":{"builderscout":{"url":"https://builderscout.ai/mcp"}}}'} />
                </div>
                <pre className="overflow-x-auto text-xs leading-6 text-emerald-100"><code>{`{
  "mcpServers": {
    "builderscout": {
      "url": "https://builderscout.ai/mcp"
    }
  }
}`}</code></pre>
              </div>
              <p className="mt-3 text-xs leading-6 text-muted-foreground">
                Tools: <code>list_models</code>, <code>list_forecasts</code>, <code>list_outcomes</code>, <code>get_temporal_evaluation</code>, <code>get_live_manifest</code>.
                No tool can write, score scouts, or access private provider payloads.
              </p>
            </section>

            <section>
              <div className="mb-2 flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-emerald-300" />
                <h2 className="text-lg font-semibold">Model behaviour, not just model names</h2>
              </div>
              <p className="mb-4 text-xs leading-6 text-muted-foreground">
                Active BQI is an evidence-weighted scoring system; calibration adjusts component weights using cross-sectional activity-proxy correlations.
                That is not training against future outcomes. Talent Radar is a relative ranking assessment, not a probability; forecast endpoints include research-only records.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-foreground/10 p-4">
                  <div className="text-xs font-semibold">Walk-forward research</div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    A regularized temporal ridge candidate is tested against BQI and score-persistence baselines. Training labels must be available before the holdout cutoff.
                  </p>
                </div>
                <div className="rounded-xl border border-foreground/10 p-4">
                  <div className="text-xs font-semibold">Promotion is gated</div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    Candidate promotion requires enough mature pairs, a positive paired cluster-bootstrap interval, a measurable baseline improvement, and prospectively logged outputs.
                  </p>
                </div>
                <div className="rounded-xl border border-foreground/10 p-4">
                  <div className="text-xs font-semibold">No invented confidence</div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    Research forecast records are point values only. No probability distribution or confidence interval is published until it is calibrated and independently evaluated.
                  </p>
                </div>
                <div className="rounded-xl border border-foreground/10 p-4">
                  <div className="text-xs font-semibold">Clock and lineage limits</div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    New snapshots record model and calibration lineage. Older lineage stays unknown, and availability currently uses snapshot-capture time as a proxy.
                  </p>
                </div>
              </div>
              <a href={`${API_ROOT}/evaluation`} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-xs text-emerald-300 hover:text-emerald-200">
                Inspect current evaluation report <ArrowUpRight className="h-3 w-3" />
              </a>
            </section>

            <section>
              <div className="mb-2 flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-emerald-300" />
                <h2 className="text-lg font-semibold">Source data and interoperability status</h2>
              </div>
              <div className="space-y-3 text-xs leading-6 text-muted-foreground">
                <p>
                  Builder profiles can combine identity-matched public evidence from code activity, social and community activity, supported-chain activity, and human verification. Talent Protocol is an optional aggregator/source, not a signup requirement. Sources have different permissions, refresh schedules, and missingness; a missing field is not evidence of low potential.
                </p>
                <p>
                  The active BQI still reads persisted builder credentials and snapshots. The append-only observation corpus is not yet the complete bitemporal feature ledger used by every model input; older availability times may use snapshot-capture time as a proxy. Inspect source and lineage fields before treating records as training-ready.
                </p>
                <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.03] p-4">
                  <div className="font-semibold text-amber-100">Zeno Provider Kit v0.1 is proposed, not integrated</div>
                  <p className="mt-1">
                    The provider kit defines an interchange format only. It does not fetch data, run models, or authorize training; an adapter and review are still required. Its training eligibility defaults to false, and there is no operational Zeno/Offdiagonal ingestion or model-training connection.
                  </p>
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-5">
            <div className="rounded-xl border border-foreground/10 bg-card/30 p-5">
              <div className="mb-4 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-300" />
                <h2 className="text-sm font-semibold">Data boundaries</h2>
              </div>
              <ul className="space-y-3 text-xs leading-5 text-muted-foreground">
                <li>Only public aggregate builder signals and model outputs are exposed.</li>
                <li>Credentials, wallet addresses, account IDs, raw provider responses, and private contact data are excluded.</li>
                <li>Historical rows are append-only. Corrections are represented as later revisions.</li>
                <li>GitHub counts flagged as duplicated by a known provider-mapping defect are quarantined from public values.</li>
              </ul>
            </div>
            <div className="rounded-xl border border-foreground/10 p-5">
              <h2 className="text-sm font-semibold">Live model status</h2>
              {modelsQuery.isLoading ? (
                <p className="mt-3 text-xs text-muted-foreground">Loading registry…</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {(modelsQuery.data?.models ?? []).map((model: any) => (
                    <div key={model.id} className="border-t border-foreground/5 pt-3">
                      <div className="text-xs font-medium">{model.name}</div>
                      <div className="mt-1 font-mono text-[10px] text-muted-foreground">{model.id} · {model.version}</div>
                      <div className="mt-1 text-[11px] text-muted-foreground">{model.task?.replaceAll("_", " ")}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.03] p-5">
              <h2 className="text-sm font-semibold text-amber-100">Reproducibility status</h2>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                The manifest describes a live query, not a frozen, content-addressed training bundle. Do not cite it as an immutable dataset release.
              </p>
            </div>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
