import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

type TrainingReadiness = {
  version: string;
  asOf: string;
  totalBuilders: number;
  ready: false;
  blockers: string[];
  families: { family: string; builders: number }[];
  sources: {
    source: string;
    family: string;
    mode: string;
    total: number;
    attempted: number;
    fresh: number;
    stale: number;
    missing: number;
    failed: number;
    quarantined: number;
    backlog: number;
    lastSuccessAt: string | null;
    lastError: string | null;
  }[];
};

type TrainingFeatures = {
  version: string;
  builderId: number;
  asOf: string;
  features: unknown;
  independentFamilies: unknown;
  blockers: unknown;
};

type FeatureRequest = { builderId: number; asOf: string };

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function Count({ value }: { value: number }) {
  return <span className="font-mono tabular-nums">{value.toLocaleString()}</span>;
}

export function TrainingReadinessPanel() {
  const [builderId, setBuilderId] = useState("");
  const [cutoff, setCutoff] = useState("");
  const [formError, setFormError] = useState("");
  const [featureRequest, setFeatureRequest] = useState<FeatureRequest | null>(null);

  const readinessQuery = useQuery<TrainingReadiness>({
    queryKey: ["/api/admin/training-readiness"],
    queryFn: () => apiRequest("GET", "/api/admin/training-readiness").then((response) => response.json()),
    refetchInterval: 60_000,
    retry: false,
  });

  const featuresQuery = useQuery<TrainingFeatures>({
    queryKey: [
      "/api/admin/training-features",
      featureRequest?.builderId,
      featureRequest?.asOf,
    ],
    queryFn: () => {
      if (!featureRequest) throw new Error("Choose a builder and cutoff first.");
      const url = `/api/admin/training-features/${featureRequest.builderId}?asOf=${encodeURIComponent(featureRequest.asOf)}`;
      return apiRequest("GET", url).then((response) => response.json());
    },
    enabled: featureRequest !== null,
    retry: false,
  });

  const inspectFeatures = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    const parsedBuilderId = Number(builderId);
    if (!builderId.trim() || !Number.isSafeInteger(parsedBuilderId) || parsedBuilderId < 1) {
      setFormError("Enter a positive integer builder ID.");
      return;
    }
    const cutoffDate = new Date(cutoff);
    if (!cutoff || Number.isNaN(cutoffDate.getTime())) {
      setFormError("Choose a valid cutoff date and time.");
      return;
    }
    setFeatureRequest({ builderId: parsedBuilderId, asOf: cutoffDate.toISOString() });
  };

  return (
    <section className="mt-6 border border-foreground/10" aria-labelledby="training-readiness-title" data-testid="training-readiness-panel">
      <div className="flex flex-col gap-2 border-b border-foreground/10 px-3 py-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Training data audit</p>
          <h3 id="training-readiness-title" className="mt-1 text-sm font-medium">Training readiness</h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Usable evidence, not snapshot totals. Talent is an aggregator and does not count as an independent evidence family.
          </p>
        </div>
        {readinessQuery.data && (
          <div className="shrink-0 font-mono text-[10px] text-muted-foreground">
            AS OF {formatDate(readinessQuery.data.asOf)}
          </div>
        )}
      </div>

      {readinessQuery.isLoading ? (
        <div className="space-y-3 px-3 py-4" aria-label="Loading training readiness">
          <div className="h-3 w-48 animate-pulse bg-foreground/10" />
          <div className="h-3 w-full animate-pulse bg-foreground/5" />
          <div className="h-3 w-4/5 animate-pulse bg-foreground/5" />
        </div>
      ) : readinessQuery.isError ? (
        <div className="flex flex-col gap-3 px-3 py-4 sm:flex-row sm:items-center sm:justify-between" role="alert">
          <div>
            <p className="text-xs font-medium text-red-400">Training readiness could not be fetched.</p>
            <p className="mt-1 break-words font-mono text-[10px] text-muted-foreground">
              {readinessQuery.error instanceof Error ? readinessQuery.error.message : "Request failed."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => readinessQuery.refetch()}
            disabled={readinessQuery.isFetching}
            className="h-8 shrink-0 border border-foreground/15 px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-foreground/30 disabled:opacity-50"
            data-testid="button-retry-training-readiness"
          >
            {readinessQuery.isFetching ? "Retrying…" : "Retry"}
          </button>
        </div>
      ) : readinessQuery.data ? (
        <div className="space-y-4 px-3 py-4">
          {readinessQuery.data.totalBuilders === 0 &&
          readinessQuery.data.families.length === 0 &&
          readinessQuery.data.sources.length === 0 ? (
            <div className="border border-dashed border-foreground/15 px-4 py-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">No readiness records</p>
              <p className="mt-1 text-xs text-muted-foreground">The audit returned no builders, evidence families, or source records.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-l-2 border-amber-400/70 bg-amber-400/[0.04] px-3 py-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-amber-300">
                  {readinessQuery.data.ready ? "Ready" : "Not ready"}
                </span>
                <span className="text-xs text-muted-foreground">
                  <Count value={readinessQuery.data.totalBuilders} /> builders in audit
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">v{readinessQuery.data.version}</span>
              </div>

              {readinessQuery.data.blockers.length > 0 && (
                <div className="space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Blockers</p>
                  <ul className="space-y-1.5">
                    {readinessQuery.data.blockers.map((blocker, index) => (
                      <li key={`${index}-${blocker}`} className="flex gap-2 text-xs leading-relaxed text-amber-200/90">
                        <span className="mt-1.5 h-1 w-1 shrink-0 bg-amber-400" aria-hidden="true" />
                        <span>{blocker}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Independent families</p>
                  <span className="font-mono text-[10px] text-muted-foreground">{readinessQuery.data.families.length} reported</span>
                </div>
                {readinessQuery.data.families.length ? (
                  <div className="grid grid-cols-1 gap-px border border-foreground/10 bg-foreground/10 sm:grid-cols-2 lg:grid-cols-3">
                    {readinessQuery.data.families.map((family) => (
                      <div key={family.family} className="flex items-center justify-between gap-3 bg-background px-3 py-2.5">
                        <span className="truncate text-xs">{family.family}</span>
                        <span className="font-mono text-xs tabular-nums">{family.builders.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="border border-foreground/10 px-3 py-3 text-xs text-muted-foreground">No independent families reported.</p>
                )}
              </div>

              <div>
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Source freshness & queue</p>
                {readinessQuery.data.sources.length === 0 ? (
                  <p className="border border-foreground/10 px-3 py-3 text-xs text-muted-foreground">No source records reported.</p>
                ) : (
                  <div className="space-y-2">
                    {readinessQuery.data.sources.map((source) => (
                      <article key={`${source.source}-${source.family}`} className="border border-foreground/10">
                        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b border-foreground/5 px-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium">{source.source}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{source.family} · {source.mode}</p>
                          </div>
                          <span className="font-mono text-[10px] text-muted-foreground">total <Count value={source.total} /></span>
                        </div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 sm:grid-cols-4">
                          {[
                            ["Attempted", source.attempted],
                            ["Fresh fetches", source.fresh],
                            ["Stale", source.stale],
                            ["Never succeeded", source.missing],
                            ["Failed", source.failed],
                            ["Quarantined", source.quarantined],
                            ["Backlog", source.backlog],
                          ].map(([label, value]) => (
                            <div key={label as string}>
                              <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
                              <p className="mt-0.5 text-xs tabular-nums">{(value as number).toLocaleString()}</p>
                            </div>
                          ))}
                          <div className="col-span-2 sm:col-span-2">
                            <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">Last success</p>
                            <p className="mt-0.5 break-words font-mono text-[10px]">{formatDate(source.lastSuccessAt)}</p>
                          </div>
                        </div>
                        {source.lastError && (
                          <div className="border-t border-red-400/15 bg-red-400/[0.03] px-3 py-2">
                            <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-red-400/80">Last error</p>
                            <p className="mt-0.5 break-words font-mono text-[10px] text-red-300/80">{source.lastError}</p>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      ) : null}

      <div className="border-t border-foreground/10 px-3 py-4">
        <div className="mb-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Inspect a frozen feature record</p>
          <p className="mt-1 text-xs text-muted-foreground">Read the feature snapshot for one builder at a local-time cutoff. This only reads data.</p>
        </div>
        <form onSubmit={inspectFeatures} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(120px,0.6fr)_minmax(220px,1fr)_auto] sm:items-end">
          <label className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">Builder ID</span>
            <input
              type="number"
              min="1"
              step="1"
              value={builderId}
              onChange={(event) => setBuilderId(event.target.value)}
              placeholder="Integer ID"
              className="h-9 w-full border border-foreground/15 bg-background px-2.5 font-mono text-xs outline-none transition-colors focus:border-primary"
              data-testid="input-training-builder-id"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">Cutoff · local time</span>
            <input
              type="datetime-local"
              value={cutoff}
              onChange={(event) => setCutoff(event.target.value)}
              className="h-9 w-full min-w-0 border border-foreground/15 bg-background px-2.5 font-mono text-xs outline-none transition-colors focus:border-primary"
              data-testid="input-training-cutoff"
            />
          </label>
          <button
            type="submit"
            disabled={featuresQuery.isFetching}
            className="h-9 border border-primary/60 bg-primary/10 px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-primary transition-colors hover:bg-primary/15 disabled:opacity-50"
            data-testid="button-inspect-training-features"
          >
            {featuresQuery.isFetching ? "Inspecting…" : "Inspect"}
          </button>
        </form>
        {formError && <p className="mt-2 text-xs text-red-400" role="alert">{formError}</p>}

        {featuresQuery.isLoading && featureRequest && (
          <div className="mt-4 space-y-2 border border-foreground/10 p-3" aria-label="Loading feature snapshot">
            <div className="h-3 w-40 animate-pulse bg-foreground/10" />
            <div className="h-3 w-full animate-pulse bg-foreground/5" />
            <div className="h-3 w-3/4 animate-pulse bg-foreground/5" />
          </div>
        )}
        {featuresQuery.isError && (
          <div className="mt-4 flex flex-col gap-3 border border-red-400/20 bg-red-400/[0.03] p-3 sm:flex-row sm:items-center sm:justify-between" role="alert">
            <div>
              <p className="text-xs font-medium text-red-400">Feature snapshot could not be fetched.</p>
              <p className="mt-1 break-words font-mono text-[10px] text-muted-foreground">
                {featuresQuery.error instanceof Error ? featuresQuery.error.message : "Request failed."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => featuresQuery.refetch()}
              disabled={featuresQuery.isFetching}
              className="h-8 shrink-0 border border-foreground/15 px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-foreground/30 disabled:opacity-50"
              data-testid="button-retry-training-features"
            >
              {featuresQuery.isFetching ? "Retrying…" : "Retry"}
            </button>
          </div>
        )}
        {featuresQuery.data && (
          <details className="mt-4 border border-foreground/10" open>
            <summary className="cursor-pointer list-none border-b border-foreground/10 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground marker:hidden">
              Feature response · builder {featuresQuery.data.builderId} · {formatDate(featuresQuery.data.asOf)}
            </summary>
            <pre className="max-h-[28rem] overflow-auto bg-foreground/[0.025] p-3 font-mono text-[10px] leading-relaxed text-foreground/80">
              {JSON.stringify(featuresQuery.data, null, 2)}
            </pre>
          </details>
        )}
      </div>
    </section>
  );
}
