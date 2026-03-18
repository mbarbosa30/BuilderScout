import { useState } from "react";
import { DiscoverBuildersPanel } from "@/components/dashboard/intelligence-panel";
import { AnalyticsIntelligencePanel } from "@/components/dashboard/analytics-panel";
import type { AnalyticsSection } from "@/components/dashboard/analytics-panel";
import {
  Search, Users, Radar, Zap, Filter, BarChart3, Camera, BookOpen,
} from "lucide-react";

type IntelligenceSection = "discover" | AnalyticsSection;

const INTELLIGENCE_SECTIONS: { id: IntelligenceSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "discover", label: "Discover", icon: Search },
  { id: "builders", label: "Builders", icon: Users },
  { id: "radar", label: "Rising Stars", icon: Radar },
  { id: "scouting", label: "Scouting", icon: Zap },
  { id: "hidden", label: "Hidden Potential", icon: Filter },
  { id: "revenue", label: "Revenue", icon: BarChart3 },
  { id: "snapshots", label: "Snapshots", icon: Camera },
  { id: "methodology", label: "Methodology", icon: BookOpen },
];

export function IntelligenceTab() {
  const [activeSection, setActiveSection] = useState<IntelligenceSection>("discover");

  return (
    <div className="space-y-0">
      <div className="mb-4">
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Builder Intelligence</h2>
        <p className="text-sm text-muted-foreground mt-1">Discover, evaluate, and analyze builders across platforms.</p>
      </div>

      <div className="flex gap-1 border-b border-foreground/10 overflow-x-auto mb-6" data-testid="nav-intelligence-tabs">
        {INTELLIGENCE_SECTIONS.map(s => (
          <button
            key={s.id}
            onClick={() => setActiveSection(s.id)}
            className={`flex items-center gap-1.5 px-3 py-2.5 font-mono text-xs uppercase tracking-[0.1em] transition-colors border-b-2 whitespace-nowrap ${
              activeSection === s.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            data-testid={`tab-intelligence-${s.id}`}
          >
            <s.icon className="h-3.5 w-3.5" />
            {s.label}
          </button>
        ))}
      </div>

      {activeSection === "discover" ? (
        <DiscoverBuildersPanel />
      ) : (
        <AnalyticsIntelligencePanel externalSection={activeSection} hideNav />
      )}
    </div>
  );
}
