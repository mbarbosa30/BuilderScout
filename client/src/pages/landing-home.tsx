import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowDownRight, ArrowRight, ArrowUpRight, BrainCircuit, CircleHelp, Database, Eye, Radar, Wallet } from "lucide-react";
import { CampaignStrip } from "@/pages/landing";
import { PublicFooter, PublicNav } from "@/components/public-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useSiweSignIn } from "@/hooks/use-siwe-sign-in";

interface ScatterBuilder {
  builderId: number;
  name: string;
  bqi: number;
  radarScore: number;
  archetype: string;
}

interface ScatterResponse {
  scatter: ScatterBuilder[];
}

interface Snapshot {
  snapshotAt: string;
  githubContributions: number | null;
  githubStars: number | null;
  onchainContractTx: number | null;
  farcasterFollowers: number | null;
}

interface PublicProfile {
  snapshots?: Snapshot[];
  recentActivity?: Array<{ type: string; description: string; date: string }>;
}

function fetchJson<T>(path: string): Promise<T> {
  return fetch(path).then(async (response) => {
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return response.json() as Promise<T>;
  });
}

function BuilderEvidenceCard({ builder }: { builder: ScatterBuilder }) {
  const { data, isLoading, isError } = useQuery<PublicProfile>({
    queryKey: ["/api/public/builders", builder.builderId, "profile"],
    queryFn: () => fetchJson(`/api/public/builders/${builder.builderId}/profile`),
    staleTime: 5 * 60 * 1000,
  });
  const trend = useMemo(() => {
    const snapshots = [...(data?.snapshots ?? [])].sort(
      (a, b) => new Date(a.snapshotAt).getTime() - new Date(b.snapshotAt).getTime(),
    );
    const metrics: Array<[keyof Snapshot, string]> = [
      ["githubContributions", "GitHub contributions"],
      ["githubStars", "GitHub stars"],
      ["onchainContractTx", "Onchain contract transactions"],
      ["farcasterFollowers", "Farcaster followers"],
    ];
    for (const [key, label] of metrics) {
      const points = snapshots
        .map((snapshot) => ({ date: snapshot.snapshotAt, value: snapshot[key] }))
        .filter((point): point is { date: string; value: number } => typeof point.value === "number");
      if (points.length >= 2) {
        return {
          label,
          from: points[0].value,
          to: points[points.length - 1].value,
          fromDate: points[0].date,
          toDate: points[points.length - 1].date,
        };
      }
    }
    return null;
  }, [data?.snapshots]);
  const latestActivity = [...(data?.recentActivity ?? [])].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  )[0];
  const latestSnapshot = [...(data?.snapshots ?? [])].sort(
    (a, b) => new Date(b.snapshotAt).getTime() - new Date(a.snapshotAt).getTime(),
  )[0];

  return (
    <article className="rounded-xl border border-foreground/10 bg-card/30 p-5" data-testid={`card-builder-evidence-${builder.builderId}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">{builder.name || `Builder ${builder.builderId}`}</p>
          <p className="mt-1 text-xs text-muted-foreground">{builder.archetype} · public profile evidence</p>
        </div>
        <a href={`/builder/${builder.builderId}`} className="shrink-0 text-xs text-emerald-300 hover:text-emerald-200">
          Profile <ArrowUpRight className="inline h-3 w-3" />
        </a>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-foreground/5 p-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">BQI · weighted score</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{builder.bqi}</p>
        </div>
        <div className="rounded-lg border border-foreground/5 p-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Radar · ranking</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{builder.radarScore}</p>
        </div>
      </div>

      <div className="mt-4 min-h-[92px] border-t border-foreground/5 pt-3 text-xs leading-5">
        {isLoading ? (
          <p className="text-muted-foreground">Loading recorded activity…</p>
        ) : isError ? (
          <p className="text-muted-foreground">Profile evidence is temporarily unavailable.</p>
        ) : trend ? (
          <>
            <p className="font-medium text-foreground">{trend.label}</p>
            <p className="text-muted-foreground">
              {trend.from} → {trend.to} across recorded snapshots
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground/70">
              {new Date(trend.fromDate).toLocaleDateString()} – {new Date(trend.toDate).toLocaleDateString()}
            </p>
          </>
        ) : latestActivity ? (
          <>
            <p className="font-medium text-foreground">{latestActivity.type === "snapshot" ? "Latest profile capture" : "Recent recorded activity"}</p>
            <p className="line-clamp-2 text-muted-foreground">{latestActivity.description}</p>
            <p className="mt-1 text-[10px] text-muted-foreground/70">
              {new Date(latestActivity.date).toLocaleDateString()}
            </p>
          </>
        ) : latestSnapshot ? (
          <>
            <p className="font-medium text-foreground">Recorded evidence</p>
            <p className="text-muted-foreground">One snapshot is available; a time trend is not yet available.</p>
            <p className="mt-1 text-[10px] text-muted-foreground/70">
              Latest snapshot: {new Date(latestSnapshot.snapshotAt).toLocaleDateString()}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">No time-series evidence is available yet. Missing history is not a negative score.</p>
        )}
      </div>
    </article>
  );
}

function AccountAccess() {
  const [, navigate] = useLocation();
  const [mode, setMode] = useState<"register" | "login">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState("");
  const { user, isAuthenticated, login, register, isLoggingIn, isRegistering } = useAuth();
  const { signIn, isSigning, error: walletError, clearError } = useSiweSignIn({
    onSuccess: (verifiedUser) => navigate(verifiedUser?.needsOnboarding ? "/onboarding" : "/portal"),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      if (mode === "register") {
        const passwordBytes = new TextEncoder().encode(password).length;
        if (password.length < 12 || passwordBytes > 72) {
          throw new Error("Password must be at least 12 characters and no more than 72 UTF-8 bytes.");
        }
        await register({ email, password, firstName: firstName || undefined, lastName: lastName || undefined });
        navigate("/onboarding");
      } else {
        const signedInUser = await login({ email, password });
        navigate(signedInUser.isAdmin ? "/admin" : "/portal");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not complete account access.");
    }
  }

  return (
    <section id="account" className="border-t border-foreground/10">
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="mb-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-300">Your account</p>
          <h2 className="mt-2 text-2xl font-semibold">Join or sign in</h2>
          <p className="mt-2 text-sm text-muted-foreground">Talent Protocol is optional. Public builder intelligence is available without an account or wallet.</p>
        </div>
        {isAuthenticated ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-foreground/10 p-5">
            <div>
              <p className="font-medium">You’re signed in{user?.firstName ? `, ${user.firstName}` : ""}.</p>
              <p className="text-sm text-muted-foreground">Your builder dashboard is ready.</p>
            </div>
            <a className="rounded-lg bg-emerald-300 px-4 py-2 text-sm font-semibold text-black" href="/portal">Open dashboard</a>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-foreground/10 p-5">
              <h3 className="font-medium">Wallet sign-in</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Connect and sign to use wallet-based account access.</p>
              {(walletError || error) && <p role="alert" className="mt-3 text-xs text-red-300">{walletError || error}</p>}
              <button
                type="button"
                onClick={() => { clearError(); signIn().catch(() => {}); }}
                disabled={isSigning}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-foreground/15 text-sm hover:bg-foreground/5 disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" /> {isSigning ? "Verifying…" : "Connect wallet"}
              </button>
              <p className="mt-3 text-[11px] text-muted-foreground">A wallet is not required to browse public pages.</p>
            </div>
            <div className="rounded-xl border border-foreground/10 p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-medium">{mode === "register" ? "Create account" : "Email sign-in"}</h3>
                <button type="button" className="text-xs text-emerald-300 hover:underline" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>
                  {mode === "register" ? "Already registered?" : "Create account"}
                </button>
              </div>
              <form className="mt-4 space-y-3" onSubmit={submit}>
                {mode === "register" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label htmlFor="home-first-name">First name</Label><Input id="home-first-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" /></div>
                    <div><Label htmlFor="home-last-name">Last name</Label><Input id="home-last-name" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" /></div>
                  </div>
                )}
                <div><Label htmlFor="home-email">Email</Label><Input id="home-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></div>
                <div><Label htmlFor="home-password">Password</Label><Input id="home-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={mode === "register" ? 12 : undefined} maxLength={72} required /></div>
                {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
                <Button type="submit" className="w-full" disabled={isLoggingIn || isRegistering}>
                  {isLoggingIn || isRegistering ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}
                </Button>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function LandingHome() {
  usePageMeta({
    title: "BuilderScout — Intelligence for discovering builder potential",
    description: "Explore builders through public evidence of their work, progress, and trajectory. See what each score means, what it does not, and how community participation is evolving.",
    ogTitle: "BuilderScout — Discover talent before the world notices",
    ogDescription: "Look beyond follower counts. Explore the work, progress, and signals behind emerging builders.",
  });
  const { data, isLoading, isError } = useQuery<ScatterResponse>({
    queryKey: ["/api/public/intelligence-scatter"],
    queryFn: () => fetchJson("/api/public/intelligence-scatter"),
    staleTime: 5 * 60 * 1000,
  });
  const builders = useMemo(
    () => [...(data?.scatter ?? [])]
      .filter((builder) => builder.bqi > 0 || builder.radarScore > 0)
      .sort((a, b) => b.radarScore - a.radarScore || b.bqi - a.bqi)
      .slice(0, 3),
    [data?.scatter],
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicNav />
      <main className="pt-14">
        <div className="border-b border-emerald-300/15 bg-emerald-300/[0.04]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-6">
            <span className="text-foreground/80">New SCOUT launched on Solana. Legacy Base holders: view the exchange instructions.</span>
            <a href="/migration" className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-300 hover:underline">
              Migration details <ArrowRight className="h-3 w-3" />
            </a>
          </div>
        </div>
        <CampaignStrip />

        <section className="border-b border-foreground/10">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1fr_0.8fr] lg:items-center">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-300">Intelligence for discovering builder potential.</p>
              <h1 className="mt-5 max-w-2xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">Discover talent before the world notices.</h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground">
                Look beyond follower counts. Explore the work, progress, and signals behind emerging builders—and understand why they deserve a closer look.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <a href="/intelligence" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-300 px-5 text-sm font-semibold text-black hover:bg-emerald-200">
                  Explore builders <ArrowRight className="h-4 w-4" />
                </a>
                <a href="/developers" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-foreground/15 px-5 text-sm font-medium hover:bg-foreground/5">
                  How the intelligence works <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
              <p className="mt-6 text-xs text-muted-foreground">Part of Zeno Vision’s Surprise Intelligence ecosystem.</p>
            </div>
            <div className="rounded-2xl border border-foreground/10 bg-card/30 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <div>
                  <p className="font-medium">Evidence, not hype</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">Scores and recorded work appear separately. A missing signal is missing evidence—not a verdict on a builder.</p>
                </div>
              </div>
              <div className="mt-5 flex items-center gap-3 border-t border-foreground/10 pt-4">
                <Database className="h-4 w-4 text-sky-300" />
                <p className="text-xs leading-5 text-muted-foreground">Public builder profiles include dated snapshots and activity where records are available.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-foreground/10" aria-labelledby="evidence-title">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-300">Live builder evidence</p>
                <h2 id="evidence-title" className="mt-2 text-2xl font-semibold">Follow the work over time</h2>
              </div>
              <a href="/intelligence" className="text-xs text-emerald-300 hover:underline">Browse public intelligence →</a>
            </div>
            <p className="mb-5 max-w-3xl text-xs leading-5 text-muted-foreground">
              BQI is a weighted score; Talent Radar is a relative trajectory ranking. Neither is a calibrated probability of success. This preview is ordered by Radar score, not by SCOUT market activity.
            </p>
            {isLoading ? (
              <p className="rounded-xl border border-foreground/10 p-5 text-sm text-muted-foreground">Loading current builder records…</p>
            ) : isError || builders.length === 0 ? (
              <p className="rounded-xl border border-foreground/10 p-5 text-sm text-muted-foreground">Builder records are temporarily unavailable. No score is inferred from missing data.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-3">
                {builders.map((builder) => <BuilderEvidenceCard key={builder.builderId} builder={builder} />)}
              </div>
            )}
          </div>
        </section>

        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-300">How the intelligence works</p>
            <h2 className="mt-2 text-2xl font-semibold">Potential has signals. We’re learning to read them.</h2>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              A profile tells you where someone has been. Their work over time can reveal where they may be heading. BuilderScout brings available signals together so communities can discover builders and follow their progress.
            </p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: <Database className="h-4 w-4" />, title: "Observed evidence", body: "Source-linked public activity and dated snapshots, where recorded." },
                { icon: <BrainCircuit className="h-4 w-4" />, title: "Scores and rankings", body: "BQI is weighted scoring; Talent Radar ranks trajectory signals. They are not probabilities." },
                { icon: <CircleHelp className="h-4 w-4" />, title: "AI explanations", body: "Research summaries are distinct from measured facts and model outputs." },
                { icon: <Radar className="h-4 w-4" />, title: "Forward evaluation", body: "Outcome-trained candidates remain research-only until they pass published evaluation gates." },
              ].map((item) => (
                <div key={item.title} className="rounded-xl border border-foreground/10 p-4">
                  <div className="flex items-center gap-2 text-emerald-300">{item.icon}<h3 className="text-sm font-medium text-foreground">{item.title}</h3></div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.body}</p>
                </div>
              ))}
            </div>
            <a href="/developers" className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:underline">
              Read the API, models, and evaluation details <ArrowRight className="h-3 w-3" />
            </a>
          </div>
        </section>

        <section className="border-b border-foreground/10">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-16 md:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-sky-300">Participation</p>
              <h2 className="mt-2 text-2xl font-semibold">Browse first. Participate when you’re ready.</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Public builder profiles and intelligence are open to everyone. Community participation features remain available separately; the existing conviction market uses legacy SCOUT on Base.
              </p>
              <a href="/market" className="mt-5 inline-flex items-center gap-2 text-sm text-emerald-300 hover:underline">
                Open the legacy Base market <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-violet-300">Zeno Vision</p>
              <h2 className="mt-2 text-2xl font-semibold">Builder intelligence in a wider forecasting ecosystem.</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                BuilderScout focuses on builder discovery and domain-specific evidence. Its public data API and read-only MCP are live. Connections to Offdiagonal, Surprise Intelligence, Zeno’s agent team, and the shared ZENO coordination layer describe the wider direction—not a claim that every BuilderScout result currently flows through those systems.
              </p>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                The intended roles: Offdiagonal structures traceable evidence; Surprise Intelligence learns from forecasts and their histories; Zeno’s agent team contributes research perspectives; and ZENO / Zeno Paradox is the shared economic coordination layer being developed. These remain roadmap roles unless a live integration is documented.
              </p>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">SCOUT is BuilderScout’s project token. ZENO is the wider ecosystem token; they are not interchangeable.</p>
            </div>
          </div>
        </section>

        <section className="border-b border-foreground/10">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="flex flex-col gap-5 rounded-2xl border border-foreground/10 bg-card/30 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-300">SCOUT identities</p>
                <h2 className="mt-2 text-xl font-semibold">A new token chapter; legacy Base features remain separate.</h2>
                <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">New SCOUT is on Solana. Legacy SCOUT remains on Base for existing market, balance, and history features. Migration timing and later milestones are not confirmed.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href="/migration" className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-300 px-4 text-xs font-semibold text-black">Migration details <ArrowRight className="h-3.5 w-3.5" /></a>
                <a href="/scout" className="inline-flex h-10 items-center gap-2 rounded-lg border border-foreground/15 px-4 text-xs hover:bg-foreground/5">Legacy Base SCOUT <ArrowDownRight className="h-3.5 w-3.5" /></a>
              </div>
            </div>
          </div>
        </section>

        <AccountAccess />
      </main>
      <PublicFooter />
    </div>
  );
}
