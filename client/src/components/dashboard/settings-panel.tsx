import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { History, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { HistoryLog } from "@shared/schema";
import { timeAgo } from "@/lib/dashboard-utils";
import { SkeletonRow } from "@/components/dashboard/shared";
import { ConfigPanel } from "@/components/dashboard/config-panel";

interface SettingsPanelProps {
  isAdmin?: boolean;
}

export function SettingsPanel({ isAdmin }: SettingsPanelProps) {
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [historyCollapsed, setHistoryCollapsed] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: configData = {} } = useQuery<Record<string, string>>({
    queryKey: ["/api/config"],
  });

  const { data: historyData = [], isLoading: loadingHistory } = useQuery<HistoryLog[]>({
    queryKey: ["/api/history"],
  });

  const updateConfig = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      const res = await apiRequest("PUT", "/api/config", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Settings saved", description: "Changes will apply on the next cycle." });
    },
  });

  return (
    <div className="space-y-6">
      <ConfigPanel configData={configData} updateConfig={updateConfig} isAdmin={isAdmin} />

      <div className="border-t border-foreground/10 pt-6">
        <button
          onClick={() => setHistoryCollapsed(!historyCollapsed)}
          className="w-full flex items-center justify-between mb-4 group"
          aria-expanded={!historyCollapsed}
          data-testid="button-collapse-activity-log"
        >
          <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
            <History className="h-4 w-4" />
            Activity Log
          </h3>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-muted-foreground">{historyData.length} entries</span>
            <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${historyCollapsed ? '' : 'rotate-90'}`} />
          </div>
        </button>

        {!historyCollapsed && (
          <>
            {loadingHistory ? (
              <div data-testid="skeleton-history">
                <SkeletonRow lines={2} />
                <SkeletonRow lines={2} />
              </div>
            ) : historyData.length === 0 ? (
              <div className="py-8 text-center">
                <History className="h-6 w-6 text-muted-foreground/20 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No activity logged yet.</p>
              </div>
            ) : (
              <div className={showAllHistory ? '' : 'max-h-[400px] overflow-y-auto'}>
                {(showAllHistory ? historyData : historyData.slice(0, 20)).map((log, index) => (
                  <div key={log.id} className={`border-t border-foreground/10 py-3 hover:bg-foreground/[0.02] transition-colors ${index % 2 === 1 ? 'bg-foreground/[0.01]' : ''}`} data-testid={`log-${log.id}`}>
                    <div className="flex justify-between items-start mb-1">
                      <p className="text-sm font-medium text-foreground">{log.action}</p>
                      <span className="font-mono text-[10px] text-muted-foreground shrink-0 ml-4">{timeAgo(log.createdAt)}</span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed break-words">{log.reason}</p>
                  </div>
                ))}
                {historyData.length > 20 && (
                  <button
                    onClick={() => setShowAllHistory(!showAllHistory)}
                    className="w-full text-center py-3 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors underline"
                    data-testid="button-toggle-history"
                  >
                    {showAllHistory ? 'Show less' : `Show all ${historyData.length} entries`}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
