import { useState, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  useDebounce,
  scoreColor,
  tractionLevelColor,
  activityStatusColor,
  formatNumber,
  formatDaysAgo,
  getEventConfig,
  formatEventDate,
  VERIFICATION_METHOD_LABELS,
  timeAgo,
  ARCHETYPE_COLORS,
} from "@/lib/utils";
import { ReviewScoreBar, PipelineStep, SkeletonRow } from "@/components/dashboard/shared";
import {
  Search,
  Filter,
  Brain,
  Target,
  Eye,
  Loader2,
  ExternalLink,
  Github,
  FileSearch,
  ChevronDown,
  ChevronUp,
  Users,
  Award,
  Copy,
  Pencil,
  Trash2,
  Save,
  XCircle,
  Link2,
  Plus,
  Rocket,
  RefreshCw,
  Hash,
  Compass,
  Globe,
  Database,
  Sparkles,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  TrendingUp,
  BarChart3,
  Activity,
  Shield,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAccount } from "wagmi";
import { Link } from "wouter";
import type { Scout, BuilderReview } from "@shared/schema";

export interface BuilderRecord {
  id: number;
  talentId: string;
  displayName: string;
  name: string | null;
  bio: string | null;
  imageUrl: string | null;
  mainWallet: string | null;
  humanCheckmark: boolean;
  tags: string[];
  mainRole: string | null;
  rankPosition: number | null;
  score: number | null;
  twitterHandle: string | null;
  githubHandle: string | null;
  traction: Record<string, number | string | null> | null;
  credentials: Record<string, number | string | null> | null;
  walletVerified?: boolean;
  builderCode?: string | null;
  archetype?: string | null;
  discoveredAt: string;
  updatedAt: string;
}

interface BuilderStats {
  total: number;
  withTwitter: number;
  withGithub: number;
}

export function BuilderReviewDialog({ builderId, builderName, open, onOpenChange }: { builderId: number; builderName: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: existingReview, isLoading: loadingExisting } = useQuery<BuilderReview>({
    queryKey: ["/api/builders", builderId, "review"],
    queryFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/review`, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch review");
      return res.json();
    },
    enabled: open,
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/review`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Review failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builders", builderId, "review"] });
      toast({ title: "Review Complete", description: `Deep review for ${builderName} finished.` });
    },
    onError: (err: Error) => {
      toast({ title: "Review Failed", description: err.message, variant: "destructive" });
    },
  });

  const review = reviewMutation.data || existingReview;
  const isReviewing = reviewMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" data-testid={`dialog-review-${builderId}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSearch className="h-5 w-5" />
            Deep Review: {builderName}
          </DialogTitle>
        </DialogHeader>

        {isReviewing && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Analyzing X posts, GitHub repos, and builder profile...</p>
            <p className="text-xs text-muted-foreground/60">This may take 15-30 seconds</p>
          </div>
        )}

        {!isReviewing && !review && !loadingExisting && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <FileSearch className="h-12 w-12 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No review yet for this builder.</p>
            <Button onClick={() => reviewMutation.mutate()} data-testid={`button-start-review-${builderId}`}>
              <Brain className="h-4 w-4 mr-2" />
              Start Deep Review
            </Button>
          </div>
        )}

        {!isReviewing && review && (
          <ScrollArea className="flex-1 overflow-auto pr-4">
            <div className="space-y-4 pb-4">
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center justify-center w-20 h-20 border-2 shrink-0" style={{ borderColor: scoreColor(review.overallScore) }}>
                  <span className="text-2xl font-bold font-mono" style={{ color: scoreColor(review.overallScore) }} data-testid={`text-overall-score-${builderId}`}>
                    {review.overallScore}
                  </span>
                  <span className="text-[10px] text-muted-foreground">Overall</span>
                </div>
                <div className="flex-1 space-y-2">
                  {review.twitterScore != null && (
                    <ReviewScoreBar label="X / Twitter" score={review.twitterScore} color={scoreColor(review.twitterScore)} />
                  )}
                  {review.githubScore != null && (
                    <ReviewScoreBar label="GitHub" score={review.githubScore} color={scoreColor(review.githubScore)} />
                  )}
                  {review.builderProfileScore != null && (
                    <ReviewScoreBar label="Builder Profile" score={review.builderProfileScore} color={scoreColor(review.builderProfileScore)} />
                  )}
                </div>
              </div>

              <Separator />

              <div className="prose prose-sm prose-invert max-w-none">
                {review.reviewText.split("\n").map((line: string, i: number) => {
                  if (line.startsWith("### ")) {
                    return <h3 key={i} className="text-sm font-semibold text-foreground mt-4 mb-1">{line.replace("### ", "")}</h3>;
                  }
                  if (line.startsWith("- ")) {
                    return <li key={i} className="text-xs text-muted-foreground ml-4 list-disc">{line.replace("- ", "")}</li>;
                  }
                  if (line.trim() === "") return <div key={i} className="h-1" />;
                  return <p key={i} className="text-xs text-muted-foreground leading-relaxed">{line}</p>;
                })}
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground/50">
                  Reviewed {review.reviewedAt ? timeAgo(review.reviewedAt) : "just now"}
                </span>
                <Button variant="outline" size="sm" onClick={() => reviewMutation.mutate()} data-testid={`button-re-review-${builderId}`}>
                  <RefreshCw className="h-3 w-3 mr-1.5" />
                  Re-review
                </Button>
              </div>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function BuilderTractionDialog({ builderId, builderName, githubHandle, open, onOpenChange }: {
  builderId: number;
  builderName: string;
  githubHandle: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: existingTraction, isLoading: loadingExisting } = useQuery<any>({
    queryKey: ["/api/builders", builderId, "traction"],
    queryFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/traction`, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch traction");
      return res.json();
    },
    enabled: open,
  });

  const tractionMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/builders/${builderId}/traction`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Traction analysis failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builders", builderId, "traction"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      toast({ title: "Traction Analysis Complete", description: `Traction data for ${builderName} is ready.` });
    },
    onError: (err: Error) => {
      toast({ title: "Traction Analysis Failed", description: err.message, variant: "destructive" });
    },
  });

  const data = tractionMutation.data || existingTraction;
  const isAnalyzing = tractionMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" data-testid={`dialog-traction-${builderId}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Traction Analysis: {builderName}
          </DialogTitle>
        </DialogHeader>

        {isAnalyzing && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Analyzing GitHub activity, social buzz, community mentions...</p>
            <p className="text-xs text-muted-foreground/60">This may take 15-30 seconds</p>
          </div>
        )}

        {!isAnalyzing && !data && !loadingExisting && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <TrendingUp className="h-12 w-12 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No traction data yet for this builder.</p>
            <Button onClick={() => tractionMutation.mutate()} data-testid={`button-start-traction-${builderId}`}>
              <BarChart3 className="h-4 w-4 mr-2" />
              Analyze Traction
            </Button>
          </div>
        )}

        {!isAnalyzing && data && (
          <ScrollArea className="flex-1 overflow-auto pr-4">
            <div className="space-y-4 pb-4">
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center justify-center w-20 h-20 border-2 shrink-0" style={{ borderColor: tractionLevelColor(data.tractionLevel) }}>
                  <span className="text-lg font-bold" style={{ color: tractionLevelColor(data.tractionLevel) }} data-testid={`text-traction-level-${builderId}`}>
                    {data.tractionLevel}
                  </span>
                  <span className="text-[10px] text-muted-foreground">Traction</span>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.totalStars}</div>
                    <div className="text-[10px] text-muted-foreground">Total Stars</div>
                  </div>
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.totalOriginalRepos}</div>
                    <div className="text-[10px] text-muted-foreground">Original Repos</div>
                  </div>
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">{data.npmDownloads?.total ? formatNumber(data.npmDownloads.total) : "0"}</div>
                    <div className="text-[10px] text-muted-foreground">npm Downloads/mo</div>
                  </div>
                  <div className="border border-foreground/10 p-2 text-center">
                    <div className="text-lg font-bold font-mono text-foreground">
                      {data.webTraffic?.bestTrancoRank ? `#${formatNumber(data.webTraffic.bestTrancoRank)}` : "N/A"}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Best Traffic Rank</div>
                  </div>
                </div>
              </div>

              {data.activity && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2 flex items-center gap-2">
                      Development Activity
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{
                        backgroundColor: activityStatusColor(data.activity.activityStatus) + "20",
                        color: activityStatusColor(data.activity.activityStatus),
                      }} data-testid={`text-activity-status-${builderId}`}>
                        {data.activity.activityStatus}
                      </span>
                    </h4>
                    <div className="grid grid-cols-3 gap-2 mb-2">
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.monthlyCommits}</div>
                        <div className="text-[10px] text-muted-foreground">Commits/month</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.yearlyCommits}</div>
                        <div className="text-[10px] text-muted-foreground">Commits/year</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.activity.totalContributors}</div>
                        <div className="text-[10px] text-muted-foreground">Contributors</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {data.activity.avgHealthPercentage > 0 && (
                        <div className="flex items-center gap-2 flex-1">
                          <span className="text-[10px] text-muted-foreground">Health</span>
                          <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full" style={{
                              width: `${data.activity.avgHealthPercentage}%`,
                              backgroundColor: data.activity.avgHealthPercentage > 50 ? "#22c55e" : data.activity.avgHealthPercentage > 25 ? "#eab308" : "#f97316",
                            }} />
                          </div>
                          <span className="text-[10px] font-mono text-muted-foreground">{data.activity.avgHealthPercentage}%</span>
                        </div>
                      )}
                      <span className="text-[10px] text-muted-foreground">
                        Last push: {formatDaysAgo(data.activity.lastPushDaysAgo)}
                      </span>
                      <span className="text-[10px] text-muted-foreground/50">
                        {data.activity.repoCount} repos
                      </span>
                    </div>
                  </div>
                </>
              )}

              {data.socialBuzz && (data.socialBuzz.tweetCount > 0 || data.socialBuzz.projectUrlsSearched > 0) && (
                <>
                  <Separator />
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-semibold text-foreground">Social Buzz (X)</h4>
                      {data.socialBuzz.engagementScore > 0 && (
                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          data.socialBuzz.engagementScore > 500 ? "text-primary bg-primary/10" :
                          data.socialBuzz.engagementScore > 50 ? "text-foreground bg-muted" :
                          "text-muted-foreground bg-muted/30"
                        }`} data-testid="text-engagement-score">
                          Engagement: {formatNumber(data.socialBuzz.engagementScore)}
                        </span>
                      )}
                    </div>
                    {data.socialBuzz.tweetCount > 0 ? (
                      <>
                        <div className="grid grid-cols-4 gap-2 mb-2">
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{data.socialBuzz.tweetCount}</div>
                            <div className="text-[10px] text-muted-foreground">Total Tweets</div>
                          </div>
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalLikes)}</div>
                            <div className="text-[10px] text-muted-foreground">Likes</div>
                          </div>
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalRetweets)}</div>
                            <div className="text-[10px] text-muted-foreground">Retweets</div>
                          </div>
                          <div className="border border-foreground/10 p-2 text-center">
                            <div className="text-base font-bold font-mono text-foreground">{formatNumber(data.socialBuzz.totalReplies)}</div>
                            <div className="text-[10px] text-muted-foreground">Replies</div>
                          </div>
                        </div>
                        {(data.socialBuzz.ownTweets > 0 || data.socialBuzz.mentionTweets > 0 || data.socialBuzz.projectTweets > 0) && (
                          <div className="grid grid-cols-3 gap-2">
                            <div className="border border-foreground/10 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-foreground">{data.socialBuzz.ownTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Own Tweets</div>
                            </div>
                            <div className="border border-foreground/10 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-foreground">{data.socialBuzz.mentionTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Mentions</div>
                            </div>
                            <div className="border border-foreground/10 p-1.5 text-center">
                              <div className="text-sm font-bold font-mono text-foreground">{data.socialBuzz.projectTweets || 0}</div>
                              <div className="text-[9px] text-muted-foreground">Project Links</div>
                            </div>
                          </div>
                        )}
                        <p className="text-[9px] text-muted-foreground/50 mt-1">Last 7 days from X. Engagement = likes + retweets x3 + replies x2</p>
                      </>
                    ) : (
                      <p className="text-[10px] text-muted-foreground/60">No recent tweets found ({data.socialBuzz.projectUrlsSearched} queries searched)</p>
                    )}
                  </div>
                </>
              )}

              {data.hackerNews && data.hackerNews.totalStories > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">Hacker News</h4>
                    <div className="grid grid-cols-3 gap-2 mb-2">
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.totalStories}</div>
                        <div className="text-[10px] text-muted-foreground">Stories</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.topStoryPoints}</div>
                        <div className="text-[10px] text-muted-foreground">Top Points</div>
                      </div>
                      <div className="border border-foreground/10 p-2 text-center">
                        <div className="text-base font-bold font-mono text-foreground">{data.hackerNews.totalComments}</div>
                        <div className="text-[10px] text-muted-foreground">Comments</div>
                      </div>
                    </div>
                    {data.hackerNews.topStoryTitle && (
                      <p className="text-[10px] text-muted-foreground/80 truncate">Top: "{data.hackerNews.topStoryTitle}"</p>
                    )}
                  </div>
                </>
              )}

              {data.npmDownloads?.packages?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">npm Packages</h4>
                    <div className="space-y-1.5">
                      {data.npmDownloads.packages.map((pkg: { name: string; downloads: number }) => (
                        <div key={pkg.name} className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5">
                          <span className="text-xs font-mono text-muted-foreground">{pkg.name}</span>
                          <span className="text-xs font-bold font-mono text-foreground">{formatNumber(pkg.downloads)}/mo</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {data.webTraffic?.projects?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">Web Traffic</h4>
                    <div className="space-y-1.5">
                      {data.webTraffic.projects.map((proj: { domain: string; trancoRank?: number; waybackAvailable?: boolean }) => (
                        <div key={proj.domain} className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5">
                          <span className="text-xs text-muted-foreground">{proj.domain}</span>
                          <div className="flex items-center gap-3">
                            {proj.trancoRank && <span className="text-xs font-mono text-foreground">Tranco #{formatNumber(proj.trancoRank)}</span>}
                            {proj.waybackAvailable && <span className="text-[10px] text-muted-foreground/60">Archived</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {data.projects?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-xs font-semibold text-foreground mb-2">Projects (non-fork)</h4>
                    <div className="space-y-1.5">
                      {data.projects.map((proj: { name: string; url: string; homepage?: string; stars: number; npmDownloads: number | null; trancoRank?: number }) => (
                        <div key={proj.name} className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <a href={proj.url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary hover:underline truncate">{proj.name}</a>
                            {proj.homepage && (
                              <a href={proj.homepage} target="_blank" rel="noopener noreferrer" className="text-[10px] text-muted-foreground hover:text-foreground">
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-muted-foreground">{proj.stars} &#9733;</span>
                            {proj.npmDownloads !== null && <span className="text-[10px] text-primary">{formatNumber(proj.npmDownloads)} dl</span>}
                            {proj.trancoRank && <span className="text-[10px] text-muted-foreground">#{formatNumber(proj.trancoRank)}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <Separator />

              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground/50">
                  Analyzed {data.analyzedAt ? timeAgo(data.analyzedAt) : "just now"} | {data.ecosystemRepos} ecosystem repos found
                </span>
                <Button variant="outline" size="sm" onClick={() => tractionMutation.mutate()} data-testid={`button-re-traction-${builderId}`}>
                  <RefreshCw className="h-3 w-3 mr-1.5" />
                  Re-analyze
                </Button>
              </div>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function WalletBackfillSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: coverage, isLoading: loadingCoverage } = useQuery<{ total: number; withWallet: number; missing: number }>({
    queryKey: ["/api/admin/builders/wallet-backfill/coverage"],
    refetchInterval: 30000,
  });

  const { data: status } = useQuery<{ running: boolean; startedAt: string | null; completedAt: string | null; result: Record<string, unknown> | null; error: string | null }>({
    queryKey: ["/api/admin/builders/wallet-backfill/status"],
    refetchInterval: (q) => (q.state.data?.running ? 3000 : false),
  });

  const backfillMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/builders/wallet-backfill", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || "Backfill failed");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Wallet Backfill Started", description: "Fetching wallets from Talent Protocol for builders without one..." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/builders/wallet-backfill/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/builders/wallet-backfill/coverage"] });
    },
    onError: (err: Error) => {
      toast({ title: "Backfill Failed", description: err.message, variant: "destructive" });
    },
  });

  const isRunning = status?.running || backfillMutation.isPending;
  const pct = coverage && coverage.total > 0 ? Math.round((coverage.withWallet / coverage.total) * 100) : null;

  return (
    <div className="border-t border-foreground/10 py-4 space-y-3" data-testid="section-wallet-backfill">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Wallet Coverage</p>
        <Button
          onClick={() => backfillMutation.mutate()}
          disabled={isRunning || loadingCoverage}
          variant="outline"
          size="sm"
          className="h-7 px-3 text-[10px] font-mono uppercase tracking-[0.1em]"
          data-testid="button-wallet-backfill"
        >
          {isRunning ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin mr-1.5" />
              Running...
            </>
          ) : (
            <>
              <Database className="h-3 w-3 mr-1.5" />
              Backfill Wallets
            </>
          )}
        </Button>
      </div>

      {coverage && (
        <div className="space-y-2">
          <div className="flex items-baseline gap-6">
            <div>
              <p className="font-mono text-lg font-bold text-emerald-400" data-testid="text-wallet-with">{coverage.withWallet}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">With Wallet</p>
            </div>
            <span className="text-muted-foreground/30 font-mono">|</span>
            <div>
              <p className="font-mono text-lg font-bold text-orange-400" data-testid="text-wallet-missing">{coverage.missing}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Missing</p>
            </div>
            <span className="text-muted-foreground/30 font-mono">|</span>
            <div>
              <p className="font-mono text-lg font-bold" data-testid="text-wallet-total">{coverage.total}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">TP Builders</p>
            </div>
          </div>
          {pct !== null && (
            <div className="flex items-center gap-2">
              <Progress value={pct} className="h-1.5 flex-1" />
              <span className="font-mono text-[10px] text-muted-foreground shrink-0">{pct}%</span>
            </div>
          )}
        </div>
      )}

      {status?.result && !status.running && (
        <p className="text-[10px] text-muted-foreground font-mono" data-testid="text-backfill-result">
          Last run: {String(status.result.found ?? 0)} found · {String(status.result.notFound ?? 0)} not found · {String(status.result.errors ?? 0)} errors · {String(status.result.total ?? 0)} total
          {status.completedAt ? ` · ${new Date(status.completedAt).toLocaleTimeString()}` : ""}
        </p>
      )}

      {status?.error && !status.running && (
        <p className="text-[10px] text-destructive font-mono" data-testid="text-backfill-error">Error: {status.error}</p>
      )}
    </div>
  );
}

export function DiscoverBuildersPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchText, setSearchText] = useState("");
  const debouncedSearch = useDebounce(searchText, 300);
  const [filterTwitter, setFilterTwitter] = useState(false);
  const [filterGithub, setFilterGithub] = useState(false);
  const [filterRanked, setFilterRanked] = useState(true);
  const [filterArchetype, setFilterArchetype] = useState<string>("all");
  const [builderSortBy, setBuilderSortBy] = useState<string>("rank");
  const [page, setPage] = useState(0);
  const [addHandle, setAddHandle] = useState("");
  const [reviewBuilder, setReviewBuilder] = useState<{ id: number; name: string } | null>(null);
  const [tractionBuilder, setTractionBuilder] = useState<{ id: number; name: string; githubHandle: string } | null>(null);
  const [activityBuilder, setActivityBuilder] = useState<{ id: number; name: string; hasTalent: boolean } | null>(null);
  const [codeRegistryOpen, setCodeRegistryOpen] = useState(false);
  const [managingBuilder, setManagingBuilder] = useState<BuilderRecord | null>(null);
  const [showAllBuilders, setShowAllBuilders] = useState(false);
  const pageSize = 50;
  const collapsedCount = 10;

  const { data: stats } = useQuery<BuilderStats>({
    queryKey: ["/api/builders/stats"],
  });

  const { data: rawBuilders = [], isLoading } = useQuery<BuilderRecord[]>({
    queryKey: ["/api/builders", debouncedSearch, filterTwitter, filterGithub, filterRanked, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (filterTwitter) params.set("hasTwitter", "true");
      if (filterGithub) params.set("hasGithub", "true");
      if (filterRanked) params.set("ranked", "true");
      const res = await fetch(`/api/builders?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const builders = useMemo(() => {
    if (!filterArchetype || filterArchetype === "all") return rawBuilders;
    return rawBuilders.filter(b => {
      const shape = b.archetype ?? null;
      const domain = (b.credentials?.githubDomainTag as string | null) ?? null;
      return shape === filterArchetype || domain === filterArchetype;
    });
  }, [rawBuilders, filterArchetype]);

  const syncMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/builders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchSize: 100 }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Sync failed");
      return res.json();
    },
    onSuccess: (data: Record<string, unknown>) => {
      toast({
        title: "Sync Complete",
        description: `Fetched ${data.fetched} builders (${data.created} new, ${data.updated} updated). Total: ${data.total}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders/stats"] });
    },
    onError: () => {
      toast({ title: "Sync Failed", description: "Could not sync builders. Please try again.", variant: "destructive" });
    },
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/builders/clear", {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to clear builders");
      return res.json();
    },
    onSuccess: (data: Record<string, unknown>) => {
      toast({
        title: "Builders Cleared",
        description: `Removed ${data.deleted} builders. You can now sync fresh data.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders/stats"] });
    },
    onError: () => {
      toast({ title: "Clear Failed", description: "Could not clear builders.", variant: "destructive" });
    },
  });

  const addBuilderMutation = useMutation({
    mutationFn: async (handle: string) => {
      const res = await fetch("/api/builders/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ twitterHandle: handle }),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Lookup failed");
      }
      return res.json();
    },
    onSuccess: (data: Record<string, unknown>) => {
      const parts = [data.displayName || data.twitterHandle];
      if (data.score) parts.push(`Score: ${data.score}`);
      if (data.githubHandle) parts.push(`GitHub: ${data.githubHandle}`);
      toast({
        title: "Builder Added",
        description: parts.join(" · "),
      });
      setAddHandle("");
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builders/stats"] });
    },
    onError: (err: Error) => {
      toast({ title: "Add Failed", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="space-y-6" data-testid="panel-discover">
      <div>
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium" data-testid="text-discover-title">Discover Builders</h2>
        <p className="text-sm text-muted-foreground">
          Browse top-ranked builders saved from Talent Protocol.
        </p>
      </div>

      {stats && (
        <div className="flex items-baseline gap-8 border-t border-foreground/10 py-3">
          <div>
            <p className="font-mono text-2xl font-bold" data-testid="text-stats-total">{stats.total}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Tracked</p>
          </div>
          <span className="text-muted-foreground/30 font-mono">|</span>
          <div>
            <p className="font-mono text-2xl font-bold" data-testid="text-stats-twitter">{stats.withTwitter}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">X Profile</p>
          </div>
          <span className="text-muted-foreground/30 font-mono">|</span>
          <div>
            <p className="font-mono text-2xl font-bold" data-testid="text-stats-github">{stats.withGithub}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">GitHub</p>
          </div>
        </div>
      )}

      <BuilderCodeRegistrySection />

      <WalletBackfillSection />

      <div className="border-t border-foreground/10 py-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search builders..."
              value={searchText}
              onChange={(e) => { setSearchText(e.target.value); setPage(0); }}
              className="pl-8 h-8 text-xs font-mono"
              data-testid="input-search-builders"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Switch
                checked={filterTwitter}
                onCheckedChange={(v) => { setFilterTwitter(v); setPage(0); }}
                data-testid="switch-filter-twitter"
              />
              <Label className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">X</Label>
            </div>
            <div className="flex items-center gap-1.5">
              <Switch
                checked={filterGithub}
                onCheckedChange={(v) => { setFilterGithub(v); setPage(0); }}
                data-testid="switch-filter-github"
              />
              <Label className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">GitHub</Label>
            </div>
            <div className="flex items-center gap-1.5">
              <Switch
                checked={filterRanked}
                onCheckedChange={(v) => { setFilterRanked(v); setPage(0); }}
                data-testid="switch-filter-ranked"
              />
              <Label className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Ranked</Label>
            </div>
            <Select
              value={filterArchetype}
              onValueChange={(v) => { setFilterArchetype(v); setPage(0); }}
              data-testid="select-filter-archetype"
            >
              <SelectTrigger className="h-8 w-44 text-xs font-mono">
                <SelectValue placeholder="Archetype" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-mono">All Archetypes</SelectItem>
                <SelectGroup>
                  <SelectLabel className="text-[10px] font-mono uppercase tracking-[0.1em] text-muted-foreground px-2 py-1">Domain</SelectLabel>
                  {["AI Builder","DeFi Protocol","NFT/GameFi","Infrastructure","Data/Analytics","Security","Serial Launcher"].map(d => (
                    <SelectItem key={d} value={d} className="text-xs font-mono">
                      <span style={{ color: ARCHETYPE_COLORS[d] ?? "#94a3b8" }}>{d}</span>
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel className="text-[10px] font-mono uppercase tracking-[0.1em] text-muted-foreground px-2 py-1">Shape</SelectLabel>
                  {["Code-First","Onchain Native","Social Builder","Full Stack","Open Source Maintainer","Consistent Shipper","Emerging"].map(s => (
                    <SelectItem key={s} value={s} className="text-xs font-mono">
                      <span style={{ color: ARCHETYPE_COLORS[s] ?? "#94a3b8" }}>{s}</span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1.5">
            <Input
              placeholder="@username"
              value={addHandle}
              onChange={(e) => setAddHandle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && addHandle.trim() && !addBuilderMutation.isPending) {
                  addBuilderMutation.mutate(addHandle.trim());
                }
              }}
              className="h-8 w-32 text-xs font-mono"
              data-testid="input-add-builder"
            />
            <Button
              onClick={() => addHandle.trim() && addBuilderMutation.mutate(addHandle.trim())}
              disabled={addBuilderMutation.isPending || !addHandle.trim()}
              variant="outline"
              className="h-8 px-3 text-xs font-mono uppercase tracking-[0.1em]"
              data-testid="button-add-builder"
              >
                {addBuilderMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add
                  </>
                )}
              </Button>
            </div>

            <Button
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
              className="h-8 px-4 text-xs"
              data-testid="button-sync-builders"
            >
              {syncMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  Syncing...
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  Sync More Builders
                </>
              )}
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  disabled={clearMutation.isPending || !stats?.total}
                  className="h-8 px-3 text-xs border-destructive/50 text-destructive hover:bg-destructive/10"
                  data-testid="button-clear-builders"
                >
                  {clearMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Clear All
                    </>
                  )}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear all builders?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will remove all {stats?.total ?? 0} builders from the database. You can sync fresh data afterward using "Sync More Builders".
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => clearMutation.mutate()}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    data-testid="button-confirm-clear"
                  >
                    Clear All Builders
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

      {syncMutation.isPending && (
        <div className="flex flex-col items-center justify-center py-8 gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Fetching and enriching the next batch of builders...</p>
          <p className="text-xs text-muted-foreground">This may take a moment as we look up X and GitHub profiles.</p>
        </div>
      )}

      {isLoading && !syncMutation.isPending && (
        <div data-testid="skeleton-builders">
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
          <SkeletonRow lines={2} />
        </div>
      )}

      {!isLoading && builders.length === 0 && stats?.total === 0 && (
        <div className="text-center py-16 border-t border-foreground/10">
          <Compass className="h-10 w-10 text-muted-foreground/20 mx-auto mb-3" />
          <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-2">No Builders Yet</p>
          <p className="text-sm text-muted-foreground mb-4">Sync your first batch of top builders from Talent Protocol to get started.</p>
          <Button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="h-9 px-6 text-xs font-mono uppercase tracking-[0.1em]"
            data-testid="button-sync-empty"
          >
            {syncMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
            Sync Now
          </Button>
        </div>
      )}

      {!isLoading && builders.length === 0 && stats && stats.total > 0 && (
        <div className="text-center py-16">
          <Filter className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No builders match your current filters.</p>
          <p className="text-xs text-muted-foreground mt-1">Try adjusting your search or filters.</p>
        </div>
      )}

      {!isLoading && builders.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Sort:</span>
            <select
              value={builderSortBy}
              onChange={(e) => setBuilderSortBy(e.target.value)}
              className="font-mono text-[10px] bg-transparent border border-foreground/10 px-1.5 py-0.5 text-foreground"
              data-testid="select-builder-sort"
            >
              <option value="rank">Rank</option>
              <option value="score">Builder Score</option>
              <option value="github">GitHub Contributions</option>
              <option value="onchain">Onchain Transactions</option>
              <option value="rewards">Builder Rewards</option>
              <option value="recent">Recently Added</option>
            </select>
          </div>
          <div>
            {(() => {
              const sorted = [...builders].sort((a, b) => {
                const getCred = (builder: BuilderRecord, key: string) => {
                  const creds = builder.credentials as Record<string, number> | null;
                  return creds?.[key] ?? 0;
                };
                switch (builderSortBy) {
                  case "score":
                    return (b.score ?? 0) - (a.score ?? 0);
                  case "github":
                    return getCred(b, "githubTotalContributions") - getCred(a, "githubTotalContributions");
                  case "onchain":
                    return getCred(b, "onchainTotalContractTx") - getCred(a, "onchainTotalContractTx");
                  case "rewards":
                    return getCred(b, "talentBuilderRewardsUsd") - getCred(a, "talentBuilderRewardsUsd");
                  case "recent":
                    return new Date(b.discoveredAt ?? 0).getTime() - new Date(a.discoveredAt ?? 0).getTime();
                  default:
                    return (a.rankPosition ?? 999999) - (b.rankPosition ?? 999999);
                }
              });
              const displayed = showAllBuilders ? sorted : sorted.slice(0, collapsedCount);
              const hasMore = sorted.length > collapsedCount;
              return (<>
                {displayed.map((builder) => (
              <div key={builder.id} className="border-t border-foreground/10 py-3 flex gap-4 hover:bg-foreground/[0.02] transition-colors" data-testid={`card-builder-${builder.id}`}>
                <div className="shrink-0 w-12 text-right pt-0.5">
                  {builder.score !== null && (
                    <p className="font-mono text-xl font-bold" data-testid={`text-score-${builder.id}`}>{builder.score}</p>
                  )}
                  {builder.rankPosition && (
                    <p className="font-mono text-[10px] text-muted-foreground" data-testid={`text-rank-${builder.id}`}>#{builder.rankPosition}</p>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link href={`/builder/${builder.id}`} className="text-sm font-medium truncate hover:text-emerald-400 transition-colors" data-testid={`text-name-${builder.id}`}>{builder.displayName || builder.name}</Link>
                    {builder.humanCheckmark && (
                      <span className="flex items-center gap-1 shrink-0" data-testid={`badge-verified-${builder.id}`}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                        {(() => {
                          const creds = builder.credentials as Record<string, unknown> | null;
                          const methods = (creds?.humanVerificationMethods as string[]) || [];
                          if (methods.length === 0) return null;
                          return <span className="font-mono text-[9px] text-primary/70">{methods.map(m => VERIFICATION_METHOD_LABELS[m] || m).join(", ")}</span>;
                        })()}
                      </span>
                    )}
                    {builder.mainRole && (
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground shrink-0">{builder.mainRole}</span>
                    )}
                  </div>

                  {builder.bio && (
                    <p className="text-xs text-muted-foreground line-clamp-1" data-testid={`text-bio-${builder.id}`}>{builder.bio}</p>
                  )}

                  {(() => {
                    const creds = builder.credentials as Record<string, number> | null;
                    if (!creds) return null;
                    const items: { label: string; value: string; color: string }[] = [];
                    if (creds.githubTotalContributions != null && creds.githubTotalContributions > 0) {
                      items.push({ label: "GH", value: formatNumber(creds.githubTotalContributions), color: "text-foreground" });
                    }
                    if (creds.onchainTotalContractTx != null && creds.onchainTotalContractTx > 0) {
                      items.push({ label: "Tx", value: formatNumber(creds.onchainTotalContractTx), color: "text-foreground" });
                    }
                    if (creds.onchainMainnetContractsDeployed != null && creds.onchainMainnetContractsDeployed > 0) {
                      items.push({ label: "Deployed", value: String(creds.onchainMainnetContractsDeployed), color: "text-foreground" });
                    }
                    if (creds.talentBuilderRewardsUsd != null && creds.talentBuilderRewardsUsd > 0) {
                      items.push({ label: "Rewards", value: "$" + formatNumber(creds.talentBuilderRewardsUsd), color: "text-foreground" });
                    }
                    if (items.length === 0) return null;
                    return (
                      <div className="flex items-center gap-3 flex-wrap">
                        {items.map((item) => (
                          <span key={item.label} className="font-mono text-[10px] text-muted-foreground">
                            {item.label} <span className={`font-medium ${item.color}`}>{item.value}</span>
                          </span>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="flex items-center gap-3 flex-wrap">
                    {builder.tags?.length > 0 && builder.tags.map((tag) => (
                      <span key={tag} className="font-mono text-[10px] text-muted-foreground">{tag}</span>
                    ))}
                    {builder.mainWallet && (
                      <span className="font-mono text-[10px] text-muted-foreground/40">
                        {builder.mainWallet.slice(0, 6)}...{builder.mainWallet.slice(-4)}
                      </span>
                    )}
                    {builder.walletVerified && (
                      <span className="font-mono text-[10px] text-emerald-400 flex items-center gap-0.5">
                        <Shield className="h-2.5 w-2.5" /> verified
                      </span>
                    )}
                    {builder.builderCode && (
                      <span className="font-mono text-[10px] text-primary/80">
                        {builder.builderCode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button
                    onClick={() => setReviewBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder" })}
                    className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                    data-testid={`button-review-${builder.id}`}
                  >
                    Review
                  </button>

                  {builder.githubHandle && (
                    <button
                      onClick={() => setTractionBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder", githubHandle: builder.githubHandle! })}
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`button-traction-${builder.id}`}
                    >
                      Traction
                    </button>
                  )}

                  {builder.talentId && !builder.talentId.startsWith("manual_") && (
                    <button
                      onClick={() => setActivityBuilder({ id: builder.id, name: builder.displayName || builder.name || "Builder", hasTalent: true })}
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`button-activity-${builder.id}`}
                    >
                      Activity
                    </button>
                  )}

                  <button
                    onClick={() => setManagingBuilder(builder)}
                    className="font-mono text-[10px] text-primary hover:text-primary/80 underline"
                    data-testid={`button-manage-code-${builder.id}`}
                  >
                    Builder Code
                  </button>

                  {builder.twitterHandle ? (
                    <a
                      href={`https://x.com/${builder.twitterHandle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`link-twitter-${builder.id}`}
                    >
                      @{builder.twitterHandle}
                    </a>
                  ) : (
                    <span className="font-mono text-[10px] text-muted-foreground/30" data-testid={`text-no-twitter-${builder.id}`}>No X</span>
                  )}

                  {builder.githubHandle && (
                    <a
                      href={`https://github.com/${builder.githubHandle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
                      data-testid={`link-github-${builder.id}`}
                    >
                      {builder.githubHandle}
                    </a>
                  )}
                </div>
              </div>
            ))}
                {hasMore && (
                  <button
                    onClick={() => setShowAllBuilders(!showAllBuilders)}
                    className="w-full border-t border-foreground/10 py-3 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors flex items-center justify-center gap-1.5"
                    data-testid="button-toggle-builders"
                  >
                    {showAllBuilders ? `Show top ${collapsedCount}` : `Show all ${sorted.length} builders`}
                    <span className="text-[10px]">{showAllBuilders ? "▲" : "▼"}</span>
                  </button>
                )}
              </>);
            })()}
          </div>

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-muted-foreground" data-testid="text-page-info">
              Showing {page * pageSize + 1}–{page * pageSize + builders.length} of {stats?.total || "?"}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage(p => p - 1)}
                className="h-7 text-xs"
                data-testid="button-prev-page"
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={builders.length < pageSize}
                onClick={() => setPage(p => p + 1)}
                className="h-7 text-xs"
                data-testid="button-next-page"
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      {reviewBuilder && (
        <BuilderReviewDialog
          builderId={reviewBuilder.id}
          builderName={reviewBuilder.name}
          open={!!reviewBuilder}
          onOpenChange={(open) => { if (!open) setReviewBuilder(null); }}
        />
      )}

      {tractionBuilder && (
        <BuilderTractionDialog
          builderId={tractionBuilder.id}
          builderName={tractionBuilder.name}
          githubHandle={tractionBuilder.githubHandle}
          open={!!tractionBuilder}
          onOpenChange={(open) => { if (!open) setTractionBuilder(null); }}
        />
      )}

      {activityBuilder && (
        <BuilderActivityDialog
          builderId={activityBuilder.id}
          builderName={activityBuilder.name}
          open={!!activityBuilder}
          onOpenChange={(open) => { if (!open) setActivityBuilder(null); }}
        />
      )}

      {managingBuilder && (
        <BuilderCodeManageDialog
          builder={managingBuilder}
          open={!!managingBuilder}
          onOpenChange={(open) => { if (!open) setManagingBuilder(null); }}
        />
      )}
    </div>
  );
}

export function BuilderCodeRegistrySection() {
  const { data: registry } = useQuery<{
    total: number;
    withCodes: number;
    withVerifiedWallets: number;
    withTalentProfiles: number;
    builders: Array<{
      id: number;
      displayName: string;
      twitterHandle: string | null;
      imageUrl: string | null;
      builderCode: string | null;
      walletVerified: boolean;
      mainWallet: string | null;
      score: number | null;
      humanCheckmark: boolean;
      talentLinked: boolean;
    }>;
  }>({
    queryKey: ["/api/builders/code-registry"],
  });

  if (!registry) return null;

  const buildersWithCodes = registry.builders.filter(b => b.builderCode);
  if (buildersWithCodes.length === 0 && registry.withVerifiedWallets === 0) return null;

  return (
    <div className="border-t border-foreground/10 py-4 space-y-3" data-testid="section-code-registry">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Builder Code Registry</p>
      </div>

      <div className="flex items-baseline gap-6">
        <div>
          <p className="font-mono text-lg font-bold text-primary">{registry.withCodes}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Codes</p>
        </div>
        <span className="text-muted-foreground/30 font-mono">|</span>
        <div>
          <p className="font-mono text-lg font-bold text-emerald-400">{registry.withVerifiedWallets}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Verified</p>
        </div>
        <span className="text-muted-foreground/30 font-mono">|</span>
        <div>
          <p className="font-mono text-lg font-bold">{registry.withTalentProfiles}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Talent Linked</p>
        </div>
      </div>

      {buildersWithCodes.length > 0 && (
        <div className="space-y-1">
          {buildersWithCodes.map(b => (
            <div key={b.id} className="flex items-center gap-3 py-1.5 px-2 bg-foreground/[0.02] border border-foreground/5" data-testid={`registry-builder-${b.id}`}>
              {b.imageUrl ? (
                <img src={b.imageUrl} alt="" className="h-5 w-5 rounded-full shrink-0" />
              ) : (
                <div className="h-5 w-5 rounded-full bg-foreground/10 shrink-0" />
              )}
              <span className="text-xs font-medium truncate">{b.displayName}</span>
              {b.twitterHandle && (
                <span className="font-mono text-[10px] text-muted-foreground">@{b.twitterHandle}</span>
              )}
              <span className="font-mono text-[10px] text-primary ml-auto">{b.builderCode}</span>
              {b.walletVerified && <Shield className="h-3 w-3 text-emerald-400 shrink-0" />}
              {b.score !== null && (
                <span className="font-mono text-[10px] text-muted-foreground">{b.score}</span>
              )}
              {b.humanCheckmark && <CheckCircle2 className="h-3 w-3 text-primary shrink-0" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BuilderCodeManageDialog({ builder, open, onOpenChange }: { builder: BuilderRecord; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { address, isConnected } = useAccount();
  const [codeInput, setCodeInput] = useState(builder.builderCode || "");
  const [verifyStatus, setVerifyStatus] = useState<"idle" | "signing" | "verifying" | "success" | "error">("idle");
  const [talentResult, setTalentResult] = useState<any>(null);

  const isVerified = builder.walletVerified;

  const setCodeMutation = useMutation({
    mutationFn: async (builderCode: string) => {
      const res = await fetch(`/api/builders/${builder.id}/builder-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ builderCode }),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to set builder code");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Builder Code Set", description: `Code ${codeInput} saved for ${builder.displayName || builder.name}` });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const handleVerifyWallet = async () => {
    if (!isConnected || !address) {
      toast({ title: "Connect Wallet", description: "Please connect your wallet first.", variant: "destructive" });
      return;
    }

    try {
      setVerifyStatus("signing");
      const message = `Verify wallet ownership for BuilderScout builder #${builder.id}\nWallet: ${address}`;

      const { signMessage } = await import("@wagmi/core");
      const { wagmiConfig } = await import("@/lib/web3");
      const signature = await signMessage(wagmiConfig, { message });

      setVerifyStatus("verifying");
      const res = await fetch(`/api/builders/${builder.id}/verify-wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: address, signature, message }),
        credentials: "include",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Verification failed");
      }

      const data = await res.json();
      setVerifyStatus("success");
      setTalentResult(data.talentCorrelation);
      toast({ title: "Wallet Verified", description: `${address.slice(0, 6)}...${address.slice(-4)} verified for ${builder.displayName || builder.name}` });
      queryClient.invalidateQueries({ queryKey: ["/api/builders"] });
    } catch (err: unknown) {
      setVerifyStatus("error");
      const message = err instanceof Error ? err.message : "Could not verify wallet";
      toast({ title: "Verification Failed", description: message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm uppercase tracking-[0.1em]">
            Builder Code — {builder.displayName || builder.name}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Register an ERC-8021 Builder Code and verify wallet ownership for on-chain attribution.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 pt-2">
          <div className="space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Wallet Verification</p>
            {isVerified || verifyStatus === "success" ? (
              <div className="flex items-center gap-2 px-3 py-2 border border-emerald-400/20 bg-emerald-400/5">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-[11px] text-emerald-400">
                  Wallet verified: {builder.mainWallet ? `${builder.mainWallet.slice(0, 6)}...${builder.mainWallet.slice(-4)}` : "Connected"}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Connect your wallet and sign a message to verify ownership. This links the wallet to the builder's Talent Protocol profile.
                </p>
                {!isConnected ? (
                  <p className="text-xs text-amber-400">Connect a wallet using the header button first.</p>
                ) : (
                  <button
                    onClick={handleVerifyWallet}
                    disabled={verifyStatus === "signing" || verifyStatus === "verifying"}
                    className="w-full h-9 text-xs font-mono uppercase tracking-[0.1em] border border-foreground/10 hover:border-foreground/20 transition-colors disabled:opacity-50"
                    data-testid="button-verify-wallet"
                  >
                    {verifyStatus === "signing" ? (
                      <><Loader2 className="h-3 w-3 animate-spin inline mr-1.5" /> Sign Message...</>
                    ) : verifyStatus === "verifying" ? (
                      <><Loader2 className="h-3 w-3 animate-spin inline mr-1.5" /> Verifying...</>
                    ) : (
                      <><Shield className="h-3 w-3 inline mr-1.5" /> Verify Wallet ({address?.slice(0, 6)}...{address?.slice(-4)})</>
                    )}
                  </button>
                )}
              </div>
            )}

            {talentResult?.found && (
              <div className="flex items-center gap-2 px-3 py-2 border border-primary/20 bg-primary/5">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                <span className="text-[11px] text-primary">
                  Linked to Talent Protocol: {talentResult.displayName} (Score: {talentResult.score ?? "N/A"})
                </span>
              </div>
            )}
            {talentResult && !talentResult.found && (
              <div className="flex items-center gap-2 px-3 py-2 border border-foreground/10 bg-foreground/[0.02]">
                <span className="text-[11px] text-muted-foreground">
                  No Talent Protocol profile found for this wallet
                </span>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-foreground/10 pt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">ERC-8021 Builder Code</p>
            <p className="text-xs text-muted-foreground">
              Enter the builder code from{" "}
              <a href="https://base.dev" target="_blank" rel="noopener noreferrer" className="text-primary underline">base.dev</a>.
              Trades of this builder's token will carry their code for attribution.
            </p>
            <div className="flex items-center gap-2">
              <Input
                placeholder="bc_xxxxxxxx"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                className="h-8 text-xs font-mono flex-1"
                data-testid="input-builder-code"
              />
              <Button
                onClick={() => setCodeMutation.mutate(codeInput)}
                disabled={setCodeMutation.isPending || !codeInput.startsWith("bc_")}
                variant="outline"
                className="h-8 px-3 text-xs font-mono uppercase tracking-[0.1em]"
                data-testid="button-save-builder-code"
              >
                {setCodeMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Save"}
              </Button>
            </div>
            {codeInput && !codeInput.startsWith("bc_") && (
              <p className="text-[10px] text-amber-400">Builder code must start with "bc_"</p>
            )}
          </div>

          <BuilderTokenManagement builderId={builder.id} builderName={builder.displayName || builder.name || `Builder #${builder.id}`} />

          {(builder.rankPosition != null || builder.score != null) && (
            <div className="border-t border-foreground/10 pt-3">
              <div className="flex items-center gap-4">
                {builder.rankPosition != null ? (
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Builder Rank</p>
                    <p className="font-mono text-xl font-bold">#{builder.rankPosition.toLocaleString()}</p>
                  </div>
                ) : (
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Talent Score</p>
                    <p className="font-mono text-xl font-bold">{builder.score}</p>
                  </div>
                )}
                {builder.humanCheckmark && (
                  <div className="flex items-center gap-1" data-testid={`detail-verified-${builder.id}`}>
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    <div>
                      <span className="font-mono text-[10px] text-primary">Human</span>
                      {(() => {
                        const creds = builder.credentials as Record<string, unknown> | null;
                        const methods = (creds?.humanVerificationMethods as string[]) || [];
                        if (methods.length === 0) return null;
                        return <p className="font-mono text-[9px] text-primary/60">{methods.map(m => VERIFICATION_METHOD_LABELS[m] || m).join(", ")}</p>;
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface DexScreenerToken {
  name: string;
  symbol: string;
  address: string;
  chainId: string;
}

export function BuilderTokenManagement({ builderId, builderName }: { builderId: number; builderName: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tokenSearch, setTokenSearch] = useState("");
  const [searchResults, setSearchResults] = useState<DexScreenerToken[]>([]);
  const [searching, setSearching] = useState(false);

  const { data: linkedTokens } = useQuery<{ tokens: { tokenAddress: string; tokenSymbol: string | null; source: string; name: string | null }[] }>({
    queryKey: [`/api/builders/${builderId}/tokens`],
  });

  const linkMutation = useMutation({
    mutationFn: async (token: DexScreenerToken) => {
      const res = await fetch(`/api/admin/builders/${builderId}/link-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenAddress: token.address, tokenSymbol: token.symbol, tokenName: token.name }),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to link token");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Token Linked", description: `Token linked to ${builderName}` });
      queryClient.invalidateQueries({ queryKey: [`/api/builders/${builderId}/tokens`] });
      queryClient.invalidateQueries({ queryKey: ["/api/winners"] });
      setSearchResults([]);
      setTokenSearch("");
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async (tokenAddress: string) => {
      const res = await fetch(`/api/admin/builders/${builderId}/unlink-token/${encodeURIComponent(tokenAddress)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to unlink token");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Token Unlinked", description: `Token unlinked from ${builderName}` });
      queryClient.invalidateQueries({ queryKey: [`/api/builders/${builderId}/tokens`] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const handleSearch = async () => {
    if (!tokenSearch.trim()) return;
    setSearching(true);
    try {
      const isAddress = tokenSearch.startsWith("0x") && tokenSearch.length >= 40;
      const url = isAddress
        ? `https://api.dexscreener.com/latest/dex/tokens/${tokenSearch}`
        : `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(tokenSearch)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("DexScreener search failed");
      const data = await res.json();
      const pairs = data.pairs || [];
      const seen = new Set<string>();
      const results: DexScreenerToken[] = [];
      for (const pair of pairs) {
        const token = pair.baseToken;
        if (!token?.address || seen.has(token.address.toLowerCase())) continue;
        seen.add(token.address.toLowerCase());
        results.push({
          name: token.name || token.symbol,
          symbol: token.symbol,
          address: token.address,
          chainId: pair.chainId || "base",
        });
        if (results.length >= 10) break;
      }
      setSearchResults(results);
    } catch {
      toast({ title: "Search Error", description: "Could not search DexScreener", variant: "destructive" });
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-foreground/10 pt-4" data-testid="section-token-management">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Linked Tokens</p>

      {linkedTokens?.tokens && linkedTokens.tokens.length > 0 ? (
        <div className="space-y-1.5">
          {linkedTokens.tokens.map(t => (
            <div key={t.tokenAddress} className="flex items-center justify-between px-3 py-2 border border-foreground/10 bg-foreground/[0.02]">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="h-3 w-3 text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-mono truncate">{t.tokenSymbol || "?"} — {t.name || "Unknown"}</p>
                  <p className="text-[9px] text-muted-foreground font-mono truncate">{t.tokenAddress}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[9px] text-muted-foreground font-mono">{t.source}</span>
                <button
                  onClick={() => unlinkMutation.mutate(t.tokenAddress)}
                  disabled={unlinkMutation.isPending}
                  className="p-1 hover:bg-destructive/10 rounded transition-colors"
                  data-testid={`button-unlink-token-${t.tokenAddress}`}
                >
                  <Trash2 className="h-3 w-3 text-destructive/60 hover:text-destructive" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No tokens linked to this builder.</p>
      )}

      <div className="space-y-2 pt-1">
        <p className="text-xs text-muted-foreground">Search DexScreener to link a token to this builder.</p>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Token name or 0x address..."
            value={tokenSearch}
            onChange={(e) => setTokenSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
            className="h-8 text-xs font-mono flex-1"
            data-testid="input-token-search"
          />
          <Button
            onClick={handleSearch}
            disabled={searching || !tokenSearch.trim()}
            variant="outline"
            className="h-8 px-3 text-xs font-mono uppercase tracking-[0.1em]"
            data-testid="button-search-token"
          >
            {searching ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
          </Button>
        </div>

        {searchResults.length > 0 && (
          <div className="space-y-1 max-h-[200px] overflow-y-auto border border-foreground/10 p-1.5">
            {searchResults.map(token => {
              const alreadyLinked = linkedTokens?.tokens?.some(
                t => t.tokenAddress.toLowerCase() === token.address.toLowerCase()
              );
              return (
                <div key={token.address} className="flex items-center justify-between px-2 py-1.5 hover:bg-foreground/[0.03] transition-colors">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono truncate">{token.symbol} — {token.name}</p>
                    <p className="text-[9px] text-muted-foreground font-mono truncate">{token.chainId} · {token.address}</p>
                  </div>
                  {alreadyLinked ? (
                    <span className="text-[9px] text-emerald-400 font-mono shrink-0">Linked</span>
                  ) : (
                    <Button
                      onClick={() => linkMutation.mutate(token)}
                      disabled={linkMutation.isPending}
                      variant="outline"
                      size="sm"
                      className="h-6 px-2 text-[10px] font-mono shrink-0"
                      data-testid={`button-link-token-${token.address}`}
                    >
                      {linkMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Link"}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function BuilderActivityDialog({ builderId, builderName, open, onOpenChange }: {
  builderId: number;
  builderName: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [eventsPage, setEventsPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<string>("");

  const { data, isLoading, error } = useQuery<{
    events: Array<{ id: string; type: string; date: string; account?: Record<string, unknown>; data?: Record<string, unknown> }>;
    pagination: { current_page: number; last_page: number; total: number };
  }>({
    queryKey: ["/api/builders", builderId, "events", eventsPage, typeFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(eventsPage) });
      if (typeFilter) params.set("type", typeFilter);
      const res = await fetch(`/api/builders/${builderId}/events?${params}`, { credentials: "include" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to fetch events");
      }
      return res.json();
    },
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-hidden flex flex-col" data-testid="dialog-builder-activity">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            Activity — {builderName}
          </DialogTitle>
          <DialogDescription>On-chain and platform events from Talent Protocol</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 mb-2">
          <span className="text-[11px] text-muted-foreground">Filter:</span>
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setEventsPage(1); }}
            className="text-[11px] bg-card border border-border/50 rounded px-1.5 py-0.5 text-foreground"
            data-testid="select-event-type-filter"
          >
            <option value="">All Types</option>
            <option value="smart_contract_deployed">Contract Deployed</option>
            <option value="basename_created">Basename Created</option>
            <option value="github_contribution">GitHub</option>
            <option value="wallet_created">Wallet Created</option>
            <option value="token_transfer">Token Transfer</option>
            <option value="nft_mint">NFT Minted</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1 pr-1">
          {isLoading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}

          {error && (
            <div className="text-center py-8">
              <p className="text-sm text-destructive">{(error as Error).message}</p>
            </div>
          )}

          {!isLoading && !error && data && data.events.length === 0 && (
            <div className="text-center py-12">
              <Activity className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No events found{typeFilter ? " for this type" : ""}.</p>
            </div>
          )}

          {!isLoading && data && data.events.length > 0 && (
            <div className="relative pl-4">
              <div className="absolute left-1.5 top-0 bottom-0 w-px bg-border/50" />
              {data.events.map((event) => {
                const config = getEventConfig(event.type);
                return (
                  <div key={event.id} className="relative pb-4 last:pb-0" data-testid={`event-${event.id}`}>
                    <div className="absolute -left-2.5 top-1 w-2 h-2 rounded-full bg-primary ring-2 ring-background" />
                    <div className="ml-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border ${config.color}`}>
                          <span>{config.icon}</span>
                          {config.label}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {formatEventDate(event.date)}
                        </span>
                      </div>
                      {event.account && (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          {event.account.source ? <span className="capitalize">{String(event.account.source)}</span> : null}
                          {event.account.identifier ? (
                            <span className="ml-1 font-mono">
                              {String(event.account.identifier).length > 20
                                ? `${String(event.account.identifier).slice(0, 8)}...${String(event.account.identifier).slice(-6)}`
                                : String(event.account.identifier)}
                            </span>
                          ) : null}
                        </div>
                      )}
                      {event.data && Object.keys(event.data).length > 0 && (
                        <div className="mt-1 text-[10px] text-muted-foreground/80 space-y-0.5">
                          {Object.entries(event.data).slice(0, 5).map(([key, val]) => (
                            <div key={key} className="flex gap-1">
                              <span className="text-muted-foreground/60">{key.replace(/_/g, " ")}:</span>
                              <span className="font-mono truncate max-w-[200px]">{typeof val === "object" ? JSON.stringify(val) : String(val)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {data && data.pagination && data.pagination.last_page > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-border/30">
            <span className="text-[10px] text-muted-foreground">
              Page {data.pagination.current_page} of {data.pagination.last_page} ({data.pagination.total} events)
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-6 px-2 text-[10px]"
                disabled={eventsPage <= 1}
                onClick={() => setEventsPage((p) => Math.max(1, p - 1))}
                data-testid="button-events-prev"
              >
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-6 px-2 text-[10px]"
                disabled={eventsPage >= (data?.pagination?.last_page || 1)}
                onClick={() => setEventsPage((p) => p + 1)}
                data-testid="button-events-next"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
