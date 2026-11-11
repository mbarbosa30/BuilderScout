import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useAccount } from "wagmi";
import { apiRequest } from "@/lib/queryClient";
import { formatPrice } from "@/lib/utils";
import { smoothPath, smoothFillPath } from "@/lib/dashboard-utils";
import { PublicNav } from "@/components/public-nav";
import { CampaignStrip } from "@/pages/landing";
import { BuilderConnections } from "@/components/builder-connections";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  ExternalLink,
  LogOut,
  RefreshCw,
  Copy,
  Check,
  TrendingUp,
  TrendingDown,
  Sun,
  Moon,
  Wallet,
  Star,
  Shield,
  Code,
  Heart,
  MessageCircle,
  Send,
  Plus,
  Trash2,
  Rocket,
  Globe,
  Sparkles,
  FileSearch,
  Clock,
  Settings,
  FolderOpen,
  Loader2,
  Link as LinkIcon,
  X,
  Menu,
  PanelLeftClose,
  PanelLeft,
  User,
  Bell,
  Users,
  DollarSign,
  BarChart3,
  Activity,
  ChevronRight,
  BookOpen,
  ArrowRight,
  Info,
  Award,
  Target,
  Bot,
  Lock,
  Unlock,
  LineChart,
  ArrowUpDown,
  ChevronDown,
  HelpCircle,
  Edit3,
  Twitter,
  Github,
  Tag,
  Mail,
} from "lucide-react";

function InfoTip({ text }: { text: string }) {
  return (
    <span className="relative group cursor-help" data-testid="info-tip">
      <Info className="h-3 w-3 text-muted-foreground/30 hover:text-muted-foreground/60 transition-colors inline" />
      <span className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1.5 bg-popover border border-foreground/5 text-popover-foreground text-[10px] font-sans font-normal normal-case tracking-normal rounded shadow-lg w-48 text-center opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity whitespace-normal">
        {text}
      </span>
    </span>
  );
}

interface BuilderProfile {
  id: number;
  talentId: string;
  displayName: string;
  name: string | null;
  bio: string | null;
  imageUrl: string | null;
  mainWallet: string | null;
  humanCheckmark: boolean;
  walletVerified: boolean;
  builderCode: string | null;
  codeWallet: string | null;
  tags: string[];
  mainRole: string | null;
  rankPosition: number | null;
  score: number | null;
  twitterHandle: string | null;
  githubHandle: string | null;
  traction: Record<string, unknown> | null;
  credentials: Record<string, unknown> | null;
  discoveredAt: string;
  updatedAt: string;
}

interface FeedPost {
  id: number;
  content: string;
  createdAt: string;
  builderId: number;
  authorName: string | null;
  authorImage: string | null;
  authorScore: number | null;
  authorHandle: string | null;
  likeCount: number;
  commentCount: number;
  liked: boolean;
}

interface PostComment {
  id: number;
  content: string;
  createdAt: string;
  builderId: number;
  authorName: string | null;
  authorImage: string | null;
}

interface TokenData {
  tokenAddress: string;
  name: string;
  ticker: string;
  priceUsd?: string;
  volume24h?: number;
  liquidity?: number;
  priceChange24h?: number;
  marketCap?: number;
  url?: string;
}

interface BuilderProject {
  id: number;
  builderId: number;
  name: string;
  description: string | null;
  tokenAddress: string | null;
  tokenSymbol: string | null;
  status: string;
  websiteUrl: string | null;
  githubUrl: string | null;
  fetchedTitle: string | null;
  fetchedDescription: string | null;
  fetchedTechStack: string[] | null;
  fetchedStars: number | null;
  ogImage: string | null;
  lastFetchedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AiMessage {
  role: "user" | "assistant";
  content: string;
}

interface BuilderSettings {
  profileVisibility: string;
  feedNotifications: boolean;
  displayScore: boolean;
  bankrConfirmed: boolean;
  emailNotificationsEnabled: boolean;
}

interface FeeEarnings {
  totalEstimatedFees: number;
  dailyFees: number;
  tokens: { symbol: string; address: string; volume24h: number; estimatedFees: number }[];
}

interface FeeHistoryDay {
  date: string;
  totalVolume: number;
  estimatedFees: number;
}

interface FeeHistoryToken {
  address: string;
  symbol: string;
  daily: { date: string; volume: number; fees: number; price: number }[];
}

interface FeeHistory {
  daily: FeeHistoryDay[];
  perToken: FeeHistoryToken[];
  summary: {
    total30d: number;
    total7d: number;
    dailyAvg: number;
    projected30d: number;
  };
}

interface TalentRadarData {
  radarScore: number;
  highPotential: boolean;
  topFactors: string[];
  components: {
    currentStrength: number;
    trajectoryMomentum: number;
    earlySignalScore: number;
    consistencyScore: number;
  } | null;
  daysSinceFirstSeen: number | null;
  snapshotCount: number | null;
}

interface BuilderSnapshot {
  snapshotAt: string;
  score: number | null;
  bqiScore: number | null;
  archetype: string | null;
  githubContributions: number | null;
  githubStars: number | null;
  onchainContractTx: number | null;
  farcasterFollowers: number | null;
  twitterFollowers: number | null;
}

type TrendMetricKey = "bqiScore" | "score" | "githubContributions" | "githubStars" | "farcasterFollowers" | "twitterFollowers" | "onchainContractTx";

interface BuilderStatusData {
  percentiles: Record<string, number>;
  bqiDimensions: { code: number; social: number; onchain: number; verification: number; ecosystem: number } | null;
  bqiDimensionCoverage: { code: number; social: number; onchain: number; verification: number; ecosystem: number };
  bqiScore: number;
  archetype: string;
  totalBuilders: number;
  rankPosition: number | null;
}

interface PipelineStatus {
  joined: boolean;
  verified: boolean;
  scored: boolean;
  launched: boolean;
  graduated: boolean;
}

interface LeaderboardBuilder {
  id: number;
  displayName: string;
  imageUrl: string | null;
  score: number | null;
  rankPosition: number | null;
  humanCheckmark: boolean;
  walletVerified: boolean;
  mainRole: string | null;
  tags: string[];
  twitterHandle: string | null;
  compositeScore: number;
  talentScore: number;
  agentCount: number;
  avgPocScore: number;
  bestPocGrade: string | null;
  tokenCount: number;
  totalVolume24h: number;
  socialPosts: number;
  scoreBreakdown: {
    talent: number;
    agents: number;
    trust: number;
    token: number;
    social: number;
  };
}

interface LeaderboardAgent {
  agentName: string;
  builderDisplayName: string;
  builderId: number;
  pocTotalScore: number;
  pocGrade: string;
  pocRank: number | null;
  pocBreakdown: Record<string, number>;
  verified: boolean;
}

interface LeaderboardToken {
  tokenAddress: string;
  symbol: string;
  name: string;
  builderDisplayName: string;
  builderId: number;
  priceUsd: string | null;
  volume24h: number;
  liquidity: number;
  priceChange24h: number;
  status: string;
}

interface LeaderboardData {
  builders: LeaderboardBuilder[];
  agents: LeaderboardAgent[];
  tokens: LeaderboardToken[];
}

interface TokenHistoryPoint {
  timestamp: string;
  priceUsd: string | null;
  volume24h: number | null;
  liquidity: number | null;
}

interface BuilderNotification {
  id: number;
  builderId: number;
  type: string;
  message: string;
  relatedPostId: number | null;
  read: boolean;
  createdAt: string;
}

interface BuilderAnalytics {
  totalPosts: number;
  totalLikes: number;
  totalComments: number;
  totalProjects: number;
}

function formatUsd(val: number | null | undefined): string {
  if (val == null) return "—";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

function truncateAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function timeAgo(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function PostCard({ post, onLikeToggle }: { post: FeedPost; onLikeToggle: (id: number) => void }) {
  const [showComments, setShowComments] = useState(false);
  const [commentInput, setCommentInput] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: comments = [], isLoading: commentsLoading } = useQuery<PostComment[]>({
    queryKey: [`/api/builder/feed/${post.id}/comments`],
    queryFn: async () => {
      const res = await fetch(`/api/builder/feed/${post.id}/comments`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: showComments,
  });

  const addCommentMutation = useMutation({
    mutationFn: async (content: string) => {
      const res = await fetch(`/api/builder/feed/${post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      setCommentInput("");
      queryClient.invalidateQueries({ queryKey: [`/api/builder/feed/${post.id}/comments`] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/feed"] });
    },
    onError: () => {
      toast({ title: "Failed to add comment", variant: "destructive" });
    },
  });

  return (
    <div className="px-6 py-5 border-b border-foreground/5 last:border-0" data-testid={`post-${post.id}`}>
      <div className="flex items-start gap-3">
        <Link href={`/builder/${post.builderId}`} className="shrink-0 cursor-pointer" data-testid={`link-post-avatar-${post.id}`}>
          {post.authorImage ? (
            <img src={post.authorImage} alt="" className="h-9 w-9 object-cover bg-muted shrink-0" />
          ) : (
            <div className="h-9 w-9 bg-muted flex items-center justify-center shrink-0">
              <Wallet className="h-4 w-4 text-muted-foreground" />
            </div>
          )}
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Link href={`/builder/${post.builderId}`} className="font-medium text-sm cursor-pointer hover:underline" data-testid={`text-post-author-${post.id}`}>
              {post.authorName || "Builder"}
            </Link>
            {post.authorHandle && (
              <span className="font-mono text-[10px] text-muted-foreground">@{post.authorHandle}</span>
            )}
            {post.authorScore != null && (
              <>
                <span className="text-foreground/20 font-mono text-[10px]">|</span>
                <span className="font-mono text-[10px] text-muted-foreground">{post.authorScore} pts</span>
              </>
            )}
            <span className="font-mono text-[10px] text-muted-foreground ml-auto shrink-0">
              {timeAgo(post.createdAt)}
            </span>
          </div>
          <p className="text-sm text-foreground whitespace-pre-wrap" data-testid={`text-post-content-${post.id}`}>
            {post.content}
          </p>
          <div className="flex items-center gap-4 mt-3">
            <button
              onClick={() => onLikeToggle(post.id)}
              className={`flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
                post.liked ? "text-red-500" : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid={`button-like-${post.id}`}
            >
              <Heart className={`h-3.5 w-3.5 ${post.liked ? "fill-current" : ""}`} />
              {post.likeCount > 0 && post.likeCount}
            </button>
            <button
              onClick={() => setShowComments(!showComments)}
              className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
              data-testid={`button-comments-${post.id}`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {post.commentCount > 0 && post.commentCount}
            </button>
          </div>

          {showComments && (
            <div className="mt-3 border-t border-foreground/5 pt-3 space-y-3">
              {commentsLoading ? (
                <div className="h-8 bg-muted/30 animate-pulse" />
              ) : comments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2" data-testid={`comment-${c.id}`}>
                    {c.authorImage ? (
                      <img src={c.authorImage} alt="" className="h-6 w-6 object-cover bg-muted shrink-0 mt-0.5" />
                    ) : (
                      <div className="h-6 w-6 bg-muted flex items-center justify-center shrink-0 mt-0.5">
                        <Wallet className="h-3 w-3 text-muted-foreground" />
                      </div>
                    )}
                    <div>
                      <span className="font-medium text-xs">{c.authorName || "Builder"}</span>
                      <span className="font-mono text-[10px] text-muted-foreground ml-2">{timeAgo(c.createdAt)}</span>
                      <p className="text-xs text-foreground mt-0.5">{c.content}</p>
                    </div>
                  </div>
                ))
              )}
              <div className="flex items-center gap-2">
                <input
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Add a comment..."
                  maxLength={500}
                  className="flex-1 h-8 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && commentInput.trim()) {
                      addCommentMutation.mutate(commentInput.trim());
                    }
                  }}
                  data-testid={`input-comment-${post.id}`}
                />
                <button
                  onClick={() => commentInput.trim() && addCommentMutation.mutate(commentInput.trim())}
                  disabled={!commentInput.trim() || addCommentMutation.isPending}
                  className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
                  data-testid={`button-submit-comment-${post.id}`}
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SparklineChart({ data, height = 60 }: { data: TokenHistoryPoint[]; height?: number }) {
  if (data.length < 2) return null;
  const prices = data.map(d => parseFloat(d.priceUsd || "0")).filter(p => p > 0);
  if (prices.length < 2) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const w = 300;
  const pad = 2;
  const h = height - pad * 2;
  const points = prices.map((p, i) => {
    const x = (i / (prices.length - 1)) * w;
    const y = pad + h - ((p - min) / range) * h;
    return `${x},${y}`;
  });
  const trend = prices[prices.length - 1] >= prices[0];
  const color = trend ? "rgb(34,197,94)" : "rgb(239,68,68)";
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" preserveAspectRatio="none" data-testid="chart-sparkline">
      <path d={smoothPath(points.join(" "))} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <path d={smoothFillPath(points.join(" "), height, 0, w)} fill={trend ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)"} />
    </svg>
  );
}

function FeeAreaChart({ data, dataKey, color, label }: { data: FeeHistoryDay[]; dataKey: "estimatedFees" | "totalVolume"; color: string; label: string }) {
  if (data.length < 2) return null;
  const values = data.map(d => d[dataKey]);
  const max = Math.max(...values) || 1;
  const w = 400;
  const h = 100;
  const pad = 4;
  const chartH = h - pad * 2;
  const chartW = w - pad * 2;

  const points = data.map((d, i) => {
    const x = pad + (i / (data.length - 1)) * chartW;
    const y = pad + chartH - (d[dataKey] / max) * chartH;
    return `${x},${y}`;
  });

  return (
    <div data-testid={`chart-${dataKey}`}>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" preserveAspectRatio="none">
        <path d={smoothFillPath(points.join(" "), h - pad, pad, pad + chartW)} fill={color.replace("rgb", "rgba").replace(")", ",0.1)")} />
        <path d={smoothPath(points.join(" "))} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div className="flex justify-between mt-1">
        <span className="font-mono text-[9px] text-muted-foreground">{data[0]?.date?.slice(5)}</span>
        <span className="font-mono text-[9px] text-muted-foreground">{label}: {formatUsd(values[values.length - 1])}/day</span>
        <span className="font-mono text-[9px] text-muted-foreground">{data[data.length - 1]?.date?.slice(5)}</span>
      </div>
    </div>
  );
}

function MiniSparkline({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data) || 1;
  const w = 200;
  const h = 40;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - (v / max) * (h - 4) - 2;
    return `${x},${y}`;
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="none" data-testid="chart-mini-sparkline">
      <path d={smoothFillPath(points.join(" "), h, 0, w)} fill={color.replace("rgb", "rgba").replace(")", ",0.08)")} />
      <path d={smoothPath(points.join(" "))} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function DailyRewardsSection() {
  const [showAll, setShowAll] = useState(false);

  type RewardEntry = {
    id: number;
    runDate: string;
    bqiScore: number;
    scoutAmount: number;
    txHash: string | null;
    status: string;
    error: string | null;
    processedAt: string | null;
  };

  const { data: history = [], isLoading } = useQuery<RewardEntry[]>({
    queryKey: ["/api/builder/rewards/history"],
    queryFn: () => apiRequest("GET", "/api/builder/rewards/history").then(r => r.json()),
    retry: false,
  });

  if (isLoading) return null;
  if (history.length === 0) return null;

  const lastPayout = history.find(h => h.status === "sent") ?? null;
  const totalSent = history.filter(h => h.status === "sent").reduce((s, h) => s + h.scoutAmount, 0);
  const visible = showAll ? history : history.slice(0, 5);

  const statusColor = (s: string) =>
    s === "sent" ? "text-emerald-500"
    : s === "failed" ? "text-red-400"
    : "text-muted-foreground";

  return (
    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-daily-rewards">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
          <Award className="h-4 w-4" /> Daily Rewards
        </h2>
        <span className="font-mono text-[10px] text-emerald-500/80" data-testid="text-rewards-total">
          {Math.round(totalSent).toLocaleString()} SCOUT earned total
        </span>
      </div>

      {lastPayout && (
        <div className="flex items-center justify-between mb-4 px-3 py-2.5 bg-emerald-500/5 border border-emerald-500/10" data-testid="last-payout-stat">
          <div>
            <p className="font-mono text-[10px] text-muted-foreground uppercase tracking-[0.1em]">Last payout</p>
            <p className="font-mono text-base font-semibold text-emerald-400 mt-0.5">+{lastPayout.scoutAmount.toFixed(1)} SCOUT</p>
            <p className="font-mono text-[10px] text-muted-foreground mt-0.5">{lastPayout.runDate} · BQI {Math.round(lastPayout.bqiScore)}</p>
          </div>
          {lastPayout.txHash && (
            <a
              href={`https://basescan.org/tx/${lastPayout.txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors"
              data-testid="link-last-payout-tx"
            >
              View on BaseScan <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        {visible.map(entry => (
          <div key={entry.id} className="flex items-center justify-between gap-3" data-testid={`row-reward-${entry.id}`}>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-[10px] text-muted-foreground shrink-0">{entry.runDate}</span>
              <span className="font-mono text-[10px] text-muted-foreground/50 shrink-0">BQI {Math.round(entry.bqiScore)}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`font-mono text-[11px] font-medium ${statusColor(entry.status)}`}>
                {entry.status === "sent" ? `+${entry.scoutAmount.toFixed(1)} SCOUT` : entry.status}
              </span>
              {entry.txHash && (
                <a
                  href={`https://basescan.org/tx/${entry.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground/40 hover:text-primary transition-colors"
                  data-testid={`link-reward-tx-${entry.id}`}
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {history.length > 5 && (
        <button
          onClick={() => setShowAll(v => !v)}
          className="mt-3 font-mono text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
          data-testid="button-rewards-show-all"
        >
          {showAll ? "Show less" : `Show all ${history.length} entries`}
        </button>
      )}
    </section>
  );
}

function PipelineIndicator({ status }: { status: PipelineStatus }) {
  const steps = [
    { key: "joined", label: "Joined" },
    { key: "verified", label: "Verified" },
    { key: "scored", label: "Scored" },
    { key: "launched", label: "Launched" },
    { key: "graduated", label: "Graduated" },
  ] as const;

  const activeIndex = steps.reduce((acc, step, i) => status[step.key] ? i : acc, 0);

  const nextStep = !status.verified
    ? { icon: Wallet, title: "Verify your wallet", desc: "Connect your wallet and sign a message to verify ownership. This is the first step to unlocking your builder profile.", action: null }
    : !status.scored
    ? { icon: Target, title: "Connect an optional source", desc: "Link public platforms to help attribute evidence to your profile. Talent Protocol is optional, and connecting an account does not automatically raise your score.", action: { label: "Review profile sources", url: "/profile" } }
    : !status.launched
    ? { icon: Rocket, title: "Launch your token", desc: "Optional Base token-launch feature via Bankr. Matching X handles support Bankr attribution; Talent Protocol is only the current way to sync that identity, not a BuilderScout access requirement.", action: { label: "Set up Bankr", url: "https://bankr.bot" } }
    : !status.graduated
    ? { icon: Award, title: "Grow to graduation", desc: "Your token is live! Now focus on building presence and community. Complete these post-launch steps:", action: null, postLaunchSteps: true }
    : { icon: Award, title: "You've graduated!", desc: "Your token is paired with $SCOUT. You're now earning swap fees from every trade. Keep building to grow your community and trading volume.", action: null, postLaunchSteps: false };

  return (
    <div data-testid="pipeline-indicator">
      {/* Horizontal pipeline - desktop */}
      <div className="hidden sm:flex items-center gap-0 w-full">
        {steps.map((step, i) => {
          const isComplete = status[step.key];
          const isActive = i === activeIndex && isComplete;
          return (
            <div key={step.key} className="flex items-center flex-1 min-w-0">
              <div className="flex flex-col items-center flex-1 min-w-0">
                <div className={`h-3 w-3 shrink-0 border-2 transition-colors ${isComplete ? "bg-green-500 border-green-500" : "bg-transparent border-muted-foreground/30"} ${isActive ? "ring-2 ring-green-500/30" : ""}`} data-testid={`pipeline-step-${step.key}`} />
                <span className={`font-mono text-[9px] uppercase tracking-[0.05em] mt-1.5 text-center truncate w-full ${isComplete ? "text-foreground" : "text-muted-foreground/50"}`}>{step.label}</span>
              </div>
              {i < steps.length - 1 && (
                <div className={`h-[2px] w-full min-w-2 mt-[-14px] ${status[steps[i + 1].key] ? "bg-green-500" : "bg-muted-foreground/15"}`} />
              )}
            </div>
          );
        })}
      </div>
      {/* Vertical pipeline - mobile */}
      <div className="sm:hidden space-y-0">
        {steps.map((step, i) => {
          const isComplete = status[step.key];
          const isActive = i === activeIndex && isComplete;
          return (
            <div key={step.key}>
              <div className="flex items-center gap-3">
                <div className={`h-3 w-3 shrink-0 border-2 transition-colors ${isComplete ? "bg-green-500 border-green-500" : "bg-transparent border-muted-foreground/30"} ${isActive ? "ring-2 ring-green-500/30" : ""}`} />
                <span className={`font-mono text-[10px] uppercase tracking-[0.05em] ${isComplete ? "text-foreground" : "text-muted-foreground/50"}`}>{step.label}</span>
              </div>
              {i < steps.length - 1 && (
                <div className={`w-[2px] h-4 ml-[5px] ${status[steps[i + 1].key] ? "bg-green-500" : "bg-muted-foreground/15"}`} />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-4 border border-foreground/5 bg-foreground/[0.02] p-4 flex items-start gap-3" data-testid="pipeline-next-step">
        <nextStep.icon className="h-5 w-5 text-green-500 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{nextStep.title}</p>
          <p className="text-xs text-muted-foreground mt-1">{nextStep.desc}</p>
          {nextStep.action && (
            <a href={nextStep.action.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-green-500 hover:text-green-400 transition-colors" data-testid="link-pipeline-action">
              {nextStep.action.label} <ArrowRight className="h-3 w-3" />
            </a>
          )}
          {nextStep.postLaunchSteps && (
            <ol className="mt-3 space-y-2 text-xs text-muted-foreground list-none">
              <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">1.</span> Update your token info on <a href="https://dexscreener.com" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">DexScreener</a> — add logo, description, and social links</li>
              <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">2.</span> Create a dedicated X account for the project and add your token CA in the bio</li>
              <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">3.</span> Set up a Telegram group with a free moderator bot from <a href="https://teli.gent" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">teli.gent</a>, and add the CA in the group description</li>
              <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">4.</span> Submit your token to <a href="https://www.coingecko.com/en/coins/new" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">CoinGecko</a> for listing</li>
              <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">5.</span> Grow trading volume to $100K to graduate and pair with $SCOUT</li>
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

function EmailVerificationSection({
  forceVerify = false,
  onVerified,
}: {
  forceVerify?: boolean;
  onVerified?: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [email, setEmail] = useState(user?.email || "");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");

  const verified = user?.emailVerified;

  async function handleSend() {
    if (!email.trim()) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/auth/send-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setCodeSent(true);
      toast({ title: "Code sent", description: `Check ${email.trim()}` });
    } catch (err: any) {
      setError(err.message || "Failed to send code");
    } finally {
      setSending(false);
    }
  }

  async function handleVerify() {
    if (code.length !== 6) return;
    setVerifying(true);
    setError("");
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setChanging(false);
      setCodeSent(false);
      setCode("");
      toast({ title: "Email verified" });
      onVerified?.();
    } catch (err: any) {
      setError(err.message || "Failed to verify");
    } finally {
      setVerifying(false);
    }
  }

  if (verified && !changing && !forceVerify) {
    return (
      <div data-testid="field-email">
        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5 flex items-center gap-1">
          <Mail className="h-3 w-3" /> Email
        </p>
        <div className="border border-foreground/5 p-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-sm font-mono text-foreground">{user?.email}</span>
            <span className="text-[10px] text-emerald-500/60 font-mono uppercase">Verified</span>
          </div>
          <button
            onClick={async () => {
              try {
                await fetch("/api/auth/clear-email-verified", { method: "POST", credentials: "include" });
                await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
              } catch {}
              setChanging(true); setEmail(""); setCodeSent(false); setCode("");
            }}
            className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors uppercase tracking-[0.1em]"
            data-testid="button-change-email"
          >
            Change
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="field-email">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5 flex items-center gap-1">
          <Mail className="h-3 w-3" /> Email {!verified && <span className="text-amber-500">(optional)</span>}
      </p>
      {forceVerify && verified && (
        <p className="text-xs text-muted-foreground mb-2">Send a fresh code to this same email and verify it. The code must be used within 10 minutes before setting your first email password.</p>
      )}
      {codeSent ? (
        <div className="border border-foreground/5 p-3 space-y-2">
          <p className="text-xs text-muted-foreground">Code sent to <span className="font-mono text-foreground">{email}</span></p>
          <div className="flex gap-2">
            <input
              type="text"
              value={code}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
              placeholder="6-digit code"
              className="flex-1 bg-background border border-foreground/5 px-3 py-2 text-sm font-mono tracking-[0.3em] text-center focus:outline-none focus:border-foreground/30"
              maxLength={6}
              data-testid="input-email-code"
            />
            <Button size="sm" onClick={handleVerify} disabled={code.length !== 6 || verifying} data-testid="button-verify-email-code">
              {verifying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Verify"}
            </Button>
          </div>
          <button
            type="button"
            onClick={() => { setCodeSent(false); setCode(""); }}
            className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors"
          >
            {forceVerify && verified ? "Resend code" : "Change email or resend"}
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(""); }}
            placeholder="you@example.com"
            readOnly={forceVerify && !!verified}
            className="flex-1 bg-background border border-foreground/5 px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-foreground/30"
            data-testid="input-email-address"
          />
          <Button size="sm" variant="outline" onClick={handleSend} disabled={!email.trim() || sending} data-testid="button-send-email-code">
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Send Code"}
          </Button>
          {changing && (
            <Button size="sm" variant="ghost" onClick={() => setChanging(false)} data-testid="button-cancel-change-email">
              Cancel
            </Button>
          )}
        </div>
      )}
      {error && <p className="text-xs text-destructive mt-1" data-testid="text-email-error">{error}</p>}
    </div>
  );
}

export default function BuilderPortal() {
  const { user, logout } = useAuth();
  const { address } = useAccount();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"dashboard" | "profile" | "projects" | "community" | "assistant" | "settings" | "status" | "connections">("dashboard");
  const [marketSort, setMarketSort] = useState<{ col: string; dir: "asc" | "desc" }>({ col: "score", dir: "desc" });
  const [portalLockTarget, setPortalLockTarget] = useState<{ builderId: number; name: string; sharePrice: number; normalizedScore: number } | null>(null);
  const [portalLockAmount, setPortalLockAmount] = useState("");
  const [portalUnlockTarget, setPortalUnlockTarget] = useState<{ builderId: number; name: string; shares: number; currentValue: number; currentPrice: number; pnl: number } | null>(null);
  const [portalUnlockShares, setPortalUnlockShares] = useState("");
  const [profileEditing, setProfileEditing] = useState(false);
  const [editFields, setEditFields] = useState({ displayName: "", bio: "", twitterHandle: "", githubHandle: "" });
  const [assistantMode, setAssistantMode] = useState<"advisor" | "bankr">("advisor");
  const [communityView, setCommunityView] = useState<"feed" | "leaderboard" | "notifications">("feed");
  const [showAllBuilders, setShowAllBuilders] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [postContent, setPostContent] = useState("");
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [projectForm, setProjectForm] = useState({ name: "", description: "", websiteUrl: "", githubUrl: "", tokenAddress: "", tokenSymbol: "" });
  const [linkingTokenId, setLinkingTokenId] = useState<number | null>(null);
  const [linkTokenAddress, setLinkTokenAddress] = useState("");
  const [showCodeWalletInput, setShowCodeWalletInput] = useState(false);
  const [codeWalletInput, setCodeWalletInput] = useState("");
  const [simulatingId, setSimulatingId] = useState<number | null>(null);
  const [dismissedWelcome, setDismissedWelcome] = useState(false);
  const [dismissedValueProp, setDismissedValueProp] = useState(() => {
    try { return localStorage.getItem("dismissed-value-prop") === "1"; } catch { return false; }
  });
  const [onboardingCollapsed, setOnboardingCollapsed] = useState<boolean | null>(null);
  const [verifyForEmailConnection, setVerifyForEmailConnection] = useState(false);
  const [showTokenLaunchPrompt, setShowTokenLaunchPrompt] = useState(false);
  const [simulationResult, setSimulationResult] = useState<any>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [aiMessages, setAiMessages] = useState<AiMessage[]>([]);
  const [aiInput, setAiInput] = useState("");
  const aiScrollRef = useRef<HTMLDivElement>(null);
  const [bankrPrompt, setBankrPrompt] = useState("");
  const [bankrMessages, setBankrMessages] = useState<{ role: "user" | "agent"; content: string }[]>([]);
  const [bankrPolling, setBankrPolling] = useState(false);
  const [bankrSyncing, setBankrSyncing] = useState(false);
  const bankrAutoSynced = useRef(false);
  const bankrScrollRef = useRef<HTMLDivElement>(null);

  const { data: profile, isLoading: profileLoading, isError: profileError } = useQuery<BuilderProfile>({
    queryKey: ["/api/builder/profile", address],
    queryFn: async () => {
      const url = user?.role === "builder" ? "/api/builder/profile" : `/api/builder/profile?address=${address}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch profile");
      return res.json();
    },
    enabled: user?.role === "builder" || !!address,
  });

  const { data: feed = [], isLoading: feedLoading } = useQuery<FeedPost[]>({
    queryKey: ["/api/builder/feed"],
    queryFn: async () => {
      const res = await fetch("/api/builder/feed", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch feed");
      return res.json();
    },
  });

  const { data: tokenData } = useQuery<TokenData | null>({
    queryKey: ["/api/builder/token"],
    queryFn: async () => {
      const res = await fetch("/api/builder/token", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const profileId = profile?.id;

  const { data: marketStats } = useQuery<{ normalizedScore: number; backersCount: number; totalScoutLocked: number; sharePrice: number } | null>({
    queryKey: ["/api/public/builders", profileId, "profile", "marketStats"],
    queryFn: async () => {
      if (!profileId) throw new Error("No profile ID");
      const res = await fetch(`/api/public/builders/${profileId}/profile`);
      if (!res.ok) throw new Error("Failed to fetch public profile");
      const json = await res.json() as { marketStats?: { normalizedScore: number; backersCount: number; totalScoutLocked: number; sharePrice: number } | null };
      return json.marketStats ?? null;
    },
    enabled: !!profileId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: radarData, isLoading: radarLoading } = useQuery<TalentRadarData>({
    queryKey: ["/api/talent-radar", profileId],
    queryFn: async () => {
      if (!profileId) throw new Error("No profile ID");
      const res = await fetch(`/api/talent-radar/${profileId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch radar");
      return res.json();
    },
    enabled: !!profileId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: snapshots, isLoading: snapshotsLoading } = useQuery<BuilderSnapshot[]>({
    queryKey: ["/api/builders", profileId, "snapshots"],
    queryFn: async () => {
      if (!profileId) throw new Error("No profile ID");
      const res = await fetch(`/api/builders/${profileId}/snapshots?days=90`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch snapshots");
      return res.json();
    },
    enabled: !!profileId,
    staleTime: 5 * 60 * 1000,
  });

  const latestSnapshot = snapshots?.length ? snapshots[snapshots.length - 1] : null;
  const previousSnapshot = snapshots && snapshots.length >= 2 ? snapshots[snapshots.length - 2] : null;

  const { data: statusData } = useQuery<BuilderStatusData>({
    queryKey: ["/api/builder/status"],
    queryFn: async () => {
      const res = await fetch("/api/builder/status", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch status");
      return res.json();
    },
    enabled: !!profileId,
    staleTime: 5 * 60 * 1000,
  });
  const currentBqi = statusData
    ? Object.values(statusData.bqiDimensionCoverage).some(value => value > 0)
      ? statusData.bqiScore
      : null
    : latestSnapshot?.bqiScore ?? null;

  interface MarketLeaderboardEntry {
    stats: { id: number; builderId: number; totalScoutLocked: number; totalShares: number; sharePrice: number; normalizedScore: number; backersCount: number; updatedAt: string };
    builder: { id: number; displayName: string; imageUrl: string | null; score: number | null; twitterHandle: string | null; mainRole: string | null; builderCode: string | null };
    priceChange24h: number;
    sparkline7d: number[];
  }

  function PriceSparkline({ data, builderId, width = 60, height = 20 }: { data: number[]; builderId: number; width?: number; height?: number }) {
    if (data.length < 2) return <span className="text-muted-foreground/40 text-[9px]">--</span>;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const isUp = data[data.length - 1] >= data[0];
    const points = data
      .map((v, i) => {
        const x = (i / (data.length - 1)) * width;
        const y = height - ((v - min) / range) * (height - 2) - 1;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    return (
      <svg width={width} height={height} className="inline-block" data-testid={`sparkline-7d-${builderId}`}>
        <path
          d={smoothPath(points)}
          fill="none"
          stroke={isUp ? "#10b981" : "#f87171"}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  interface MarketOverview {
    totalScoutLocked: number;
    totalBuilders: number;
    totalPositions: number;
    topGainers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
    topLosers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
  }

  interface MarketPosition {
    position: { id: number; userId: string; builderId: number; shares: number; totalScoutLocked: number; avgEntryPrice: number; createdAt: string; updatedAt: string };
    builder: { id: number; displayName: string; imageUrl: string | null; score: number | null; twitterHandle: string | null };
    currentPrice: number;
    currentValue: number;
    pnl: number;
    pnlPercent: number;
  }

  const { data: marketLeaderboard = [], isLoading: marketLeaderboardLoading } = useQuery<MarketLeaderboardEntry[]>({
    queryKey: ["/api/market/leaderboard"],
    queryFn: async () => {
      const res = await fetch("/api/market/leaderboard?limit=100", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: activeTab === "dashboard" || activeTab === "status" || activeTab === "profile",
    staleTime: 60_000,
  });

  const myMarketRank = profileId && marketLeaderboard.length > 0
    ? marketLeaderboard.findIndex(e => e.builder.id === profileId) + 1
    : null;

  const { data: marketOverview } = useQuery<MarketOverview>({
    queryKey: ["/api/market/overview"],
    queryFn: async () => {
      const res = await fetch("/api/market/overview", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: activeTab === "dashboard" || activeTab === "status",
    staleTime: 60_000,
  });

  const { data: marketBalance } = useQuery<{ balance: number }>({
    queryKey: ["/api/market/balance"],
    queryFn: async () => {
      const res = await fetch("/api/market/balance", { credentials: "include" });
      if (!res.ok) return { balance: 0 };
      return res.json();
    },
    enabled: activeTab === "dashboard",
  });

  const { data: marketPositions = [], isLoading: positionsLoading } = useQuery<MarketPosition[]>({
    queryKey: ["/api/market/positions"],
    queryFn: async () => {
      const res = await fetch("/api/market/positions", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: activeTab === "dashboard",
  });

  const sortedLeaderboard = [...marketLeaderboard].sort((a, b) => {
    const dir = marketSort.dir === "asc" ? 1 : -1;
    switch (marketSort.col) {
      case "name": return dir * a.builder.displayName.localeCompare(b.builder.displayName);
      case "price": return dir * (a.stats.sharePrice - b.stats.sharePrice);
      case "locked": return dir * (a.stats.totalScoutLocked - b.stats.totalScoutLocked);
      case "score": return dir * (a.stats.normalizedScore - b.stats.normalizedScore);
      case "backers": return dir * (a.stats.backersCount - b.stats.backersCount);
      case "change": return dir * ((a.priceChange24h ?? 0) - (b.priceChange24h ?? 0));
      default: return dir * (a.stats.normalizedScore - b.stats.normalizedScore);
    }
  });

  const toggleSort = (col: string) => {
    setMarketSort(prev => prev.col === col ? { col, dir: prev.dir === "asc" ? "desc" : "asc" } : { col, dir: "desc" });
  };

  const refreshMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/builder/refresh-profile", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to refresh");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/agents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/leaderboard"] });
      toast({ title: "Profile refreshed", description: "Talent Protocol & SelfClaw data synced." });
    },
    onError: () => {
      toast({ title: "Refresh failed", description: "Could not reach Talent Protocol.", variant: "destructive" });
    },
  });

  const saveProfileMutation = useMutation({
    mutationFn: async (fields: { displayName?: string; bio?: string; twitterHandle?: string; githubHandle?: string }) => {
      const res = await fetch("/api/builder/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(fields),
      });
      if (!res.ok) throw new Error("Failed to save profile");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/profile"] });
      setProfileEditing(false);
      toast({ title: "Profile saved", description: "Your changes have been saved." });
    },
    onError: () => {
      toast({ title: "Save failed", description: "Could not save profile changes.", variant: "destructive" });
    },
  });

  const createPostMutation = useMutation({
    mutationFn: async (content: string) => {
      const res = await fetch("/api/builder/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      setPostContent("");
      queryClient.invalidateQueries({ queryKey: ["/api/builder/feed"] });
      toast({ title: "Post published" });
    },
    onError: () => {
      toast({ title: "Failed to publish post", variant: "destructive" });
    },
  });

  const likeMutation = useMutation({
    mutationFn: async (postId: number) => {
      const res = await fetch(`/api/builder/feed/${postId}/like`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/feed"] });
    },
  });

  const { data: projects = [], isLoading: projectsLoading } = useQuery<BuilderProject[]>({
    queryKey: ["/api/builder/projects"],
    queryFn: async () => {
      const res = await fetch("/api/builder/projects", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const { data: bankrStatus } = useQuery<{ configured: boolean; xHandle: string | null; wallet: string | null; builderCode: string | null; launchedTokens: any[]; hasXHandle: boolean; hasWallet: boolean }>({
    queryKey: ["/api/builder/bankr/status"],
    queryFn: async () => {
      const res = await fetch("/api/builder/bankr/status", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: activeTab === "assistant" && assistantMode === "bankr",
  });

  const projectTokenAddresses = projects.filter(p => p.tokenAddress).map(p => p.tokenAddress!);
  const { data: projectTokenData } = useQuery<Record<string, { priceUsd?: string; volume24h?: number; liquidity?: number; priceChange24h?: number; url?: string }>>({
    queryKey: ["/api/builder/project-tokens", projectTokenAddresses],
    queryFn: async () => {
      const results: Record<string, any> = {};
      await Promise.all(projectTokenAddresses.map(async (addr) => {
        try {
          const res = await fetch(`/api/dex/token/${addr}`, { credentials: "include" });
          if (!res.ok) return;
          const pairs = await res.json();
          if (pairs && pairs.length > 0) {
            const pair = pairs[0];
            results[addr.toLowerCase()] = {
              priceUsd: pair.priceUsd,
              volume24h: pair.volume?.h24,
              liquidity: pair.liquidity?.usd,
              priceChange24h: pair.priceChange?.h24,
              url: pair.url,
            };
          }
        } catch {}
      }));
      return results;
    },
    enabled: projectTokenAddresses.length > 0 && (activeTab === "projects" || activeTab === "dashboard"),
    refetchInterval: 60000,
  });

  const sendBankrPrompt = async (prompt: string) => {
    if (!prompt.trim() || bankrPolling) return;
    setBankrMessages(prev => [...prev, { role: "user", content: prompt.trim() }]);
    setBankrPrompt("");
    setBankrPolling(true);
    try {
      const submitRes = await fetch("/api/builder/bankr/prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ prompt: prompt.trim() }),
      });
      if (!submitRes.ok) throw new Error("Failed to submit");
      const { jobId } = await submitRes.json();
      let attempts = 0;
      const poll = async () => {
        try {
          if (attempts >= 30) {
            setBankrMessages(prev => [...prev, { role: "agent", content: "Request timed out. Please try again." }]);
            setBankrPolling(false);
            return;
          }
          attempts++;
          const statusRes = await fetch(`/api/builder/bankr/job/${jobId}`, { credentials: "include" });
          if (!statusRes.ok) throw new Error("Failed to poll");
          const status = await statusRes.json();
          if (status.status === "completed") {
            setBankrMessages(prev => [...prev, { role: "agent", content: status.response || status.result || JSON.stringify(status) }]);
            setBankrPolling(false);
          } else if (status.status === "failed") {
            setBankrMessages(prev => [...prev, { role: "agent", content: "Request failed. Please try again." }]);
            setBankrPolling(false);
          } else {
            setTimeout(poll, 2000);
          }
        } catch {
          setBankrMessages(prev => [...prev, { role: "agent", content: "Connection error while polling. Please try again." }]);
          setBankrPolling(false);
        }
      };
      setTimeout(poll, 2000);
    } catch {
      setBankrMessages(prev => [...prev, { role: "agent", content: "Failed to send prompt. Check if Bankr is configured." }]);
      setBankrPolling(false);
    }
  };

  const syncBankrTokens = async () => {
    if (bankrSyncing) return;
    setBankrSyncing(true);
    try {
      const res = await fetch("/api/builder/bankr/sync-tokens", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to sync");
      const data = await res.json();
      queryClient.invalidateQueries({ queryKey: ["/api/builder/bankr/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/projects"] });
      if (data.newTokens > 0) {
        toast({ title: `Found ${data.found} token${data.found !== 1 ? "s" : ""}, ${data.newTokens} new` });
      } else if (data.found > 0) {
        toast({ title: `${data.found} token${data.found !== 1 ? "s" : ""} up to date` });
      } else {
        toast({ title: "No tokens found from Bankr" });
      }
    } catch {
      toast({ title: "Failed to sync tokens", variant: "destructive" });
    } finally {
      setBankrSyncing(false);
    }
  };

  useEffect(() => {
    if (activeTab === "assistant" && assistantMode === "bankr" && bankrStatus && !bankrAutoSynced.current && bankrStatus.hasXHandle && bankrStatus.configured && bankrStatus.launchedTokens?.length === 0) {
      bankrAutoSynced.current = true;
      syncBankrTokens();
    }
  }, [activeTab, assistantMode, bankrStatus]);

  useEffect(() => {
    if (bankrScrollRef.current) {
      bankrScrollRef.current.scrollTop = bankrScrollRef.current.scrollHeight;
    }
  }, [bankrMessages]);

  useEffect(() => {
    if (activeTab !== "dashboard") return;
    if (!profile?.builderCode) return;
    if (!marketStats || marketStats.totalScoutLocked <= 0) return;
    if (projectsLoading) return;
    const hasToken = projects.some(p => p.tokenAddress);
    if (hasToken) { setShowTokenLaunchPrompt(false); return; }
    const dismissed = localStorage.getItem(`token-launch-prompt-dismissed-${profile.id}`);
    if (dismissed) return;
    const timer = setTimeout(() => setShowTokenLaunchPrompt(true), 1500);
    return () => clearTimeout(timer);
  }, [activeTab, profile, marketStats, projects, projectsLoading]);

  const createProjectMutation = useMutation({
    mutationFn: async (data: typeof projectForm) => {
      const res = await fetch("/api/builder/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      setShowProjectForm(false);
      setProjectForm({ name: "", description: "", websiteUrl: "", githubUrl: "", tokenAddress: "", tokenSymbol: "" });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/projects"] });
      toast({ title: "Project created" });
    },
    onError: () => toast({ title: "Failed to create project", variant: "destructive" }),
  });

  const deleteProjectMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/builder/projects/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/projects"] });
      toast({ title: "Project deleted" });
    },
    onError: () => toast({ title: "Failed to delete project", variant: "destructive" }),
  });

  const linkTokenMutation = useMutation({
    mutationFn: async ({ id, tokenAddress }: { id: number; tokenAddress: string }) => {
      const res = await fetch(`/api/builder/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ tokenAddress, status: "live" }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      setLinkingTokenId(null);
      setLinkTokenAddress("");
      queryClient.invalidateQueries({ queryKey: ["/api/builder/projects"] });
      toast({ title: "Token linked" });
    },
    onError: () => toast({ title: "Failed to link token", variant: "destructive" }),
  });

  const refreshMetadataMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/builder/projects/${id}/refresh-metadata`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/projects"] });
      toast({ title: "Metadata refreshed" });
    },
    onError: () => toast({ title: "Failed to refresh metadata", variant: "destructive" }),
  });

  const simulateMutation = useMutation({
    mutationFn: async ({ id, tokenSymbol }: { id: number; tokenSymbol?: string }) => {
      const res = await fetch(`/api/builder/projects/${id}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ tokenSymbol }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Simulation failed" }));
        throw new Error(err.error || "Simulation failed");
      }
      return res.json();
    },
    onSuccess: (data, variables) => {
      setSimulatingId(variables.id);
      setSimulationResult(data);
    },
    onError: (err: Error) => toast({ title: err.message, variant: "destructive" }),
  });

  const launchMutation = useMutation({
    mutationFn: async ({ id, tokenSymbol }: { id: number; tokenSymbol?: string }) => {
      const res = await fetch(`/api/builder/projects/${id}/launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ tokenSymbol }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Launch failed" }));
        throw new Error(err.error || "Launch failed");
      }
      return res.json();
    },
    onSuccess: () => {
      setSimulatingId(null);
      setSimulationResult(null);
      queryClient.invalidateQueries({ queryKey: ["/api/builder/projects"] });
      toast({ title: "Token launched successfully!" });
    },
    onError: (err: Error) => toast({ title: err.message, variant: "destructive" }),
  });

  const aiGuidanceMutation = useMutation({
    mutationFn: async (question: string) => {
      const res = await fetch("/api/builder/ai-guidance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ question }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: (data) => {
      setAiMessages((prev) => [...prev, { role: "assistant", content: data.answer }]);
    },
    onError: () => {
      setAiMessages((prev) => [...prev, { role: "assistant", content: "Sorry, I couldn't process that. Please try again." }]);
    },
  });

  const { data: settings } = useQuery<BuilderSettings>({
    queryKey: ["/api/builder/settings"],
    queryFn: async () => {
      const res = await fetch("/api/builder/settings", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const { data: feeEarnings } = useQuery<FeeEarnings>({
    queryKey: ["/api/builder/fee-earnings"],
    queryFn: async () => {
      const res = await fetch("/api/builder/fee-earnings", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const { data: feeHistory } = useQuery<FeeHistory>({
    queryKey: ["/api/builder/fee-history"],
    queryFn: async () => {
      const res = await fetch("/api/builder/fee-history", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const { data: pipelineStatus } = useQuery<PipelineStatus>({
    queryKey: ["/api/builder/pipeline-status"],
    queryFn: async () => {
      const res = await fetch("/api/builder/pipeline-status", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const { data: leaderboardData, isLoading: leaderboardLoading } = useQuery<LeaderboardData>({
    queryKey: ["/api/builder/leaderboard"],
    queryFn: async () => {
      const res = await fetch("/api/builder/leaderboard", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });
  const leaderboard = leaderboardData?.builders || [];
  const leaderboardAgents = leaderboardData?.agents || [];
  const leaderboardTokens = leaderboardData?.tokens || [];

  const { data: tokenHistory = [] } = useQuery<TokenHistoryPoint[]>({
    queryKey: ["/api/builder/token-history"],
    queryFn: async () => {
      const res = await fetch("/api/builder/token-history", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const { data: notificationsData } = useQuery<{ notifications: BuilderNotification[]; unreadCount: number }>({
    queryKey: ["/api/builder/notifications"],
    queryFn: async () => {
      const res = await fetch("/api/builder/notifications", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
    refetchInterval: 30000,
  });

  const { data: selfclawData } = useQuery<{ agentCount: number; agents: Array<{ publicKey: string; agentName: string; verified: boolean; walletAddress: string | null; poc: { totalScore: number; grade: string; rank: number; breakdown: { verification: number; commerce: number; reputation: number; build: number; social: number; referral: number } } | null }> }>({
    queryKey: ["/api/builder/agents"],
    queryFn: async () => {
      const res = await fetch("/api/builder/agents", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const markNotificationsReadMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/builder/notifications/read", { method: "PATCH", credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/builder/notifications"] }),
  });

  const updateBuilderCodeMutation = useMutation({
    mutationFn: async (wallet: string) => {
      const res = await fetch("/api/builder/builder-code", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ wallet }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "Failed" }));
        throw new Error(err.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setShowCodeWalletInput(false);
      setCodeWalletInput("");
    },
  });

  const { data: campaignStatus } = useQuery<{ eligible: boolean; totalAllocated: number; totalVested: number; totalWithdrawn: number; campaignBalance: number } | null>({
    queryKey: ["/api/market/campaign/status"],
    queryFn: async () => {
      const res = await fetch("/api/market/campaign/status", { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: activeTab === "dashboard" && user?.role === "builder",
    staleTime: 5 * 60 * 1000,
  });

  const { data: analytics } = useQuery<BuilderAnalytics>({
    queryKey: ["/api/builder/analytics"],
    queryFn: async () => {
      const res = await fetch("/api/builder/analytics", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const { data: builderReview, isLoading: reviewLoading } = useQuery<{
    id: number;
    builderId: number;
    reviewText: string;
    overallScore: number;
    twitterScore: number | null;
    githubScore: number | null;
    builderProfileScore: number | null;
    reviewedAt: string;
  }>({
    queryKey: ["/api/builder/review"],
    queryFn: async () => {
      const res = await fetch("/api/builder/review", { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const requestReviewMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/builder/review", {
        method: "POST",
        credentials: "include",
      });
      if (res.status === 429) {
        const data = await res.json();
        throw new Error(data.message || "Review limit reached — one per week");
      }
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to perform review");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/review"] });
      toast({ title: "Review complete", description: "Your AI deep review is ready." });
    },
    onError: (err: Error) => {
      toast({ title: "Review failed", description: err.message, variant: "destructive" });
    },
  });

  const updateSettingsMutation = useMutation({
    mutationFn: async (updates: Partial<BuilderSettings>) => {
      const res = await fetch("/api/builder/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/builder/settings"] }),
    onError: () => toast({ title: "Failed to update settings", variant: "destructive" }),
  });

  const portalLockMutation = useMutation({
    mutationFn: (d: { builderId: number; amount: number }) =>
      apiRequest("POST", "/api/market/lock", d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      setPortalLockTarget(null);
      setPortalLockAmount("");
      toast({ title: "SCOUT locked successfully" });
    },
    onError: async (err: Error) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
      ]);
      const uncertain = /(?:\b5\d\d\b|timeout|timed out|network|failed to fetch|connection terminated)/i.test(err.message);
      toast({
        title: uncertain ? "Lock status not confirmed" : "Lock failed",
        description: uncertain
          ? `${err.message}. Your balance and positions were refreshed; check them before retrying.`
          : err.message,
        variant: "destructive",
      });
    },
  });

  const portalUnlockMutation = useMutation({
    mutationFn: (d: { builderId: number; shares: number }) =>
      apiRequest("POST", "/api/market/unlock", d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      setPortalUnlockTarget(null);
      setPortalUnlockShares("");
      toast({ title: "Conviction units sold" });
    },
    onError: async (err: Error) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
      ]);
      const uncertain = /(?:\b5\d\d\b|timeout|timed out|network|failed to fetch|connection terminated)/i.test(err.message);
      toast({
        title: uncertain ? "Unlock status not confirmed" : "Unlock failed",
        description: uncertain
          ? `${err.message}. Your balance and positions were refreshed; check them before retrying.`
          : err.message,
        variant: "destructive",
      });
    },
  });

  const [aiHistoryLoaded, setAiHistoryLoaded] = useState(false);

  useEffect(() => {
    if (aiHistoryLoaded || user?.role !== "builder") return;
    fetch("/api/builder/ai-guidance/history", { credentials: "include" })
      .then(res => res.ok ? res.json() : [])
      .then((msgs: { role: string; text: string }[]) => {
        if (msgs.length > 0) {
          setAiMessages(msgs.map(m => ({ role: m.role as "user" | "assistant", content: m.text })));
        }
        setAiHistoryLoaded(true);
      })
      .catch(() => setAiHistoryLoaded(true));
  }, [aiHistoryLoaded, user?.role]);

  useEffect(() => {
    if (aiScrollRef.current) {
      aiScrollRef.current.scrollTop = aiScrollRef.current.scrollHeight;
    }
  }, [aiMessages]);

  function sendAiQuestion(question: string) {
    if (!question.trim()) return;
    setAiMessages((prev) => [...prev, { role: "user", content: question.trim() }]);
    setAiInput("");
    aiGuidanceMutation.mutate(question.trim());
  }

  function copyText(text: string, field: string) {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  }

  const credentials = profile?.credentials ?? null;

  function getCredentialNum(obj: Record<string, unknown>, ...keys: string[]): number | null {
    for (const key of keys) {
      const val = obj[key];
      if (typeof val === "number" && isFinite(val)) return val;
    }
    return null;
  }

  const githubCredentials = (() => {
    if (!credentials) return null;
    const contributions = getCredentialNum(credentials, "githubTotalContributions", "github7dContributions");
    const stars = getCredentialNum(credentials, "githubStars");
    const repos = getCredentialNum(credentials, "githubRepositories");
    const cryptoCommits = getCredentialNum(credentials, "githubCryptoRepoCommits", "githubBaseEcoCommits");
    if (contributions == null && stars == null && repos == null && cryptoCommits == null) return null;
    return { contributions, stars, repos, cryptoCommits };
  })();

  const onchainCredentials = (() => {
    if (!credentials) return null;
    const transactions = getCredentialNum(credentials, "onchainTotalContractTx", "baseTotalContractTx");
    const contractsDeployed = getCredentialNum(credentials, "onchainMainnetContractsDeployed", "baseMainnetContractsDeployed");
    const activeContracts = getCredentialNum(credentials, "onchainActiveContracts", "baseActiveContracts");
    if (transactions == null && contractsDeployed == null && activeContracts == null) return null;
    return { transactions, contractsDeployed, activeContracts };
  })();

  const socialCredentials = (() => {
    if (!credentials) return null;
    const followers = getCredentialNum(credentials, "farcasterFollowers");
    const casts = getCredentialNum(credentials, "farcasterCasts");
    const twitterFollowers = getCredentialNum(credentials, "twitterFollowers");
    if (followers == null && casts == null && twitterFollowers == null) return null;
    return { followers, casts, twitterFollowers };
  })();

  const unreadCount = notificationsData?.unreadCount || 0;

  const navItems: Array<{ key: "dashboard" | "profile" | "projects" | "community" | "assistant" | "settings" | "status" | "connections"; label: string; icon: typeof User; badge?: number }> = [
    { key: "dashboard", label: "Dashboard", icon: User },
    { key: "profile", label: "Account", icon: Edit3 },
    { key: "status", label: "Scores", icon: Activity },
    { key: "projects", label: "Projects", icon: FolderOpen },
    { key: "community", label: "Community", icon: Users, badge: unreadCount },
    { key: "assistant", label: "AI Assistant", icon: Sparkles },
    { key: "connections", label: "Connected accounts", icon: LinkIcon },
    { key: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden" data-testid="builder-portal">
      <PublicNav currentPage="Dashboard" />
      <div className="pt-14 flex">
      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden cursor-pointer" onClick={() => setIsMobileMenuOpen(false)} />
      )}

      <aside className={`fixed lg:sticky top-14 left-0 z-50 lg:z-30 h-[calc(100vh-3.5rem)] flex flex-col bg-background border-r border-foreground/5 transition-all duration-200 ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"} ${sidebarOpen ? "w-56" : "w-14"}`}>
        {sidebarOpen && profile && (
          <div className="flex items-center gap-3 px-4 py-3 border-b border-foreground/5 shrink-0 min-w-0">
            {profile.imageUrl ? (
              <img src={profile.imageUrl} alt="" className="h-7 w-7 object-cover bg-muted shrink-0" />
            ) : (
              <div className="h-7 w-7 bg-muted flex items-center justify-center shrink-0">
                <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-medium text-xs truncate">{profile.displayName}</p>
              <div className="flex items-center gap-2 font-mono text-[10px] text-foreground font-medium" data-testid="sidebar-score-primary">
                {(marketStats?.backersCount ?? 0) === 0 && currentBqi != null ? (
                  <>
                    <span>{currentBqi}</span>
                    <span className="text-muted-foreground/40 font-normal">BQI</span>
                  </>
                ) : (
                  <>
                    <span>{marketStats?.backersCount ?? "0"}</span>
                    <span className="text-muted-foreground/40 font-normal">Backers</span>
                  </>
                )}
                {myMarketRank != null && myMarketRank > 0 && (
                  <>
                    <span className="text-foreground/20">|</span>
                    <span className="text-muted-foreground font-normal">#{myMarketRank}</span>
                  </>
                )}
                {profile.humanCheckmark && <Shield className="h-3 w-3 text-green-500" />}
              </div>
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto py-3" data-testid="nav-sidebar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            const badge = item.badge ?? 0;
            return (
              <button
                key={item.key}
                onClick={() => { setActiveTab(item.key); setIsMobileMenuOpen(false); if (item.key === "community") { setCommunityView("feed"); } }}
                className={`w-full flex items-center gap-3 transition-colors ${sidebarOpen ? "px-4 py-2.5" : "px-0 py-2.5 justify-center"} ${isActive ? "text-foreground bg-foreground/[0.05] border-l-2 border-primary" : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.02] border-l-2 border-transparent"}`}
                data-testid={`nav-${item.key}`}
              >
                <div className="relative shrink-0">
                  <Icon className="h-4 w-4" />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 h-3.5 min-w-3.5 flex items-center justify-center bg-red-500 text-white text-[8px] font-bold px-0.5" data-testid={`badge-${item.key}`}>{badge > 9 ? "9+" : badge}</span>
                  )}
                </div>
                {sidebarOpen && (
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] flex-1 text-left">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-foreground/5 shrink-0">
          {sidebarOpen && (
            <div className="px-4 py-3">
              {profile?.builderCode && (
                <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
                  <code className="font-mono text-[10px] bg-muted px-2 py-0.5 truncate min-w-0 flex-1" data-testid="text-builder-code-sidebar">{profile.builderCode}</code>
                  <button
                    onClick={() => copyText(profile.builderCode!, "code")}
                    className="text-muted-foreground hover:text-foreground"
                    data-testid="button-copy-code-sidebar"
                  >
                    {copiedField === "code" ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground/50">Zeno Vision ecosystem</span>
                <a href="/scout" className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground/50 hover:text-foreground transition-colors" data-testid="link-scout-sidebar">$SCOUT</a>
              </div>
            </div>
          )}
          <button
            onClick={() => { setSidebarOpen(!sidebarOpen); }}
            className={`hidden lg:flex items-center justify-center text-muted-foreground/50 hover:text-foreground transition-colors w-full py-2 ${sidebarOpen ? "border-t border-foreground/5" : ""}`}
            data-testid="button-toggle-sidebar"
          >
            {sidebarOpen ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeft className="h-3.5 w-3.5" />}
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 h-[calc(100vh-3.5rem)]">
        <header className="sticky top-14 z-20 bg-background border-b border-foreground/5 h-12 flex lg:hidden items-center px-4 md:px-6 shrink-0">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="text-muted-foreground -ml-2" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} data-testid="button-open-menu" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
              {navItems.find(i => i.key === activeTab)?.label}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6">
          {profileLoading ? (
            <div className="space-y-6 max-w-5xl mx-auto">
              <div className="h-32 bg-muted/30 animate-pulse" />
              <div className="h-48 bg-muted/30 animate-pulse" />
            </div>
          ) : profileError ? (
            <div className="space-y-6 max-w-5xl mx-auto text-center py-12" data-testid="panel-profile-error">
              <p className="text-sm text-destructive font-mono">Failed to load your profile. Please try refreshing the page.</p>
            </div>
          ) : profile ? (
            <div className="space-y-6 max-w-5xl mx-auto">

              {activeTab === "dashboard" && (
                <>
                  {/* Hero stat strip */}
                  {(() => {
                    const myLbEntry = marketLeaderboard.find(e => e.builder.id === profileId);
                    const sparkline = myLbEntry?.sparkline7d ?? [];
                    const lockedTrend7d = sparkline.length >= 2
                      ? ((sparkline[sparkline.length - 1] / sparkline[0]) - 1) * 100
                      : null;
                    const myLbBuilder = leaderboard.find(b => b.id === profileId);
                    const compositeScore = myLbBuilder?.compositeScore ?? null;
                    return (
                      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="section-hero-stats">
                        <div className="border border-foreground/5 p-4" data-testid="hero-stat-locked">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">SCOUT locked on me</p>
                          <p className="font-mono text-2xl font-bold text-emerald-500">{marketStats?.totalScoutLocked != null ? Math.round(marketStats.totalScoutLocked).toLocaleString() : "—"}</p>
                          <div className="flex items-center gap-2 mt-1">
                            {marketStats?.backersCount != null && <span className="font-mono text-[10px] text-muted-foreground/60">{marketStats.backersCount} backer{marketStats.backersCount !== 1 ? "s" : ""}</span>}
                            {lockedTrend7d != null && lockedTrend7d !== 0 && (
                              <span className={`font-mono text-[10px] flex items-center gap-0.5 ${lockedTrend7d > 0 ? "text-emerald-500" : "text-red-400"}`}>
                                {lockedTrend7d > 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
                                {Math.abs(lockedTrend7d).toFixed(1)}% 7d
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="border border-foreground/5 p-4" data-testid="hero-stat-fees">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Fees earned (30d)</p>
                          <p className="font-mono text-2xl font-bold">{feeHistory?.summary?.total30d != null ? formatUsd(feeHistory.summary.total30d) : "—"}</p>
                          {feeHistory?.summary?.total7d != null && <p className="font-mono text-[10px] text-muted-foreground/60 mt-1">{formatUsd(feeHistory.summary.total7d)} past 7d</p>}
                        </div>
                        <div className="border border-foreground/5 p-4" data-testid="hero-stat-bqi">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">BQI Score</p>
                          <div className="flex items-baseline gap-2">
                            <p className="font-mono text-2xl font-bold">{currentBqi ?? "—"}</p>
                            {latestSnapshot?.bqiScore != null && previousSnapshot?.bqiScore != null && (() => {
                              const delta = latestSnapshot.bqiScore! - previousSnapshot.bqiScore!;
                              if (delta === 0) return null;
                              return <span className={`font-mono text-xs ${delta > 0 ? "text-emerald-500" : "text-red-400"}`}>{delta > 0 ? "+" : ""}{delta.toFixed(1)}</span>;
                            })()}
                          </div>
                          <p className="font-mono text-[10px] text-muted-foreground/60 mt-1">{statusData?.archetype ?? latestSnapshot?.archetype ?? "—"}</p>
                        </div>
                        <div className="border border-foreground/5 p-4" data-testid="hero-stat-intelligence">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Legacy composite</p>
                          <p className="font-mono text-2xl font-bold">{compositeScore != null ? compositeScore.toFixed(1) : "—"}</p>
                          <p className="font-mono text-[10px] text-muted-foreground/60 mt-1">Historical; not an active model output</p>
                        </div>
                      </section>
                    );
                  })()}


                  {/* Value-prop banner */}
                  {!dismissedValueProp && (() => {
                    return (
                      <section className="border border-emerald-500/20 bg-emerald-500/[0.02] p-4 sm:p-5" data-testid="section-value-prop">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium text-emerald-500 mb-3">Your edge as a builder</h2>
                            <div className="space-y-2.5">
                              <div className="flex items-start gap-2.5">
                                <Lock className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-muted-foreground"><span className="text-foreground font-medium">Direct lock income</span> — earn 1% of every SCOUT locked on you by backers, paid immediately.</p>
                              </div>
                              <div className="flex items-start gap-2.5">
                                <LineChart className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-muted-foreground"><span className="text-foreground font-medium">Swap fee share</span> — earn 50% of Bankr's 1.2% trading fee on every trade of your token.</p>
                              </div>
                              <div className="flex items-start gap-2.5">
                                <Award className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-muted-foreground"><span className="text-foreground font-medium">100K Base market-credit budget</span> — {campaignStatus?.eligible ? <span className="text-emerald-500">available to claim</span> : campaignStatus?.campaignBalance != null ? <span>{Math.round(campaignStatus.campaignBalance).toLocaleString()} Base market credits remaining</span> : <span className="text-amber-400">this campaign requires a linked Talent Protocol profile</span>}.</p>
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => { setDismissedValueProp(true); try { localStorage.setItem("dismissed-value-prop", "1"); } catch {} }}
                            className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
                            data-testid="button-dismiss-value-prop"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </section>
                    );
                  })()}

                  {/* BQI summary card */}
                  {snapshots && snapshots.length >= 2 && (
                    <section className="border border-foreground/5 p-4" data-testid="section-bqi-summary">
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                          <Activity className="h-4 w-4" /> BQI Trend
                        </h2>
                        <button onClick={() => setActiveTab("status")} className="font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-500 hover:text-emerald-400 flex items-center gap-1 transition-colors" data-testid="link-bqi-detail">
                          Full detail <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="shrink-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-3xl font-bold">{currentBqi ?? "—"}</span>
                            {latestSnapshot?.bqiScore != null && previousSnapshot?.bqiScore != null && (() => {
                              const delta = latestSnapshot.bqiScore! - previousSnapshot.bqiScore!;
                              if (delta === 0) return null;
                              return (
                                <span className={`font-mono text-sm flex items-center gap-0.5 ${delta > 0 ? "text-emerald-500" : "text-red-400"}`}>
                                  {delta > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                                  {delta > 0 ? "+" : ""}{delta.toFixed(1)}
                                </span>
                              );
                            })()}
                          </div>
                          <p className="font-mono text-[10px] text-muted-foreground/60 mt-1">{latestSnapshot?.archetype ?? statusData?.archetype ?? "—"}</p>
                        </div>
                        <div className="flex-1 min-w-0 h-10">
                          <MiniSparkline
                            data={snapshots.slice(-14).map(s => s.bqiScore ?? 0).filter((_, i, arr) => arr.some(v => v > 0))}
                            color={(() => {
                              const vals = snapshots.slice(-2).map(s => s.bqiScore ?? 0);
                              return vals[1] >= vals[0] ? "rgb(16,185,129)" : "rgb(248,113,113)";
                            })()}
                          />
                        </div>
                      </div>
                    </section>
                  )}

                  <CampaignStrip />

                  {!user?.emailVerified && (
                    <section className="border border-amber-500/20 bg-amber-500/[0.02] p-4 sm:p-5" data-testid="section-dashboard-email-verify">
                      <div className="flex items-start gap-3 mb-3">
                        <Mail className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                        <div>
                          <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium text-foreground">Verify your email</h3>
                          <p className="text-[10px] text-muted-foreground/60 mt-1 leading-relaxed">Email verification is only needed to claim campaign SCOUT. It is optional for dashboard access.</p>
                        </div>
                      </div>
                      <EmailVerificationSection />
                    </section>
                  )}

                  {pipelineStatus && (() => {
                    const hasTalentProfile = pipelineStatus.scored || (profile.score != null && profile.score > 0);
                    const hasBuilderCode = !!profile.builderCode;
                    const hasProjects = projects.length > 0;
                    const hasTokens = projects.some(p => p.tokenAddress);
                    const completedSteps = [hasTalentProfile, hasBuilderCode, hasProjects, hasTokens].filter(Boolean).length;
                    const allComplete = completedSteps === 4;

                    const checklistSteps = [
                      {
                        key: "talent",
                        done: hasTalentProfile,
                        title: "Optional: link a Talent Protocol profile",
                        why: "A linked, verified Talent profile can contribute reputation and scoring. It is not required to join or use BuilderScout.",
                        action: !hasTalentProfile ? { label: "Explore Talent Protocol", url: "https://www.talent.app" } : null,
                      },
                      {
                        key: "code",
                        done: hasBuilderCode,
                        title: "Builder code created",
                        why: "Required to receive lock fees. Every SCOUT locked on you pays you 1% instantly — no code, no income attribution.",
                        action: !hasBuilderCode
                          ? (hasTalentProfile
                            ? { label: "Sync Profile", onClick: () => refreshMutation.mutate() }
                            : { label: "Learn about Talent linking", url: "https://www.talent.app" })
                          : null,
                      },
                      {
                        key: "projects",
                        done: hasProjects,
                        title: "Add at least one project",
                        why: "Enables fee tracking and volume analytics. Projects with tokens earn you 50% of swap fees on every Bankr trade.",
                        action: !hasProjects ? { label: "Add Project", onClick: () => { setActiveTab("projects"); setShowProjectForm(true); } } : null,
                      },
                      {
                        key: "tokens",
                        done: hasTokens,
                        title: "Link a token to a project",
                        why: "Activates swap fee sharing. Graduated tokens pair with $SCOUT, adding ongoing LP fee income on top of your trading fees.",
                        action: !hasTokens ? { label: "Go to Projects", onClick: () => setActiveTab("projects") } : null,
                      },
                    ];

                    const isCollapsed = allComplete && (onboardingCollapsed === null || onboardingCollapsed === true);

                    if (allComplete && isCollapsed) {
                      return (
                        <section className="border border-green-500/20 bg-green-500/[0.02] p-3 sm:p-4" data-testid="section-onboarding-complete">
                          <button
                            onClick={() => setOnboardingCollapsed(false)}
                            className="flex items-center gap-3 w-full text-left"
                            data-testid="button-expand-onboarding"
                          >
                            <div className="h-5 w-5 shrink-0 border-2 border-green-500 bg-green-500 flex items-center justify-center">
                              <Check className="h-3 w-3 text-background" />
                            </div>
                            <span className="font-mono text-xs uppercase tracking-[0.15em] font-medium text-green-500">All set — 4 of 4 complete</span>
                            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
                          </button>
                        </section>
                      );
                    }

                    if (dismissedWelcome && !allComplete) return null;

                    return (
                      <section className="border border-green-500/30 bg-green-500/[0.03] p-4 sm:p-6" data-testid="section-onboarding">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <BookOpen className="h-5 w-5 text-green-500 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-3 mb-1">
                                <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Getting Started</h2>
                                <span className="font-mono text-[10px] text-muted-foreground" data-testid="text-onboarding-progress">{completedSteps} of 4 complete</span>
                              </div>
                              <div className="h-1 w-full max-w-[200px] bg-foreground/10 rounded-full overflow-hidden mb-4">
                                <div className="h-full bg-green-500 rounded-full transition-all duration-500" style={{ width: `${(completedSteps / 4) * 100}%` }} data-testid="progress-onboarding" />
                              </div>
                              <div className="space-y-3">
                                {checklistSteps.map((step) => (
                                  <div key={step.key} className="flex items-start gap-3" data-testid={`onboarding-step-${step.key}`}>
                                    <div className={`h-5 w-5 shrink-0 border-2 flex items-center justify-center ${step.done ? "border-green-500 bg-green-500" : "border-muted-foreground/30"}`}>
                                      {step.done && <Check className="h-3 w-3 text-background" />}
                                    </div>
                                    <div className="min-w-0">
                                      <p className={`text-sm font-medium ${step.done ? "text-muted-foreground line-through" : ""}`}>{step.title}</p>
                                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{step.why}</p>
                                      {step.action && (
                                        step.action.url ? (
                                          <a href={step.action.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 mt-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-green-500 hover:text-green-400 transition-colors" data-testid={`link-onboarding-${step.key}`}>
                                            {step.action.label} <ArrowRight className="h-3 w-3" />
                                          </a>
                                        ) : step.action.onClick ? (
                                          <button onClick={step.action.onClick} className="inline-flex items-center gap-1 mt-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-green-500 hover:text-green-400 transition-colors" data-testid={`button-onboarding-${step.key}`}>
                                            {step.action.label} <ArrowRight className="h-3 w-3" />
                                          </button>
                                        ) : null
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                          {allComplete ? (
                            <button onClick={() => setOnboardingCollapsed(true)} className="text-muted-foreground hover:text-foreground transition-colors shrink-0" data-testid="button-collapse-onboarding">
                              <ChevronDown className="h-4 w-4 rotate-180" />
                            </button>
                          ) : (
                            <button onClick={() => setDismissedWelcome(true)} className="text-muted-foreground hover:text-foreground transition-colors shrink-0" data-testid="button-dismiss-welcome">
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </section>
                    );
                  })()}

                  {pipelineStatus && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-pipeline">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                        <Activity className="h-4 w-4" /> Builder Pipeline
                      </h2>
                      <PipelineIndicator status={pipelineStatus} />
                    </section>
                  )}

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-market-overview">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                        <LineChart className="h-4 w-4" /> Market Exposure
                      </h2>
                      <a href="/market" className="font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-500 hover:text-emerald-400 flex items-center gap-1 transition-colors" data-testid="link-view-market">
                        View Market <ArrowRight className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                      <div className="border border-foreground/5 p-3" data-testid="stat-total-locked">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Total Locked</p>
                        <p className="font-mono text-lg font-bold text-emerald-500">{marketOverview ? Math.round(marketOverview.totalScoutLocked).toLocaleString() : "—"}</p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="stat-your-balance">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Your Balance</p>
                        <p className="font-mono text-lg font-bold">{marketBalance ? Math.round(marketBalance.balance).toLocaleString() : "—"} <span className="text-xs text-muted-foreground">SCOUT</span></p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="stat-your-positions">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Positions</p>
                        <p className="font-mono text-lg font-bold">{marketPositions.length}</p>
                      </div>
                      <div className="border border-foreground/5 p-3" data-testid="stat-builders-listed">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Builders</p>
                        <p className="font-mono text-lg font-bold">{marketOverview?.totalBuilders ?? "—"}</p>
                      </div>
                    </div>
                    {marketPositions.length > 0 && (
                      <div className="space-y-2">
                        {marketPositions.slice(0, 3).map((pos) => (
                          <div key={pos.position.id} className="border border-foreground/5 p-3 flex items-center justify-between gap-3" data-testid={`card-position-${pos.position.builderId}`}>
                            <div className="flex items-center gap-2.5 min-w-0">
                              {pos.builder.imageUrl ? (
                                <img src={pos.builder.imageUrl} alt="" className="h-7 w-7 rounded-full object-cover shrink-0" />
                              ) : (
                                <div className="h-7 w-7 rounded-full bg-emerald-500/20 flex items-center justify-center text-[9px] font-bold text-emerald-500 shrink-0">{pos.builder.displayName.charAt(0)}</div>
                              )}
                              <div className="min-w-0">
                                <p className="font-mono text-sm font-medium truncate">{pos.builder.displayName}</p>
                                <p className="font-mono text-[10px] text-muted-foreground">{pos.position.shares.toFixed(1)} units</p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-sm font-medium">{pos.currentValue.toFixed(1)} <span className="text-xs text-muted-foreground">SCOUT</span></p>
                              <p className={`font-mono text-[10px] ${pos.pnl >= 0 ? "text-emerald-500" : "text-red-400"}`}>
                                {pos.pnl >= 0 ? "+" : ""}{pos.pnl.toFixed(1)} ({pos.pnlPercent >= 0 ? "+" : ""}{pos.pnlPercent.toFixed(1)}%)
                              </p>
                            </div>
                          </div>
                        ))}
                        {marketPositions.length > 3 && (
                          <p className="font-mono text-[10px] text-muted-foreground/50 text-center pt-1">+{marketPositions.length - 3} more positions</p>
                        )}
                      </div>
                    )}
                  </section>

                  <DailyRewardsSection />

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-profile">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
                      <div className="flex items-center gap-4">
                        {profile.imageUrl ? (
                          <img src={profile.imageUrl} alt={profile.displayName} className="h-12 w-12 sm:h-14 sm:w-14 object-cover bg-muted shrink-0" data-testid="img-avatar" />
                        ) : (
                          <div className="h-12 w-12 sm:h-14 sm:w-14 bg-muted flex items-center justify-center shrink-0">
                            <Wallet className="h-5 w-5 sm:h-6 sm:w-6 text-muted-foreground" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h1 className="text-lg sm:text-xl font-bold truncate" data-testid="text-display-name">{profile.displayName}</h1>
                            {profile.humanCheckmark && <Shield className="h-4 w-4 text-green-500 shrink-0" data-testid="icon-human-checkmark" />}
                          </div>
                          {profile.mainRole && (
                            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mt-0.5" data-testid="text-role">{profile.mainRole}</p>
                          )}
                          {profile.bio && <p className="text-sm text-muted-foreground mt-1 max-w-md line-clamp-2" data-testid="text-bio">{profile.bio}</p>}
                        </div>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => refreshMutation.mutate()} disabled={refreshMutation.isPending} className="font-mono text-[10px] uppercase tracking-[0.1em] self-start shrink-0" data-testid="button-refresh-profile">
                        <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${refreshMutation.isPending ? "animate-spin" : ""}`} /> Sync
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-foreground/5 pt-4">
                      <div data-testid="stat-score">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">
                          Base Market Score
                        </p>
                        <p className="text-2xl font-bold font-mono">
                          {marketStats?.normalizedScore && marketStats.normalizedScore > 0
                            ? marketStats.normalizedScore.toFixed(1)
                            : "—"}
                        </p>
                      </div>
                      <div data-testid="stat-rank">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Rank</p>
                        <p className="text-2xl font-bold font-mono">{myMarketRank && myMarketRank > 0 ? `#${myMarketRank}` : "—"}</p>
                      </div>
                      <div data-testid="stat-verified">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Wallet</p>
                        <p className="text-sm font-mono font-medium flex items-center gap-1">
                          {profile.walletVerified ? (<><Check className="h-3.5 w-3.5 text-green-500" /> Verified</>) : "Unverified"}
                        </p>
                      </div>
                      <div data-testid="stat-human">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Human</p>
                        <p className="text-sm font-mono font-medium flex items-center gap-1">
                          {profile.humanCheckmark ? (<><Shield className="h-3.5 w-3.5 text-green-500" /> Verified</>) : "—"}
                        </p>
                      </div>
                      <div data-testid="stat-agents">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">AI Agents</p>
                        <p className="text-2xl font-bold font-mono flex items-center gap-1.5">
                          {selfclawData?.agents?.filter(a => a.verified).length ?? 0}
                          <Bot className="h-4 w-4 text-green-500" />
                        </p>
                      </div>
                      <div data-testid="stat-avg-poc">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Avg PoC</p>
                        <p className="text-2xl font-bold font-mono">
                          {selfclawData?.agents?.length
                            ? Math.round(selfclawData.agents.reduce((sum, a) => sum + (a.poc?.totalScore ?? 0), 0) / selfclawData.agents.length)
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 border-t border-foreground/5 pt-4 mt-4">
                      {profile.mainWallet && (
                        <button onClick={() => copyText(profile.mainWallet!, "wallet")} className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1" data-testid="button-copy-wallet">
                          <Wallet className="h-3 w-3" /> {truncateAddress(profile.mainWallet)}
                          {copiedField === "wallet" ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                        </button>
                      )}
                      {profile.twitterHandle && (
                        <a href={`https://x.com/${profile.twitterHandle}`} target="_blank" rel="noopener noreferrer" className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1" data-testid="link-twitter">
                          @{profile.twitterHandle} <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {profile.githubHandle && (
                        <a href={`https://github.com/${profile.githubHandle}`} target="_blank" rel="noopener noreferrer" className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1" data-testid="link-github">
                          {profile.githubHandle} <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-end justify-between mt-3">
                      {profile.tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {profile.tags.map((tag) => (
                            <span key={tag} className="font-mono text-[10px] px-2 py-0.5 bg-muted text-muted-foreground" data-testid={`tag-${tag}`}>{tag}</span>
                          ))}
                        </div>
                      ) : <div />}
                      <a href="https://selfclaw.ai" target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] text-muted-foreground hover:text-green-500 transition-colors flex items-center gap-1 shrink-0 ml-4" data-testid="link-selfclaw">
                        <Bot className="h-3 w-3" /> Verify agents at selfclaw.ai <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-builder-code">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                      <div className="min-w-0">
                        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                          <Code className="h-4 w-4 shrink-0" /> ERC-8021 Builder Code
                        </h2>
                        <p className="text-xs text-muted-foreground mt-1">An ERC-8021 identifier that participating apps can attach to supported transactions for attribution. Linking an address here records an association, not proof of wallet ownership; it is optional for your BuilderScout profile and intelligence scores.</p>
                      </div>
                      {profile.builderCode && (
                        <div className="flex items-center gap-3 sm:mt-0">
                          <code className="font-mono text-sm bg-muted px-3 py-1.5 break-all" data-testid="text-builder-code">{profile.builderCode}</code>
                          <button onClick={() => copyText(profile.builderCode!, "code")} className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground flex items-center gap-1" data-testid="button-copy-code">
                            {copiedField === "code" ? <><Check className="h-3 w-3 text-green-500" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
                          </button>
                        </div>
                      )}
                    </div>
                    {profile.builderCode ? (
                      <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-4">
                          {profile.codeWallet && (
                            <p className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                              <Wallet className="h-3 w-3" />
                              Linked to {profile.codeWallet.slice(0, 6)}...{profile.codeWallet.slice(-4)}
                            </p>
                          )}
                        </div>
                        {!showCodeWalletInput ? (
                          <button
                            onClick={() => setShowCodeWalletInput(true)}
                            className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                            data-testid="button-change-code-wallet"
                          >
                            <Wallet className="h-3 w-3" /> Link to different wallet
                          </button>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-[10px] text-muted-foreground">Enter the wallet address to derive your builder code from:</p>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={codeWalletInput}
                                onChange={(e) => setCodeWalletInput(e.target.value)}
                                placeholder="0x..."
                                className="flex-1 font-mono text-xs bg-muted border border-foreground/5 px-3 py-1.5 focus:outline-none focus:border-foreground"
                                data-testid="input-code-wallet"
                              />
                            </div>
                            {updateBuilderCodeMutation.isError && (
                              <p className="text-[10px] text-red-500">{updateBuilderCodeMutation.error?.message}</p>
                            )}
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  if (codeWalletInput.trim()) {
                                    updateBuilderCodeMutation.mutate(codeWalletInput.trim());
                                  }
                                }}
                                disabled={!codeWalletInput.trim() || updateBuilderCodeMutation.isPending}
                                className="font-mono text-[10px] uppercase tracking-[0.1em] bg-foreground text-background px-3 py-1 hover:opacity-90 disabled:opacity-50 transition-opacity"
                                data-testid="button-submit-code-wallet"
                              >
                                {updateBuilderCodeMutation.isPending ? "Updating..." : "Update code"}
                              </button>
                              <button
                                onClick={() => { setShowCodeWalletInput(false); setCodeWalletInput(""); }}
                                className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                                data-testid="button-cancel-code-wallet"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 border border-amber-500/20 bg-amber-500/5 p-4 space-y-3" data-testid="info-no-builder-code">
                        <p className="text-xs text-amber-400 font-medium">Builder code required</p>
                        <p className="text-xs text-muted-foreground">
                          A builder code is required to be eligible for backing in the Base market and helps attribute supported token trades. It is not required for your BuilderScout account, intelligence profile, BQI, or Talent Radar. Enter only an address you control; this form records the association but does not verify ownership.
                        </p>
                        <div className="space-y-2">
                          <p className="text-[10px] text-muted-foreground/60 uppercase tracking-[0.1em] font-mono">Enter an EVM address (ownership is not verified):</p>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={codeWalletInput}
                              onChange={(e) => setCodeWalletInput(e.target.value)}
                              placeholder="0x..."
                              className="flex-1 font-mono text-xs bg-muted border border-foreground/5 px-3 py-1.5 focus:outline-none focus:border-foreground"
                              data-testid="input-code-wallet-create"
                            />
                          </div>
                          {updateBuilderCodeMutation.isError && (
                            <p className="text-[10px] text-red-500">{updateBuilderCodeMutation.error?.message}</p>
                          )}
                          <button
                            onClick={() => {
                              if (codeWalletInput.trim()) {
                                updateBuilderCodeMutation.mutate(codeWalletInput.trim());
                              }
                            }}
                            disabled={!codeWalletInput.trim() || updateBuilderCodeMutation.isPending}
                            className="font-mono text-[10px] uppercase tracking-[0.1em] border border-emerald-500/30 text-emerald-500 px-3 py-1 hover:bg-emerald-500/10 disabled:opacity-50 transition-all"
                            data-testid="button-create-code"
                          >
                            {updateBuilderCodeMutation.isPending ? "Creating..." : "Create builder code"}
                          </button>
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="border border-foreground/5 p-3 sm:p-4" data-testid="section-score-summary">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                        <Activity className="h-4 w-4" /> Scores
                      </h2>
                      <button onClick={() => setActiveTab("status")} className="font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-500 hover:text-emerald-400 flex items-center gap-1 transition-colors" data-testid="link-view-status">
                        View Details <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="border border-foreground/5 bg-background/50 p-2" data-testid="score-summary-market">
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">
                          Base Market
                        </p>
                        <p className="font-mono text-lg font-semibold">
                          {marketStats?.normalizedScore && marketStats.normalizedScore > 0
                            ? marketStats.normalizedScore.toFixed(1)
                            : "—"}
                        </p>
                      </div>
                      <div className="border border-foreground/5 bg-background/50 p-2" data-testid="score-summary-bqi">
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">BQI</p>
                        {snapshotsLoading ? (
                          <div className="h-7 w-10 bg-muted animate-pulse mt-0.5" />
                        ) : (
                          <p className="font-mono text-lg font-semibold">{currentBqi ?? "—"}</p>
                        )}
                      </div>
                      <div className="border border-foreground/5 bg-background/50 p-2" data-testid="score-summary-radar">
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">Radar</p>
                        {radarLoading ? (
                          <div className="h-7 w-10 bg-muted animate-pulse mt-0.5" />
                        ) : (
                          <p className="font-mono text-lg font-semibold">{radarData?.radarScore ?? "—"}</p>
                        )}
                      </div>
                      <div className="border border-foreground/5 bg-background/50 p-2" data-testid="score-summary-talent">
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground/60">Talent</p>
                        <p className="font-mono text-lg font-semibold">{profile.score ?? "—"}</p>
                      </div>
                    </div>
                  </section>

                  {(feeEarnings || feeHistory) && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-fee-summary">
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                          <DollarSign className="h-4 w-4" /> Fee Earnings
                        </h2>
                        <button onClick={() => setActiveTab("projects")} className="font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-500 hover:text-emerald-400 flex items-center gap-1 transition-colors" data-testid="link-earnings-detail">
                          View Details <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="border border-foreground/5 p-3" data-testid="stat-daily-fees-compact">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Daily Fees</p>
                          <p className="font-mono text-lg font-bold">{formatUsd(feeEarnings?.dailyFees)}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-projected-compact">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">30d Projection</p>
                          <div className="flex items-center gap-1">
                            <p className="font-mono text-lg font-bold">{formatUsd(feeHistory?.summary.projected30d)}</p>
                            {feeHistory && feeHistory.summary.projected30d > feeHistory.summary.total30d && (
                              <TrendingUp className="h-3 w-3 text-green-500" />
                            )}
                            {feeHistory && feeHistory.summary.projected30d < feeHistory.summary.total30d && (
                              <TrendingDown className="h-3 w-3 text-red-500" />
                            )}
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                </>
              )}

              {activeTab === "profile" && (
                <div className="space-y-6">
                  {profile.score == null || profile.score === 0 ? (
                    <div className="border border-foreground/5 bg-foreground/[0.02] p-4 flex items-start gap-3" data-testid="info-profile-talent-hint">
                      <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        You can use BuilderScout without Talent Protocol. Link an optional{" "}
                        <a href="https://www.talent.app" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors" data-testid="link-talent-profile-hint">Talent Protocol</a>.
                        {" "}profile later if you want to add verified reputation and scoring signals.
                      </p>
                    </div>
                  ) : null}
                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-profile-edit">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                        <Edit3 className="h-4 w-4 shrink-0" /> Builder Profile
                      </h2>
                      <div className="flex items-center gap-2 shrink-0">
                        {profileEditing ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setProfileEditing(false)}
                              className="font-mono text-[10px] uppercase tracking-[0.1em]"
                              data-testid="button-cancel-edit"
                            >
                              <X className="h-3 w-3 mr-1" /> Cancel
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => saveProfileMutation.mutate({
                                displayName: editFields.displayName || undefined,
                                bio: editFields.bio,
                                twitterHandle: editFields.twitterHandle,
                                githubHandle: editFields.githubHandle,
                              })}
                              disabled={saveProfileMutation.isPending || !editFields.displayName.trim()}
                              className="font-mono text-[10px] uppercase tracking-[0.1em] bg-green-600 hover:bg-green-700 text-white"
                              data-testid="button-save-profile"
                            >
                              {saveProfileMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Check className="h-3 w-3 mr-1" />} Save
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditFields({
                                  displayName: profile.displayName || "",
                                  bio: profile.bio || "",
                                  twitterHandle: profile.twitterHandle || "",
                                  githubHandle: profile.githubHandle || "",
                                });
                                setProfileEditing(true);
                              }}
                              className="font-mono text-[10px] uppercase tracking-[0.1em]"
                              data-testid="button-edit-profile"
                            >
                              <Edit3 className="h-3 w-3 mr-1" /> Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => refreshMutation.mutate()}
                              disabled={refreshMutation.isPending}
                              className="font-mono text-[10px] uppercase tracking-[0.1em]"
                              data-testid="button-refresh-profile-tab"
                            >
                              {refreshMutation.isPending ? (
                                <><Loader2 className="h-3 w-3 animate-spin mr-1" /> Syncing...</>
                              ) : (
                                <><RefreshCw className="h-3 w-3 mr-1" /> Sync</>
                              )}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 mb-6 pb-4 border-b border-foreground/5">
                      {profile.imageUrl ? (
                        <img src={profile.imageUrl} alt="" className="h-16 w-16 object-cover bg-muted shrink-0" data-testid="img-profile-avatar" />
                      ) : (
                        <div className="h-16 w-16 bg-muted flex items-center justify-center shrink-0">
                          <User className="h-8 w-8 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        {profileEditing ? (
                          <div data-testid="edit-display-name">
                            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Display Name</p>
                            <input
                              type="text"
                              value={editFields.displayName}
                              onChange={(e) => setEditFields(f => ({ ...f, displayName: e.target.value }))}
                              className="w-full bg-background border border-foreground/5 px-3 py-1.5 text-lg font-medium focus:outline-none focus:ring-1 focus:ring-green-500/50 focus:border-green-500/50"
                              data-testid="input-display-name"
                            />
                          </div>
                        ) : (
                          <>
                            <h3 className="text-lg font-medium truncate" data-testid="text-profile-display-name">{profile.displayName}</h3>
                            {profile.name && profile.name !== profile.displayName && (
                              <p className="text-sm text-muted-foreground" data-testid="text-profile-name">{profile.name}</p>
                            )}
                          </>
                        )}
                        {profile.mainRole && (
                          <span className="font-mono text-[10px] text-muted-foreground uppercase tracking-[0.1em]" data-testid="text-profile-role">{profile.mainRole}</span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <EmailVerificationSection
                        forceVerify={verifyForEmailConnection}
                        onVerified={() => { setVerifyForEmailConnection(false); setActiveTab("connections"); }}
                      />

                      <div data-testid="field-bio">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">Bio</p>
                        {profileEditing ? (
                          <textarea
                            value={editFields.bio}
                            onChange={(e) => setEditFields(f => ({ ...f, bio: e.target.value }))}
                            rows={3}
                            maxLength={500}
                            className="w-full bg-background border border-foreground/5 p-3 text-sm text-foreground min-h-[60px] resize-y focus:outline-none focus:ring-1 focus:ring-green-500/50 focus:border-green-500/50"
                            placeholder="Tell people about yourself..."
                            data-testid="input-bio"
                          />
                        ) : (
                          <div className="border border-foreground/5 p-3 text-sm text-foreground min-h-[60px]">
                            {profile.bio || <span className="text-muted-foreground italic">No bio set — click Edit to add one.</span>}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div data-testid="field-twitter">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5 flex items-center gap-1"><Twitter className="h-3 w-3" /> X / Twitter</p>
                          {profileEditing ? (
                            <div className="flex items-center border border-foreground/5 focus-within:ring-1 focus-within:ring-green-500/50 focus-within:border-green-500/50">
                              <span className="pl-3 text-sm text-muted-foreground font-mono">@</span>
                              <input
                                type="text"
                                value={editFields.twitterHandle}
                                onChange={(e) => setEditFields(f => ({ ...f, twitterHandle: e.target.value.replace(/^@/, "") }))}
                                className="flex-1 bg-background px-1 py-2.5 text-sm font-mono focus:outline-none"
                                placeholder="handle"
                                data-testid="input-twitter"
                              />
                            </div>
                          ) : (
                            <div className="border border-foreground/5 p-3 text-sm font-mono">
                              {profile.twitterHandle ? (
                                <a href={`https://x.com/${profile.twitterHandle}`} target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">@{profile.twitterHandle}</a>
                              ) : (
                                <span className="text-muted-foreground italic text-xs">Not linked — click Edit to add</span>
                              )}
                            </div>
                          )}
                        </div>
                        <div data-testid="field-github">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5 flex items-center gap-1"><Github className="h-3 w-3" /> GitHub</p>
                          {profileEditing ? (
                            <div className="flex items-center border border-foreground/5 focus-within:ring-1 focus-within:ring-green-500/50 focus-within:border-green-500/50">
                              <span className="pl-3 text-sm text-muted-foreground font-mono">@</span>
                              <input
                                type="text"
                                value={editFields.githubHandle}
                                onChange={(e) => setEditFields(f => ({ ...f, githubHandle: e.target.value.replace(/^@/, "") }))}
                                className="flex-1 bg-background px-1 py-2.5 text-sm font-mono focus:outline-none"
                                placeholder="username"
                                data-testid="input-github"
                              />
                            </div>
                          ) : (
                            <div className="border border-foreground/5 p-3 text-sm font-mono">
                              {profile.githubHandle ? (
                                <a href={`https://github.com/${profile.githubHandle}`} target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">@{profile.githubHandle}</a>
                              ) : (
                                <span className="text-muted-foreground italic text-xs">Not linked — click Edit to add</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div data-testid="field-wallet">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5 flex items-center gap-1"><Wallet className="h-3 w-3" /> Wallet</p>
                        <div className="border border-foreground/5 p-3 text-sm font-mono flex items-center justify-between min-w-0 gap-2">
                          <span className="truncate min-w-0" data-testid="text-profile-wallet">{profile.mainWallet ? truncateAddress(profile.mainWallet) : "Not connected"}</span>
                          {profile.mainWallet && (
                            <button onClick={() => copyText(profile.mainWallet!, "wallet")} className="text-muted-foreground hover:text-foreground transition-colors" data-testid="button-copy-wallet">
                              {copiedField === "wallet" ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {profile.builderCode && (
                        <div data-testid="field-builder-code">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5 flex items-center gap-1"><Code className="h-3 w-3" /> Builder Code</p>
                          <div className="border border-foreground/5 p-3 text-sm font-mono flex items-center justify-between min-w-0">
                            <code className="truncate min-w-0" data-testid="text-profile-builder-code">{profile.builderCode}</code>
                            <button onClick={() => copyText(profile.builderCode!, "code")} className="text-muted-foreground hover:text-foreground transition-colors" data-testid="button-copy-code-profile">
                              {copiedField === "code" ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                            </button>
                          </div>
                        </div>
                      )}

                      {profile.tags && profile.tags.length > 0 && (
                        <div data-testid="field-tags">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5 flex items-center gap-1"><Tag className="h-3 w-3" /> Tags</p>
                          <div className="flex flex-wrap gap-1.5">
                            {profile.tags.map((tag) => (
                              <span key={tag} className="font-mono text-[10px] px-2 py-0.5 border border-foreground/5 text-muted-foreground" data-testid={`tag-${tag}`}>{tag}</span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-foreground/5">
                        <div className="border border-foreground/5 p-3" data-testid="stat-profile-backers">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Backers</p>
                          <p className="font-mono text-lg font-bold">{marketStats?.backersCount ?? "—"}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-profile-locked">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">SCOUT Locked</p>
                          <p className="font-mono text-lg font-bold">{marketStats?.totalScoutLocked != null ? Math.round(marketStats.totalScoutLocked).toLocaleString() : "—"}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-profile-rank">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Rank</p>
                          <p className="font-mono text-lg font-bold">{myMarketRank && myMarketRank > 0 ? `#${myMarketRank}` : "—"}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-profile-verified">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Human Verified</p>
                          <p className="font-mono text-lg font-bold flex items-center gap-1">{profile.humanCheckmark ? <><Shield className="h-4 w-4 text-green-500" /> Yes</> : "No"}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-foreground/5">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Info className="h-3 w-3" /> Edit your profile above, or sync external data from{" "}
                        <a href="https://www.talent.app" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">talent.app</a>.
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground/50 mt-2">Last updated: {new Date(profile.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                    </div>
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-profile-links">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                      <Globe className="h-4 w-4" /> Quick Links
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <a href={`/builder/${profile.id}`} target="_blank" rel="noopener noreferrer" className="border border-foreground/5 p-3 hover:border-foreground/30 transition-colors group" data-testid="link-public-profile">
                        <p className="text-xs font-medium group-hover:text-green-500 transition-colors flex items-center gap-1"><ExternalLink className="h-3 w-3" /> Public Profile</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">View your public page</p>
                      </a>
                      <a href="/market" className="border border-foreground/5 p-3 hover:border-foreground/30 transition-colors group" data-testid="link-market-from-profile">
                        <p className="text-xs font-medium group-hover:text-green-500 transition-colors flex items-center gap-1"><LineChart className="h-3 w-3" /> Conviction Market</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">See the full market</p>
                      </a>
                      {profile.twitterHandle && (
                        <a href={`https://x.com/${profile.twitterHandle}`} target="_blank" rel="noopener noreferrer" className="border border-foreground/5 p-3 hover:border-foreground/30 transition-colors group" data-testid="link-twitter-profile">
                          <p className="text-xs font-medium group-hover:text-green-500 transition-colors flex items-center gap-1"><Twitter className="h-3 w-3" /> X Profile</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">@{profile.twitterHandle}</p>
                        </a>
                      )}
                      {profile.githubHandle && (
                        <a href={`https://github.com/${profile.githubHandle}`} target="_blank" rel="noopener noreferrer" className="border border-foreground/5 p-3 hover:border-foreground/30 transition-colors group" data-testid="link-github-profile">
                          <p className="text-xs font-medium group-hover:text-green-500 transition-colors flex items-center gap-1"><Github className="h-3 w-3" /> GitHub</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">@{profile.githubHandle}</p>
                        </a>
                      )}
                    </div>
                  </section>
                </div>
              )}

              {activeTab === "projects" && (
                <>
                  {(feeEarnings && (feeEarnings.dailyFees > 0 || feeEarnings.tokens.length > 0)) || (feeHistory && feeHistory.daily.length > 0) ? (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-earnings-summary">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-1">
                        <DollarSign className="h-4 w-4" /> Fee Earnings
                      </h2>
                      <p className="text-xs text-muted-foreground mb-4">Swap fee revenue from your tokens' trading volume.</p>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                        <div className="border border-foreground/5 p-3" data-testid="stat-daily-fees">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Daily Fees</p>
                          <p className="font-mono text-lg font-bold">{formatUsd(feeEarnings?.dailyFees)}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-7d-fees">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">7-Day Total</p>
                          <p className="font-mono text-lg font-bold">{formatUsd(feeHistory?.summary.total7d)}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-30d-fees">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">30-Day Total</p>
                          <p className="font-mono text-lg font-bold">{formatUsd(feeHistory?.summary.total30d)}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-projected-fees">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">30d Projection</p>
                          <div className="flex items-center gap-1">
                            <p className="font-mono text-lg font-bold">{formatUsd(feeHistory?.summary.projected30d)}</p>
                            {feeHistory && feeHistory.summary.projected30d > feeHistory.summary.total30d && (
                              <TrendingUp className="h-3 w-3 text-green-500" />
                            )}
                            {feeHistory && feeHistory.summary.projected30d < feeHistory.summary.total30d && (
                              <TrendingDown className="h-3 w-3 text-red-500" />
                            )}
                          </div>
                        </div>
                      </div>

                      {feeHistory && feeHistory.daily.length > 1 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-2">Daily Fee Revenue (30d)</p>
                            <div className="border border-foreground/5 p-3">
                              <FeeAreaChart data={feeHistory.daily} dataKey="estimatedFees" color="rgb(34,197,94)" label="Fees" />
                            </div>
                          </div>
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-2">Daily Trading Volume (30d)</p>
                            <div className="border border-foreground/5 p-3">
                              <FeeAreaChart data={feeHistory.daily} dataKey="totalVolume" color="rgb(59,130,246)" label="Volume" />
                            </div>
                          </div>
                        </div>
                      )}
                    </section>
                  ) : null}

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-projects">
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                      <div className="min-w-0 flex-1">
                        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                          <FolderOpen className="h-4 w-4 shrink-0" /> My Projects
                        </h2>
                        <p className="text-xs text-muted-foreground mt-1">Adding projects with URLs auto-fetches metadata, GitHub stars, and tech stack. Link tokens to enable fee tracking and earnings.</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => setShowProjectForm(!showProjectForm)} className="font-mono text-[10px] uppercase tracking-[0.1em] shrink-0" data-testid="button-add-project">
                        {showProjectForm ? <X className="h-3.5 w-3.5 mr-1.5" /> : <Plus className="h-3.5 w-3.5 mr-1.5" />}
                        {showProjectForm ? "Cancel" : "Add Project"}
                      </Button>
                    </div>

                    {showProjectForm && (
                      <div className="border border-foreground/5 p-4 mb-4 space-y-3" data-testid="form-new-project">
                        <input value={projectForm.name} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} placeholder="Project name *" className="w-full h-9 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30" data-testid="input-project-name" />
                        <textarea value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} placeholder="Description (auto-filled from URL if left empty)" rows={2} className="w-full px-3 py-2 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30 resize-none" data-testid="input-project-description" />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input value={projectForm.websiteUrl} onChange={(e) => setProjectForm({ ...projectForm, websiteUrl: e.target.value })} placeholder="Website URL" className="h-9 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30" data-testid="input-project-website" />
                          <input value={projectForm.githubUrl} onChange={(e) => setProjectForm({ ...projectForm, githubUrl: e.target.value })} placeholder="GitHub URL" className="h-9 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30" data-testid="input-project-github" />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input value={projectForm.tokenAddress} onChange={(e) => setProjectForm({ ...projectForm, tokenAddress: e.target.value })} placeholder="Token Address (0x...)" className="h-9 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30" data-testid="input-project-token-address" />
                          <input value={projectForm.tokenSymbol} onChange={(e) => setProjectForm({ ...projectForm, tokenSymbol: e.target.value })} placeholder="Token Symbol" className="h-9 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30" data-testid="input-project-token-symbol" />
                        </div>
                        <Button size="sm" onClick={() => projectForm.name.trim() && createProjectMutation.mutate(projectForm)} disabled={!projectForm.name.trim() || createProjectMutation.isPending} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid="button-create-project">
                          {createProjectMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Plus className="h-3.5 w-3.5 mr-1.5" />}
                          Create Project
                        </Button>
                      </div>
                    )}

                    {projectsLoading ? (
                      <div className="h-20 bg-muted/30 animate-pulse" />
                    ) : projects.length === 0 ? (
                      <div className="py-6 px-4 text-center space-y-3" data-testid="empty-projects">
                        <Rocket className="h-8 w-8 text-muted-foreground/30 mx-auto" />
                        <div>
                          <p className="text-sm font-medium">No projects yet</p>
                          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                            Projects are the optional Base token-launch flow. Create a project, add your details, then launch via Bankr; this is separate from BuilderScout discovery and scoring.
                          </p>
                          <p className="text-xs text-muted-foreground mt-2 max-w-sm mx-auto">
                            Tip: Set up your account at{" "}
                            <a href="https://bankr.bot" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">bankr.bot</a>
                            {" "}first — for Bankr attribution, use the same X handle connected through the optional Talent source.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {projects.map((project) => {
                          const tokenFeeData = project.tokenAddress ? feeEarnings?.tokens.find(t => t.address.toLowerCase() === project.tokenAddress!.toLowerCase()) : null;
                          const tokenHist = project.tokenAddress ? feeHistory?.perToken.find(pt => pt.address.toLowerCase() === project.tokenAddress!.toLowerCase()) : null;
                          const token30d = tokenHist ? tokenHist.daily.reduce((sum, d) => sum + d.fees, 0) : 0;
                          return (
                          <div key={project.id} className="border border-foreground/5 p-4" data-testid={`project-card-${project.id}`}>
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-start gap-3">
                                {project.ogImage && (
                                  <img src={project.ogImage} alt="" className="h-10 w-10 object-cover bg-muted shrink-0 mt-0.5" data-testid={`img-project-og-${project.id}`} />
                                )}
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h3 className="font-medium text-sm" data-testid={`text-project-name-${project.id}`}>{project.name}</h3>
                                    <span className={`font-mono text-[10px] px-1.5 py-0.5 ${
                                      project.status === "launched" ? "bg-green-500/10 text-green-500" :
                                      project.status === "live" ? "bg-blue-500/10 text-blue-500" :
                                      "bg-muted text-muted-foreground"
                                    }`} data-testid={`badge-status-${project.id}`}>{project.status}</span>
                                    {project.fetchedStars != null && project.fetchedStars > 0 && (
                                      <span className="flex items-center gap-0.5 font-mono text-[10px] text-yellow-500" data-testid={`text-stars-${project.id}`}>
                                        <Star className="h-3 w-3 fill-current" /> {project.fetchedStars.toLocaleString()}
                                      </span>
                                    )}
                                  </div>
                                  {(project.description || project.fetchedDescription) && (
                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2" data-testid={`text-project-desc-${project.id}`}>
                                      {project.description || project.fetchedDescription}
                                    </p>
                                  )}
                                  {project.fetchedTechStack && project.fetchedTechStack.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-1.5" data-testid={`tags-tech-stack-${project.id}`}>
                                      {project.fetchedTechStack.map((tech) => (
                                        <span key={tech} className="font-mono text-[9px] px-1.5 py-0.5 bg-muted text-muted-foreground">{tech}</span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {(project.websiteUrl || project.githubUrl) && (
                                  <button
                                    onClick={() => refreshMetadataMutation.mutate(project.id)}
                                    disabled={refreshMetadataMutation.isPending}
                                    className="text-muted-foreground hover:text-foreground transition-colors"
                                    title="Refresh metadata"
                                    data-testid={`button-refresh-metadata-${project.id}`}
                                  >
                                    <RefreshCw className={`h-3.5 w-3.5 ${refreshMetadataMutation.isPending ? "animate-spin" : ""}`} />
                                  </button>
                                )}
                                <button onClick={() => deleteProjectMutation.mutate(project.id)} disabled={deleteProjectMutation.isPending} className="text-muted-foreground hover:text-red-500 transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none" data-testid={`button-delete-project-${project.id}`}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-3 text-[10px] font-mono text-muted-foreground mt-2">
                              {project.websiteUrl && (
                                <a href={project.websiteUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-foreground transition-colors">
                                  <Globe className="h-3 w-3" /> Website <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {project.githubUrl && (
                                <a href={project.githubUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-foreground transition-colors">
                                  <Github className="h-3 w-3" /> GitHub <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {project.tokenAddress && (
                                <span className="flex items-center gap-1">Token: {truncateAddress(project.tokenAddress)} {project.tokenSymbol && `($${project.tokenSymbol})`}</span>
                              )}
                              {project.lastFetchedAt && (
                                <span className="text-muted-foreground/50">Fetched {timeAgo(project.lastFetchedAt)}</span>
                              )}
                            </div>
                            {project.tokenAddress && (() => {
                              const td = projectTokenData?.[project.tokenAddress!.toLowerCase()];
                              return (
                                <div className="mt-3 border-t border-foreground/5 pt-3 space-y-3" data-testid={`token-data-${project.id}`}>
                                  {td && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                      <div>
                                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Price</p>
                                        <p className="font-mono text-xs font-medium">{formatPrice(td.priceUsd)}</p>
                                      </div>
                                      <div>
                                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">24h Volume</p>
                                        <p className="font-mono text-xs font-medium">{formatUsd(td.volume24h)}</p>
                                      </div>
                                      <div>
                                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Liquidity</p>
                                        <p className="font-mono text-xs font-medium">{formatUsd(td.liquidity)}</p>
                                      </div>
                                      <div>
                                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">24h Change</p>
                                        <p className={`font-mono text-xs font-medium ${(td.priceChange24h ?? 0) >= 0 ? "text-green-500" : "text-red-500"}`}>
                                          {td.priceChange24h != null ? `${td.priceChange24h >= 0 ? "+" : ""}${td.priceChange24h.toFixed(2)}%` : "—"}
                                        </p>
                                      </div>
                                    </div>
                                  )}
                                  {tokenFeeData && (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-foreground/5 pt-2" data-testid={`inline-fees-${project.id}`}>
                                      <div>
                                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Daily Fees</p>
                                        <p className="font-mono text-xs font-medium text-green-500">{formatUsd(tokenFeeData.estimatedFees)}</p>
                                      </div>
                                      <div>
                                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">7d Fees</p>
                                        <p className="font-mono text-xs font-medium text-green-500">{formatUsd(tokenHist ? tokenHist.daily.slice(-7).reduce((s, d) => s + d.fees, 0) : 0)}</p>
                                      </div>
                                      <div>
                                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">30d Fees</p>
                                        <p className="font-mono text-xs font-medium text-green-500">{formatUsd(token30d)}</p>
                                      </div>
                                    </div>
                                  )}
                                  {tokenHist && tokenHist.daily.length >= 2 && (
                                    <div className="h-[40px]">
                                      <MiniSparkline data={tokenHist.daily.map(d => d.fees)} color="rgb(34,197,94)" />
                                    </div>
                                  )}
                                  <div className="flex items-center gap-3">
                                    <a
                                      href={`https://app.uniswap.org/swap?outputCurrency=${project.tokenAddress}&chain=base`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
                                      data-testid={`link-swap-project-${project.id}`}
                                    >
                                      Swap on Uniswap <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                    {td?.url && (
                                      <a href={td.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-[10px] text-green-500 hover:text-green-400 transition-colors" data-testid={`link-dex-${project.id}`}>
                                        DexScreener <ExternalLink className="h-2.5 w-2.5" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}
                            {!project.tokenAddress && (
                              <div className="flex flex-wrap items-center gap-2 mt-3 border-t border-foreground/5 pt-3">
                                {linkingTokenId === project.id ? (
                                  <div className="flex items-center gap-2 flex-1 min-w-0">
                                    <input value={linkTokenAddress} onChange={(e) => setLinkTokenAddress(e.target.value)} placeholder="0x... token address" className="flex-1 min-w-0 h-8 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30" data-testid={`input-link-token-${project.id}`} />
                                    <Button variant="outline" size="sm" onClick={() => linkTokenAddress.trim() && linkTokenMutation.mutate({ id: project.id, tokenAddress: linkTokenAddress.trim() })} disabled={!linkTokenAddress.trim() || linkTokenMutation.isPending} className="font-mono text-[10px]" data-testid={`button-confirm-link-${project.id}`}>Save</Button>
                                    <button onClick={() => { setLinkingTokenId(null); setLinkTokenAddress(""); }} className="text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
                                  </div>
                                ) : (
                                  <>
                                    <Button variant="outline" size="sm" onClick={() => setLinkingTokenId(project.id)} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid={`button-link-token-${project.id}`}>
                                      <LinkIcon className="h-3 w-3 mr-1.5" /> Link Token
                                    </Button>
                                    <Button variant="outline" size="sm" onClick={() => simulateMutation.mutate({ id: project.id })} disabled={simulateMutation.isPending} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid={`button-simulate-${project.id}`}>
                                      {simulateMutation.isPending && simulatingId === null ? <Loader2 className="h-3 w-3 mr-1.5 animate-spin" /> : <Rocket className="h-3 w-3 mr-1.5" />}
                                      Launch Token
                                    </Button>
                                  </>
                                )}
                              </div>
                            )}
                            {project.tokenAddress && (project.status === "launched" || project.status === "live") && (
                              <div className="mt-3 border border-green-500/20 bg-green-500/[0.03] p-3 space-y-2" data-testid={`post-launch-guide-${project.id}`}>
                                <p className="font-mono text-[10px] uppercase tracking-[0.15em] font-medium flex items-center gap-1.5">
                                  <Info className="h-3 w-3 text-green-500" /> Post-Launch Checklist
                                </p>
                                <ol className="space-y-1.5 text-[11px] text-muted-foreground list-none">
                                  <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">1.</span> Update token info on <a href="https://dexscreener.com" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400">DexScreener</a> (logo, socials, description)</li>
                                  <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">2.</span> Create a project X account — add CA <code className="text-[10px] bg-muted px-1">{project.tokenAddress.slice(0, 6)}...{project.tokenAddress.slice(-4)}</code> in bio</li>
                                  <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">3.</span> Set up Telegram group + free mod bot from <a href="https://teli.gent" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400">teli.gent</a> — add CA in group description</li>
                                  <li className="flex items-start gap-2"><span className="text-green-500 font-mono font-bold shrink-0">4.</span> Submit to <a href="https://www.coingecko.com/en/coins/new" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400">CoinGecko</a> for listing</li>
                                </ol>
                              </div>
                            )}
                            {simulatingId === project.id && simulationResult && (
                              <div className="mt-3 border border-foreground/5 p-3 bg-muted/30 space-y-2" data-testid={`simulation-result-${project.id}`}>
                                <p className="font-mono text-[10px] uppercase tracking-[0.15em] font-medium">Launch Preview</p>
                                <pre className="font-mono text-xs text-muted-foreground whitespace-pre-wrap overflow-x-auto">{JSON.stringify(simulationResult, null, 2)}</pre>
                                <div className="flex items-center gap-2 pt-2">
                                  <Button size="sm" onClick={() => launchMutation.mutate({ id: project.id })} disabled={launchMutation.isPending} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid={`button-confirm-launch-${project.id}`}>
                                    {launchMutation.isPending ? <Loader2 className="h-3 w-3 mr-1.5 animate-spin" /> : <Rocket className="h-3 w-3 mr-1.5" />} Confirm Launch
                                  </Button>
                                  <button onClick={() => { setSimulatingId(null); setSimulationResult(null); }} className="font-mono text-[10px] text-muted-foreground hover:text-foreground">Cancel</button>
                                </div>
                              </div>
                            )}
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {feeEarnings && feeEarnings.tokens.length > 0 && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-token-breakdown">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                        <BarChart3 className="h-4 w-4" /> Per-Token Fee Breakdown
                      </h2>
                      <div className="space-y-3">
                        {feeEarnings.tokens.map((t) => {
                          const tokenHist = feeHistory?.perToken.find(pt => pt.address.toLowerCase() === t.address.toLowerCase());
                          const token30d = tokenHist ? tokenHist.daily.reduce((sum, d) => sum + d.fees, 0) : 0;
                          const td = projectTokenData?.[t.address.toLowerCase()];
                          return (
                            <div key={t.address} className="border border-foreground/5 p-4" data-testid={`fee-token-${t.symbol}`}>
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-sm font-medium">${t.symbol}</span>
                                  <a href={`https://basescan.org/token/${t.address}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5">
                                    {t.address.slice(0, 6)}...{t.address.slice(-4)} <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                </div>
                                <div className="flex items-center gap-2">
                                  <a
                                    href={`https://app.uniswap.org/swap?outputCurrency=${t.address}&chain=base`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
                                    data-testid={`link-swap-fee-token-${t.symbol}`}
                                  >
                                    Swap on Uniswap
                                  </a>
                                  {td?.url && (
                                    <a href={td.url} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5">
                                      DexScreener <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                  )}
                                </div>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                                <div>
                                  <p className="font-mono text-[10px] text-muted-foreground">24h Volume</p>
                                  <p className="font-mono text-xs font-medium">{formatUsd(t.volume24h)}</p>
                                </div>
                                <div>
                                  <p className="font-mono text-[10px] text-muted-foreground">24h Fees</p>
                                  <p className="font-mono text-xs font-medium text-green-500">{formatUsd(t.estimatedFees)}</p>
                                </div>
                                <div>
                                  <p className="font-mono text-[10px] text-muted-foreground">30d Fees</p>
                                  <p className="font-mono text-xs font-medium text-green-500">{formatUsd(token30d)}</p>
                                </div>
                                <div>
                                  <p className="font-mono text-[10px] text-muted-foreground">Daily Avg</p>
                                  <p className="font-mono text-xs font-medium">{formatUsd(tokenHist ? token30d / Math.max(tokenHist.daily.length, 1) : 0)}</p>
                                </div>
                              </div>
                              {tokenHist && tokenHist.daily.length >= 2 && (
                                <div className="h-[50px]">
                                  <MiniSparkline data={tokenHist.daily.map(d => d.fees)} color="rgb(34,197,94)" />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-fee-economics">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-3">
                      <Info className="h-4 w-4" /> Fee Economics
                    </h2>
                    <div className="space-y-2">
                      {[
                        { label: "Bankr Swap Fee", value: "1.2%", desc: "Charged on every trade of your token" },
                        { label: "Builder Share", value: "50%", desc: "Of swap fees go directly to you" },
                        { label: "Bankr Share", value: "43.1%", desc: "Protocol and infrastructure" },
                        { label: "LP Rewards", value: "6.9%", desc: "Liquidity provider incentives" },
                      ].map((item) => (
                        <div key={item.label} className="flex items-center justify-between gap-2 py-1.5 border-b border-foreground/5 last:border-0">
                          <div className="min-w-0">
                            <span className="text-xs font-medium">{item.label}</span>
                            <span className="text-[10px] text-muted-foreground ml-2">{item.desc}</span>
                          </div>
                          <span className="font-mono text-xs font-bold text-green-500 shrink-0">{item.value}</span>
                        </div>
                      ))}
                    </div>
                    {profile?.builderCode && (
                      <p className="text-[10px] text-muted-foreground mt-3">
                        Fees are attributed onchain via your builder code ({profile.builderCode}). The more your community trades, the more you earn.
                      </p>
                    )}
                  </section>
                </>
              )}

              {activeTab === "status" && (
                <>
                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-score-cards">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                        <Activity className="h-4 w-4 shrink-0" /> Intelligence Scores
                      </h2>
                      {statusData && (
                        <span className="font-mono text-[10px] text-muted-foreground" data-testid="text-rank-position">
                          #{statusData.rankPosition ?? "—"} of {statusData.totalBuilders} builders
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="border border-foreground/5 bg-background/50 p-3" data-testid="score-card-market">
                        <div className="flex items-center gap-2 mb-1">
                          <TrendingUp className="h-3.5 w-3.5 text-emerald-500/70" />
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 flex items-center gap-1.5">
                            Base Market Score
                            <InfoTip text="Base-specific pricing input. It is separate from BQI, Talent Radar, and optional provider scores." />
                          </p>
                        </div>
                        <p className="font-mono text-lg font-semibold" data-testid="text-market-score">
                          {marketStats?.normalizedScore && marketStats.normalizedScore > 0
                            ? marketStats.normalizedScore.toFixed(1)
                            : "—"}
                        </p>
                        <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">
                          {marketStats?.normalizedScore && marketStats.normalizedScore > 0 ? "Active market participant" : "No active market position"}
                        </p>
                      </div>
                      <div className="border border-foreground/5 bg-background/50 p-3" data-testid="score-card-bqi">
                        <div className="flex items-center gap-2 mb-1">
                          <BarChart3 className="h-3.5 w-3.5 text-emerald-500/70" />
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 flex items-center gap-1.5">BQI <InfoTip text="Builder Quality Index — an evidence-weighted score across code, social, onchain, verification, and ecosystem dimensions. Missing metrics are not scored as zero." /></p>
                        </div>
                        <div className="flex items-center gap-2">
                          {snapshotsLoading && !statusData ? (
                            <div className="h-7 w-12 bg-muted animate-pulse mt-1" />
                          ) : (
                            <p className="font-mono text-lg font-semibold" data-testid="text-bqi-score">{currentBqi ?? "—"}</p>
                          )}
                          {previousSnapshot && currentBqi != null && previousSnapshot.bqiScore != null && (() => {
                            const current = currentBqi;
                            const delta = current - previousSnapshot.bqiScore!;
                            return delta !== 0 ? (
                              <span className={`font-mono text-[10px] font-bold ${delta > 0 ? "text-green-500" : "text-red-500"}`} data-testid="delta-bqi">
                                {delta > 0 ? "+" : ""}{delta} {delta > 0 ? "↑" : "↓"}
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">{statusData?.archetype ?? latestSnapshot?.archetype ?? "Builder Quality Index"}</p>
                      </div>
                      <div className="border border-foreground/5 bg-background/50 p-3 relative" data-testid="score-card-radar">
                        <div className="flex items-center gap-2 mb-1">
                          <Target className="h-3.5 w-3.5 text-emerald-500/70" />
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 flex items-center gap-1.5">Radar <InfoTip text="Relative builder ranking from current strength, trajectory, early signals, and consistency. It is not a success probability." /></p>
                        </div>
                        {radarLoading ? (
                          <div className="h-7 w-12 bg-muted animate-pulse mt-1" />
                        ) : (
                          <>
                            <p className="font-mono text-lg font-semibold" data-testid="text-radar-score">{radarData?.radarScore ?? "—"}</p>
                            {radarData && (
                              <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">
                                {radarData.highPotential ? "High Radar band" : "Standard band"}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                      <div className="border border-foreground/5 bg-background/50 p-3" data-testid="score-card-talent">
                        <div className="flex items-center gap-2 mb-1">
                          <Star className="h-3.5 w-3.5 text-emerald-500/70" />
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 flex items-center gap-1.5">Optional Talent Protocol rank <InfoTip text="An external provider rank shown only when available. It is not required for BuilderScout and is separate from BQI, Talent Radar, and the Base market score." /></p>
                        </div>
                        <div className="flex items-center gap-2">
                          <p className="font-mono text-lg font-semibold" data-testid="text-talent-score">
                            {profile.rankPosition != null ? `#${profile.rankPosition.toLocaleString()}` : profile.score ?? "—"}
                          </p>
                        </div>
                          <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">Optional external source</p>
                      </div>
                      <div className="border border-foreground/5 bg-background/50 p-3" data-testid="score-card-history-depth">
                        <div className="flex items-center gap-2 mb-1">
                          <BarChart3 className="h-3.5 w-3.5 text-emerald-500/70" />
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 flex items-center gap-1.5">History depth</p>
                        </div>
                        <p className="font-mono text-lg font-semibold" data-testid="text-history-depth">{radarData?.snapshotCount ?? "—"} snapshots</p>
                        <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">
                          {radarData?.daysSinceFirstSeen != null ? `${radarData.daysSinceFirstSeen} days tracked` : "History not available"}
                        </p>
                      </div>
                    </div>
                  </section>

                  {statusData && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-bqi-dimensions">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-4 flex items-center gap-2">
                        <BarChart3 className="h-4 w-4" /> BQI Dimensions
                      </h2>
                      {statusData.bqiDimensions ? (
                        <div className="space-y-3">
                          {[
                            { label: "Code", value: statusData.bqiDimensions.code, color: "bg-blue-500" },
                            { label: "Social", value: statusData.bqiDimensions.social, color: "bg-amber-500" },
                            { label: "Onchain", value: statusData.bqiDimensions.onchain, color: "bg-purple-500" },
                            { label: "Verification", value: statusData.bqiDimensions.verification, color: "bg-emerald-500" },
                            { label: "Ecosystem", value: statusData.bqiDimensions.ecosystem, color: "bg-teal-500" },
                          ].map((dim) => (
                            <div key={dim.label} data-testid={`bqi-dim-${dim.label.toLowerCase()}`}>
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">{dim.label}</span>
                                <span className="font-mono text-xs font-medium">{dim.value}%</span>
                              </div>
                              <div className="h-2 bg-muted rounded-sm overflow-hidden">
                                <div className={`h-full ${dim.color} transition-all duration-500 rounded-sm`} style={{ width: `${Math.min(100, dim.value)}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-xs text-muted-foreground">Per-dimension scores are not stored. This shows signal availability, not performance.</p>
                          {[
                            { label: "Code", value: statusData.bqiDimensionCoverage.code },
                            { label: "Social", value: statusData.bqiDimensionCoverage.social },
                            { label: "Onchain", value: statusData.bqiDimensionCoverage.onchain },
                            { label: "Verification", value: statusData.bqiDimensionCoverage.verification },
                            { label: "Ecosystem", value: statusData.bqiDimensionCoverage.ecosystem },
                          ].map((item) => (
                            <div key={item.label} className="flex items-center justify-between font-mono text-[10px]">
                              <span className="text-muted-foreground/60">{item.label}</span>
                              <span>{Math.round(item.value * 100)}% available</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="mt-3 text-[10px] text-muted-foreground/60">Archetypes are descriptive labels; they do not set your score weights or prescribe a path.</p>
                      <div className="mt-4 pt-3 border-t border-foreground/5" data-testid="archetype-context">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Archetype: <span className="text-foreground font-medium">{statusData.archetype}</span></p>
                        <p className="text-xs text-muted-foreground leading-relaxed">Use the source evidence and coverage shown on your profile to understand this classification. No single archetype guarantees a higher score.</p>
                      </div>
                    </section>
                  )}

                  {(githubCredentials || onchainCredentials || socialCredentials) && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-credentials">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-4 flex items-center gap-2">
                        <Star className="h-4 w-4" /> Builder Credentials
                      </h2>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {githubCredentials?.contributions != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-github-contributions">
                            <div className="flex items-center gap-2 mb-1">
                              <Code className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">Contributions</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{githubCredentials.contributions.toLocaleString()}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono text-[10px] text-muted-foreground/40">GitHub total</p>
                              {statusData?.percentiles.contributions != null && (
                                <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid="percentile-contributions">{statusData.percentiles.contributions}th pctl</span>
                              )}
                            </div>
                          </div>
                        )}
                        {githubCredentials?.stars != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-github-stars">
                            <div className="flex items-center gap-2 mb-1">
                              <Star className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">Stars</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{githubCredentials.stars.toLocaleString()}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono text-[10px] text-muted-foreground/40">GitHub repos</p>
                              {statusData?.percentiles.stars != null && (
                                <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid="percentile-stars">{statusData.percentiles.stars}th pctl</span>
                              )}
                            </div>
                          </div>
                        )}
                        {githubCredentials?.repos != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-github-repos">
                            <div className="flex items-center gap-2 mb-1">
                              <FolderOpen className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">Public Repos</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{githubCredentials.repos.toLocaleString()}</p>
                            {statusData?.percentiles.repos != null && (
                              <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500 mt-0.5 inline-block" data-testid="percentile-repos">{statusData.percentiles.repos}th pctl</span>
                            )}
                          </div>
                        )}
                        {githubCredentials?.cryptoCommits != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-crypto-commits">
                            <div className="flex items-center gap-2 mb-1">
                              <Globe className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">Crypto Commits</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{githubCredentials.cryptoCommits.toLocaleString()}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono text-[10px] text-muted-foreground/40">Web3 repos</p>
                              {statusData?.percentiles.cryptoCommits != null && (
                                <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid="percentile-crypto-commits">{statusData.percentiles.cryptoCommits}th pctl</span>
                              )}
                            </div>
                          </div>
                        )}
                        {onchainCredentials?.transactions != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-onchain-tx">
                            <div className="flex items-center gap-2 mb-1">
                              <Activity className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">Contract Tx</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{onchainCredentials.transactions.toLocaleString()}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono text-[10px] text-muted-foreground/40">Onchain total</p>
                              {statusData?.percentiles.contractTx != null && (
                                <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid="percentile-contract-tx">{statusData.percentiles.contractTx}th pctl</span>
                              )}
                            </div>
                          </div>
                        )}
                        {onchainCredentials?.contractsDeployed != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-contracts-deployed">
                            <div className="flex items-center gap-2 mb-1">
                              <Rocket className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">Deployed</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{onchainCredentials.contractsDeployed.toLocaleString()}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono text-[10px] text-muted-foreground/40">Mainnet contracts</p>
                              {statusData?.percentiles.contractsDeployed != null && (
                                <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid="percentile-contracts-deployed">{statusData.percentiles.contractsDeployed}th pctl</span>
                              )}
                            </div>
                          </div>
                        )}
                        {socialCredentials?.followers != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-farcaster-followers">
                            <div className="flex items-center gap-2 mb-1">
                              <Users className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">FC Followers</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{socialCredentials.followers.toLocaleString()}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono text-[10px] text-muted-foreground/40">Farcaster</p>
                              {statusData?.percentiles.followers != null && (
                                <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid="percentile-followers">{statusData.percentiles.followers}th pctl</span>
                              )}
                            </div>
                          </div>
                        )}
                        {socialCredentials?.twitterFollowers != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-twitter-followers">
                            <div className="flex items-center gap-2 mb-1">
                              <Twitter className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">X Followers</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{socialCredentials.twitterFollowers.toLocaleString()}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono text-[10px] text-muted-foreground/40">X / Twitter</p>
                              {statusData?.percentiles.twitterFollowers != null && (
                                <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid="percentile-twitter-followers">{statusData.percentiles.twitterFollowers}th pctl</span>
                              )}
                            </div>
                          </div>
                        )}
                        {socialCredentials?.casts != null && (
                          <div className="border border-foreground/5 bg-background/50 p-3" data-testid="credential-farcaster-casts">
                            <div className="flex items-center gap-2 mb-1">
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-500/70" />
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">Casts</p>
                            </div>
                            <p className="font-mono text-lg font-semibold">{socialCredentials.casts.toLocaleString()}</p>
                            <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">Farcaster</p>
                          </div>
                        )}
                      </div>
                    </section>
                  )}

                  {snapshots && snapshots.length >= 2 && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-historical-trends">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-4 flex items-center gap-2">
                        <LineChart className="h-4 w-4" /> Historical Trends
                      </h2>
                      <div className="space-y-6">
                        {[
                          { label: "BQI Score", key: "bqiScore" as const, color: "#10b981" },
                          { label: "Talent Protocol", key: "score" as const, color: "#3b82f6" },
                          { label: "Contributions", key: "githubContributions" as const, color: "#f59e0b" },
                          { label: "Stars", key: "githubStars" as const, color: "#8b5cf6" },
                          { label: "FC Followers", key: "farcasterFollowers" as const, color: "#ec4899" },
                          { label: "X Followers", key: "twitterFollowers" as const, color: "#1d9bf0" },
                          { label: "Contract Tx", key: "onchainContractTx" as const, color: "#06b6d4" },
                        ].map(({ label, key, color }: { label: string; key: TrendMetricKey; color: string }) => {
                          const points = snapshots.filter(s => s[key] != null).map(s => ({ date: new Date(s.snapshotAt), value: s[key] as number }));
                          if (points.length < 2) return null;
                          const values = points.map(p => p.value);
                          const min = Math.min(...values);
                          const max = Math.max(...values);
                          const range = max - min || 1;
                          const w = 280;
                          const h = 40;
                          const svgPoints = points.map((p, i) => {
                            const x = (i / (points.length - 1)) * w;
                            const y = h - ((p.value - min) / range) * (h - 4) - 2;
                            return `${x.toFixed(1)},${y.toFixed(1)}`;
                          }).join(" ");
                          return (
                            <div key={key} data-testid={`trend-${key}`}>
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">{label}</span>
                                <span className="font-mono text-xs font-medium">{values[values.length - 1]?.toLocaleString()}</span>
                              </div>
                              <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full">
                                <path d={smoothPath(svgPoints)} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </div>
                          );
                        }).filter(Boolean)}
                      </div>
                    </section>
                  )}

                  {(() => {
                    const traction = profile?.traction as Record<string, any> | null;
                    if (!traction) return null;
                    const activity = traction.activity as Record<string, any> | null;
                    const npmDownloads = traction.npmDownloads as { total: number; packages: { name: string; downloads: number }[] } | null;
                    const webTraffic = traction.webTraffic as { topDomain: string | null; bestTrancoRank: number | null } | null;
                    const socialBuzz = traction.socialBuzz as { tweetCount: number; engagementScore: number; totalLikes: number; totalRetweets: number } | null;
                    const tractionLevel = traction.tractionLevel as string | null;
                    const hasData = activity || (npmDownloads && npmDownloads.total > 0) || webTraffic?.bestTrancoRank || socialBuzz;
                    if (!hasData) return null;
                    return (
                      <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-traction">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                          <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                            <Rocket className="h-4 w-4 shrink-0" /> Traction
                          </h2>
                          {tractionLevel && (
                            <span className={`font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 ${tractionLevel === "High" ? "bg-green-500/10 text-green-500" : tractionLevel === "Medium" ? "bg-yellow-500/10 text-yellow-500" : "bg-muted text-muted-foreground"}`} data-testid="badge-traction-level">{tractionLevel}</span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {activity && (
                            <>
                              <div className="border border-foreground/5 bg-background/50 p-3" data-testid="traction-monthly-commits">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Monthly Commits</p>
                                <p className="font-mono text-lg font-semibold">{(activity.monthlyCommits ?? 0).toLocaleString()}</p>
                              </div>
                              <div className="border border-foreground/5 bg-background/50 p-3" data-testid="traction-yearly-commits">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Yearly Commits</p>
                                <p className="font-mono text-lg font-semibold">{(activity.yearlyCommits ?? 0).toLocaleString()}</p>
                              </div>
                              <div className="border border-foreground/5 bg-background/50 p-3" data-testid="traction-activity-status">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Activity Status</p>
                                <p className={`font-mono text-lg font-semibold ${activity.activityStatus === "Active" ? "text-green-500" : activity.activityStatus === "Recent" ? "text-yellow-500" : "text-muted-foreground"}`}>{activity.activityStatus ?? "Unknown"}</p>
                              </div>
                              <div className="border border-foreground/5 bg-background/50 p-3" data-testid="traction-last-push">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Last Push</p>
                                <p className="font-mono text-lg font-semibold">{activity.lastPushDaysAgo != null ? `${activity.lastPushDaysAgo}d ago` : "—"}</p>
                              </div>
                            </>
                          )}
                          {npmDownloads && npmDownloads.total > 0 && (
                            <div className="border border-foreground/5 bg-background/50 p-3" data-testid="traction-npm-downloads">
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">NPM Downloads</p>
                              <p className="font-mono text-lg font-semibold">{npmDownloads.total.toLocaleString()}</p>
                              <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">monthly</p>
                            </div>
                          )}
                          {webTraffic?.bestTrancoRank && (
                            <div className="border border-foreground/5 bg-background/50 p-3" data-testid="traction-tranco-rank">
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Web Rank</p>
                              <p className="font-mono text-lg font-semibold">#{webTraffic.bestTrancoRank.toLocaleString()}</p>
                              <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">{webTraffic.topDomain ?? "Tranco"}</p>
                            </div>
                          )}
                          {socialBuzz && socialBuzz.tweetCount > 0 && (
                            <div className="border border-foreground/5 bg-background/50 p-3" data-testid="traction-social-buzz">
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-1">Social Buzz</p>
                              <p className="font-mono text-lg font-semibold">{socialBuzz.tweetCount}</p>
                              <p className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">{socialBuzz.totalLikes} likes · {socialBuzz.totalRetweets} RTs</p>
                            </div>
                          )}
                        </div>
                      </section>
                    );
                  })()}

                  {radarLoading && profileId && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-talent-radar-loading">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-4 flex items-center gap-2">
                        <Target className="h-4 w-4" /> Talent Radar
                      </h2>
                      <div className="space-y-3">
                        {[1, 2, 3, 4].map((i) => (
                          <div key={i}>
                            <div className="flex items-center justify-between mb-1">
                              <div className="h-3 w-24 bg-muted animate-pulse" />
                              <div className="h-3 w-8 bg-muted animate-pulse" />
                            </div>
                            <div className="h-1.5 bg-muted animate-pulse" />
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {!radarLoading && radarData && radarData.components && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-talent-radar">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-1 flex items-center gap-2">
                        <Target className="h-4 w-4" /> Talent Radar
                        {radarData.highPotential && (
                          <span className="font-mono text-[9px] uppercase tracking-[0.1em] bg-green-500/10 text-green-500 px-1.5 py-0.5" data-testid="badge-high-potential">High Radar band</span>
                        )}
                      </h2>
                      <div className="flex items-center gap-3 mb-4">
                        <p className="font-mono text-2xl font-bold text-emerald-500" data-testid="text-radar-score">{radarData.radarScore}</p>
                        <p className="text-[10px] text-muted-foreground/60 font-mono" data-testid="text-radar-score-description">
                          Relative ranking; not a success probability
                        </p>
                      </div>
                      <div className="space-y-3">
                        {[
                          { label: "Current Strength", value: radarData.components.currentStrength ?? 0 },
                          { label: "Trajectory Momentum", value: radarData.components.trajectoryMomentum ?? 0 },
                          { label: "Early Signal", value: radarData.components.earlySignalScore ?? 0 },
                          { label: "Consistency", value: radarData.components.consistencyScore ?? 0 },
                        ].map((item) => (
                          <div key={item.label} data-testid={`radar-component-${item.label.toLowerCase().replace(/\s+/g, "-")}`}>
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60">{item.label}</span>
                              <span className="font-mono text-xs font-medium" data-testid={`text-radar-value-${item.label.toLowerCase().replace(/\s+/g, "-")}`}>{Number(item.value).toFixed(1)}</span>
                            </div>
                            <div className="h-1.5 bg-muted">
                              <div
                                className="h-full bg-emerald-500 transition-all duration-500"
                                style={{ width: `${Math.min(100, Number(item.value))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                      {Array.isArray(radarData.topFactors) && radarData.topFactors.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-foreground/5">
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/60 mb-2">Top Factors</p>
                          <div className="flex flex-wrap gap-1.5">
                            {radarData.topFactors.map((factor, idx) => (
                              <span key={factor} className="font-mono text-[10px] px-2 py-0.5 bg-emerald-500/10 text-emerald-500" data-testid={`text-radar-factor-${idx}`}>{factor}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-agents">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-4 flex items-center gap-2">
                      <Bot className="h-4 w-4" /> AI Agents
                    </h2>
                    {selfclawData && selfclawData.agents.length > 0 ? (
                      <div className="space-y-3">
                        {selfclawData.agents.map((agent) => (
                          <div key={agent.publicKey} className="border border-foreground/5 p-4" data-testid={`agent-card-${agent.agentName}`}>
                            <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <Bot className="h-4 w-4 text-green-500" />
                                <span className="font-mono text-sm font-medium">{agent.agentName}</span>
                                {agent.verified && (
                                  <span className="font-mono text-[9px] uppercase tracking-[0.1em] bg-green-500/10 text-green-500 px-1.5 py-0.5" data-testid={`badge-verified-${agent.agentName}`}>Verified</span>
                                )}
                              </div>
                              {agent.poc && (
                                <div className="text-right">
                                  <span className="font-mono text-lg font-bold" data-testid={`text-poc-score-${agent.agentName}`}>{agent.poc.totalScore}</span>
                                  <span className="font-mono text-xs text-muted-foreground ml-1">/ 100</span>
                                  <span className={`font-mono text-xs font-bold ml-2 ${agent.poc.grade === "A" ? "text-green-500" : agent.poc.grade === "B" ? "text-blue-500" : agent.poc.grade === "C" ? "text-yellow-500" : "text-muted-foreground"}`} data-testid={`text-poc-grade-${agent.agentName}`}>
                                    {agent.poc.grade}
                                  </span>
                                </div>
                              )}
                            </div>
                            {agent.poc && (
                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                {Object.entries(agent.poc.breakdown).map(([category, value]) => (
                                  <div key={category} className="text-center" data-testid={`poc-${category}-${agent.agentName}`}>
                                    <div className="h-1.5 bg-muted mb-1.5">
                                      <div
                                        className="h-full bg-green-500 transition-all"
                                        style={{ width: `${Math.min(100, (value / (category === "verification" ? 25 : category === "commerce" || category === "reputation" ? 20 : category === "build" ? 15 : 10)) * 100)}%` }}
                                      />
                                    </div>
                                    <p className="font-mono text-[9px] uppercase tracking-[0.05em] text-muted-foreground">{category.slice(0, 5)}</p>
                                    <p className="font-mono text-xs font-medium">{value}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                        <p className="font-mono text-[10px] text-muted-foreground">
                          Powered by <a href="https://selfclaw.ai" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">selfclaw.ai</a> — Proof of Contribution scores
                        </p>
                      </div>
                    ) : (
                      <div className="py-4 text-center space-y-2" data-testid="empty-agents">
                        <Bot className="h-8 w-8 text-muted-foreground/30 mx-auto" />
                        <p className="text-sm font-medium">No AI agents registered</p>
                        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                          Register your agent at <a href="https://selfclaw.ai" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 transition-colors">selfclaw.ai</a> to display your Proof of Contribution score here.
                        </p>
                      </div>
                    )}
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-deep-review">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                        <FileSearch className="h-4 w-4 shrink-0" /> AI Deep Review
                      </h2>
                      {(() => {
                        const canRequest = !builderReview || (Date.now() - new Date(builderReview.reviewedAt).getTime()) >= 7 * 24 * 60 * 60 * 1000;
                        const daysRemaining = builderReview ? Math.ceil(7 - (Date.now() - new Date(builderReview.reviewedAt).getTime()) / (1000 * 60 * 60 * 24)) : 0;
                        return (
                          <div className="flex items-center gap-2">
                            {!canRequest && daysRemaining > 0 && (
                              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground flex items-center gap-1">
                                <Clock className="h-3 w-3" /> Next in {daysRemaining}d
                              </span>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => requestReviewMutation.mutate()}
                              disabled={requestReviewMutation.isPending || !canRequest}
                              className="font-mono text-[10px] uppercase tracking-[0.1em]"
                              data-testid="button-request-review"
                            >
                              {requestReviewMutation.isPending ? (
                                <><Loader2 className="h-3 w-3 animate-spin mr-1" /> Analyzing...</>
                              ) : builderReview ? (
                                "New Review"
                              ) : (
                                "Request Review"
                              )}
                            </Button>
                          </div>
                        );
                      })()}
                    </div>

                    {!builderReview && !reviewLoading && !requestReviewMutation.isPending && (
                      <div className="text-center py-8">
                        <FileSearch className="h-8 w-8 text-muted-foreground mx-auto mb-3 opacity-50" />
                        <p className="text-sm text-muted-foreground mb-1">No review yet</p>
                        <p className="text-xs text-muted-foreground">
                          Get a comprehensive AI analysis of your X posts, GitHub repos, and builder profile.
                        </p>
                      </div>
                    )}

                    {requestReviewMutation.isPending && (
                      <div className="text-center py-8">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mx-auto mb-3" />
                        <p className="text-sm text-muted-foreground">Analyzing your profile, X posts, and GitHub repos...</p>
                        <p className="text-xs text-muted-foreground mt-1">This may take 10-15 seconds.</p>
                      </div>
                    )}

                    {builderReview && !requestReviewMutation.isPending && (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                          {[
                            { label: "Overall", score: builderReview.overallScore },
                            { label: "X / Twitter", score: builderReview.twitterScore },
                            { label: "GitHub", score: builderReview.githubScore },
                            { label: "Profile", score: builderReview.builderProfileScore },
                          ].map(({ label, score }) => {
                            const color = score == null ? "text-muted-foreground" : score >= 80 ? "text-green-500" : score >= 60 ? "text-yellow-500" : score >= 40 ? "text-orange-500" : "text-red-500";
                            const bg = score == null ? "border-foreground/5" : score >= 80 ? "border-green-500/30 bg-green-500/[0.03]" : score >= 60 ? "border-yellow-500/30 bg-yellow-500/[0.03]" : score >= 40 ? "border-orange-500/30 bg-orange-500/[0.03]" : "border-red-500/30 bg-red-500/[0.03]";
                            return (
                              <div key={label} className={`border p-3 ${bg}`} data-testid={`stat-review-${label.toLowerCase().replace(/[^a-z]/g, "")}`}>
                                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">{label}</p>
                                <p className={`font-mono text-xl font-bold ${color}`}>{score != null ? score : "N/A"}</p>
                              </div>
                            );
                          })}
                        </div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-3 flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Reviewed {new Date(builderReview.reviewedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </p>
                        <div className="border border-foreground/5 p-4 text-sm leading-relaxed prose prose-sm prose-invert max-w-none [&_h3]:font-mono [&_h3]:text-xs [&_h3]:uppercase [&_h3]:tracking-[0.15em] [&_h3]:font-medium [&_h3]:mt-4 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pl-4 [&_ul]:space-y-1 [&_li]:text-muted-foreground [&_strong]:text-foreground [&_p]:text-muted-foreground" data-testid="text-review-content">
                          {builderReview.reviewText.split("\n").map((line, i) => {
                            if (line.startsWith("### ")) return <h3 key={i}>{line.slice(4)}</h3>;
                            if (line.startsWith("- ")) {
                              const parts = line.slice(2).split(/\*\*(.*?)\*\*/g);
                              return <ul key={i}><li>{parts.map((part, j) => j % 2 === 1 ? <strong key={j}>{part}</strong> : part)}</li></ul>;
                            }
                            if (line.trim() === "") return <br key={i} />;
                            const parts = line.split(/\*\*(.*?)\*\*/g);
                            return <p key={i}>{parts.map((part, j) => j % 2 === 1 ? <strong key={j}>{part}</strong> : part)}</p>;
                          })}
                        </div>
                      </>
                    )}
                  </section>

                  {analytics && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-analytics">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                        <BarChart3 className="h-4 w-4" /> Your Activity
                      </h2>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="border border-foreground/5 p-3" data-testid="stat-total-posts">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Posts</p>
                          <p className="font-mono text-xl font-bold">{analytics.totalPosts}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-total-likes">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Likes Received</p>
                          <p className="font-mono text-xl font-bold">{analytics.totalLikes}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-total-comments">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Comments</p>
                          <p className="font-mono text-xl font-bold">{analytics.totalComments}</p>
                        </div>
                        <div className="border border-foreground/5 p-3" data-testid="stat-total-projects">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Projects</p>
                          <p className="font-mono text-xl font-bold">{analytics.totalProjects}</p>
                        </div>
                      </div>
                    </section>
                  )}
                </>
              )}

              {activeTab === "assistant" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">AI Assistant</h2>
                      <p className="text-xs text-muted-foreground mt-1">
                        {assistantMode === "advisor" ? "Personalized guidance for your builder journey." : "Manage wallets, deploy tokens, and execute transactions."}
                      </p>
                    </div>
                    <div className="flex items-center gap-0 border border-foreground/5 shrink-0">
                      <button
                        onClick={() => setAssistantMode("advisor")}
                        aria-pressed={assistantMode === "advisor"}
                        className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
                          assistantMode === "advisor" ? "bg-foreground text-background font-medium" : "text-muted-foreground hover:text-foreground"
                        }`}
                        data-testid="assistant-mode-advisor"
                      >
                        AI Advisor
                      </button>
                      <button
                        onClick={() => setAssistantMode("bankr")}
                        aria-pressed={assistantMode === "bankr"}
                        className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors border-l border-foreground/5 ${
                          assistantMode === "bankr" ? "bg-foreground text-background font-medium" : "text-muted-foreground hover:text-foreground"
                        }`}
                        data-testid="assistant-mode-bankr"
                      >
                        Bankr Agent
                      </button>
                    </div>
                  </div>

                  {assistantMode === "advisor" && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-ai-advisor">
                      {aiMessages.length === 0 && (
                        <div className="flex flex-wrap gap-2 mb-4">
                          {["How can I grow my builder score?", "What should I build next?", "How do I attract more community?"].map((q) => (
                            <button key={q} onClick={() => sendAiQuestion(q)} className="font-mono text-[10px] px-3 py-1.5 border border-foreground/5 text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors" data-testid={`button-suggestion-${q.slice(0, 10)}`}>{q}</button>
                          ))}
                        </div>
                      )}

                      {aiMessages.length > 0 && (
                        <div ref={aiScrollRef} className="max-h-80 overflow-y-auto space-y-3 mb-4 border border-foreground/5 p-4">
                          {aiMessages.slice(-6).map((msg, i) => (
                            <div key={i} className={`text-xs ${msg.role === "user" ? "text-foreground font-medium" : "text-muted-foreground"}`} data-testid={`ai-message-${i}`}>
                              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/60 block mb-0.5">{msg.role === "user" ? "You" : "Advisor"}</span>
                              <p className="whitespace-pre-wrap">{msg.content}</p>
                            </div>
                          ))}
                          {aiGuidanceMutation.isPending && (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Thinking...</div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <input value={aiInput} onChange={(e) => setAiInput(e.target.value)} placeholder="Ask anything about your builder journey..." className="flex-1 h-9 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30" onKeyDown={(e) => { if (e.key === "Enter" && aiInput.trim()) sendAiQuestion(aiInput); }} data-testid="input-ai-question" />
                        <Button size="sm" onClick={() => sendAiQuestion(aiInput)} disabled={!aiInput.trim() || aiGuidanceMutation.isPending} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid="button-send-ai">
                          <Send className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </section>
                  )}

                  {assistantMode === "bankr" && (
                    <div className="space-y-4" data-testid="section-bankr-agent">
                      <section className="border border-foreground/5 p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div className="min-w-0 flex-1">
                        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                          <Bot className="h-4 w-4 shrink-0" /> Bankr Agent
                        </h2>
                        <p className="text-xs text-muted-foreground mt-1">Optional Bankr connection for Base token launches, fee management, and the agent. It is separate from BuilderScout intelligence and not required for account access.</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`h-2 w-2 rounded-full ${bankrStatus?.configured && bankrStatus?.hasXHandle ? "bg-green-500" : bankrStatus?.configured ? "bg-yellow-500" : "bg-red-500"}`} data-testid="bankr-status-indicator" />
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {bankrStatus?.configured && bankrStatus?.hasXHandle ? "Ready" : bankrStatus?.configured ? "Partial setup" : "Setup needed"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                      <div className="border border-foreground/5 p-3 space-y-2">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Your Identity</p>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[11px] text-muted-foreground">X Handle</span>
                            {bankrStatus?.xHandle ? (
                              <span className="font-mono text-[11px] font-medium flex items-center gap-1">@{bankrStatus.xHandle} <Check className="h-2.5 w-2.5 text-green-500" /></span>
                            ) : (
                              <span className="font-mono text-[10px] text-red-400">Not linked</span>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[11px] text-muted-foreground">Wallet</span>
                            {bankrStatus?.wallet ? (
                              <button onClick={() => { navigator.clipboard.writeText(bankrStatus.wallet!); toast({ title: "Copied" }); }} className="font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1" data-testid="bankr-builder-wallet">
                                {truncateAddress(bankrStatus.wallet)} <Copy className="h-2.5 w-2.5" />
                              </button>
                            ) : (
                              <span className="font-mono text-[10px] text-red-400">Not verified</span>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[11px] text-muted-foreground">Builder Code</span>
                            {bankrStatus?.builderCode ? (
                              <button onClick={() => { navigator.clipboard.writeText(bankrStatus.builderCode!); toast({ title: "Copied" }); }} className="font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1" data-testid="bankr-builder-code">
                                {bankrStatus.builderCode} <Copy className="h-2.5 w-2.5" />
                              </button>
                            ) : (
                              <span className="font-mono text-[10px] text-muted-foreground/50">None</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="border border-foreground/5 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Your Tokens</p>
                          {bankrStatus?.hasXHandle && (
                            <button onClick={syncBankrTokens} disabled={bankrSyncing} className="font-mono text-[9px] px-2 py-0.5 border border-foreground/5 text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors disabled:opacity-50 flex items-center gap-1" data-testid="button-sync-bankr-tokens">
                              <RefreshCw className={`h-2.5 w-2.5 ${bankrSyncing ? "animate-spin" : ""}`} />
                              {bankrSyncing ? "Syncing..." : "Sync"}
                            </button>
                          )}
                        </div>
                        {bankrStatus?.launchedTokens && bankrStatus.launchedTokens.length > 0 ? (
                          <div className="space-y-1.5">
                            {bankrStatus.launchedTokens.map((t: any, i: number) => (
                              <div key={i} className="flex items-center justify-between text-xs">
                                <span className="font-mono text-[11px] font-medium">{t.name} {t.tokenSymbol && <span className="text-muted-foreground">({t.tokenSymbol})</span>}</span>
                                <div className="flex items-center gap-2">
                                  {t.source && <span className="font-mono text-[8px] px-1 py-0.5 bg-muted/50 text-muted-foreground">{t.source}</span>}
                                  <span className={`font-mono text-[9px] px-1 py-0.5 ${t.status === "launched" ? "bg-green-500/10 text-green-500" : t.status === "live" ? "bg-blue-500/10 text-blue-500" : t.status === "graduated" ? "bg-purple-500/10 text-purple-500" : "bg-muted text-muted-foreground"}`}>{t.status}</span>
                                  {t.tokenAddress && (
                                    <a href={`https://dexscreener.com/base/${t.tokenAddress}`} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground"><ExternalLink className="h-2.5 w-2.5" /></a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground">{bankrSyncing ? "Syncing tokens from Bankr..." : "No tokens found yet. Click Sync to discover tokens from Bankr."}</p>
                        )}
                      </div>
                    </div>

                    {(!bankrStatus?.hasXHandle || !bankrStatus?.hasWallet) && (
                      <div className="border border-yellow-500/20 bg-yellow-500/[0.03] p-4 space-y-3" data-testid="bankr-setup-guide">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] font-medium flex items-center gap-1.5">
                          <Info className="h-3 w-3 text-yellow-500" /> Setup Guide
                        </p>
                        <ol className="space-y-2 text-[11px] text-muted-foreground list-none">
                          {!bankrStatus?.hasXHandle && (
                            <li className="flex items-start gap-2">
                              <span className="text-yellow-500 font-mono font-bold shrink-0">1.</span>
                              <span>For the optional Bankr connection, link the X handle you use with Bankr through <a href="https://talent.app" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400">Talent Protocol</a> (the current sync source), then sync it here. This is not required for BuilderScout access.</span>
                            </li>
                          )}
                          <li className="flex items-start gap-2">
                            <span className="text-yellow-500 font-mono font-bold shrink-0">{!bankrStatus?.hasXHandle ? "2" : "1"}.</span>
                            <span>Sign up at <a href="https://bankr.bot" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400">bankr.bot</a> using the <strong>same X account</strong>{bankrStatus?.xHandle ? ` (@${bankrStatus.xHandle})` : ""} connected through the optional Talent source.</span>
                          </li>
                          {!bankrStatus?.hasWallet && (
                            <li className="flex items-start gap-2">
                              <span className="text-yellow-500 font-mono font-bold shrink-0">{!bankrStatus?.hasXHandle ? "3" : "2"}.</span>
                              <span>Verify your wallet by connecting it on the Profile tab — this links your onchain identity.</span>
                            </li>
                          )}
                        </ol>
                        <p className="text-[10px] text-muted-foreground">The matching X handle is used only for the optional Bankr connection and attribution; it does not gate BuilderScout access or intelligence scores.</p>
                      </div>
                    )}
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-1">
                      <MessageCircle className="h-4 w-4" /> Agent Chat {bankrStatus?.xHandle && <span className="text-[10px] text-muted-foreground font-normal">as @{bankrStatus.xHandle}</span>}
                    </h2>
                    <p className="text-xs text-muted-foreground mb-4">
                      {bankrStatus?.xHandle
                        ? `Commands are sent as @${bankrStatus.xHandle} — Bankr resolves your account via your X handle.`
                        : "Link your X handle first to use personalized commands."}
                    </p>

                    {bankrMessages.length === 0 && (
                      <div className="flex flex-wrap gap-2 mb-4">
                        {[
                          "check my balances",
                          "show my launched tokens",
                          "what fees have I earned?",
                          "what is the price of ETH?",
                        ].map((q) => (
                          <button key={q} onClick={() => sendBankrPrompt(q)} disabled={bankrPolling || !bankrStatus?.configured || !bankrStatus?.hasXHandle} className="font-mono text-[10px] px-3 py-1.5 border border-foreground/5 text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors disabled:opacity-50" data-testid={`bankr-quick-${q.slice(0, 12)}`}>{q}</button>
                        ))}
                      </div>
                    )}

                    {bankrMessages.length > 0 && (
                      <div ref={bankrScrollRef} className="max-h-80 overflow-y-auto space-y-3 mb-4 border border-foreground/5 p-4">
                        {bankrMessages.map((msg, i) => (
                          <div key={i} className={`text-xs ${msg.role === "user" ? "text-foreground font-medium" : "text-muted-foreground"}`} data-testid={`bankr-message-${i}`}>
                            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/60 block mb-0.5">{msg.role === "user" ? "You" : "Bankr"}</span>
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          </div>
                        ))}
                        {bankrPolling && (
                          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Processing...</div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input value={bankrPrompt} onChange={(e) => setBankrPrompt(e.target.value)} placeholder={!bankrStatus?.configured ? "Bankr not configured" : !bankrStatus?.hasXHandle ? "Link your X handle first" : `Ask Bankr as @${bankrStatus.xHandle}...`} disabled={!bankrStatus?.configured || !bankrStatus?.hasXHandle || bankrPolling} className="flex-1 h-9 px-3 font-mono text-xs bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30 disabled:opacity-50" onKeyDown={(e) => { if (e.key === "Enter" && bankrPrompt.trim()) sendBankrPrompt(bankrPrompt); }} data-testid="input-bankr-prompt" />
                      <Button size="sm" onClick={() => sendBankrPrompt(bankrPrompt)} disabled={!bankrPrompt.trim() || bankrPolling || !bankrStatus?.configured || !bankrStatus?.hasXHandle} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid="button-send-bankr">
                        <Send className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-3">
                      <DollarSign className="h-4 w-4" /> Fee Economics
                    </h2>
                    <div className="space-y-2">
                      {[
                        { label: "Bankr Swap Fee", value: "1.2%", desc: "Charged on every trade of your token" },
                        { label: "Builder Share", value: "50%", desc: "Of swap fees go directly to you" },
                        { label: "Bankr Share", value: "43.1%", desc: "Protocol and infrastructure" },
                        { label: "LP Rewards", value: "6.9%", desc: "Liquidity provider incentives" },
                      ].map((item) => (
                        <div key={item.label} className="flex items-center justify-between gap-2 py-1.5 border-b border-foreground/5 last:border-0">
                          <div className="min-w-0">
                            <span className="text-xs font-medium">{item.label}</span>
                            <span className="text-[10px] text-muted-foreground ml-2">{item.desc}</span>
                          </div>
                          <span className="font-mono text-xs font-bold text-green-500 shrink-0">{item.value}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-3">
                      {bankrStatus?.builderCode
                        ? `Fees are attributed onchain via your builder code (${bankrStatus.builderCode}). The more your community trades, the more you earn.`
                      : "Link a compatible wallet in the Builder Code section to generate your attribution code. Talent Protocol is not required for the code or your BuilderScout account."}
                    </p>
                      </section>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "connections" && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Connected accounts</h1>
                    <p className="text-xs text-muted-foreground mt-1">Manage optional sign-in methods and ownership proofs. No Talent account is needed to use BuilderScout.</p>
                  </div>
                  <BuilderConnections onVerifyEmail={() => { setVerifyForEmailConnection(true); setActiveTab("profile"); }} />
                </div>
              )}

              {activeTab === "settings" && (
                <div className="space-y-6">
                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-settings">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                      <Settings className="h-4 w-4" /> Settings
                    </h2>
                    <div className="space-y-5">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium">Profile Visibility</p>
                          <p className="text-xs text-muted-foreground">Control who can see your builder profile</p>
                        </div>
                        <button onClick={() => updateSettingsMutation.mutate({ profileVisibility: settings?.profileVisibility === "public" ? "private" : "public" })} className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${settings?.profileVisibility === "public" ? "bg-green-500" : "bg-muted"}`} data-testid="toggle-profile-visibility">
                          <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings?.profileVisibility === "public" ? "translate-x-5" : ""}`} />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium">Feed Notifications</p>
                          <p className="text-xs text-muted-foreground">Get notified when others interact with your posts</p>
                        </div>
                        <button onClick={() => updateSettingsMutation.mutate({ feedNotifications: !settings?.feedNotifications })} className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${settings?.feedNotifications ? "bg-green-500" : "bg-muted"}`} data-testid="toggle-feed-notifications">
                          <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings?.feedNotifications ? "translate-x-5" : ""}`} />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium">Display Score</p>
                          <p className="text-xs text-muted-foreground">Show your builder score publicly</p>
                        </div>
                        <button onClick={() => updateSettingsMutation.mutate({ displayScore: !settings?.displayScore })} className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${settings?.displayScore ? "bg-green-500" : "bg-muted"}`} data-testid="toggle-display-score">
                          <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings?.displayScore ? "translate-x-5" : ""}`} />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium">Email Notifications</p>
                          <p className="text-xs text-muted-foreground">Alerts for large locks, score jumps, and weekly digests (requires verified email)</p>
                        </div>
                        <button onClick={() => updateSettingsMutation.mutate({ emailNotificationsEnabled: !(settings?.emailNotificationsEnabled ?? true) })} className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${(settings?.emailNotificationsEnabled ?? true) ? "bg-green-500" : "bg-muted"}`} data-testid="toggle-email-notifications">
                          <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${(settings?.emailNotificationsEnabled ?? true) ? "translate-x-5" : ""}`} />
                        </button>
                      </div>
                    </div>
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-account">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                      <User className="h-4 w-4" /> Account
                    </h2>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">Sign Out</p>
                        <p className="text-xs text-muted-foreground">Disconnect your wallet session from BuilderScout</p>
                      </div>
                      <button
                        onClick={() => logout()}
                        className="font-mono text-[10px] uppercase tracking-[0.1em] border border-foreground/20 hover:border-destructive hover:text-destructive px-3 py-1.5 transition-colors"
                        data-testid="button-logout"
                      >
                        Sign Out
                      </button>
                    </div>
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-how-it-works">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                      <BookOpen className="h-4 w-4" /> How It Works
                    </h2>
                    <p className="text-xs text-muted-foreground mb-6">BuilderScout’s core product is builder intelligence. This section explains the separate Base market; positions can lose value and are not forecasts of builder success.</p>

                    <div className="space-y-1 mb-6">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Conviction Market</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { step: "1", label: "Global Pool", desc: "All $SCOUT is locked in one shared pool — conviction units per builder are priced by their score ratio" },
                          { step: "2", label: "Score Pricing", desc: "Each builder's conviction price reflects their normalized score — higher score = higher price per unit" },
                          { step: "3", label: "Zero-Sum", desc: "Score changes redistribute pool value — improving builders gain, declining builders lose" },
                          { step: "4", label: "Earn Fees", desc: "1% builder fee on every lock goes directly to you — 1% burn on unlock keeps $SCOUT deflationary" },
                        ].map((s) => (
                          <div key={s.step} className="border border-foreground/5 p-3" data-testid={`market-step-${s.step}`}>
                            <p className="font-mono text-lg font-bold text-green-500 mb-1">{s.step}</p>
                            <p className="text-xs font-medium mb-0.5">{s.label}</p>
                            <p className="text-[10px] text-muted-foreground">{s.desc}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1 mb-6">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Composite Scoring</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="border border-foreground/5 p-4" data-testid="scoring-conviction">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-xs font-medium">Conviction Share</p>
                            <span className="font-mono text-sm font-bold text-green-500">55%</span>
                          </div>
                          <p className="text-[10px] text-muted-foreground">Your share of total conviction units locked across all builders in the global pool.</p>
                        </div>
                        <div className="border border-foreground/5 p-4" data-testid="scoring-intelligence">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-xs font-medium">Intelligence Score</p>
                            <span className="font-mono text-sm font-bold text-green-500">45%</span>
                          </div>
                          <p className="text-[10px] text-muted-foreground">Uses the market service’s relative Builder Intelligence Score component and a capped holdings boost. It is separate from BQI and Talent Radar, and it is not a prediction model.</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 mb-6">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Score Boosts</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="border border-foreground/5 p-4" data-testid="boost-lock-activity">
                          <div className="flex items-center gap-2 mb-1">
                            <Lock className="h-3.5 w-3.5 text-emerald-500" />
                            <p className="text-xs font-medium">Lock Activity Boost</p>
                          </div>
                          <p className="text-[10px] text-muted-foreground">Up to <span className="text-foreground font-medium">+10 points</span> based on your total $SCOUT locked. More conviction from backers = higher boost.</p>
                        </div>
                        <div className="border border-foreground/5 p-4" data-testid="boost-holdings">
                          <div className="flex items-center gap-2 mb-1">
                            <Wallet className="h-3.5 w-3.5 text-emerald-500" />
                            <p className="text-xs font-medium">Holdings Boost</p>
                          </div>
                          <p className="text-[10px] text-muted-foreground">Up to <span className="text-foreground font-medium">+5 points</span> — scales dynamically with the builder's totalScoutLocked (floor 1000).</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Key Concepts</p>

                      <div className="border border-foreground/5 p-4 flex items-start gap-3" data-testid="concept-builder-codes">
                        <Code className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium">Builder Codes (ERC-8021)</p>
                          <p className="text-xs text-muted-foreground mt-1">Your unique builder code is embedded in every swap transaction for your token. This enables onchain attribution — the protocol knows which builder benefits from each trade.</p>
                        </div>
                      </div>

                      <div className="border border-foreground/5 p-4 flex items-start gap-3" data-testid="concept-fee-economics">
                        <DollarSign className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium">Fee Economics</p>
                          <p className="text-xs text-muted-foreground mt-1">1% builder fee on every lock goes directly to you. 1% burn on every unlock reduces $SCOUT supply. The conviction market creates a continuous income stream tied to how much the community believes in you.</p>
                        </div>
                      </div>

                      <div className="border border-foreground/5 p-4 flex items-start gap-3" data-testid="concept-scout-campaign">
                        <Sparkles className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium">SCOUT Backing Campaign</p>
                          <p className="text-xs text-muted-foreground mt-1">Campaign credits are an account-level market feature, not SCOUT token holdings. Eligibility, balances, and vesting depend on the current campaign configuration; this is not a universal builder allocation.</p>
                        </div>
                      </div>

                      <div className="border border-foreground/5 p-4 flex items-start gap-3" data-testid="concept-bqi">
                        <Award className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium">Builder Quality Index (BQI)</p>
                          <p className="text-xs text-muted-foreground mt-1">Archetypes summarize observed strengths such as code, social, or onchain activity. They are descriptive labels and do not determine BQI scoring weights.</p>
                        </div>
                      </div>

                      <div className="border border-foreground/5 p-4 flex items-start gap-3" data-testid="concept-graduation">
                        <Rocket className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium">Graduation</p>
                          <p className="text-xs text-muted-foreground mt-1">When a builder's token reaches sustained volume and conviction thresholds, it "graduates" — getting paired with $SCOUT in a Uniswap v4 LP. Graduation signals market-validated builder quality and connects your project to the broader $SCOUT ecosystem.</p>
                        </div>
                      </div>

                      <div className="border border-foreground/5 p-4 flex items-start gap-3" data-testid="concept-talent-protocol">
                        <Shield className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium">Talent Protocol</p>
                          <p className="text-xs text-muted-foreground mt-1">Talent Protocol is an optional external source. Its profile or score may be shown when available, but it is not required for account access and does not by itself define BQI or Talent Radar.</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-foreground/5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">After You Launch</p>
                      <p className="text-xs text-muted-foreground mb-4">Once your builder profile is live, here's how to grow your conviction and earnings:</p>
                      <ol className="space-y-3 text-xs text-muted-foreground list-none">
                        <li className="flex items-start gap-2">
                          <span className="text-green-500 font-mono font-bold shrink-0">1.</span>
                          <span><strong className="text-foreground">Connect optional platforms</strong> — Link public accounts to help match evidence to your profile. Connections improve coverage only when evidence is valid; they do not automatically raise a score.</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-green-500 font-mono font-bold shrink-0">2.</span>
                          <span><strong className="text-foreground">Share your builder code</strong> — Post your builder code on X and in your community. Every lock with your code earns you 1% directly.</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-green-500 font-mono font-bold shrink-0">3.</span>
                          <span><strong className="text-foreground">Update DexScreener</strong> — If you have a token, add your logo, description, and social links at <a href="https://dexscreener.com" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400">dexscreener.com</a>.</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-green-500 font-mono font-bold shrink-0">4.</span>
                          <span><strong className="text-foreground">Keep building</strong> — Public work may become evidence when a supported source captures and attributes it. Social posting is not automatically rewarded, and Talent Radar is a relative ranking, not a prediction.</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-green-500 font-mono font-bold shrink-0">5.</span>
                          <span><strong className="text-foreground">Request an AI Deep Review</strong> — Get a comprehensive analysis of your X posts, GitHub repos, and builder profile in the Status tab. Use the feedback to improve.</span>
                        </li>
                      </ol>
                    </div>

                    <div className="mt-6 pt-4 border-t border-foreground/5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-3">Powered By</p>
                      <div className="flex flex-wrap gap-3">
                        {[
                          { name: "Talent Protocol", url: "https://www.talent.app", desc: "Builder reputation" },
                          { name: "Bankr", url: "https://bankr.bot", desc: "Token launches & agent" },
                          { name: "DexScreener", url: "https://dexscreener.com", desc: "Market data" },
                          { name: "Base", url: "https://base.org", desc: "L2 network" },
                          { name: "SelfClaw", url: "https://selfclaw.ai", desc: "Agent PoC scores" },
                          { name: "xAI Grok", url: "https://x.ai", desc: "AI analysis" },
                        ].map((p) => (
                          <a key={p.name} href={p.url} target="_blank" rel="noopener noreferrer" className="border border-foreground/5 px-3 py-2 hover:border-foreground/30 transition-colors group" data-testid={`link-powered-${p.name.toLowerCase().replace(/\s/g, "-")}`}>
                            <p className="text-xs font-medium group-hover:text-green-500 transition-colors">{p.name}</p>
                            <p className="text-[10px] text-muted-foreground">{p.desc}</p>
                          </a>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-faq">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-4">
                      <HelpCircle className="h-4 w-4" /> Frequently Asked Questions
                    </h2>
                    <div className="space-y-1">
                      {[
                        { q: "What is the conviction market?", a: "The conviction market is a global pool where users lock $SCOUT tokens on builders they believe in. Each builder's conviction price is based on their normalized score — as their score improves, early backers profit. It's a zero-sum system: improving builders gain value, declining builders lose." },
                        { q: "How does the scoring work?", a: "BuilderScout exposes separate BQI evidence scores and Talent Radar relative rankings. The active Base market has its own 55% conviction and 45% relative Builder Intelligence Score formula with capped boosts; that market score does not train or define BQI or Talent Radar." },
                        { q: "What fees do I earn as a builder?", a: "Every time someone locks SCOUT on you, a 1% builder fee goes directly to you. When someone unlocks, 1% is burned — making $SCOUT deflationary. The more conviction you attract, the more you earn." },
                        { q: "What is the SCOUT Backing Campaign?", a: "Every active builder evaluated by our scoring pipeline receives 100,000 $SCOUT as a backing budget. These tokens vest linearly at 10,000 per month over 10 months. During vesting, they can be locked on builders but not withdrawn. After full vesting, the SCOUT becomes yours to withdraw." },
                        { q: "How are Builder Quality Index archetypes determined?", a: "The BQI model classifies builders into five archetypes: Full Stack, Code-First, Social Builder, Onchain Native, and Emerging. Your archetype is based on your credential distribution across GitHub, onchain activity, social presence, and verification status. Each archetype has different scoring weights." },
                        { q: "How do I improve my score?", a: "There is no guaranteed score increase from connecting more accounts or attracting market backers. Publish verifiable work; supported sources may add evidence when identity is matched. Review your evidence coverage and current model notes. BQI and Talent Radar are research aids, not success predictions." },
                        { q: "What is a builder code?", a: "Your builder code (ERC-8021) is a unique identifier embedded in swap transactions for your tokens. It enables onchain attribution so the protocol knows which builder benefits from each trade." },
                        { q: "Can I withdraw campaign SCOUT?", a: "Yes, as it vests. Campaign SCOUT vests at 10,000 per month over 10 months from your claim date. Vested SCOUT becomes part of your withdrawable balance. Unvested SCOUT can still be locked on builders but cannot be withdrawn yet." },
                      ].map((item, idx) => (
                        <div key={idx} className="border border-foreground/5" data-testid={`faq-item-${idx}`}>
                          <button
                            onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                            className="w-full flex items-center justify-between p-3 text-left hover:bg-foreground/[0.02] transition-colors"
                            aria-expanded={openFaq === idx}
                            aria-controls={`faq-panel-${idx}`}
                            data-testid={`faq-toggle-${idx}`}
                          >
                            <span className="text-sm font-medium pr-4">{item.q}</span>
                            <ChevronDown className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${openFaq === idx ? "rotate-180" : ""}`} />
                          </button>
                          {openFaq === idx && (
                            <div id={`faq-panel-${idx}`} role="region" className="px-3 pb-3 border-t border-foreground/5">
                              <p className="text-xs text-muted-foreground leading-relaxed pt-2">{item.a}</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {activeTab === "community" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Community</h2>
                      <p className="text-xs text-muted-foreground mt-1">Feed, leaderboards, and notifications.</p>
                    </div>
                    <div className="flex items-center gap-0 border border-foreground/5">
                      {([
                        { id: "feed" as const, label: "Feed" },
                        { id: "leaderboard" as const, label: "Leaderboard" },
                        { id: "notifications" as const, label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ""}` },
                      ]).map((tab, idx) => (
                        <button
                          key={tab.id}
                          onClick={() => { setCommunityView(tab.id); if (tab.id === "notifications" && unreadCount > 0) markNotificationsReadMutation.mutate(); }}
                          className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
                            idx > 0 ? "border-l border-foreground/5" : ""
                          } ${
                            communityView === tab.id ? "bg-foreground text-background font-medium" : "text-muted-foreground hover:text-foreground"
                          }`}
                          aria-pressed={communityView === tab.id}
                          data-testid={`community-tab-${tab.id}`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {communityView === "feed" && (
                    <section className="border border-foreground/5" data-testid="section-feed">
                      <div className="p-4 sm:p-6 border-b border-foreground/5">
                        <textarea value={postContent} onChange={(e) => setPostContent(e.target.value)} placeholder="What are you building?" maxLength={1000} rows={3} className="w-full px-3 py-2 font-mono text-sm bg-background border border-foreground/5 focus:outline-none focus:border-foreground/30 resize-none" data-testid="input-new-post" />
                        <div className="flex items-center justify-between mt-2">
                          <span className="font-mono text-[10px] text-muted-foreground">{postContent.length}/1000</span>
                          <Button size="sm" onClick={() => postContent.trim() && createPostMutation.mutate(postContent.trim())} disabled={!postContent.trim() || createPostMutation.isPending} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid="button-publish-post">
                            {createPostMutation.isPending ? "Publishing..." : "Publish"}
                          </Button>
                        </div>
                      </div>
                      {feedLoading ? (
                        <div className="p-6"><div className="h-24 bg-muted/30 animate-pulse" /></div>
                      ) : feed.length === 0 ? (
                        <div className="p-6 text-center space-y-2" data-testid="empty-feed">
                          <MessageCircle className="h-8 w-8 text-muted-foreground/30 mx-auto" />
                          <p className="text-sm font-medium">No posts yet</p>
                          <p className="text-xs text-muted-foreground max-w-sm mx-auto">Share updates, milestones, and progress with other builders.</p>
                        </div>
                      ) : (
                        <div>
                          {feed.map((post) => (
                            <PostCard key={post.id} post={post} onLikeToggle={(id) => likeMutation.mutate(id)} />
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {communityView === "leaderboard" && (
                <>
                  <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-builders">
                    <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-1">
                      <Users className="h-4 w-4" /> Top Builders
                    </h2>
                    <p className="text-xs text-muted-foreground mb-4">This list includes a historical composite score for reference. It is not the active BQI or Talent Radar output; review current evidence and model status separately.</p>
                    {leaderboardLoading ? (
                      <div className="space-y-3">
                        {[1, 2, 3].map(i => <div key={i} className="h-20 bg-muted/30 animate-pulse" />)}
                      </div>
                    ) : leaderboard.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No public builders yet.</p>
                    ) : (
                      <div className="space-y-1">
                        {(showAllBuilders ? leaderboard : leaderboard.slice(0, 10)).map((b, i) => (
                          <Link key={b.id} href={`/builder/${b.id}`} className="flex items-center gap-3 p-3 border border-foreground/5 hover:bg-foreground/[0.02] transition-colors cursor-pointer" data-testid={`leaderboard-entry-${b.id}`}>
                            <span className="font-mono text-lg font-bold text-muted-foreground w-8 text-right shrink-0" data-testid={`text-rank-${b.id}`}>
                              {i + 1}
                            </span>
                            {b.imageUrl ? (
                              <img src={b.imageUrl} alt="" className="h-10 w-10 object-cover bg-muted shrink-0" />
                            ) : (
                              <div className="h-10 w-10 bg-muted flex items-center justify-center shrink-0">
                                <User className="h-5 w-5 text-muted-foreground" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-0.5">
                                <span className="font-medium text-sm truncate">{b.displayName}</span>
                                {b.humanCheckmark && <span title="Verified Human"><Shield className="h-3 w-3 text-green-500 shrink-0" /></span>}
                                {b.walletVerified && <span title="Wallet Verified"><Wallet className="h-3 w-3 text-blue-500 shrink-0" /></span>}
                              </div>
                              <div className="flex items-center gap-2 flex-wrap">
                                {b.mainRole && <span className="font-mono text-[10px] text-muted-foreground">{b.mainRole}</span>}
                                {b.mainRole && (b.agentCount > 0 || b.tokenCount > 0) && <span className="text-foreground/20">|</span>}
                                {b.agentCount > 0 && (
                                  <span className="flex items-center gap-0.5 font-mono text-[10px] text-muted-foreground">
                                    <Bot className="h-2.5 w-2.5" /> {b.agentCount} agent{b.agentCount > 1 ? "s" : ""}
                                    {b.bestPocGrade && <span className="text-green-500 ml-0.5">({b.bestPocGrade})</span>}
                                  </span>
                                )}
                                {b.agentCount > 0 && b.tokenCount > 0 && <span className="text-foreground/20">|</span>}
                                {b.tokenCount > 0 && (
                                  <span className="flex items-center gap-0.5 font-mono text-[10px] text-muted-foreground">
                                    <Rocket className="h-2.5 w-2.5" /> {b.tokenCount} token{b.tokenCount > 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>
                              {b.tags && b.tags.length > 0 && (
                                <div className="flex gap-1 mt-1">
                                  {b.tags.slice(0, 3).map(t => (
                                    <span key={t} className="font-mono text-[9px] px-1.5 py-0.5 border border-foreground/5 text-muted-foreground">{t}</span>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-lg font-bold text-green-500" data-testid={`text-score-${b.id}`}>{b.compositeScore}</p>
                              <p className="font-mono text-[9px] text-muted-foreground uppercase">scout score</p>
                              {b.rankPosition && (
                                <p className="font-mono text-[9px] text-muted-foreground">rank #{b.rankPosition}</p>
                              )}
                            </div>
                          </Link>
                        ))}
                        {leaderboard.length > 10 && (
                          <button
                            onClick={() => setShowAllBuilders(!showAllBuilders)}
                            className="w-full py-3 border border-foreground/5 hover:bg-foreground/[0.02] transition-colors font-mono text-xs text-muted-foreground hover:text-foreground"
                            data-testid="button-view-more-builders"
                          >
                            {showAllBuilders ? "Show Less" : `View More (${leaderboard.length - 10} more)`}
                          </button>
                        )}
                      </div>
                    )}
                  </section>

                  {leaderboardAgents.length > 0 && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-top-agents">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-1">
                        <Bot className="h-4 w-4" /> Top Agents
                      </h2>
                      <p className="text-xs text-muted-foreground mb-4">AI agents ranked by SelfClaw Proof of Contribution score.</p>
                      <div className="space-y-1">
                        {leaderboardAgents.map((a, i) => (
                          <div key={`${a.builderId}-${a.agentName}`} className="flex items-center gap-3 p-3 border border-foreground/5 hover:bg-foreground/[0.02] transition-colors" data-testid={`agent-entry-${i}`}>
                            <span className="font-mono text-sm font-bold text-muted-foreground w-6 text-right shrink-0">{i + 1}</span>
                            <div className="h-8 w-8 bg-muted flex items-center justify-center shrink-0">
                              <Bot className="h-4 w-4 text-green-500" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-0.5">
                                <span className="font-medium text-sm truncate">{a.agentName}</span>
                                {a.verified && <Shield className="h-3 w-3 text-green-500 shrink-0" />}
                              </div>
                              <p className="font-mono text-[10px] text-muted-foreground truncate">by {a.builderDisplayName}</p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-center">
                                <p className={`font-mono text-sm font-bold ${a.pocGrade === "S" || a.pocGrade === "A" ? "text-green-500" : a.pocGrade === "B" ? "text-yellow-500" : "text-muted-foreground"}`}>{a.pocGrade}</p>
                                <p className="font-mono text-[9px] text-muted-foreground">grade</p>
                              </div>
                              <div className="text-right">
                                <p className="font-mono text-sm font-bold">{a.pocTotalScore}</p>
                                <p className="font-mono text-[9px] text-muted-foreground">PoC</p>
                              </div>
                              {a.pocRank && (
                                <div className="text-right">
                                  <p className="font-mono text-sm font-bold">#{a.pocRank}</p>
                                  <p className="font-mono text-[9px] text-muted-foreground">rank</p>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {leaderboardTokens.length > 0 && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-top-tokens">
                      <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2 mb-1">
                        <Activity className="h-4 w-4" /> Top Tokens
                      </h2>
                      <p className="text-xs text-muted-foreground mb-4">Builder tokens ranked by 24h trading volume on Base.</p>
                      <div className="space-y-1">
                        {leaderboardTokens.map((t, i) => (
                          <div key={t.tokenAddress} className="flex items-center gap-3 p-3 border border-foreground/5 hover:bg-foreground/[0.02] transition-colors" data-testid={`token-entry-${i}`}>
                            <span className="font-mono text-sm font-bold text-muted-foreground w-6 text-right shrink-0">{i + 1}</span>
                            <div className="h-8 w-8 bg-muted flex items-center justify-center shrink-0">
                              <DollarSign className="h-4 w-4 text-green-500" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-0.5">
                                <span className="font-medium text-sm">${t.symbol}</span>
                                <a href={`https://basescan.org/token/${t.tokenAddress}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5">
                                  {t.tokenAddress.slice(0, 6)}...{t.tokenAddress.slice(-4)} <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              </div>
                              <p className="font-mono text-[10px] text-muted-foreground truncate">by {t.builderDisplayName}</p>
                            </div>
                            <div className="flex items-center gap-4 shrink-0">
                              <div className="text-right">
                                <p className="font-mono text-xs font-medium">{formatPrice(t.priceUsd)}</p>
                                <p className="font-mono text-[9px] text-muted-foreground">price</p>
                              </div>
                              <div className="text-right">
                                <p className="font-mono text-xs font-medium">{formatUsd(t.volume24h)}</p>
                                <p className="font-mono text-[9px] text-muted-foreground">24h vol</p>
                              </div>
                              <div className="text-right">
                                <p className="font-mono text-xs font-medium">{formatUsd(t.liquidity)}</p>
                                <p className="font-mono text-[9px] text-muted-foreground">liq</p>
                              </div>
                              <div className="text-right">
                                <p className={`font-mono text-xs font-medium ${t.priceChange24h >= 0 ? "text-green-500" : "text-red-500"}`}>
                                  {t.priceChange24h >= 0 ? "+" : ""}{t.priceChange24h.toFixed(1)}%
                                </p>
                                <p className="font-mono text-[9px] text-muted-foreground">24h</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                  </>
                  )}

                  {communityView === "notifications" && (
                    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-notifications">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <p className="text-xs text-muted-foreground">Activity on your posts and projects.</p>
                        </div>
                        {(notificationsData?.unreadCount || 0) > 0 && (
                          <Button variant="outline" size="sm" onClick={() => markNotificationsReadMutation.mutate()} disabled={markNotificationsReadMutation.isPending} className="font-mono text-[10px] uppercase tracking-[0.1em]" data-testid="button-mark-all-read">
                            {markNotificationsReadMutation.isPending ? "Marking..." : "Mark all read"}
                          </Button>
                        )}
                      </div>
                      {!notificationsData?.notifications?.length ? (
                        <div className="py-6 text-center space-y-2" data-testid="empty-notifications">
                          <Bell className="h-8 w-8 text-muted-foreground/30 mx-auto" />
                          <p className="text-sm font-medium">No notifications yet</p>
                          <p className="text-xs text-muted-foreground max-w-sm mx-auto">You'll get notified when other builders like or comment on your posts.</p>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {notificationsData.notifications.map((n) => (
                            <div key={n.id} className={`flex items-center gap-3 p-3 border border-foreground/5 transition-colors ${!n.read ? "bg-foreground/[0.03]" : ""}`} data-testid={`notification-${n.id}`}>
                              <div className={`h-8 w-8 flex items-center justify-center shrink-0 ${n.type === "like" ? "text-red-500" : n.type === "comment" ? "text-blue-500" : "text-muted-foreground"}`}>
                                {n.type === "like" ? <Heart className="h-4 w-4" /> : n.type === "comment" ? <MessageCircle className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm truncate" data-testid={`text-notification-message-${n.id}`}>{n.message}</p>
                                <p className="font-mono text-[10px] text-muted-foreground">{timeAgo(n.createdAt)}</p>
                              </div>
                              {!n.read && <div className="h-2 w-2 bg-primary shrink-0" />}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              )}

            </div>
          ) : (
            <div className="text-center py-20">
              <p className="text-muted-foreground">Failed to load builder profile.</p>
            </div>
          )}
        </main>
      </div>
      </div>

      {showTokenLaunchPrompt && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-token-launch-prompt">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => { setShowTokenLaunchPrompt(false); if (profile) localStorage.setItem(`token-launch-prompt-dismissed-${profile.id}`, "1"); }} />
          <div className="relative w-full sm:max-w-lg mx-0 sm:mx-4 bg-background border border-foreground/5 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5 shrink-0 gap-2">
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2 min-w-0">
                <Rocket className="h-4 w-4 text-emerald-500 shrink-0" />
                <span className="truncate">Launch Your Project Token</span>
              </h3>
              <button onClick={() => { setShowTokenLaunchPrompt(false); if (profile) localStorage.setItem(`token-launch-prompt-dismissed-${profile.id}`, "1"); }} className="text-muted-foreground hover:text-foreground shrink-0" data-testid="button-close-token-launch-prompt">×</button>
            </div>
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto pb-[env(safe-area-inset-bottom,16px)]">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-emerald-500/[0.04] border border-emerald-500/20 p-3">
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase">SCOUT Locked</p>
                  <p className="font-mono text-lg font-bold text-emerald-500" data-testid="text-prompt-scout-locked">{Math.round(marketStats?.totalScoutLocked ?? 0).toLocaleString()}</p>
                </div>
                <div className="bg-emerald-500/[0.04] border border-emerald-500/20 p-3">
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase">Backers</p>
                  <p className="font-mono text-lg font-bold text-emerald-500" data-testid="text-prompt-backers">{marketStats?.backersCount ?? 0}</p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm text-foreground/90">
                  Your community is backing you with SCOUT — that's real conviction. You can also launch your own project token to create an additional, independent revenue stream from trading fees.
                </p>
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <DollarSign className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                    <p className="text-xs text-muted-foreground">Earn trading fees every time your token is traded — a separate income stream from your SCOUT backing.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                    <p className="text-xs text-muted-foreground">Your token can eventually graduate and pair with $SCOUT for deeper liquidity.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Shield className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                    <p className="text-xs text-muted-foreground">Trading fees are initially managed by BuilderScout. After verification with our team, fees can be transferred to your wallet.</p>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => {
                    setShowTokenLaunchPrompt(false);
                    if (profile) localStorage.setItem(`token-launch-prompt-dismissed-${profile.id}`, "1");
                    setActiveTab("projects");
                    setShowProjectForm(true);
                  }}
                  className="flex-1 py-2.5 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 font-mono text-sm transition-colors flex items-center justify-center gap-2"
                  data-testid="button-prompt-setup-project"
                >
                  <Rocket className="h-3.5 w-3.5" /> Set Up a Project
                </button>
                <button
                  onClick={() => {
                    setShowTokenLaunchPrompt(false);
                    if (profile) localStorage.setItem(`token-launch-prompt-dismissed-${profile.id}`, "1");
                  }}
                  className="px-4 py-2.5 border border-foreground/5 hover:bg-foreground/5 font-mono text-sm rounded transition-colors text-muted-foreground"
                  data-testid="button-prompt-maybe-later"
                >
                  Maybe Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {portalLockTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-portal-lock">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => setPortalLockTarget(null)} />
          <div className="relative w-full sm:max-w-md mx-0 sm:mx-4 bg-background border border-foreground/5 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5 shrink-0 gap-2">
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2 min-w-0">
                <Lock className="h-4 w-4 text-emerald-500 shrink-0" />
                <span className="truncate">Lock SCOUT on {portalLockTarget.name}</span>
              </h3>
              <button onClick={() => setPortalLockTarget(null)} className="text-muted-foreground hover:text-foreground shrink-0" data-testid="button-close-portal-lock">×</button>
            </div>
            <div className="p-4 space-y-4 overflow-y-auto pb-[env(safe-area-inset-bottom,16px)]">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-foreground/[0.02] border border-foreground/8 p-3">
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase flex items-center gap-1.5">Unit Price <InfoTip text="Cost per conviction unit — rises when more SCOUT is locked on this builder." /></p>
                  <p className="font-mono text-lg font-semibold">{portalLockTarget.sharePrice.toFixed(4)}</p>
                </div>
                <div className="bg-foreground/[0.02] border border-foreground/8 p-3">
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase flex items-center gap-1.5">Market Score <InfoTip text="Blended conviction score combining market activity and builder reputation." /></p>
                  <p className="font-mono text-lg font-semibold">{portalLockTarget.normalizedScore.toFixed(1)}</p>
                </div>
              </div>
              <div>
                <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Amount (SCOUT)</label>
                <input
                  type="number"
                  value={portalLockAmount}
                  onChange={(e) => setPortalLockAmount(e.target.value)}
                  placeholder="100"
                  className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/5 rounded font-mono text-sm focus:outline-none focus:border-emerald-500"
                  data-testid="input-portal-lock-amount"
                  min="0"
                  step="any"
                />
                {parseFloat(portalLockAmount) > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                      <span>Builder fee (1%)</span>
                      <span>{(parseFloat(portalLockAmount) * 0.01).toFixed(2)} SCOUT</span>
                    </div>
                    <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                      <span>To pool</span>
                      <span>{(parseFloat(portalLockAmount) * 0.99).toFixed(2)} SCOUT</span>
                    </div>
                    <div className="flex justify-between font-mono text-xs text-muted-foreground/70 pt-1 border-t border-foreground/5">
                      <span>Conviction units</span>
                      <span>≈ {((parseFloat(portalLockAmount) * 0.99) / portalLockTarget.sharePrice).toFixed(4)}</span>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {[500, 2000, 5000, 10000].map(v => (
                  <button key={v} onClick={() => setPortalLockAmount(String(v))} className="flex-1 px-2 py-1.5 bg-foreground/5 border border-foreground/5 rounded font-mono text-xs hover:bg-foreground/10 transition-colors" data-testid={`button-portal-preset-${v}`}>{v}</button>
                ))}
              </div>
              {portalLockMutation.isError && <p className="font-mono text-xs text-red-400">{(portalLockMutation.error as Error)?.message || "Failed"}</p>}
              <button
                onClick={() => { const n = parseFloat(portalLockAmount); if (n > 0) portalLockMutation.mutate({ builderId: portalLockTarget.builderId, amount: n }); }}
                disabled={!portalLockAmount || parseFloat(portalLockAmount) <= 0 || portalLockMutation.isPending}
                className="w-full py-2.5 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 disabled:opacity-40 font-mono text-sm transition-colors"
                data-testid="button-confirm-portal-lock"
              >
                {portalLockMutation.isPending ? "Locking..." : `Lock ${portalLockAmount || "0"} SCOUT`}
              </button>
            </div>
          </div>
        </div>
      )}

      {portalUnlockTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-portal-unlock">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer" onClick={() => setPortalUnlockTarget(null)} />
          <div className="relative w-full sm:max-w-md mx-0 sm:mx-4 bg-background border border-foreground/5 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5 shrink-0 gap-2">
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2 min-w-0">
                <Unlock className="h-4 w-4 text-amber-500 shrink-0" />
                <span className="truncate">Unlock from {portalUnlockTarget.name}</span>
              </h3>
              <button onClick={() => setPortalUnlockTarget(null)} className="text-muted-foreground hover:text-foreground shrink-0" data-testid="button-close-portal-unlock">×</button>
            </div>
            <div className="p-4 space-y-4 overflow-y-auto pb-[env(safe-area-inset-bottom,16px)]">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="bg-foreground/[0.02] border border-foreground/8 p-2 sm:p-3">
                  <p className="font-mono text-[9px] sm:text-[10px] text-muted-foreground/60 uppercase">Your Units</p>
                  <p className="font-mono text-xs sm:text-sm font-semibold">{portalUnlockTarget.shares.toFixed(2)}</p>
                </div>
                <div className="bg-foreground/[0.02] border border-foreground/8 p-2 sm:p-3">
                  <p className="font-mono text-[9px] sm:text-[10px] text-muted-foreground/60 uppercase">Value</p>
                  <p className="font-mono text-xs sm:text-sm font-semibold">{portalUnlockTarget.currentValue.toFixed(2)}</p>
                </div>
                <div className="bg-foreground/[0.02] border border-foreground/8 p-2 sm:p-3">
                  <p className="font-mono text-[9px] sm:text-[10px] text-muted-foreground/60 uppercase">P&L</p>
                  <p className={`font-mono text-xs sm:text-sm font-semibold truncate ${portalUnlockTarget.pnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                    {portalUnlockTarget.pnl >= 0 ? "+" : ""}{portalUnlockTarget.pnl.toFixed(2)}
                  </p>
                </div>
              </div>
              <div>
                <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Units to sell</label>
                <input
                  type="number"
                  value={portalUnlockShares}
                  onChange={(e) => setPortalUnlockShares(e.target.value)}
                  placeholder={portalUnlockTarget.shares.toFixed(2)}
                  className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/5 rounded font-mono text-sm focus:outline-none focus:border-amber-500"
                  data-testid="input-portal-unlock-shares"
                  min="0"
                  max={portalUnlockTarget.shares}
                  step="any"
                />
                {parseFloat(portalUnlockShares) > 0 && (() => {
                  const gross = parseFloat(portalUnlockShares) * portalUnlockTarget.currentPrice;
                  const burn = gross * 0.01;
                  const net = gross - burn;
                  return (
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between font-mono text-xs text-muted-foreground/50"><span>Gross value</span><span>{gross.toFixed(2)} SCOUT</span></div>
                      <div className="flex justify-between font-mono text-xs text-amber-500/70"><span>Burn (1%)</span><span>-{burn.toFixed(2)} SCOUT</span></div>
                      <div className="flex justify-between font-mono text-xs text-muted-foreground/70 pt-1 border-t border-foreground/5"><span>You receive</span><span className="font-medium">{net.toFixed(2)} SCOUT</span></div>
                    </div>
                  );
                })()}
              </div>
              <div className="flex gap-2">
                {[25, 50, 75, 100].map(pct => (
                  <button key={pct} onClick={() => setPortalUnlockShares(String(portalUnlockTarget.shares * pct / 100))} className="flex-1 px-2 py-1.5 bg-foreground/5 border border-foreground/5 rounded font-mono text-xs hover:bg-foreground/10 transition-colors" data-testid={`button-portal-sell-pct-${pct}`}>{pct}%</button>
                ))}
              </div>
              {portalUnlockMutation.isError && <p className="font-mono text-xs text-red-400">{(portalUnlockMutation.error as Error)?.message || "Failed"}</p>}
              <button
                onClick={() => { const n = parseFloat(portalUnlockShares); if (n > 0) portalUnlockMutation.mutate({ builderId: portalUnlockTarget.builderId, shares: n }); }}
                disabled={!portalUnlockShares || parseFloat(portalUnlockShares) <= 0 || portalUnlockMutation.isPending}
                className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-mono text-sm rounded transition-colors"
                data-testid="button-confirm-portal-unlock"
              >
                {portalUnlockMutation.isPending ? "Selling..." : `Sell ${portalUnlockShares || "0"} Units`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
