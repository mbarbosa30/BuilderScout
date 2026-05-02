import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { PublicNav, PublicFooter } from "@/components/public-nav";
import { usePageMeta } from "@/hooks/use-page-meta";
import { ExternalLink, TrendingUp, Globe, Activity, Code, Cpu, Wallet, ArrowRight, ChevronRight, BarChart2, Repeat2, Database } from "lucide-react";

interface SynthesisStats {
  swapsExecuted: number;
  queriesServed: number;
  inferenceCallCount: number;
  totalRevenueUsd: number;
  totalCostUsd: number;
  netPnl: number;
  revenueEventCount: number;
}

interface BuildersStats {
  total: number;
  withTwitter: number;
  withGithub: number;
}

interface MarketOverview {
  totalBuilders: number;
  totalScoutLocked: number;
  totalPositions: number;
}

function StatCard({ label, value, sub, accent = false, icon }: { label: string; value: string | number; sub?: string; accent?: boolean; icon?: React.ReactNode }) {
  return (
    <div className={`border p-4 ${accent ? "border-emerald-400/40 bg-emerald-400/5" : "border-foreground/10"}`}>
      {icon && <div className={`mb-2 ${accent ? "text-emerald-400" : "text-muted-foreground"}`}>{icon}</div>}
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">{label}</p>
      <p className={`font-mono text-2xl font-bold ${accent ? "text-emerald-400" : "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

function BountyCard({ title, prize, status, description, proof, children }: {
  title: string;
  prize: string;
  status: "live" | "demo" | "complete";
  description: string;
  proof?: string;
  children?: React.ReactNode;
}) {
  const statusColors = {
    live: "text-emerald-400 border-emerald-400/30 bg-emerald-400/10",
    demo: "text-amber-400 border-amber-400/30 bg-amber-400/10",
    complete: "text-blue-400 border-blue-400/30 bg-blue-400/10",
  };

  return (
    <div className="border border-foreground/10 p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-mono text-sm uppercase tracking-[0.1em] font-semibold">{title}</h3>
          <p className="font-mono text-xl font-bold text-foreground mt-1">{prize}</p>
        </div>
        <span className={`font-mono text-[10px] uppercase tracking-[0.15em] px-2 py-1 border ${statusColors[status]}`}>
          {status}
        </span>
      </div>
      <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
      {proof && (
        <a href={proof} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 transition-colors font-mono">
          <ExternalLink className="h-3 w-3" />
          View Proof
        </a>
      )}
      {children}
    </div>
  );
}

function EconomicsEmbed({ stats }: { stats: SynthesisStats }) {
  const pnlPositive = stats.netPnl >= 0;
  const coverageRatio = stats.totalCostUsd > 0 ? (stats.totalRevenueUsd / stats.totalCostUsd) * 100 : 0;

  return (
    <div className="border border-foreground/10 p-4 space-y-4 bg-foreground/[0.01]">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Self-Funding Economics — Live</p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div className="border border-foreground/10 p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Revenue</p>
          <p className="font-mono text-lg font-bold text-emerald-400 mt-0.5">${stats.totalRevenueUsd.toFixed(4)}</p>
          <p className="text-[10px] text-muted-foreground">{stats.revenueEventCount} events</p>
        </div>
        <div className="border border-foreground/10 p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">AI Cost</p>
          <p className="font-mono text-lg font-bold text-rose-400 mt-0.5">${stats.totalCostUsd.toFixed(4)}</p>
          <p className="text-[10px] text-muted-foreground">{stats.inferenceCallCount} inferences</p>
        </div>
        <div className="border border-foreground/10 p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Net P&L</p>
          <p className={`font-mono text-lg font-bold mt-0.5 ${pnlPositive ? "text-emerald-400" : "text-rose-400"}`}>
            {pnlPositive ? "+" : ""}{stats.netPnl.toFixed(4)}
          </p>
          <p className="text-[10px] text-muted-foreground">USD net</p>
        </div>
        <div className="border border-foreground/10 p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Coverage</p>
          <p className={`font-mono text-lg font-bold mt-0.5 ${coverageRatio >= 100 ? "text-emerald-400" : "text-amber-400"}`}>
            {stats.totalCostUsd > 0 ? `${coverageRatio.toFixed(1)}%` : "–"}
          </p>
          <p className="text-[10px] text-muted-foreground">revenue / cost</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="border border-foreground/10 p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Swaps Executed</p>
          <p className="font-mono text-lg font-bold mt-0.5">{stats.swapsExecuted.toLocaleString()}</p>
          <p className="text-[10px] text-muted-foreground">on-chain receipts logged</p>
        </div>
        <div className="border border-foreground/10 p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">API Queries Served</p>
          <p className="font-mono text-lg font-bold mt-0.5">{stats.queriesServed.toLocaleString()}</p>
          <p className="text-[10px] text-muted-foreground">across all API keys</p>
        </div>
      </div>

      <p className="text-[10px] text-muted-foreground font-mono">
        Revenue accrues via Bankr partner fee splits on token swaps. Costs are real xAI API spend tracked per inference call.
        Coverage ratio shows whether swap revenue covers AI inference costs.
      </p>
    </div>
  );
}

export default function SynthesisPage() {
  usePageMeta({ title: "Synthesis Hackathon — BuilderScout", description: "BuilderScout hackathon submission for Synthesis 2026 — Bankr, Uniswap, and Base bounties." });

  const { data: stats } = useQuery<SynthesisStats>({
    queryKey: ["/api/synthesis/stats"],
    queryFn: () => fetch("/api/synthesis/stats").then(r => r.json()),
    refetchInterval: 30000,
  });

  const { data: buildersStats } = useQuery<BuildersStats>({
    queryKey: ["/api/builders/stats"],
    queryFn: () => apiRequest("GET", "/api/builders/stats").then(r => r.json()),
  });

  const { data: scoutsData } = useQuery<{ id: number }[]>({
    queryKey: ["/api/scouts"],
    queryFn: () => apiRequest("GET", "/api/scouts").then(r => r.json()),
  });

  const { data: winnersData } = useQuery<{ id: number }[]>({
    queryKey: ["/api/winners"],
    queryFn: () => apiRequest("GET", "/api/winners").then(r => r.json()),
  });

  const { data: publicStats } = useQuery<{ totalBuilders?: number; totalScouts?: number; totalLaunches?: number }>({
    queryKey: ["/api/public/scout-service/stats"],
    queryFn: () => fetch("/api/public/scout-service/stats").then(r => r.json()),
  });

  const scoutCount = scoutsData?.length ?? publicStats?.totalScouts ?? 0;
  const launchCount = winnersData?.length ?? publicStats?.totalLaunches ?? 0;
  const builderCount = buildersStats?.total ?? publicStats?.totalBuilders ?? 0;

  return (
    <div className="min-h-screen bg-background text-foreground relative">
      <PublicNav />

      <main className="max-w-4xl mx-auto px-4 pt-24 pb-20 space-y-16">

        {/* Header */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 mb-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground border border-foreground/10 px-2 py-1">
              Synthesis Hackathon 2026
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-400 border border-emerald-400/20 px-2 py-1 bg-emerald-400/5">
              Submission
            </span>
          </div>
          <h1 className="font-mono text-4xl font-bold tracking-tight">BuilderScout</h1>
          <p className="text-xl text-muted-foreground leading-relaxed max-w-2xl">
            An autonomous AI agent that scouts builder talent on X/Twitter, launches tokens on Base via Bankr,
            executes programmatic Uniswap swaps, and pays for its own inference — creating a self-sustaining
            scout intelligence flywheel on Base.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a href="https://builderscout.ai" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 font-mono text-xs border border-foreground/20 px-3 py-1.5 hover:border-foreground/40 transition-colors">
              <Globe className="h-3 w-3" /> Live App
            </a>
            <a href="/api/public/scout-service" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 font-mono text-xs border border-foreground/20 px-3 py-1.5 hover:border-foreground/40 transition-colors">
              <Code className="h-3 w-3" /> Public API
            </a>
            <a href="/scout" className="flex items-center gap-1.5 font-mono text-xs border border-emerald-400/30 bg-emerald-400/5 text-emerald-400 px-3 py-1.5 hover:bg-emerald-400/10 transition-colors">
              <Activity className="h-3 w-3" /> Scout Feed
            </a>
          </div>
        </section>

        {/* Live Metrics */}
        <section>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-4">Live Platform Metrics</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Builders Indexed" value={builderCount.toLocaleString()} sub="with Talent Protocol scores" accent icon={<Database className="h-3.5 w-3.5" />} />
            <StatCard label="Scouts Evaluated" value={scoutCount.toLocaleString()} sub="AI-scored tweets" icon={<Activity className="h-3.5 w-3.5" />} />
            <StatCard label="Tokens Launched" value={launchCount.toLocaleString()} sub="on Base via Bankr" icon={<TrendingUp className="h-3.5 w-3.5" />} />
            <StatCard label="Inference Calls" value={(stats?.inferenceCallCount ?? 0).toLocaleString()} sub="xAI API requests tracked" icon={<Cpu className="h-3.5 w-3.5" />} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
            <StatCard
              label="Swaps Executed"
              value={(stats?.swapsExecuted ?? 0).toLocaleString()}
              sub="on-chain via Universal Router"
              icon={<Repeat2 className="h-3.5 w-3.5" />}
              accent
            />
            <StatCard
              label="API Queries Served"
              value={(stats?.queriesServed ?? 0).toLocaleString()}
              sub="via public scout API"
              icon={<BarChart2 className="h-3.5 w-3.5" />}
            />
            <StatCard
              label="Net P&L"
              value={stats ? `${stats.netPnl >= 0 ? "+" : ""}$${stats.netPnl.toFixed(4)}` : "–"}
              sub="revenue minus AI costs"
              accent={stats ? stats.netPnl >= 0 : false}
              icon={<Wallet className="h-3.5 w-3.5" />}
            />
          </div>
        </section>

        {/* Bankr Bounty */}
        <section>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-4">Bounty Submissions</h2>
          <div className="space-y-4">
            <BountyCard
              title="Bankr — Self-Funding Agent"
              prize="$7,590"
              status="live"
              description="BuilderScout generates revenue through Bankr partner fee splits on every token launch — currently configured at a percentage of swap fees on Base. Every AI inference call (xAI Grok) is tracked with token usage and estimated USD cost. The self-funding dashboard shows real-time revenue vs. inference cost, demonstrating the economic loop: scout → launch → earn fees → fund more scouting."
            >
              <div className="space-y-2 border border-foreground/10 p-3 bg-foreground/[0.02]">
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">How it works</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-emerald-400" /><span>Scout identifies builder on X/Twitter via AI scoring (xAI Grok)</span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-emerald-400" /><span>Token deployed on Base via Bankr Partner API with BuilderScout as fee recipient</span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-emerald-400" /><span>Every swap generates partner fee revenue (% of 1.2% swap fee)</span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-emerald-400" /><span>Revenue events and inference costs logged to database — visible in economics dashboard</span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-emerald-400" /><span>Bankr wallet balance is the live source of truth for accumulated earnings</span></div>
                </div>
              </div>
              {stats && <EconomicsEmbed stats={stats} />}
            </BountyCard>

            <BountyCard
              title="Uniswap — Agentic Finance Integration"
              prize="$10,000"
              status="live"
              description="Direct programmatic swap execution via the Uniswap Trading API (not just deep links). The trade dialog executes real swaps through the Universal Router on Base, captures transaction hashes displayed as clickable BaseScan links, and appends ERC-8021 builder code attribution data suffix to every transaction. Every swap is persisted server-side as an auditable receipt with tx hash, pair, amount, and wallet address."
              proof="https://basescan.org"
            >
              <div className="space-y-2 border border-foreground/10 p-3 bg-foreground/[0.02]">
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Technical implementation</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-blue-400" /><span>Uniswap Trading API called server-side to get swap quote and calldata</span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-blue-400" /><span>Universal Router address: <code className="font-mono text-[10px]">0x2626664c2603336E57B271c5C0b26F421741e481</code></span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-blue-400" /><span>ERC-8021 <code className="font-mono text-[10px]">Attribution.toDataSuffix()</code> appended to every swap tx</span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-blue-400" /><span>Transaction hash captured, displayed as BaseScan link, and persisted server-side</span></div>
                  <div className="flex items-start gap-2"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0 text-blue-400" /><span>Swap receipt API: <code className="font-mono text-[10px]">POST /api/uniswap/swap-receipt</code> — auditable log per tx</span></div>
                </div>
              </div>
              {stats && (
                <div className="border border-foreground/10 p-3 flex items-center justify-between">
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Swap Receipts Logged</p>
                    <p className="font-mono text-2xl font-bold text-blue-400 mt-0.5">{stats.swapsExecuted}</p>
                  </div>
                  <a href="/scout" className="flex items-center gap-1.5 text-xs font-mono text-blue-400 hover:text-blue-300 transition-colors">
                    <ArrowRight className="h-3 w-3" /> Try a swap
                  </a>
                </div>
              )}
            </BountyCard>

            <BountyCard
              title="Base — Discoverable Agent Service"
              prize="$10,000"
              status="live"
              description="BuilderScout exposes a public JSON API at /api/public/scout-service for agent-to-agent discovery. Other agents or humans can query builder evaluations, talent radar scores, and platform stats. A tiered API key system gates premium access (full evaluations, agent notes) from free access (limited data). Usage is aggregated and reported — queriesServed grows with every API call made."
              proof="/api/public/scout-service"
            >
              <div className="space-y-2 border border-foreground/10 p-3 bg-foreground/[0.02]">
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">API Endpoints</p>
                <div className="space-y-1 text-xs font-mono text-muted-foreground">
                  <div>GET <span className="text-foreground">/api/public/scout-service</span> — service discovery</div>
                  <div>GET <span className="text-foreground">/api/public/scout-service/stats</span> — platform stats (public)</div>
                  <div>GET <span className="text-foreground">/api/public/scout-service/builders</span> — top builders (key for premium)</div>
                  <div>GET <span className="text-foreground">/api/public/scout-service/scouts</span> — recent evaluations (key for full)</div>
                </div>
              </div>
              {stats && (
                <div className="border border-foreground/10 p-3 flex items-center justify-between">
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Total API Queries Served</p>
                    <p className="font-mono text-2xl font-bold mt-0.5">{stats.queriesServed.toLocaleString()}</p>
                  </div>
                  <a href="/api/public/scout-service" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
                    <ExternalLink className="h-3 w-3" /> View API
                  </a>
                </div>
              )}
              <div className="border border-foreground/10 p-3 bg-foreground/[0.02]">
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-2">Example: agent discovery request</p>
                <pre className="text-[10px] font-mono text-muted-foreground overflow-x-auto">{`GET /api/public/scout-service/builders?limit=5
X-API-Key: bs_your_api_key_here

// Returns: top builders with scores, radar assessments,
// builder codes, and talent data on Base`}</pre>
              </div>
            </BountyCard>
          </div>
        </section>

        {/* Architecture */}
        <section>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-4">Architecture</h2>
          <div className="border border-foreground/10 p-6 space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              BuilderScout is a full-stack TypeScript application deployed on Replit. The backend is an Express server
              connected to PostgreSQL (via Drizzle ORM) and integrates with xAI (Grok), Bankr, Uniswap, Talent Protocol,
              and the X/Twitter API. The frontend is a React SPA with Wagmi/Viem for wallet connectivity.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { icon: <Cpu className="h-4 w-4" />, title: "AI Layer", desc: "xAI Grok for tweet scoring, builder evaluation, and chat. Inference costs tracked per call with model, token count, and USD estimate." },
                { icon: <Wallet className="h-4 w-4" />, title: "Bankr Integration", desc: "Partner API for token launches. Revenue events logged on each deploy. Bankr wallet balance polled every 15min as P&L source of truth." },
                { icon: <TrendingUp className="h-4 w-4" />, title: "Uniswap v4", desc: "Trading API for swap execution. Universal Router on Base. ERC-8021 builder code attribution on every tx. Receipts persisted server-side." },
              ].map((item, i) => (
                <div key={i} className="space-y-2">
                  <div className="flex items-center gap-2 text-foreground">
                    {item.icon}
                    <span className="font-mono text-xs font-medium">{item.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Links */}
        <section>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-4">Judge Links</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { label: "Live Application", url: "https://builderscout.ai", desc: "The full BuilderScout platform" },
              { label: "Scout Feed", url: "/scout", desc: "Live builder evaluations and token launches" },
              { label: "Public API", url: "/api/public/scout-service", desc: "JSON discovery endpoint" },
              { label: "API Builders", url: "/api/public/scout-service/builders", desc: "Top builders endpoint (free tier)" },
              { label: "API Stats", url: "/api/public/scout-service/stats", desc: "Platform stats endpoint" },
              { label: "Synthesis Stats", url: "/api/synthesis/stats", desc: "Live bounty metrics (public)" },
            ].map((link, i) => (
              <a
                key={i}
                href={link.url}
                target={link.url.startsWith("http") ? "_blank" : undefined}
                rel={link.url.startsWith("http") ? "noopener noreferrer" : undefined}
                className="flex items-center justify-between border border-foreground/10 p-3 hover:border-foreground/20 transition-colors group"
                data-testid={`link-synthesis-${i}`}
              >
                <div>
                  <p className="font-mono text-xs font-medium group-hover:text-foreground transition-colors">{link.label}</p>
                  <p className="text-xs text-muted-foreground">{link.desc}</p>
                </div>
                <ExternalLink className="h-3 w-3 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
              </a>
            ))}
          </div>
        </section>

      </main>

      <PublicFooter />
    </div>
  );
}
