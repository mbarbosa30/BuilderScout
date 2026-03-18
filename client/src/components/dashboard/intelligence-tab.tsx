import { DiscoverBuildersPanel } from "@/components/dashboard/intelligence-panel";
import { AnalyticsIntelligencePanel } from "@/components/dashboard/analytics-panel";

export function IntelligenceTab() {
  return (
    <div className="space-y-0">
      <div className="mb-6">
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Builder Intelligence</h2>
        <p className="text-sm text-muted-foreground mt-1">Discover, evaluate, and analyze builders across platforms.</p>
      </div>
      <DiscoverBuildersPanel />
      <div className="mt-8 border-t border-foreground/10 pt-6">
        <AnalyticsIntelligencePanel />
      </div>
    </div>
  );
}
