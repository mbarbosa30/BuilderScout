import { useState } from "react";
import { ChevronDown, ChevronUp, BookOpen, Code, Users, Link, Shield, Brain, Target, Sparkles, TrendingUp, BarChart3, Lock, Wallet } from "lucide-react";
import { ANALYTICS_CHART_BG } from "@/lib/dashboard-utils";

interface WeightSegment {
  label: string;
  weight: number;
  color: string;
}

function WeightBar({ segments }: { segments: WeightSegment[] }) {
  return (
    <div className="space-y-1.5">
      <div className="flex h-3 w-full overflow-hidden rounded-sm">
        {segments.map((seg, i) => (
          <div
            key={i}
            className="h-full transition-all"
            style={{ width: `${seg.weight * 100}%`, backgroundColor: seg.color }}
            title={`${seg.label}: ${(seg.weight * 100).toFixed(0)}%`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
        {segments.map((seg, i) => (
          <span key={i} className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
            <span className="w-2 h-2 rounded-sm inline-block" style={{ backgroundColor: seg.color }} />
            {seg.label} {(seg.weight * 100).toFixed(0)}%
          </span>
        ))}
      </div>
    </div>
  );
}

function AccordionSection({
  title,
  icon: Icon,
  color,
  children,
  testId,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  color: string;
  children: React.ReactNode;
  testId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`${ANALYTICS_CHART_BG} overflow-hidden`} data-testid={testId}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-foreground/[0.02] transition-colors"
        data-testid={`${testId}-toggle`}
      >
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4" style={{ color }} />
          <span className="font-mono text-xs uppercase tracking-[0.12em] font-medium">{title}</span>
        </div>
        {open ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
      </button>
      {open && <div className="px-4 pb-4 space-y-4 border-t border-foreground/5">{children}</div>}
    </div>
  );
}

function FormulaBlock({ formula, testId }: { formula: string; testId?: string }) {
  return (
    <div className="bg-foreground/[0.04] border border-foreground/8 px-3 py-2 rounded-sm font-mono text-[11px] text-foreground/80" data-testid={testId}>
      {formula}
    </div>
  );
}

function MetricTable({ rows, testId }: { rows: Array<{ metric: string; weight: string; description: string }>; testId?: string }) {
  return (
    <table className="w-full font-mono text-[11px]" data-testid={testId}>
      <thead>
        <tr className="border-b border-foreground/10">
          <th className="text-left py-1.5 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Metric</th>
          <th className="text-right py-1.5 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Weight</th>
          <th className="text-left py-1.5 pl-4 text-muted-foreground/60 uppercase tracking-wider text-[10px]">Description</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-foreground/5">
            <td className="py-1.5 text-foreground/80">{row.metric}</td>
            <td className="py-1.5 text-right font-medium text-foreground/90">{row.weight}</td>
            <td className="py-1.5 pl-4 text-muted-foreground/60">{row.description}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function BqiSection() {
  return (
    <AccordionSection title="Builder Quality Index (BQI)" icon={Code} color="#3b82f6" testId="methodology-bqi">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          The BQI is a composite score (0–100) that measures builder quality across five dimensions, using percentile ranking against the full builder population. Includes Base ecosystem activity, recency signals, and ecosystem participation.
        </p>

        <FormulaBlock formula="BQI = Code × 30 + Social × 25 + Onchain × 30 + Verification × 5 + Ecosystem × 10" testId="formula-bqi" />

        <WeightBar segments={[
          { label: "Code", weight: 0.30, color: "#3b82f6" },
          { label: "Social", weight: 0.25, color: "#f59e0b" },
          { label: "Onchain", weight: 0.30, color: "#8b5cf6" },
          { label: "Verification", weight: 0.05, color: "#10b981" },
          { label: "Ecosystem", weight: 0.10, color: "#14b8a6" },
        ]} />

        <div className="space-y-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-blue-400/80 font-medium mb-1.5">Code Dimension</p>
            <MetricTable testId="table-bqi-code" rows={[
              { metric: "GitHub Contributions", weight: "30%", description: "Total contributions across repositories" },
              { metric: "GitHub Stars", weight: "15%", description: "Stars received on repositories" },
              { metric: "GitHub Repos", weight: "10%", description: "Number of public repositories" },
              { metric: "Crypto Commits", weight: "15%", description: "Commits to crypto/web3 repositories" },
              { metric: "Base Eco Commits", weight: "15%", description: "Commits to Base ecosystem repositories" },
              { metric: "7-Day Contributions", weight: "15%", description: "Recent activity (last 7 days)" },
            ]} />
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-amber-400/80 font-medium mb-1.5">Social Dimension</p>
            <MetricTable testId="table-bqi-social" rows={[
              { metric: "Farcaster Followers", weight: "40%", description: "Percentile rank of follower count" },
              { metric: "Farcaster Casts", weight: "25%", description: "Engagement via cast count" },
              { metric: "GitHub Followers", weight: "20%", description: "Cross-platform social signal" },
              { metric: "Twitter Presence", weight: "15%", description: "Binary: has Twitter handle linked" },
            ]} />
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-violet-400/80 font-medium mb-1.5">Onchain Dimension</p>
            <MetricTable testId="table-bqi-onchain" rows={[
              { metric: "Mainnet Contracts", weight: "25%", description: "Contracts deployed on mainnet" },
              { metric: "Contract Transactions", weight: "15%", description: "Total transactions on deployed contracts" },
              { metric: "Active Contracts", weight: "10%", description: "Contracts with recent activity" },
              { metric: "Monthly Contract TX", weight: "10%", description: "Recency: contract transactions this month" },
              { metric: "Base Contracts", weight: "15%", description: "Contracts deployed on Base" },
              { metric: "Base Contract TX", weight: "15%", description: "Transaction volume on Base contracts" },
              { metric: "Base Active Contracts", weight: "10%", description: "Active contracts on Base" },
            ]} />
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-400/80 font-medium mb-1.5">Verification Dimension</p>
            <MetricTable testId="table-bqi-verification" rows={[
              { metric: "Human Checkmark", weight: "40%", description: "Verified as human" },
              { metric: "Coinbase Verified", weight: "30%", description: "Coinbase account verification" },
              { metric: "World ID", weight: "30%", description: "World ID human verification" },
            ]} />
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-teal-400/80 font-medium mb-1.5">Ecosystem Participation Dimension</p>
            <MetricTable testId="table-bqi-ecosystem" rows={[
              { metric: "Builder Rewards", weight: "35%", description: "Talent Protocol builder rewards earned (USD)" },
              { metric: "ENS Ownership", weight: "25%", description: "Owns an ENS name" },
              { metric: "Wallet Balance", weight: "25%", description: "Onchain wallet balance" },
              { metric: "LinkedIn Verified", weight: "15%", description: "LinkedIn profile verification" },
            ]} />
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Archetype Classification</p>
          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
            <p><span className="text-emerald-400">Full Stack</span> — All three dimensions (Code, Social, Onchain) ≥ 0.4</p>
            <p><span className="text-blue-400">Code-First</span> — Code is the highest dimension (≥ 0.25 or 2+ dims &gt; 0.15)</p>
            <p><span className="text-amber-400">Social Builder</span> — Social is the highest dimension (≥ 0.25 or 2+ dims &gt; 0.15)</p>
            <p><span className="text-violet-400">Onchain Native</span> — Onchain is the highest dimension (≥ 0.25 or 2+ dims &gt; 0.15)</p>
            <p><span className="text-slate-400">Emerging</span> — No dimension meets the threshold; ties broken by priority: Code &gt; Onchain &gt; Social</p>
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}

function TalentRadarSection() {
  return (
    <AccordionSection title="Talent Radar Score" icon={Target} color="#10b981" testId="methodology-radar">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          The Talent Radar identifies high-potential builders by combining current strength with growth trajectory over time. It uses builder snapshots to detect momentum and early signals of success. Momentum is based purely on observed growth — no free baseline is added.
        </p>

        <FormulaBlock formula="Radar = Current Strength × 30 + Trajectory Momentum × 30 + Early Signal × 25 + Consistency × 15" testId="formula-radar" />

        <WeightBar segments={[
          { label: "Current Strength", weight: 0.30, color: "#10b981" },
          { label: "Trajectory", weight: 0.30, color: "#3b82f6" },
          { label: "Early Signal", weight: 0.25, color: "#f59e0b" },
          { label: "Consistency", weight: 0.15, color: "#8b5cf6" },
        ]} />

        <div className="space-y-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-400/80 font-medium mb-1.5">Metric Weights</p>
            <MetricTable testId="table-radar-metrics" rows={[
              { metric: "GitHub Contributions", weight: "20%", description: "Total contributions across repos" },
              { metric: "Crypto Repo Commits", weight: "15%", description: "Commits to crypto/web3 repos" },
              { metric: "Mainnet Contracts", weight: "15%", description: "Deployed on mainnet" },
              { metric: "GitHub Stars", weight: "12%", description: "Stars received" },
              { metric: "Farcaster Followers", weight: "10%", description: "Follower count" },
              { metric: "Contract Transactions", weight: "10%", description: "TX on deployed contracts" },
              { metric: "Active Contracts", weight: "10%", description: "Contracts with recent usage" },
              { metric: "GitHub Repositories", weight: "8%", description: "Public repositories" },
            ]} />
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Component Details</p>
            <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
              <p><span className="text-foreground/80 font-medium">Trajectory Momentum:</span> Computed from velocity and acceleration of metrics. Zero snapshots = 0 momentum (no free baseline). Reflects only observed growth.</p>
              <p><span className="text-foreground/80 font-medium">Consistency:</span> Measures the fraction of snapshot intervals where metrics actually changed. Builders with steady growth across snapshots score higher than those with sporadic jumps. Default for &lt;2 snapshots: 0.25 (low confidence).</p>
            </div>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Successful Builder Baselines</p>
            <div className="grid grid-cols-2 gap-3" data-testid="table-radar-baselines">
              <div>
                <p className="font-mono text-[10px] text-blue-400/70 mb-1">Day 7 Targets</p>
                <div className="font-mono text-[10px] text-muted-foreground/60 space-y-0.5">
                  <p>GitHub Contributions: 50</p>
                  <p>GitHub Stars: 5</p>
                  <p>Repositories: 3</p>
                  <p>Crypto Commits: 10</p>
                  <p>Farcaster Followers: 20</p>
                  <p>Mainnet Contracts: 1</p>
                  <p>Contract TX: 5</p>
                  <p>Active Contracts: 1</p>
                </div>
              </div>
              <div>
                <p className="font-mono text-[10px] text-violet-400/70 mb-1">Day 30 Targets</p>
                <div className="font-mono text-[10px] text-muted-foreground/60 space-y-0.5">
                  <p>GitHub Contributions: 200</p>
                  <p>GitHub Stars: 15</p>
                  <p>Repositories: 8</p>
                  <p>Crypto Commits: 40</p>
                  <p>Farcaster Followers: 100</p>
                  <p>Mainnet Contracts: 3</p>
                  <p>Contract TX: 20</p>
                  <p>Active Contracts: 2</p>
                </div>
              </div>
            </div>
          </div>

          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
            <p><span className="text-foreground/80 font-medium">Confidence levels:</span> High (≥5 snapshots, ≥14 days), Medium (≥2 snapshots or ≥7 days), Low (new builders)</p>
            <p><span className="text-foreground/80 font-medium">High potential threshold:</span> Radar score ≥ 65</p>
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}

function DeepReviewSection() {
  return (
    <AccordionSection title="Deep Review Score" icon={Brain} color="#ec4899" testId="methodology-review">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          The Deep Review is an AI-driven assessment that analyzes a builder's Twitter activity, GitHub profile, and overall builder profile to produce a qualitative evaluation and numeric score.
        </p>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Data Sources Analyzed</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Twitter / X", desc: "Recent tweets, engagement, content quality", color: "#3b82f6" },
              { label: "GitHub", desc: "Repositories, contributions, code quality signals", color: "#10b981" },
              { label: "Builder Profile", desc: "Credentials, verification, on-chain activity", color: "#8b5cf6" },
            ].map((src, i) => (
              <div key={i} className="bg-foreground/[0.03] border border-foreground/6 p-2.5 rounded-sm">
                <p className="font-mono text-[10px] font-medium mb-0.5" style={{ color: src.color }}>{src.label}</p>
                <p className="font-mono text-[10px] text-muted-foreground/50">{src.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Sub-Scores</p>
          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
            <p><span className="text-foreground/80 font-medium">Twitter Score</span> — Quality of social presence and content (0–100, if handle available)</p>
            <p><span className="text-foreground/80 font-medium">GitHub Score</span> — Code quality and contribution patterns (0–100, if handle available)</p>
            <p><span className="text-foreground/80 font-medium">Builder Profile Score</span> — Overall builder credentials and verification (0–100)</p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Scoring Bands</p>
          <div className="space-y-1">
            {[
              { range: "80–100", label: "Exceptional", color: "#22c55e" },
              { range: "60–79", label: "Strong", color: "#eab308" },
              { range: "40–59", label: "Moderate", color: "#f97316" },
              { range: "0–39", label: "Early Stage", color: "#ef4444" },
            ].map((band, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-12 font-mono text-[10px] text-muted-foreground/50">{band.range}</span>
                <div className="flex-1 h-2 bg-foreground/[0.04] rounded-sm overflow-hidden">
                  <div className="h-full rounded-sm" style={{ width: `${parseInt(band.range)}%`, backgroundColor: band.color, opacity: 0.6 }} />
                </div>
                <span className="font-mono text-[10px] font-medium" style={{ color: band.color }}>{band.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}

function FairLaunchSection() {
  return (
    <AccordionSection title="Fair Launch Score" icon={Shield} color="#14b8a6" testId="methodology-fairlaunch">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          The Fair Launch Score evaluates token health across six equally-weighted metrics. Each metric is scored 0–100 and the overall score is the simple average.
        </p>

        <FormulaBlock formula="Fair Launch = (Liquidity Depth + Fee Generation + Distribution + Price Stability + Holder Conviction + Organic Growth) / 6" testId="formula-fairlaunch" />

        <WeightBar segments={[
          { label: "Liquidity", weight: 1/6, color: "#10b981" },
          { label: "Fees", weight: 1/6, color: "#3b82f6" },
          { label: "Distribution", weight: 1/6, color: "#f59e0b" },
          { label: "Stability", weight: 1/6, color: "#8b5cf6" },
          { label: "Conviction", weight: 1/6, color: "#ec4899" },
          { label: "Growth", weight: 1/6, color: "#14b8a6" },
        ]} />

        <div>
          <MetricTable testId="table-fairlaunch-metrics" rows={[
            { metric: "Liquidity Depth", weight: "1/6", description: "Liquidity-to-market-cap ratio × 500, capped at 100" },
            { metric: "Fee Generation", weight: "1/6", description: "Annualized fee yield % × 2 (1% swap fee base)" },
            { metric: "Distribution (HHI)", weight: "1/6", description: "(1 − HHI) × 150 — lower concentration = higher score" },
            { metric: "Price Stability", weight: "1/6", description: "100 − annualized volatility × 0.4" },
            { metric: "Holder Conviction", weight: "1/6", description: "100 − token velocity × 20 (lower turnover = higher)" },
            { metric: "Organic Growth", weight: "1/6", description: "Number of trading pairs × 20, capped at 100" },
          ]} />
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Grade Bands</p>
          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
            <p><span className="text-emerald-400 font-medium">Strong</span> — Overall &gt; 70</p>
            <p><span className="text-amber-400 font-medium">Developing</span> — Overall 41–70</p>
            <p><span className="text-red-400 font-medium">Early</span> — Overall ≤ 40</p>
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}

function PredictiveScoreSection() {
  return (
    <AccordionSection title="Predictive Score" icon={Sparkles} color="#f59e0b" testId="methodology-predictive">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          The Predictive Score uses a lift-map approach to weight credential percentile rankings by their historical correlation with builder success (token launch).
        </p>

        <FormulaBlock formula="Predictive = Σ(percentile_rank × lift_factor) / Σ(lift_factor) × 100" testId="formula-predictive" />

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Credential Fields</p>
          <MetricTable testId="table-predictive-fields" rows={[
            { metric: "GitHub Contributions", weight: "lift", description: "Total contributions — percentile ranked" },
            { metric: "GitHub Stars", weight: "lift", description: "Stars received — percentile ranked" },
            { metric: "GitHub Repositories", weight: "lift", description: "Public repos — percentile ranked" },
            { metric: "Farcaster Followers", weight: "lift", description: "Follower count — percentile ranked" },
            { metric: "Mainnet Contracts", weight: "lift", description: "Contracts deployed — percentile ranked" },
            { metric: "Onchain Transactions", weight: "lift", description: "Contract TX volume — percentile ranked" },
            { metric: "Crypto Commits", weight: "lift", description: "Crypto repo commits — percentile ranked" },
            { metric: "Human Verified", weight: "lift", description: "Binary (0 or 1) × human lift factor" },
          ]} />
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">How Lift Factors Work</p>
          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-2">
            <p>
              For each credential, the <span className="text-foreground/80 font-medium">lift ratio</span> is computed as the rate at which builders with that credential achieve success divided by the overall base success rate.
            </p>
            <p>
              A lift of <span className="text-emerald-400">2.0×</span> means builders with that credential are twice as likely to succeed. Higher lifts get more weight in the final score.
            </p>
            <p>
              The full set of 22 credential keys is evaluated, covering Twitter, GitHub, identity verification, Farcaster, ENS, onchain activity, and Base ecosystem credentials.
            </p>
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}

function ConvictionMarketSection() {
  return (
    <AccordionSection title="Conviction Market Valuation" icon={TrendingUp} color="#10b981" testId="methodology-conviction">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          The Conviction Market uses a single global SCOUT pool. All locked SCOUT goes into one pool, and each builder has conviction units whose value is determined by their score ratio relative to all other builders. This creates zero-sum dynamics: improving builders gain value, declining builders lose it.
        </p>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-400/80 font-medium mb-1.5">Lock (Buy) Formula</p>
          <FormulaBlock formula="scoreRatio = max(0.01, normalizedScore / 100)" testId="formula-score-ratio" />
          <FormulaBlock formula="convictionUnits = amountToPool / scoreRatio" testId="formula-lock-units" />
          <p className="font-mono text-[10px] text-muted-foreground/60 mt-1.5 leading-relaxed">
            1% builder fee is deducted before pool entry. The remaining 99% enters the global pool. Higher-scored builders cost more per unit (fewer units per SCOUT), reflecting their higher conviction value.
          </p>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-amber-400/80 font-medium mb-1.5">Unlock (Sell) Formula</p>
          <FormulaBlock formula="grossReturned = convictionUnits × currentUnitPrice" testId="formula-unlock" />
          <FormulaBlock formula="netReturned = grossReturned × 0.99 (1% burn fee)" testId="formula-unlock-burn" />
          <p className="font-mono text-[10px] text-muted-foreground/60 mt-1.5 leading-relaxed">
            The 1% burn on unlock is deflationary — burned SCOUT is permanently removed from supply.
          </p>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-blue-400/80 font-medium mb-1.5">Global Pool Redistribution</p>
          <FormulaBlock formula="builderPoolShare = (units × scoreRatio / totalConvictionValue) × globalPool" testId="formula-redistribution" />
          <FormulaBlock formula="unitPrice = builderPoolShare / totalUnits" testId="formula-unit-price" />
          <p className="font-mono text-[10px] text-muted-foreground/60 mt-1.5 leading-relaxed">
            When builder scores change, the global pool is redistributed. Builders whose scores improve receive a larger share of the pool, increasing their unit price. Builders whose scores decline lose pool share, decreasing their unit price. Total pool value is conserved — gains and losses sum to zero.
          </p>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Key Properties</p>
          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
            <p><span className="text-foreground/80 font-medium">Zero-sum</span> — Pool value is conserved; one builder's gain is another's loss</p>
            <p><span className="text-foreground/80 font-medium">Score-driven</span> — Unit prices are entirely determined by builder scores</p>
            <p><span className="text-foreground/80 font-medium">Early backer advantage</span> — Backing improving builders early yields the highest returns</p>
            <p><span className="text-foreground/80 font-medium">Deflationary</span> — 1% burn on every unlock reduces total supply over time</p>
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}

function CompositeScoreSection() {
  return (
    <AccordionSection title="Composite Market Score" icon={BarChart3} color="#6366f1" testId="methodology-composite">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          The Composite Market Score blends on-chain conviction data with off-chain builder intelligence to produce a single normalized score that drives pool redistribution. Lock activity and builder SCOUT holdings provide additional bounded boosts.
        </p>

        <FormulaBlock formula="compositeScore = (convictionUnitShare + lockActivityBoost) × 55% + (BIS + holdingsBoost) × 45%" testId="formula-composite" />

        <WeightBar segments={[
          { label: "Conviction Share", weight: 0.55, color: "#10b981" },
          { label: "Intelligence Score", weight: 0.45, color: "#6366f1" },
        ]} />

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-400/80 font-medium mb-1.5">Conviction Unit Share (55%)</p>
          <p className="font-mono text-[10px] text-muted-foreground/60 leading-relaxed">
            The proportion of all conviction units allocated to this builder, normalized to 0–100. Reflects market sentiment and community backing. Receives an additional lock activity boost (see below).
          </p>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-violet-400/80 font-medium mb-1.5">Builder Intelligence Score (45%)</p>
          <FormulaBlock formula="BIS = Talent Protocol × 15% + BQI × 25% + Snapshot BQI × 15% + Radar × 30% + Growth × 15%" testId="formula-bis" />
          <MetricTable testId="table-bis-components" rows={[
            { metric: "Talent Protocol Score", weight: "15%", description: "External reputation score from Talent Protocol" },
            { metric: "BQI", weight: "25%", description: "Builder Quality Index (code + social + onchain + verification + ecosystem)" },
            { metric: "Snapshot BQI", weight: "15%", description: "Latest BQI from builder snapshot history" },
            { metric: "Talent Radar", weight: "30%", description: "Predictive score based on growth trajectory" },
            { metric: "Growth Trend", weight: "15%", description: "BQI improvement over last 3 snapshots" },
          ]} />
          <p className="font-mono text-[10px] text-muted-foreground/60 leading-relaxed mt-1.5">
            The BIS component also receives a builder SCOUT holdings boost (see below).
          </p>
        </div>
      </div>
    </AccordionSection>
  );
}

function LockActivitySection() {
  return (
    <AccordionSection title="Lock Activity Boost" icon={Lock} color="#22c55e" testId="methodology-lock-activity">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          Builders who attract more locked SCOUT receive a proportional score boost. This rewards community backing directly in the scoring formula, creating a positive feedback loop between conviction and builder visibility.
        </p>

        <FormulaBlock formula="lockPct = (builderScoutLocked / globalPool) × 100" testId="formula-lock-pct" />
        <FormulaBlock formula="lockActivityBoost = min(10, lockPct × 0.1)" testId="formula-lock-boost" />

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">How It Works</p>
          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
            <p><span className="text-foreground/80 font-medium">Proportional</span> — A builder with 20% of the global pool locked gets a boost of min(10, 20 × 0.1) = 2.0</p>
            <p><span className="text-foreground/80 font-medium">Capped at 10</span> — Even if a builder has 100% of the pool, the boost maxes out at 10 points</p>
            <p><span className="text-foreground/80 font-medium">Added to conviction share</span> — The boost is added to the conviction unit share before the 55% weight is applied</p>
            <p><span className="text-foreground/80 font-medium">Reversible</span> — When SCOUT is unlocked, the builder's pool share drops and the boost decreases automatically</p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Example</p>
          <div className="bg-foreground/[0.04] border border-foreground/8 px-3 py-2 rounded-sm font-mono text-[10px] text-muted-foreground/60 space-y-0.5">
            <p>Global pool: 100,000 SCOUT</p>
            <p>Builder A locked: 5,000 SCOUT (5% of pool)</p>
            <p>Lock boost: min(10, 5 × 0.1) = 0.5 points</p>
            <p>Builder B locked: 50,000 SCOUT (50% of pool)</p>
            <p>Lock boost: min(10, 50 × 0.1) = 5.0 points</p>
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}

function HoldingsInfluenceSection() {
  return (
    <AccordionSection title="Builder Holdings Boost" icon={Wallet} color="#f59e0b" testId="methodology-holdings">
      <div className="pt-3 space-y-4">
        <p className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed">
          Builders who hold SCOUT in their own wallet receive a small score bonus. This rewards skin-in-the-game commitment and aligns builder incentives with the platform's success.
        </p>

        <FormulaBlock formula="ref = max(1,000, totalScoutLocked)" testId="formula-holdings-ref" />
        <FormulaBlock formula="holdingsBoost = min(5, log₂(1 + holdings / ref) × 5)" testId="formula-holdings-boost" />

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">How It Works</p>
          <div className="font-mono text-[11px] text-muted-foreground/70 leading-relaxed space-y-1">
            <p><span className="text-foreground/80 font-medium">Dynamic reference</span> — The reference amount is the builder's totalScoutLocked (min 1,000), so the bar rises with community conviction</p>
            <p><span className="text-foreground/80 font-medium">Logarithmic scale</span> — Diminishing returns prevent whales from dominating through holdings alone</p>
            <p><span className="text-foreground/80 font-medium">Proportional skin-in-the-game</span> — A builder with 500K locked needs 500K in holdings to max out; a new builder with 2K locked only needs 2K</p>
            <p><span className="text-foreground/80 font-medium">Capped at 5</span> — Even massive holdings can't exceed a 5-point bonus</p>
            <p><span className="text-foreground/80 font-medium">Added to BIS</span> — The boost is added to the builder intelligence score before the 45% weight is applied</p>
            <p><span className="text-foreground/80 font-medium">Zero holdings = zero boost</span> — Only builders who actually hold SCOUT benefit</p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 font-medium mb-1.5">Holdings Boost Table (example: 50K locked)</p>
          <MetricTable testId="table-holdings-boost" rows={[
            { metric: "0 SCOUT", weight: "0.0", description: "No boost" },
            { metric: "5,000 SCOUT", weight: "0.7", description: "10% of locked amount" },
            { metric: "10,000 SCOUT", weight: "1.3", description: "20% of locked amount" },
            { metric: "25,000 SCOUT", weight: "3.0", description: "50% of locked amount" },
            { metric: "50,000+ SCOUT", weight: "5.0", description: "Maximum boost (capped)" },
          ]} />
        </div>
      </div>
    </AccordionSection>
  );
}

export function ScoringMethodology() {
  return (
    <div className="space-y-3" data-testid="section-scoring-methodology">
      <div className="flex items-center gap-2 mb-1">
        <BookOpen className="h-3.5 w-3.5 text-muted-foreground/60" />
        <p className="font-mono text-[11px] text-muted-foreground/60 leading-relaxed">
          How each score is calculated and how scores drive conviction unit valuation in the global pool. Expand a section to see formulas, weights, and metric definitions.
        </p>
      </div>
      <ConvictionMarketSection />
      <CompositeScoreSection />
      <LockActivitySection />
      <HoldingsInfluenceSection />
      <BqiSection />
      <TalentRadarSection />
      <DeepReviewSection />
      <FairLaunchSection />
      <PredictiveScoreSection />
    </div>
  );
}
