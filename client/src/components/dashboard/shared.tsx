import { Progress } from "@/components/ui/progress";
import { TrendingUp, TrendingDown } from "lucide-react";
import { ANALYTICS_CHART_BG } from "@/lib/dashboard-utils";

export function SkeletonRow({ lines = 2, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`border-t border-foreground/10 py-5 animate-pulse ${className}`} data-testid="skeleton-row">
      <div className="flex justify-between items-start gap-4">
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-4 w-32 bg-foreground/[0.06]" />
            <div className="h-3 w-16 bg-foreground/[0.04]" />
          </div>
          <div className="h-3 w-24 bg-foreground/[0.04]" />
          {lines >= 2 && <div className="h-3 w-full max-w-md bg-foreground/[0.04]" />}
          {lines >= 3 && <div className="h-3 w-3/4 max-w-sm bg-foreground/[0.04]" />}
        </div>
        <div className="h-6 w-8 bg-foreground/[0.06]" />
      </div>
    </div>
  );
}

export function PriceChange({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground text-xs">—</span>;
  const isPositive = value >= 0;
  return (
    <span className={`text-xs font-medium flex items-center gap-0.5 ${isPositive ? "text-green-600" : "text-red-600"}`}>
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {isPositive ? "+" : ""}{value.toFixed(1)}%
    </span>
  );
}

export function VestingStatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    pending: { label: "Pending", className: "text-muted-foreground bg-foreground/5" },
    submitted: { label: "Submitted", className: "text-yellow-400 bg-yellow-400/10" },
    active: { label: "Active", className: "text-emerald-400 bg-emerald-400/10" },
    completed: { label: "Completed", className: "text-blue-400 bg-blue-400/10" },
  };
  const c = config[status] || config.pending;
  return <span className={`font-mono text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 ${c.className}`}>{c.label}</span>;
}

export function AirdropStatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    none: { label: "None", className: "text-muted-foreground bg-foreground/5" },
    planned: { label: "Planned", className: "text-yellow-400 bg-yellow-400/10" },
    distributed: { label: "Distributed", className: "text-emerald-400 bg-emerald-400/10" },
  };
  const c = config[status] || config.none;
  return <span className={`font-mono text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 ${c.className}`}>{c.label}</span>;
}

export function PipelineStep({ step, title, icon: Icon, children }: { step: number; title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div className="border-t border-foreground/10 py-6" data-testid={`pipeline-step-${step}`}>
      <div className="flex items-start gap-6">
        <span className="font-mono text-3xl font-bold text-foreground/20 shrink-0 w-10 text-right leading-none pt-1">
          {String(step).padStart(2, '0')}
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium text-foreground mb-2">{title}</h3>
          <div className="text-sm text-muted-foreground leading-relaxed space-y-3">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReviewScoreBar({ label, score, color }: { label: string; score: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-medium" style={{ color }}>{score}/100</span>
      </div>
      <Progress value={score} className="h-2" />
    </div>
  );
}

export function HealthBadge({ value, thresholds, format = "percent" }: { value: number | null; thresholds: [number, number]; format?: "percent" | "ratio" | "number" }) {
  if (value == null) return <span className="font-mono text-[10px] text-muted-foreground/40">—</span>;
  let color: string;
  if (format === "ratio") {
    color = value <= thresholds[0] ? "text-green-600" : value <= thresholds[1] ? "text-amber-500" : "text-red-500";
  } else {
    color = value >= thresholds[1] ? "text-green-600" : value >= thresholds[0] ? "text-amber-500" : "text-red-500";
  }
  const display = format === "percent" ? `${(value * 100).toFixed(1)}%` : value.toFixed(2);
  return <span className={`font-mono text-xs font-medium ${color}`}>{display}</span>;
}

interface AnalyticsStatCardProps {
  label: string;
  value: string;
  sub?: string;
  testId?: string;
}

export function AnalyticsStatCard({ label, value, sub, testId }: AnalyticsStatCardProps) {
  return (
    <div className={`${ANALYTICS_CHART_BG} p-3`} data-testid={testId}>
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">{label}</p>
      <p className="font-mono text-lg font-semibold">{value}</p>
      {sub && <p className="font-mono text-[11px] text-muted-foreground/50 mt-0.5">{sub}</p>}
    </div>
  );
}

export function AnalyticsChartCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`${ANALYTICS_CHART_BG} p-4 ${className}`}>{children}</div>;
}

export function AnalyticsChartLabel({ text }: { text: string }) {
  return <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">{text}</p>;
}

export const AnalyticsTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-background/95 border border-foreground/10 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
      <p className="text-muted-foreground mb-1.5">{label}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 py-0.5">
          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground/80">{entry.name}:</span>
          <span className="font-medium">{typeof entry.value === "number" ? entry.value.toLocaleString(undefined, { maximumFractionDigits: 4 }) : entry.value}</span>
        </div>
      ))}
    </div>
  );
};
