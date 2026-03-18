import { Radar, Brain, Target, Rocket, Award, BarChart3 } from "lucide-react";
import { PipelineStep } from "@/components/dashboard/shared";

export function HowItWorksPanel() {
  return (
    <div className="space-y-0" data-testid="panel-how-it-works">
      <div className="mb-8">
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">How BuilderScout Works</h2>
        <p className="text-sm text-muted-foreground mt-1">The full pipeline — from discovering builders on X to helping them become self-sustainable through community-driven token launches on Base.</p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">The Vision</p>
        <p className="text-sm text-muted-foreground leading-relaxed">
          BuilderScout exists to help builders become self-sustainable. Powered by Zeno and Talent Protocol, it discovers great builders on X, evaluates their work on potential, and launches community-driven fair tokens for qualifying projects through Bankr on Base. A 1.2% Bankr swap fee on every trade — with 50% flowing directly to the builder — turns real innovation into an ongoing income stream. ERC-8021 Builder Codes provide transparent onchain attribution for every transaction. Graduated tokens unlock Coinbase Token Manager for vesting schedules, community airdrops, and $SCOUT LP pairing. The market reacts in real-time to builder growth and engagement, creating a direct feedback loop between building and value.
        </p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">The $SCOUT Flywheel</p>
        <p className="text-sm text-muted-foreground leading-relaxed mb-4">
          $SCOUT is the builder index token. When a project token proves real community traction, it graduates and pairs with $SCOUT in a liquidity pool — connecting every successful builder to the broader ecosystem.
        </p>
        <div className="flex items-center gap-0">
          {[
            { label: "Discover", desc: "Find great builders" },
            { label: "Launch", desc: "Fair community token" },
            { label: "Support", desc: "Community participates" },
            { label: "Graduate", desc: "Fees fund builders" },
          ].map((item, i) => (
            <div key={item.label} className="flex-1 text-center py-3 border border-foreground/10">
              <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium">{item.label}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{item.desc}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-3">
          More builders supported = more community-driven launches = more sustainable income for the builders who deserve it.
        </p>
      </div>

      <div className="space-y-0">
        <PipelineStep step={1} title="Discovery — Finding Builders Who Deserve Support" icon={Radar}>
          <p>BuilderScout continuously scans X for builders shipping real projects — people building things that matter. It draws from three sources:</p>
          <div className="space-y-0 mt-3">
            <div className="border-t border-foreground/10 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">Followed Accounts</span>
              <p>Every account @BuilderScout follows on X is automatically monitored for project announcements.</p>
            </div>
            <div className="border-t border-foreground/10 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">Watch List & Keywords</span>
              <p>Additional handles and keyword queries configured in Settings.</p>
            </div>
            <div className="border-t border-foreground/10 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">Talent Protocol Database</span>
              <p>Verified builders synced from Talent Protocol — reputation scores, onchain credentials, and social handles.</p>
            </div>
          </div>
        </PipelineStep>

        <PipelineStep step={2} title="Evaluation — Potential, Not Hype" icon={Brain}>
          <p>Every discovered builder is evaluated on what they've actually built — not follower counts or engagement farming.</p>

          <div className="mt-3 space-y-2">
            {[
              { label: "Technical Potential & Project Substance", pct: 30 },
              { label: "Builder Credibility & Reputation", pct: 25 },
              { label: "Community Traction & Engagement", pct: 20 },
              { label: "AI / Crypto / Web3 Relevance", pct: 25 },
            ].map((c) => (
              <div key={c.label}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-foreground">{c.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{c.pct}%</span>
                </div>
                <div className="w-full bg-muted h-1">
                  <div className="bg-primary h-1" style={{ width: `${c.pct}%` }}></div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-6 mt-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground block mb-0.5">Talent Protocol</span>
              <p>Builder Score, verified credentials, rank, onchain reputation.</p>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground block mb-0.5">GitHub</span>
              <p>Real code, real repos, contribution quality and recency.</p>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground block mb-0.5">Deep Review</span>
              <p>X content, community engagement, project traction signals.</p>
            </div>
          </div>
        </PipelineStep>

        <PipelineStep step={3} title="Decision — Protecting Builders & Community" icon={Target}>
          <p>The quality gate ensures only genuine builders with real projects get launched — protecting both the builder and the community:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>AI score must meet the configurable threshold (default: <span className="font-mono text-primary">85/100</span>)</li>
            <li>Must be a genuine project announcement — real work, real shipping</li>
            <li>Builder reputation and verified credentials add weight to the decision</li>
            <li>Cooldown periods ensure thoughtful, sustainable launch cadence</li>
          </ul>
          <div className="border-l-2 border-foreground/10 pl-3 mt-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Filtered out</p>
            <p className="text-xs text-muted-foreground">Memes, price speculation, promotions, general commentary — anything that isn't real building.</p>
          </div>
        </PipelineStep>

        <PipelineStep step={4} title="Launch — Community-Driven Fair Token through Bankr" icon={Rocket}>
          <p>Qualifying builders receive a community-driven fair token launch through Bankr — no presale, no insiders:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>The agent replies to the builder's X post with a @bankrbot command to create the token</li>
            <li>Fair launch through Bankr on Base — the community participates from the start</li>
            <li>1.2% Bankr swap fee on every trade — 50% flows directly to the builder</li>
            <li>ERC-8021 Builder Codes provide onchain attribution, linking every trade back to the builder</li>
            <li>Every decision logged with full reasoning for transparency and trust</li>
          </ul>
          <div className="border-l-2 border-foreground/10 pl-3 mt-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Fee Economics</p>
            <p className="text-xs text-muted-foreground">Each swap incurs a 1.2% Bankr fee — 50% goes to the builder, the rest supports the protocol and liquidity. ERC-8021 Builder Codes ensure transparent, verifiable onchain attribution.</p>
          </div>
          <div className="border-l-2 border-foreground/10 pl-3 mt-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Safety</p>
            <p className="text-xs text-muted-foreground">Manual approval mode available. Daily caps and cooldowns ensure sustainable, thoughtful launches.</p>
          </div>
        </PipelineStep>

        <PipelineStep step={5} title="Monitoring — Market Reflects Builder Innovation" icon={BarChart3}>
          <p>After launch, the market becomes a real-time signal of builder quality and community engagement:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>Real-time price, volume, and liquidity tracked via DexScreener</li>
            <li>Community engagement and builder innovation drive organic traction</li>
            <li>Graduation window: volume threshold (default: $100K) within 3 hours proves real demand</li>
          </ul>
        </PipelineStep>

        <PipelineStep step={6} title="Graduation — Builder Becomes Self-Sustainable" icon={Award}>
          <p>Tokens that prove real community traction graduate — the builder becomes self-sustainable:</p>
          <ul className="list-disc list-inside space-y-1 ml-1">
            <li>Graduated tokens pair with $SCOUT in a liquidity pool on Base</li>
            <li>Trading fees flow continuously to the builder and their community</li>
            <li>Each graduation strengthens the $SCOUT builder index</li>
            <li>Builders showcased in the portfolio — recognized for real work</li>
          </ul>
          <div className="border-l-2 border-foreground/10 pl-3 mt-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Coinbase Token Manager</p>
            <p className="text-xs text-muted-foreground">Graduated tokens unlock advanced token management through Coinbase Token Manager — vesting schedules for builder allocations, community airdrops to reward early supporters, and $SCOUT LP pairing for deep, sustainable liquidity.</p>
          </div>
        </PipelineStep>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">Scan Schedule</p>
        <p className="text-sm text-muted-foreground leading-relaxed">
          When scouting is active, scans run automatically at the configured frequency (default: every 6 hours). Manual scans can be triggered any time from the Scout Feed. Paused systems skip scheduled scans until resumed.
        </p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <p className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-2">Powered By</p>
        <div className="text-sm text-muted-foreground leading-relaxed">
          <ul className="list-none space-y-1">
            <li><span className="font-medium text-foreground">Zeno</span> — Scout intelligence infrastructure powering builder discovery and fair launches</li>
            <li><span className="font-medium text-foreground">Talent Protocol</span> — Potential-based builder reputation and verified credentials</li>
            <li><span className="font-medium text-foreground">@bankrbot</span> — Community-driven fair token launches on Base</li>
            <li><span className="font-medium text-foreground">xAI Grok</span> — AI evaluation ensuring only genuine builders qualify</li>
            <li><span className="font-medium text-foreground">Coinbase Token Manager</span> — Vesting schedules, community airdrops, and $SCOUT LP pairing for graduated tokens</li>
            <li><span className="font-medium text-foreground">DexScreener</span> — Real-time market signal tracking for builder tokens</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
