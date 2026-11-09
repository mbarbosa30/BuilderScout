import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Database, ExternalLink, Info, Radar } from "lucide-react";
import { PublicFooter, PublicNav } from "@/components/public-nav";
import { usePageMeta } from "@/hooks/use-page-meta";

interface BuilderAssessment {
  builderId: number;
  name: string;
  bqi: number;
  radarScore: number;
  archetype: string;
}

interface ScatterResponse {
  scatter: BuilderAssessment[];
}

async function fetchScatter(): Promise<ScatterResponse> {
  const response = await fetch("/api/public/intelligence-scatter");
  if (!response.ok) throw new Error(`Unable to load builder assessments (${response.status})`);
  return response.json();
}

export default function IntelligencePage() {
  usePageMeta({
    title: "Builder Intelligence — Public Evidence and Scores | BuilderScout",
    description: "Browse precomputed builder assessments and learn how BuilderScout distinguishes observed evidence, weighted scores, rankings, research models, and market activity.",
    ogTitle: "BuilderScout Intelligence",
    ogDescription: "Explore builder assessments with clear limits: scores and rankings are not probabilities of future success.",
  });
  const { data, isLoading, isError } = useQuery<ScatterResponse>({
    queryKey: ["/api/public/intelligence-scatter"],
    queryFn: fetchScatter,
    staleTime: 5 * 60 * 1000,
  });
  const assessments = useMemo(
    () => [...(data?.scatter ?? [])]
      .filter((builder) => builder.bqi > 0 || builder.radarScore > 0)
      .sort((a, b) => b.radarScore - a.radarScore || b.bqi - a.bqi)
      .slice(0, 18),
    [data?.scatter],
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav currentPage="Intelligence" />
      <main className="pt-14">
        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-300">Builder intelligence</p>
            <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">Explore the signals behind builder potential.</h1>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
              This page shows precomputed BQI scores and Talent Radar rankings from public builder records. It does not rank builders by SCOUT price, locks, or popularity—and it does not predict success probabilities.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <a href="/developers" className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-300 px-4 text-xs font-semibold text-black hover:bg-emerald-200">
                API, models &amp; evaluation <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <a href="/migration" className="inline-flex h-10 items-center gap-2 rounded-lg border border-foreground/15 px-4 text-xs hover:bg-foreground/5">
                SCOUT migration <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14" aria-labelledby="assessment-list">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-300">Public assessments</p>
              <h2 id="assessment-list" className="mt-2 text-2xl font-semibold">Current builder score records</h2>
            </div>
            <span className="text-xs text-muted-foreground">Sorted by Talent Radar score, then BQI</span>
          </div>

          <div className="mb-5 flex gap-3 rounded-lg border border-sky-300/15 bg-sky-300/[0.03] p-4">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
            <p className="text-xs leading-5 text-muted-foreground">
              BQI is a weighted score calibrated against cross-sectional proxy correlations, not trained on the prospective 30-day outcome target. Talent Radar is a relative ranking, not a probability. A missing or uncomputed score is not evidence of low potential.
            </p>
          </div>

          {isLoading ? (
            <p className="rounded-xl border border-foreground/10 p-5 text-sm text-muted-foreground">Loading public assessments…</p>
          ) : isError ? (
            <p role="alert" className="rounded-xl border border-amber-300/15 p-5 text-sm text-muted-foreground">
              Public assessments are temporarily unavailable. No score or ranking is inferred.
            </p>
          ) : assessments.length === 0 ? (
            <p className="rounded-xl border border-foreground/10 p-5 text-sm text-muted-foreground">No computed assessments are available in the current public response.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {assessments.map((builder, index) => (
                <article key={builder.builderId} className="rounded-xl border border-foreground/10 bg-card/30 p-4" data-testid={`card-intelligence-builder-${builder.builderId}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{builder.name || `Builder ${builder.builderId}`}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{builder.archetype || "Classification unavailable"}</p>
                    </div>
                    <span className="shrink-0 rounded border border-foreground/10 px-2 py-1 font-mono text-[9px] text-muted-foreground">
                      Radar order {index + 1}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-foreground/5 p-3">
                      <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">BQI · weighted score</p>
                      <p className="mt-1 font-mono text-xl font-semibold">{builder.bqi > 0 ? builder.bqi : "—"}</p>
                    </div>
                    <div className="rounded-lg border border-foreground/5 p-3">
                      <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Talent Radar · ranking</p>
                      <p className="mt-1 font-mono text-xl font-semibold">{builder.radarScore > 0 ? builder.radarScore : "—"}</p>
                    </div>
                  </div>
                  <a href={`/builder/${builder.builderId}`} className="mt-4 inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline">
                    Inspect public profile <ArrowRight className="h-3 w-3" />
                  </a>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="border-y border-foreground/10 bg-card/20">
          <div className="mx-auto grid max-w-6xl gap-4 px-4 py-10 sm:px-6 md:grid-cols-3">
            <article className="rounded-xl border border-foreground/10 p-4">
              <Database className="h-4 w-4 text-emerald-300" />
              <h3 className="mt-3 text-sm font-semibold">Observed evidence</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Public source observations and dated snapshots describe what has been recorded. Coverage and timestamps vary by source.</p>
            </article>
            <article className="rounded-xl border border-foreground/10 p-4">
              <Radar className="h-4 w-4 text-violet-300" />
              <h3 className="mt-3 text-sm font-semibold">Score and ranking</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">BQI and Talent Radar summarize signals. They are distinct from AI-generated explanations and from community or market activity.</p>
            </article>
            <article className="rounded-xl border border-foreground/10 p-4">
              <Info className="h-4 w-4 text-amber-200" />
              <h3 className="mt-3 text-sm font-semibold">Research models</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Future-outcome candidates stay research-only until there is enough clean, time-ordered evidence and independent evaluation to support promotion.</p>
            </article>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-col gap-4 rounded-2xl border border-foreground/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div>
              <h2 className="text-lg font-semibold">Want the underlying data and model status?</h2>
              <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
                The Developers page reports API readiness, model lineage, holdout evaluation, and the read-only MCP. It separates a scored assessment from a trained future-outcome model.
              </p>
            </div>
            <a href="/developers" className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-foreground px-4 text-xs font-semibold text-background hover:opacity-90">
              Open API &amp; Models <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
