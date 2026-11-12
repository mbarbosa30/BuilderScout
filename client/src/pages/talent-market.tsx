import { useState, useMemo, useEffect, lazy, Suspense } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useSiweSignIn } from "@/hooks/use-siwe-sign-in";
import { PublicNav, PublicFooter } from "@/components/public-nav";
import { apiRequest } from "@/lib/queryClient";
import { formatPrice as formatPriceUsd, ARCHETYPE_COLORS } from "@/lib/utils";
import { smoothPath } from "@/lib/dashboard-utils";
import { useToast } from "@/hooks/use-toast";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip, Legend, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, Cell,
  LineChart, Line, PieChart, Pie,
} from "recharts";
import { Link } from "wouter";
import {
  TrendingUp, TrendingDown, ArrowLeft, Search, Lock, Unlock,
  BarChart3, Users, Trophy, Wallet, ChevronDown, ChevronUp, ArrowUpDown,
  Flame, Target, ArrowUpRight, ArrowDownRight, Zap,
  Download, Upload, ExternalLink, Clock, CheckCircle2, XCircle, Loader2,
  Compass, Info, Mail, Gift, ArrowRight,
} from "lucide-react";
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseUnits, type Address, type Hex } from "viem";
import { useBuilderCodeSuffix } from "@/lib/builder-code";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const NetworkScoutAssets = lazy(() =>
  import("@/components/market/network-scout-assets").then(module => ({ default: module.NetworkScoutAssets })),
);

interface BuilderMarketStats {
  id: number;
  builderId: number;
  totalScoutLocked: number;
  totalShares: number;
  sharePrice: number;
  normalizedScore: number;
  backersCount: number;
}

interface LeaderboardEntry {
  stats: BuilderMarketStats;
  builder: {
    id: number;
    displayName: string;
    imageUrl: string | null;
    score: number | null;
    bqiScore?: number | null;
    bqiEvidenceDimensions?: number;
    radarScore?: number | null;
    twitterHandle: string | null;
    mainRole: string | null;
    builderCode: string | null;
    domainTag: string | null;
    archetype: string | null;
    rankPosition: number | null;
  };
  priceChange24h: number;
  sparkline7d: number[];
  scoreHistory7d: number[];
  talentScore: number;
  marketCap: number;
  volume7d: number;
  builderFeeEarned: number;
}

interface PositionEntry {
  position: {
    id: number;
    userId: string;
    builderId: number;
    shares: number;
    totalScoutLocked: number;
    avgEntryPrice: number;
  };
  builder: {
    id: number;
    displayName: string;
    imageUrl: string | null;
    score: number | null;
    twitterHandle: string | null;
  };
  currentPrice: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
}

interface CampaignVesting {
  campaignBalance: number;
  vestedAmount: number;
  unvestedAmount: number;
  monthsElapsed: number;
  totalMonths: number;
  nextVestDate: string | null;
  fullyVested: boolean;
  claimedAt: string | null;
}

interface ScoutBalance {
  id: number;
  userId: string;
  balance: number;
  campaignBalance?: number;
  totalDeposited: number;
  totalWithdrawn: number;
  lastClaimedAt: string | null;
  vesting?: CampaignVesting;
}

interface MarketOverview {
  totalScoutLocked: number;
  totalBuilders: number;
  totalPositions: number;
  totalBurned: number;
  totalBuilderFees: number;
  volume24h: number;
  topGainers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
  topLosers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
}

interface TopScout {
  userId: string;
  totalPnl: number;
  totalPositions: number;
  totalValue: number;
}

interface DiscoverEntry {
  builder: {
    id: number;
    displayName: string;
    imageUrl: string | null;
    score: number | null;
    twitterHandle: string | null;
    mainRole: string | null;
    builderCode: string | null;
  };
  bqiScore: number | null;
  radarScore: number | null;
  archetype: string | null;
}

interface ScoreHistoryEntry {
  id: number;
  builderId: number;
  normalizedScore: number;
  sharePrice: number;
  totalScoutLocked: number;
  backersCount: number;
  recordedAt: string;
}

interface BuilderForSearch {
  id: number;
  displayName: string;
  imageUrl: string | null;
  score: number | null;
  twitterHandle: string | null;
  mainRole: string | null;
  builderCode: string | null;
}

interface ScoutTransactionEntry {
  id: number;
  userId: string;
  type: string;
  amount: number;
  txHash: string | null;
  status: string;
  walletAddress: string;
  errorMessage: string | null;
  processedAt: string | null;
  createdAt: string;
}

interface MarketConfig {
  poolWallet: string;
  scoutToken: string;
  chainId: number;
}

function formatNum(v: number): string {
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(v < 10 ? 2 : 0);
}

function formatDate(ts: string): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const CHART_BG = "border border-foreground/5";
const PRIMARY_HEX = "hsl(var(--primary))";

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

const STAT_TIPS: Record<string, string> = {
  "Global Pool": "Total SCOUT tokens locked across all builders in the conviction market. Builders with more SCOUT locked get priority in data analysis and carry more weight in model training.",
  "Active Builders": "Number of builders with SCOUT locked on them in the market.",
  "Total Positions": "Total open backing positions across all scouts and builders.",
  "Portfolio Value": "Combined value of all your conviction positions at current unit prices.",
  "24h Volume": "Total SCOUT traded (locked + unlocked) in the last 24 hours.",
  "Builder Fees": "Total 1% lock fees distributed to builders since launch.",
  "SCOUT Burned": "Total SCOUT permanently removed from supply via 1% unlock burn.",
  "Total P&L": "Profit or loss across all your positions since entry.",
  "Positions": "Number of distinct builder positions you hold.",
};

function StatCard({ label, value, sub, icon: Icon, trend }: {
  label: string; value: string; sub?: string; icon?: any; trend?: number | null;
}) {
  const tip = STAT_TIPS[label];
  return (
    <div className={`${CHART_BG} p-4`}>
      <div className="flex items-center gap-2 mb-1">
        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/65">{label}</p>
        {tip && <InfoTip text={tip} />}
      </div>
      <div className="flex items-baseline gap-2 min-w-0">
        <p className="font-mono text-base sm:text-xl whitespace-nowrap">
          {value.endsWith(" SCOUT") ? (
            <><span className="font-semibold">{value.slice(0, -6)}</span><span className="font-normal text-muted-foreground/70"> SCOUT</span></>
          ) : (
            <span className="font-semibold">{value}</span>
          )}
        </p>
        {trend != null && (
          <span className={`font-mono text-xs font-medium flex items-center gap-0.5 ${trend >= 0 ? "text-green-500" : "text-red-500"}`}>
            {trend >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {trend >= 0 ? "+" : ""}{trend.toFixed(1)}%
          </span>
        )}
      </div>
      {sub && <p className="font-mono text-[11px] text-muted-foreground/70 mt-0.5">{sub}</p>}
    </div>
  );
}

function LockDialog({ builder, availableBalance, open, onOpenChange, onLock, isPending, isSuccess, error }: {
  builder: LeaderboardEntry | null;
  availableBalance: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLock: (builderId: number, amount: number) => void;
  isPending?: boolean;
  isSuccess?: boolean;
  error?: string | null;
}) {
  const [amount, setAmount] = useState("");
  // Synchronous click guard — flips to true the instant the user clicks
  // "Confirm", before React Query has had a chance to flip isPending. This
  // is what prevents a rapid double-tap from dispatching two mutations.
  const [clickedAt, setClickedAt] = useState<number | null>(null);

  // Reset internal state when the dialog opens for a new target.
  useEffect(() => {
    if (open) {
      setAmount("");
      setClickedAt(null);
    }
  }, [open, builder?.builder.id]);

  // Once the mutation has actually started (isPending=true) or settled with
  // an error, release the click guard so we don't stay locked forever.
  useEffect(() => {
    if (clickedAt && (isPending || error)) {
      setClickedAt(null);
    }
  }, [isPending, error, clickedAt]);

  // Auto-close after success so the user briefly sees the success state and
  // the parent's awaited query invalidations finish before unmount.
  useEffect(() => {
    if (isSuccess && open) {
      const t = setTimeout(() => onOpenChange(false), 700);
      return () => clearTimeout(t);
    }
  }, [isSuccess, open, onOpenChange]);

  if (!builder) return null;

  const isBusy = !!isPending || !!clickedAt || !!isSuccess;

  const handleSubmit = () => {
    if (isBusy) return;
    const num = parseFloat(amount);
    if (num > 0) {
      setClickedAt(Date.now());
      onLock(builder.builder.id, num);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Don't let backdrop/ESC close the dialog mid-transaction. Guard on
        // both isPending AND clickedAt so the brief sync-click window before
        // React Query flips isPending also blocks close attempts.
        if ((isPending || clickedAt) && !next) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="sm:max-w-md p-0 gap-0 border-foreground/5 bg-background"
        data-testid="dialog-lock-scout"
      >
        <DialogHeader className="px-4 py-3 border-b border-foreground/5 space-y-0">
          <DialogTitle className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            Lock SCOUT on {builder.builder.displayName}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Lock SCOUT on {builder.builder.displayName} to receive conviction units in their pool. A 1% builder fee applies.
          </DialogDescription>
        </DialogHeader>
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className={`${CHART_BG} p-3`}>
              <p className="font-mono text-[11px] text-muted-foreground/75 uppercase flex items-center gap-1.5">Unit Price <InfoTip text="Cost per conviction unit — rises when more SCOUT is locked on this builder." /></p>
              <p className="font-mono text-lg font-semibold">{builder.stats.sharePrice.toFixed(4)}</p>
            </div>
            <div className={`${CHART_BG} p-3`}>
              <p className="font-mono text-[11px] text-muted-foreground/75 uppercase flex items-center gap-1.5">Market Score <InfoTip text="Blended conviction score combining market activity and builder reputation." /></p>
              <p className="font-mono text-lg font-semibold">{builder.stats.normalizedScore.toFixed(1)}</p>
            </div>
          </div>
          <div>
            <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Amount (SCOUT)</label>
            <p className="font-mono text-[10px] text-muted-foreground/60 mt-0.5" data-testid="text-lock-available-balance">
              Available: {formatNum(availableBalance)} SCOUT
            </p>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="100"
              className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/5 rounded font-mono text-sm focus:outline-none focus:border-primary"
              data-testid="input-lock-amount"
              min="0"
              step="any"
              disabled={isBusy}
            />
            {parseFloat(amount) > 0 && (
              <div className="mt-2 space-y-1">
                <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                  <span>Builder fee (1%)</span>
                  <span data-testid="text-builder-fee">{(parseFloat(amount) * 0.01).toFixed(2)} SCOUT</span>
                </div>
                <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                  <span>To pool</span>
                  <span>{(parseFloat(amount) * 0.99).toFixed(2)} SCOUT</span>
                </div>
                <div className="flex justify-between font-mono text-xs text-muted-foreground/70 pt-1 border-t border-foreground/5">
                  <span>Conviction units</span>
                  <span>≈ {((parseFloat(amount) * 0.99) / builder.stats.sharePrice).toFixed(4)}</span>
                </div>
              </div>
            )}
          </div>
          <div className="flex gap-2">
            {[25, 50, 75, 100].map(pct => (
              <button
                key={pct}
                type="button"
                onClick={() => setAmount((availableBalance * pct / 100).toFixed(2))}
                disabled={isBusy || availableBalance <= 0}
                className="flex-1 px-2 py-1.5 bg-foreground/5 border border-foreground/5 rounded font-mono text-xs hover:bg-foreground/10 transition-colors cursor-pointer disabled:opacity-40"
                data-testid={`button-lock-pct-${pct}`}
              >
                {pct}%
              </button>
            ))}
          </div>
          {error && (
            <p className="font-mono text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded px-3 py-2" data-testid="text-lock-error">{error}</p>
          )}
          <p className="font-mono text-[10px] text-muted-foreground/50 leading-relaxed" data-testid="text-lock-custody-disclosure">
            Locked SCOUT is custodied in the platform pool wallet until you unlock and withdraw.
          </p>
          <DialogFooter className="sm:flex-col sm:space-x-0 sm:items-stretch">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!amount || parseFloat(amount) <= 0 || isBusy}
              className="w-full py-2.5 bg-primary hover:bg-primary/90 disabled:opacity-40 text-white font-mono text-sm rounded transition-colors cursor-pointer flex items-center justify-center gap-2"
              data-testid="button-confirm-lock"
              id="button-submit-lock"
            >
              {isSuccess ? (
                <><CheckCircle2 className="h-4 w-4" /> Locked</>
              ) : isBusy ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Locking...</>
              ) : (
                <>Lock {amount || "0"} SCOUT</>
              )}
            </button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function UnlockDialog({ position, open, onOpenChange, onUnlock, isPending, isSuccess, error }: {
  position: PositionEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUnlock: (builderId: number, shares: number) => void;
  isPending?: boolean;
  isSuccess?: boolean;
  error?: string | null;
}) {
  const [shareAmount, setShareAmount] = useState("");
  const [clickedAt, setClickedAt] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setShareAmount("");
      setClickedAt(null);
    }
  }, [open, position?.position.builderId]);

  useEffect(() => {
    if (clickedAt && (isPending || error)) {
      setClickedAt(null);
    }
  }, [isPending, error, clickedAt]);

  useEffect(() => {
    if (isSuccess && open) {
      const t = setTimeout(() => onOpenChange(false), 700);
      return () => clearTimeout(t);
    }
  }, [isSuccess, open, onOpenChange]);

  if (!position) return null;

  const isBusy = !!isPending || !!clickedAt || !!isSuccess;

  const handleSubmit = () => {
    if (isBusy) return;
    const num = parseFloat(shareAmount);
    if (num > 0) {
      setClickedAt(Date.now());
      onUnlock(position.position.builderId, num);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if ((isPending || clickedAt) && !next) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="sm:max-w-md p-0 gap-0 border-foreground/5 bg-background"
        data-testid="dialog-unlock-scout"
      >
        <DialogHeader className="px-4 py-3 border-b border-foreground/5 space-y-0">
          <DialogTitle className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2">
            <Unlock className="h-4 w-4 text-amber-500" />
            Unlock from {position.builder.displayName}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Sell some or all of your conviction units in {position.builder.displayName}'s pool. A 1% burn fee applies.
          </DialogDescription>
        </DialogHeader>
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className={`${CHART_BG} p-3`}>
              <p className="font-mono text-[11px] text-muted-foreground/75 uppercase flex items-center gap-1.5">Conviction Units <InfoTip text="Your share of this builder's pool — value changes as their score changes." /></p>
              <p className="font-mono text-sm font-semibold">{position.position.shares.toFixed(2)}</p>
            </div>
            <div className={`${CHART_BG} p-3`}>
              <p className="font-mono text-[11px] text-muted-foreground/75 uppercase">Current Value</p>
              <p className="font-mono text-sm font-semibold">{position.currentValue.toFixed(2)}</p>
            </div>
            <div className={`${CHART_BG} p-3`}>
              <p className="font-mono text-[11px] text-muted-foreground/75 uppercase flex items-center gap-1.5">P&L <InfoTip text="Profit or loss — the difference between current value and what you locked." /></p>
              <p className={`font-mono text-sm font-semibold ${position.pnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                {position.pnl >= 0 ? "+" : ""}{position.pnl.toFixed(2)}
              </p>
            </div>
          </div>
          <div>
            <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Conviction units to sell</label>
            <input
              type="number"
              value={shareAmount}
              onChange={(e) => setShareAmount(e.target.value)}
              placeholder={position.position.shares.toFixed(2)}
              className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/5 rounded font-mono text-sm focus:outline-none focus:border-amber-500"
              data-testid="input-unlock-shares"
              min="0"
              max={position.position.shares}
              step="any"
              disabled={isBusy}
            />
            {parseFloat(shareAmount) > 0 && (() => {
              const gross = parseFloat(shareAmount) * position.currentPrice;
              const burn = gross * 0.01;
              const net = gross - burn;
              return (
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between font-mono text-xs text-muted-foreground/50">
                    <span>Gross value</span>
                    <span>{gross.toFixed(2)} SCOUT</span>
                  </div>
                  <div className="flex justify-between font-mono text-xs text-amber-500/70">
                    <span className="flex items-center gap-1"><Flame className="h-3 w-3" /> Burn fee (1%)</span>
                    <span data-testid="text-burn-fee">-{burn.toFixed(2)} SCOUT</span>
                  </div>
                  <div className="flex justify-between font-mono text-xs text-muted-foreground/70 pt-1 border-t border-foreground/5">
                    <span>You receive</span>
                    <span className="font-medium" data-testid="text-net-returned">{net.toFixed(2)} SCOUT</span>
                  </div>
                </div>
              );
            })()}
          </div>
          <div className="flex gap-2">
            {[25, 50, 75, 100].map(pct => (
              <button
                key={pct}
                type="button"
                onClick={() => setShareAmount(String(position.position.shares * pct / 100))}
                disabled={isBusy}
                className="flex-1 px-2 py-1.5 bg-foreground/5 border border-foreground/5 rounded font-mono text-xs hover:bg-foreground/10 transition-colors cursor-pointer disabled:opacity-40"
                data-testid={`button-sell-pct-${pct}`}
              >
                {pct}%
              </button>
            ))}
          </div>
          {error && (
            <p className="font-mono text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded px-3 py-2" data-testid="text-unlock-error">{error}</p>
          )}
          <DialogFooter className="sm:flex-col sm:space-x-0 sm:items-stretch">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!shareAmount || parseFloat(shareAmount) <= 0 || isBusy}
              className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-mono text-sm rounded transition-colors cursor-pointer flex items-center justify-center gap-2"
              data-testid="button-confirm-unlock"
              id="button-submit-unlock"
            >
              {isSuccess ? (
                <><CheckCircle2 className="h-4 w-4" /> Unlocked</>
              ) : isBusy ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Unlocking...</>
              ) : (
                <>Unlock {shareAmount || "0"} Units</>
              )}
            </button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MiniSparkline({ data, color = PRIMARY_HEX }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 60;
  const h = 20;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="inline-block">
      <path d={smoothPath(points)} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function HeatMapGrid({ leaderboard }: { leaderboard: LeaderboardEntry[] }) {
  if (!leaderboard.length) return <p className="text-muted-foreground/50 font-mono text-xs text-center py-8">No market data yet</p>;
  const maxScore = Math.max(...leaderboard.map(e => e.stats.normalizedScore), 1);
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-1">
      {leaderboard.map(entry => {
        const intensity = entry.stats.normalizedScore / maxScore;
        const size = 40 + intensity * 40;
        return (
          <div
            key={entry.builder.id}
            className="relative flex items-center justify-center rounded cursor-pointer group"
            style={{
              backgroundColor: `hsl(var(--primary) / ${0.1 + intensity * 0.5})`,
              height: `${size}px`,
            }}
            title={`${entry.builder.displayName}: score ${entry.stats.normalizedScore.toFixed(1)} · ratio ${Math.max(0.01, entry.stats.normalizedScore / 100).toFixed(4)}`}
            data-testid={`heatmap-cell-${entry.builder.id}`}
          >
            <span className="font-mono text-[8px] sm:text-[9px] text-white/80 truncate px-0.5 sm:px-1">
              {entry.builder.displayName.slice(0, 6)}
            </span>
            <div className="absolute -top-8 left-1/2 -translate-x-1/2 hidden group-hover:block bg-background border border-foreground/5 px-2 py-1 rounded text-xs font-mono whitespace-nowrap z-10 pointer-events-none">
              {entry.builder.displayName}: score {entry.stats.normalizedScore.toFixed(1)} · unit ratio {Math.max(0.01, entry.stats.normalizedScore / 100).toFixed(4)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ScoutFlowView({ overview }: { overview: MarketOverview | undefined }) {
  if (!overview) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className={`${CHART_BG} p-3 sm:p-4`}>
        <div className="flex items-center gap-2 mb-3">
          <ArrowUpRight className="h-4 w-4 text-green-500" />
          <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground/60 flex items-center gap-1.5">Top Gainers <InfoTip text="Builders with the highest conviction market scores right now." /></p>
        </div>
        <div className="space-y-2">
          {overview.topGainers.map((g, i) => (
            <div key={g.builderId} className="flex items-center justify-between" data-testid={`text-gainer-${g.builderId}`}>
              <span className="font-mono text-xs truncate mr-2">{g.displayName}</span>
              <span className="font-mono text-xs font-medium text-green-500 shrink-0">{g.normalizedScore.toFixed(1)}</span>
            </div>
          ))}
          {overview.topGainers.length === 0 && <p className="font-mono text-xs text-muted-foreground/40">No data</p>}
        </div>
      </div>
      <div className={`${CHART_BG} p-3 sm:p-4`}>
        <div className="flex items-center gap-2 mb-3">
          <ArrowDownRight className="h-4 w-4 text-red-500" />
          <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground/60 flex items-center gap-1.5">Lowest Ranked <InfoTip text="Builders with the lowest conviction market scores — potential undervalued opportunities." /></p>
        </div>
        <div className="space-y-2">
          {overview.topLosers.map((g, i) => (
            <div key={g.builderId} className="flex items-center justify-between" data-testid={`text-loser-${g.builderId}`}>
              <span className="font-mono text-xs truncate mr-2">{g.displayName}</span>
              <span className="font-mono text-xs font-medium text-red-500 shrink-0">{g.normalizedScore.toFixed(1)}</span>
            </div>
          ))}
          {overview.topLosers.length === 0 && <p className="font-mono text-xs text-muted-foreground/40">No data</p>}
        </div>
      </div>
    </div>
  );
}

function DivergenceTable({ leaderboard }: { leaderboard: LeaderboardEntry[] }) {
  const divergent = useMemo(() => {
    return leaderboard
      .filter(e => e.builder.score != null && e.stats.normalizedScore > 0)
      .map(e => ({
        ...e,
        divergence: e.stats.normalizedScore - (e.builder.score! / 100 * e.stats.normalizedScore),
        marketVsBqi: e.stats.normalizedScore - (e.builder.score! * 0.5),
      }))
      .sort((a, b) => Math.abs(b.marketVsBqi) - Math.abs(a.marketVsBqi))
      .slice(0, 10);
  }, [leaderboard]);

  if (!divergent.length) return null;

  return (
    <div className={`${CHART_BG} p-4`}>
      <div className="flex items-center gap-2 mb-3">
        <Target className="h-4 w-4 text-purple-500" />
        <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground/60 flex items-center gap-1.5">Market vs Machine Divergence <InfoTip text="Shows where market conviction differs from algorithm-based scores — signals potential mispricing." /></p>
      </div>
      <div className="space-y-2">
        <div className="grid grid-cols-4 gap-2 font-mono text-[11px] text-muted-foreground/65 uppercase pb-1 border-b border-foreground/8">
          <span>Builder</span>
          <span className="text-right">Market</span>
          <span className="text-right">Score</span>
          <span className="text-right">Signal</span>
        </div>
        {divergent.map(e => (
          <div key={e.builder.id} className="grid grid-cols-4 gap-2 items-center" data-testid={`row-divergence-${e.builder.id}`}>
            <span className="font-mono text-xs truncate">{e.builder.displayName}</span>
            <span className="font-mono text-xs text-right text-primary">{e.stats.normalizedScore.toFixed(1)}</span>
            <span className="font-mono text-xs text-right text-blue-400">{e.builder.score}</span>
            <span className={`font-mono text-xs text-right font-medium ${e.marketVsBqi > 0 ? "text-green-500" : "text-red-500"}`}>
              {e.marketVsBqi > 0 ? "Overvalued" : "Undervalued"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const ERC20_ABI = [
  {
    name: "transfer",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

function DepositDialog({ onClose, config }: {
  onClose: () => void;
  config: MarketConfig;
}) {
  const queryClient = useQueryClient();
  const { address } = useAccount();
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<"input" | "sending" | "verifying" | "done" | "error">("input");
  const [errorMsg, setErrorMsg] = useState("");
  const builderCodeSuffix = useBuilderCodeSuffix();

  const { writeContract, data: txHash, isPending: isSending, error: sendError } = useWriteContract();

  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  const verifyMutation = useMutation({
    mutationFn: (data: { txHash: string; walletAddress: string }) =>
      apiRequest("POST", "/api/market/deposit", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/transactions"] });
      setStep("done");
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
      setStep("error");
    },
  });

  const handleSend = () => {
    const num = parseFloat(amount);
    if (!num || num <= 0 || !address) return;
    setStep("sending");
    writeContract({
      address: config.scoutToken as Address,
      abi: ERC20_ABI,
      functionName: "transfer",
      args: [config.poolWallet as Address, parseUnits(amount, 18)],
      ...(builderCodeSuffix
        ? { dataSuffix: builderCodeSuffix as Hex }
        : {}),
    });
  };

  useEffect(() => {
    if (sendError && step === "sending") {
      setStep("error");
      setErrorMsg(sendError.message.split("\n")[0]);
    }
  }, [sendError, step]);

  useEffect(() => {
    if (isConfirmed && txHash && step === "sending" && address) {
      setStep("verifying");
      verifyMutation.mutate({ txHash, walletAddress: address });
    }
  }, [isConfirmed, txHash, step]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-deposit-scout">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer" onClick={onClose} />
      <div className="relative w-full sm:max-w-md mx-0 sm:mx-4 bg-background border border-foreground/5 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Deposit SCOUT
          </h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground" data-testid="button-close-deposit">×</button>
        </div>
        <div className="p-4 space-y-4">
          {step === "input" && (
            <>
              <p className="font-mono text-xs text-muted-foreground/70">
                Transfer SCOUT tokens from your wallet to the conviction market pool.
                Your internal balance will be credited after onchain confirmation.
              </p>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] text-muted-foreground/50 uppercase mb-1">Pool Wallet</p>
                <p className="font-mono text-xs break-all" data-testid="text-pool-wallet">{config.poolWallet}</p>
              </div>
              <div>
                <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Amount (SCOUT)</label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="1000"
                  className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/5 rounded font-mono text-sm focus:outline-none focus:border-primary"
                  data-testid="input-deposit-amount"
                  min="0"
                  step="any"
                />
              </div>
              {!address && (
                <p className="font-mono text-xs text-amber-500">Connect your wallet first to deposit</p>
              )}
              <button
                onClick={handleSend}
                disabled={!amount || parseFloat(amount) <= 0 || !address}
                className="w-full py-2.5 bg-primary hover:bg-primary/90 disabled:opacity-40 text-white font-mono text-sm rounded transition-colors"
                data-testid="button-confirm-deposit"
              >
                Deposit {amount || "0"} SCOUT
              </button>
            </>
          )}
          {step === "sending" && (
            <div className="text-center py-8">
              <Loader2 className="h-8 w-8 mx-auto text-primary animate-spin mb-3" />
              <p className="font-mono text-sm">
                {isSending ? "Confirm in your wallet..." : isConfirming ? "Waiting for onchain confirmation..." : "Processing..."}
              </p>
              <p className="font-mono text-xs text-muted-foreground/50 mt-1">Do not close this window</p>
            </div>
          )}
          {step === "verifying" && (
            <div className="text-center py-8">
              <Loader2 className="h-8 w-8 mx-auto text-primary animate-spin mb-3" />
              <p className="font-mono text-sm">Verifying deposit onchain...</p>
              <p className="font-mono text-xs text-muted-foreground/50 mt-1">Crediting your balance</p>
            </div>
          )}
          {step === "done" && (
            <div className="text-center py-8">
              <CheckCircle2 className="h-8 w-8 mx-auto text-primary mb-3" />
              <p className="font-mono text-sm font-medium">Deposit confirmed!</p>
              <p className="font-mono text-xs text-muted-foreground/50 mt-1">Your SCOUT balance has been credited</p>
              {txHash && (
                <a
                  href={`https://basescan.org/tx/${txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline mt-3"
                  data-testid="link-deposit-tx"
                >
                  View on BaseScan <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <button
                onClick={onClose}
                className="w-full mt-4 py-2 bg-foreground/5 hover:bg-foreground/10 font-mono text-sm rounded transition-colors"
                data-testid="button-deposit-done"
              >
                Done
              </button>
            </div>
          )}
          {step === "error" && (
            <div className="text-center py-8">
              <XCircle className="h-8 w-8 mx-auto text-red-500 mb-3" />
              <p className="font-mono text-sm font-medium text-red-400">Deposit failed</p>
              <p className="font-mono text-xs text-muted-foreground/50 mt-1 max-w-xs mx-auto">{errorMsg}</p>
              <button
                onClick={() => { setStep("input"); setErrorMsg(""); }}
                className="mt-4 px-4 py-2 bg-foreground/5 hover:bg-foreground/10 font-mono text-sm rounded transition-colors"
                data-testid="button-deposit-retry"
              >
                Try Again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function WithdrawDialog({ onClose, balance }: {
  onClose: () => void;
  balance: ScoutBalance;
}) {
  const queryClient = useQueryClient();
  const { address } = useAccount();
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<"input" | "done" | "error">("input");
  const [errorMsg, setErrorMsg] = useState("");
  const unvested = balance.vesting?.unvestedAmount ?? (balance.campaignBalance ?? 0);
  const withdrawable = Math.max(0, balance.balance - unvested);

  const withdrawMutation = useMutation({
    mutationFn: (data: { amount: number; walletAddress: string }) =>
      apiRequest("POST", "/api/market/withdraw", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market/transactions"] });
      setStep("done");
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
      setStep("error");
    },
  });

  const handleSubmit = () => {
    const num = parseFloat(amount);
    if (!num || num <= 0 || !address) return;
    withdrawMutation.mutate({ amount: num, walletAddress: address });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-withdraw-scout">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer" onClick={onClose} />
      <div className="relative w-full sm:max-w-md mx-0 sm:mx-4 bg-background border border-foreground/5 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium flex items-center gap-2">
            <Upload className="h-4 w-4 text-amber-500" />
            Withdraw SCOUT
          </h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground" data-testid="button-close-withdraw">×</button>
        </div>
        <div className="p-4 space-y-4">
          {step === "input" && (
            <>
              <p className="font-mono text-xs text-muted-foreground/70">
                Request a withdrawal of SCOUT tokens to your wallet. Withdrawals are processed manually and may take up to 24 hours.
              </p>
              <div className={`${CHART_BG} p-3`}>
                <p className="font-mono text-[10px] text-muted-foreground/50 uppercase mb-1">Withdrawable Balance</p>
                <p className="font-mono text-lg font-semibold text-primary" data-testid="text-withdraw-balance">{formatNum(withdrawable)} SCOUT</p>
                {unvested > 0 && (
                  <p className="font-mono text-[10px] text-muted-foreground/40 mt-1" data-testid="text-campaign-locked-note">
                    {formatNum(unvested)} SCOUT still vesting from campaign
                    {balance.vesting && !balance.vesting.fullyVested && (
                      <span> ({balance.vesting.monthsElapsed}/{balance.vesting.totalMonths} months elapsed)</span>
                    )}
                  </p>
                )}
              </div>
              <div>
                <label className="font-mono text-xs text-muted-foreground/70 uppercase tracking-wide">Amount (SCOUT)</label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="500"
                  className="w-full mt-1 px-3 py-2 bg-foreground/5 border border-foreground/5 rounded font-mono text-sm focus:outline-none focus:border-amber-500"
                  data-testid="input-withdraw-amount"
                  min="0"
                  max={withdrawable}
                  step="any"
                />
                <button
                  onClick={() => setAmount(String(withdrawable))}
                  className="font-mono text-[10px] text-amber-500 hover:underline mt-1"
                  data-testid="button-withdraw-max"
                >
                  Max: {formatNum(withdrawable)} SCOUT
                </button>
              </div>
              {!address && (
                <p className="font-mono text-xs text-amber-500">Connect your wallet first to withdraw</p>
              )}
              {address && (
                <div className={`${CHART_BG} p-3`}>
                  <p className="font-mono text-[10px] text-muted-foreground/50 uppercase mb-1">Withdraw to</p>
                  <p className="font-mono text-xs break-all">{address}</p>
                </div>
              )}
              <button
                onClick={handleSubmit}
                disabled={!amount || parseFloat(amount) <= 0 || parseFloat(amount) > withdrawable || !address || withdrawMutation.isPending}
                className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-mono text-sm rounded transition-colors"
                data-testid="button-confirm-withdraw"
              >
                {withdrawMutation.isPending ? "Processing..." : `Withdraw ${amount || "0"} SCOUT`}
              </button>
            </>
          )}
          {step === "done" && (
            <div className="text-center py-8">
              <Clock className="h-8 w-8 mx-auto text-amber-500 mb-3" />
              <p className="font-mono text-sm font-medium">Withdrawal requested</p>
              <p className="font-mono text-xs text-muted-foreground/50 mt-1">
                Your withdrawal of {amount} SCOUT is pending. It will be processed within 24 hours.
              </p>
              <button
                onClick={onClose}
                className="w-full mt-4 py-2 bg-foreground/5 hover:bg-foreground/10 font-mono text-sm rounded transition-colors"
                data-testid="button-withdraw-done"
              >
                Done
              </button>
            </div>
          )}
          {step === "error" && (
            <div className="text-center py-8">
              <XCircle className="h-8 w-8 mx-auto text-red-500 mb-3" />
              <p className="font-mono text-sm font-medium text-red-400">Withdrawal failed</p>
              <p className="font-mono text-xs text-muted-foreground/50 mt-1 max-w-xs mx-auto">{errorMsg}</p>
              <button
                onClick={() => { setStep("input"); setErrorMsg(""); }}
                className="mt-4 px-4 py-2 bg-foreground/5 hover:bg-foreground/10 font-mono text-sm rounded transition-colors"
                data-testid="button-withdraw-retry"
              >
                Try Again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TransactionStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "text-amber-500 bg-amber-500/10",
    confirmed: "text-primary bg-primary/10",
    completed: "text-primary bg-primary/10",
    failed: "text-red-500 bg-red-500/10",
  };
  const icons: Record<string, typeof Clock> = {
    pending: Clock,
    confirmed: CheckCircle2,
    completed: CheckCircle2,
    failed: XCircle,
  };
  const Icon = icons[status] || Clock;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] uppercase ${styles[status] || "text-muted-foreground bg-foreground/5"}`}>
      <Icon className="h-3 w-3" />
      {status}
    </span>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-background/95 border border-foreground/5 p-2.5 text-xs font-mono shadow-lg backdrop-blur-sm">
      <p className="text-muted-foreground mb-1.5">{label}</p>
      {payload.map((entry: any, i: number) => (
        <div key={i} className="flex items-center gap-2 py-0.5">
          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground/80">{entry.name}:</span>
          <span className="font-medium">{typeof entry.value === "number" ? entry.value.toFixed(2) : entry.value}</span>
        </div>
      ))}
    </div>
  );
};

export default function TalentMarketPage() {
  usePageMeta({
    title: "Conviction Market — BuilderScout | Lock $SCOUT on Builders",
    description: "Browse builder scores, lock SCOUT on builders you believe in, track positions, and inspect the live Base conviction market, leaderboard, and analytics.",
    ogTitle: "BuilderScout Conviction Market — Lock $SCOUT on Builders",
    ogDescription: "Browse builders, lock $SCOUT, and profit from the zero-sum global pool. Score-based pricing, live leaderboard, and real-time market analytics on Base.",
  });

  const { user, isAuthenticated } = useAuth();
  const { isConnected, address } = useAccount();
  const { toast } = useToast();
  const { signIn: siweSignIn, isSigning: isSiweSigningIn } = useSiweSignIn();
  const queryClient = useQueryClient();
  const validTabs = ["market", "positions", "scouts", "ecosystem"] as const;
  type TabId = typeof validTabs[number];
  const urlParams = new URLSearchParams(window.location.search);
  const urlTab = urlParams.get("tab") as TabId | null;
  const initialTab: TabId = urlTab && validTabs.includes(urlTab) ? urlTab : "market";
  const [activeTab, setActiveTabState] = useState<TabId>(initialTab);
  const setActiveTab = (tab: TabId) => {
    setActiveTabState(tab);
    const url = new URL(window.location.href);
    if (tab === "market") {
      url.searchParams.delete("tab");
    } else {
      url.searchParams.set("tab", tab);
    }
    window.history.replaceState({}, "", url.toString());
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [lockTarget, setLockTarget] = useState<LeaderboardEntry | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<PositionEntry | null>(null);
  const [selectedBuilder, setSelectedBuilder] = useState<number | null>(null);
  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showNetworkAssets, setShowNetworkAssets] = useState(false);
  const [showTxHistory, setShowTxHistory] = useState(false);
  const [sortField, setSortField] = useState<"score" | "bqi" | "radar" | "price" | "locked" | "volume" | "backers" | "change">("score");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const { data: balance } = useQuery<ScoutBalance>({
    queryKey: ["/api/market/balance", address],
    queryFn: async () => {
      const url = isAuthenticated ? "/api/market/balance" : `/api/market/balance?address=${address}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: isConnected && !!address,
  });

  const { data: leaderboard = [], isError: leaderboardError, isLoading: leaderboardLoading } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/market/leaderboard"],
    refetchInterval: 30000,
  });

  const { data: positions = [] } = useQuery<PositionEntry[]>({
    queryKey: ["/api/market/positions", address],
    queryFn: async () => {
      const url = isAuthenticated ? "/api/market/positions" : `/api/market/positions?address=${address}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isConnected && !!address,
    refetchInterval: 30000,
  });

  const { data: overview } = useQuery<MarketOverview>({
    queryKey: ["/api/market/overview"],
    refetchInterval: 30000,
  });

  const { data: topScouts = [] } = useQuery<TopScout[]>({
    queryKey: ["/api/market/top-scouts"],
    refetchInterval: 60000,
  });

  const { data: builderEarnings = [] } = useQuery<Array<{ builderId: number; totalFees: number; transactionCount: number }>>({
    queryKey: ["/api/market/builder-earnings"],
    refetchInterval: 60000,
  });

  const { data: discoverBuilders = [] } = useQuery<DiscoverEntry[]>({
    queryKey: ["/api/market/discover"],
    refetchInterval: 120000,
  });

  const { data: scoreHistory = [] } = useQuery<ScoreHistoryEntry[]>({
    queryKey: ["/api/market/history", selectedBuilder],
    queryFn: async () => {
      if (!selectedBuilder) return [];
      const res = await fetch(`/api/market/history/${selectedBuilder}?days=30`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedBuilder,
    refetchInterval: 60000,
  });

  const { data: searchResults = [] } = useQuery<BuilderForSearch[]>({
    queryKey: ["/api/builders", searchQuery],
    queryFn: async () => {
      if (!searchQuery || searchQuery.length < 2) return [];
      const res = await fetch(`/api/builders?search=${encodeURIComponent(searchQuery)}&limit=20`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: searchQuery.length >= 2,
  });

  const { data: marketConfig } = useQuery<MarketConfig>({
    queryKey: ["/api/market/config"],
  });

  const { data: transactions = [] } = useQuery<ScoutTransactionEntry[]>({
    queryKey: ["/api/market/transactions", address],
    queryFn: async () => {
      const url = isAuthenticated ? "/api/market/transactions" : `/api/market/transactions?address=${address}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isConnected && !!address,
  });

  const { data: ecosystemSnapshots = [], isLoading: ecosystemLoading } = useQuery<Array<{ date: string; avgScore: number; totalLocked: number; activeBuilders: number }>>({
    queryKey: ["/api/market/ecosystem-snapshots"],
    refetchInterval: 60000,
  });

  const { data: scoutTokenData } = useQuery<{
    price: string | null;
    priceChange: { h1: number | null; h6: number | null; h24: number | null } | null;
  }>({
    queryKey: ["/api/scout-token"],
    refetchInterval: 30000,
  });

  const { data: campaignEligibility, isLoading: campaignEligibilityLoading } = useQuery<{ eligible: boolean; reason: string }>({
    queryKey: ["/api/campaign/eligibility"],
    queryFn: async () => {
      const res = await fetch("/api/campaign/eligibility", { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: isAuthenticated && !!user?.emailVerified && (balance?.campaignBalance ?? 0) === 0,
    staleTime: 30000,
  });

  const claimCampaignMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/campaign/claim"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/campaign/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/campaign/eligibility"] });
      toast({ title: "100K SCOUT claimed!", description: "Your campaign SCOUT backing budget is now active. Start backing builders!" });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Claim failed";
      toast({ title: "Claim failed", description: msg, variant: "destructive" });
    },
  });

  const claimMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/market/claim"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Claim failed";
      toast({ title: "Claim failed", description: msg, variant: "destructive" });
    },
  });

  const lockMutation = useMutation({
    mutationFn: (data: { builderId: number; amount: number }) =>
      apiRequest("POST", "/api/market/lock", data),
    // Await invalidations so the dialog's brief success state has fresh
    // balance / position data ready before the dialog auto-closes 700ms later.
    // The dialog (not this callback) is responsible for closing — this avoids
    // the stale-balance flash that happened when we closed eagerly.
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/overview"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/builder-earnings"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/discover"] }),
      ]);
      toast({ title: "Locked successfully", description: "Your SCOUT has been locked on this builder." });
    },
    onError: async (err: unknown) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/overview"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/builder-earnings"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/discover"] }),
      ]);
      const msg = err instanceof Error ? err.message : "Lock failed";
      const uncertain = /(?:\b5\d\d\b|timeout|timed out|network|failed to fetch|connection terminated)/i.test(msg);
      toast({
        title: uncertain ? "Lock status not confirmed" : "Lock failed",
        description: uncertain
          ? `${msg}. Your balance and positions were refreshed; check them before retrying.`
          : msg,
        variant: "destructive",
      });
    },
  });

  const unlockMutation = useMutation({
    mutationFn: (data: { builderId: number; shares: number }) =>
      apiRequest("POST", "/api/market/unlock", data),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/overview"] }),
      ]);
      toast({ title: "Unlocked successfully", description: "Your conviction units have been sold." });
    },
    onError: async (err: unknown) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/market/balance"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/market/overview"] }),
      ]);
      const msg = err instanceof Error ? err.message : "Unlock failed";
      const uncertain = /(?:\b5\d\d\b|timeout|timed out|network|failed to fetch|connection terminated)/i.test(msg);
      toast({
        title: uncertain ? "Unlock status not confirmed" : "Unlock failed",
        description: uncertain
          ? `${msg}. Your balance and positions were refreshed; check them before retrying.`
          : msg,
        variant: "destructive",
      });
    },
  });

  const requireAuth = (action: () => void) => {
    if (!isAuthenticated) {
      if (isConnected && !isSiweSigningIn) {
        siweSignIn().then((user) => {
          if (user) action();
        }).catch(() => {
          toast({
            title: "Sign in failed",
            description: "Could not complete wallet sign-in. Please try again.",
            variant: "destructive",
          });
        });
      } else if (isSiweSigningIn) {
        toast({
          title: "Signing in...",
          description: "Please complete the wallet signature and try again.",
        });
      } else {
        toast({
          title: "Wallet required",
          description: "Connect your wallet to lock SCOUT on builders.",
          variant: "destructive",
        });
      }
      return;
    }
    action();
  };

  const filteredLeaderboard = useMemo(() => {
    let list = leaderboard;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(e =>
        e.builder.displayName.toLowerCase().includes(q) ||
        e.builder.twitterHandle?.toLowerCase().includes(q)
      );
    }
    const sorted = [...list].sort((a, b) => {
      let av = 0, bv = 0;
      switch (sortField) {
        case "score": av = a.stats.normalizedScore ?? 0; bv = b.stats.normalizedScore ?? 0; break;
        case "bqi": av = a.builder.bqiScore ?? -1; bv = b.builder.bqiScore ?? -1; break;
        case "radar": av = a.builder.radarScore ?? -1; bv = b.builder.radarScore ?? -1; break;
        case "price": av = a.stats.sharePrice ?? 0; bv = b.stats.sharePrice ?? 0; break;
        case "locked": av = a.stats.totalScoutLocked ?? 0; bv = b.stats.totalScoutLocked ?? 0; break;
        case "volume": av = a.volume7d ?? 0; bv = b.volume7d ?? 0; break;
        case "backers": av = a.stats.backersCount ?? 0; bv = b.stats.backersCount ?? 0; break;
        case "change": av = a.priceChange24h ?? 0; bv = b.priceChange24h ?? 0; break;
      }
      return sortDir === "desc" ? bv - av : av - bv;
    });
    return sorted;
  }, [leaderboard, searchQuery, sortField, sortDir]);

  const positionByBuilderId = useMemo(() => {
    const m = new Map<number, PositionEntry>();
    for (const p of positions) m.set(p.position.builderId, p);
    return m;
  }, [positions]);

  const totalPortfolioValue = positions.reduce((s, p) => s + p.currentValue, 0);
  const totalPnl = positions.reduce((s, p) => s + p.pnl, 0);

  const radarData = useMemo(() => {
    if (!selectedBuilder) return [];
    const entry = leaderboard.find(e => e.builder.id === selectedBuilder);
    if (!entry) return [];
    return [
      { axis: "Market Score", market: entry.stats.normalizedScore, bqi: (entry.builder.score || 0) / 100 * entry.stats.normalizedScore },
      { axis: "Backing", market: Math.min(entry.stats.backersCount * 10, 100), bqi: (entry.builder.score || 0) * 0.5 },
      { axis: "SCOUT Locked", market: Math.min(entry.stats.totalScoutLocked / 10, 100), bqi: (entry.builder.score || 0) * 0.3 },
      { axis: "Unit Price", market: Math.min(entry.stats.sharePrice * 50, 100), bqi: 50 },
    ];
  }, [selectedBuilder, leaderboard]);

  const scoreChartData = useMemo(() => {
    return scoreHistory.map(h => ({
      time: formatDate(h.recordedAt),
      score: h.normalizedScore,
      price: h.sharePrice,
      locked: h.totalScoutLocked,
    }));
  }, [scoreHistory]);

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir(d => d === "desc" ? "asc" : "desc");
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  };

  const SortHeader = ({ field, label, className = "" }: { field: typeof sortField; label: string; className?: string }) => (
    <th
      className={`py-2 px-2 text-[11px] uppercase tracking-[0.08em] text-muted-foreground/60 font-medium cursor-pointer hover:text-muted-foreground transition-colors select-none whitespace-nowrap ${className}`}
      onClick={() => handleSort(field)}
      data-testid={`sort-${field}`}
    >
      <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
        {label}
        {sortField === field ? (
          sortDir === "desc" ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-2.5 w-2.5 opacity-30" />
        )}
      </span>
    </th>
  );

  const tabs = [
    { id: "market" as const, label: "Market", icon: BarChart3 },
    { id: "positions" as const, label: "My Positions", icon: Wallet },
    { id: "scouts" as const, label: "Top Scouts", icon: Trophy },
    { id: "ecosystem" as const, label: "Ecosystem", icon: Zap },
  ];

  return (
    <div className="min-h-screen bg-background relative z-10 flex flex-col pt-14 overflow-x-hidden">
      <PublicNav currentPage="Market" />
      <div className="w-full max-w-7xl mx-auto px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Flame className="h-5 w-5 text-primary" />
            <h1 className="shrink-0 whitespace-nowrap font-mono text-xs sm:text-sm uppercase tracking-[0.12em] sm:tracking-[0.2em] font-semibold">Conviction Market</h1>
            {scoutTokenData?.price && (
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 ml-1 pl-2 sm:pl-3 border-l border-foreground/5" data-testid="scout-usd-price">
                <span className="whitespace-nowrap font-mono text-xs sm:text-sm font-semibold" data-testid="text-scout-price">
                  {formatPriceUsd(scoutTokenData.price)}
                </span>
                {scoutTokenData.priceChange?.h24 != null && (
                  <span
                    className={`whitespace-nowrap font-mono text-[10px] sm:text-xs font-medium flex items-center gap-0.5 ${
                      scoutTokenData.priceChange.h24 >= 0 ? "text-green-500" : "text-red-500"
                    }`}
                    data-testid="text-scout-price-change"
                  >
                    {scoutTokenData.priceChange.h24 >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {scoutTokenData.priceChange.h24 >= 0 ? "+" : ""}
                    {scoutTokenData.priceChange.h24.toFixed(1)}%
                  </span>
                )}
              </div>
            )}
          </div>
          {isConnected && balance && (
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0">
              <div className="font-mono text-xs sm:text-sm min-w-0 truncate">
                <span className="text-muted-foreground/60">Balance:</span>{" "}
                <span className="font-semibold text-primary" data-testid="text-scout-balance">{formatNum(balance.balance)} SCOUT</span>
                {balance.vesting && balance.vesting.unvestedAmount > 0 && (
                  <span className="text-[10px] text-muted-foreground/40 ml-1 hidden sm:inline" data-testid="text-campaign-balance-hint">
                    ({formatNum(balance.vesting.vestedAmount)}/{formatNum(balance.vesting.campaignBalance)} vested)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => requireAuth(() => setShowDeposit(true))}
                  className="px-2 sm:px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary font-mono text-[10px] sm:text-xs rounded transition-colors flex items-center gap-1"
                  data-testid="button-open-deposit"
                >
                  <Download className="h-3 w-3" /> Deposit
                </button>
                <button
                  onClick={() => requireAuth(() => setShowWithdraw(true))}
                  disabled={Math.max(0, balance.balance - (balance.vesting?.unvestedAmount ?? (balance.campaignBalance ?? 0))) <= 0}
                  className="px-2 sm:px-3 py-1.5 bg-amber-600/10 hover:bg-amber-600/20 text-amber-500 font-mono text-[10px] sm:text-xs rounded transition-colors flex items-center gap-1 disabled:opacity-40"
                  data-testid="button-open-withdraw"
                >
                  <Upload className="h-3 w-3" /> Withdraw
                </button>
              </div>
            </div>
          )}
        </div>
        {isAuthenticated && user && !user.emailVerified && (
          <div className="mb-4 border border-amber-500/20 bg-amber-500/[0.04] p-3 flex items-center justify-between gap-3" data-testid="banner-verify-email">
            <div className="flex items-center gap-2 min-w-0">
              <Mail className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="font-mono text-xs text-amber-500/80">Verify your email to claim campaign SCOUT</span>
            </div>
            <a href="/portal" className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-amber-500 hover:text-amber-400 transition-colors" data-testid="link-verify-email">
              Verify Now →
            </a>
          </div>
        )}
        {isAuthenticated && user?.emailVerified && (balance?.campaignBalance ?? 0) === 0 && campaignEligibilityLoading && (
          <div className="mb-4 border border-foreground/10 bg-foreground/[0.02] p-3 flex items-center gap-2" data-testid="banner-campaign-loading">
            <Loader2 className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0 animate-spin" />
            <span className="font-mono text-xs text-muted-foreground/40">Checking campaign eligibility...</span>
          </div>
        )}
        {isAuthenticated && user?.emailVerified && (balance?.campaignBalance ?? 0) === 0 && campaignEligibility?.eligible && (
          <div className="mb-4 border border-emerald-500/20 bg-emerald-500/[0.04] p-3 flex items-center justify-between gap-3" data-testid="banner-campaign-claim">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span className="font-mono text-xs text-emerald-500/80">You are eligible for 100K SCOUT backing budget — claim it now and start backing builders!</span>
            </div>
            <button
              onClick={() => claimCampaignMutation.mutate()}
              disabled={claimCampaignMutation.isPending}
              className="shrink-0 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-500 hover:text-emerald-400 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              data-testid="button-campaign-claim"
            >
              {claimCampaignMutation.isPending ? (
                <><Loader2 className="h-3 w-3 animate-spin" /> Claiming...</>
              ) : (
                <>Claim 100K SCOUT <ArrowRight className="h-3 w-3" /></>
              )}
            </button>
          </div>
        )}
        {isAuthenticated && user?.emailVerified && (balance?.campaignBalance ?? 0) === 0 && campaignEligibility?.reason === "no_ml_score" && (
          <div className="mb-4 border border-foreground/10 bg-foreground/[0.02] p-3 flex items-center gap-2" data-testid="banner-campaign-no-score">
            <Gift className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" />
            <span className="font-mono text-xs text-muted-foreground/60">Your builder score hasn't been computed yet — check back after the next daily scoring run</span>
          </div>
        )}
        {isAuthenticated && user?.emailVerified && (balance?.campaignBalance ?? 0) === 0 && campaignEligibility?.reason === "wallet_already_claimed" && (
          <div className="mb-4 border border-foreground/10 bg-foreground/[0.02] p-3 flex items-center gap-2" data-testid="banner-campaign-wallet-claimed">
            <Gift className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
            <span className="font-mono text-xs text-muted-foreground/50">This wallet address has already been used to claim campaign SCOUT on another account.</span>
          </div>
        )}
        {isAuthenticated && user?.emailVerified && (balance?.campaignBalance ?? 0) === 0 && campaignEligibility?.reason === "campaign_ended" && (
          <div className="mb-4 border border-foreground/10 bg-foreground/[0.02] p-3 flex items-center gap-2" data-testid="banner-campaign-ended">
            <Gift className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
            <span className="font-mono text-xs text-muted-foreground/50">The SCOUT campaign allocation has been fully distributed.</span>
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
          <StatCard label="Global Pool" value={`${formatNum(overview?.totalScoutLocked || 0)} SCOUT`} icon={Lock} />
          <StatCard label="Active Builders" value={String(overview?.totalBuilders || 0)} icon={Users} />
          <StatCard label="Total Positions" value={String(overview?.totalPositions || 0)} icon={Target} />
          <StatCard
            label="Portfolio Value"
            value={isConnected ? `${formatNum(totalPortfolioValue)} SCOUT` : "--"}
            icon={Wallet}
            trend={totalPortfolioValue > 0 ? (totalPnl / totalPortfolioValue) * 100 : null}
          />
        </div>
        <p className="font-mono text-[10px] text-muted-foreground/50 mb-4 flex items-center gap-1.5" data-testid="text-custody-disclosure">
          <Info className="h-3 w-3 shrink-0" />
          Locked SCOUT is custodied in the platform pool wallet until you unlock and withdraw.
        </p>
        {activeTab === "market" && (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-foreground/10 bg-foreground/[0.02] px-3 py-2">
              <p className="font-mono text-[10px] sm:text-xs text-muted-foreground/65">
                Separate SCOUT balances on Base, Celo, and Solana · same-chain withdrawals
              </p>
              <button
                type="button"
                onClick={() => setShowNetworkAssets(value => !value)}
                aria-expanded={showNetworkAssets}
                className="font-mono text-[10px] uppercase tracking-wide text-primary hover:underline"
                data-testid="button-toggle-network-assets"
              >
                {showNetworkAssets ? "Hide network balances" : "Manage network balances"}
              </button>
            </div>
            {showNetworkAssets && (
              <Suspense fallback={<div className="mb-6 border border-foreground/10 p-4 font-mono text-xs text-muted-foreground/50">Loading network balances…</div>}>
                <NetworkScoutAssets
                  isAuthenticated={isAuthenticated}
                  evmWalletAddress={user?.walletAddress ?? null}
                  onRequireAuth={requireAuth}
                />
              </Suspense>
            )}
          </>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
          <StatCard label="24h Volume" value={`${formatNum(overview?.volume24h || 0)} SCOUT`} icon={BarChart3} />
          <StatCard label="Builder Fees" value={`${formatNum(overview?.totalBuilderFees || 0)} SCOUT`} icon={Wallet} />
          <StatCard label="SCOUT Burned" value={`${formatNum(overview?.totalBurned || 0)} SCOUT`} icon={Flame} />
        </div>

        <div className="flex items-center gap-1 mb-6 border-b border-foreground/5 overflow-x-auto">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-2.5 font-mono text-xs uppercase tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                activeTab === tab.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground/60 hover:text-muted-foreground"
              }`}
              data-testid={`tab-${tab.id}`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "market" && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/40" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search builders..."
                  className="w-full pl-9 pr-3 py-2 bg-foreground/5 border border-foreground/5 rounded font-mono text-sm focus:outline-none focus:border-primary"
                  data-testid="input-search-builders"
                />
              </div>
            </div>

            {searchQuery.length >= 2 && searchResults.length > 0 && (
              <div className={`${CHART_BG} p-4`}>
                <p className="font-mono text-xs text-muted-foreground/60 mb-3">Search results — lock SCOUT to add builders to the market:</p>
                <div className="space-y-2">
                  {searchResults.map(b => {
                    const inMarket = leaderboard.find(e => e.builder.id === b.id);
                    return (
                      <div key={b.id} className="flex items-center justify-between py-2 border-b border-foreground/5 last:border-0">
                        <div className="flex items-center gap-2">
                          <Link href={`/builder/${b.id}`} data-testid={`link-search-avatar-${b.id}`}>
                            {b.imageUrl ? (
                              <img src={b.imageUrl} alt="" className="h-8 w-8 rounded-full object-cover hover:ring-2 hover:ring-primary/50 transition-all" />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center font-mono text-xs font-bold text-primary hover:ring-2 hover:ring-primary/50 transition-all">{b.displayName.charAt(0)}</div>
                            )}
                          </Link>
                          <div>
                            <Link href={`/builder/${b.id}`} className="font-mono text-sm hover:text-primary/80 transition-colors" data-testid={`link-search-name-${b.id}`}>{b.displayName}</Link>
                            {b.twitterHandle && <p className="font-mono text-[10px] text-muted-foreground/50">@{b.twitterHandle}</p>}
                          </div>
                        </div>
                        {!inMarket && (
                          <button
                            onClick={() => requireAuth(() => setLockTarget({
                              stats: { id: 0, builderId: b.id, totalScoutLocked: 0, totalShares: 0, sharePrice: 1, normalizedScore: 0, backersCount: 0 },
                              builder: { ...b, mainRole: b.mainRole, builderCode: b.builderCode, domainTag: null, archetype: null, rankPosition: null },
                              priceChange24h: 0,
                              sparkline7d: [],
                              scoreHistory7d: [],
                              talentScore: b.score ?? 0,
                              marketCap: 0,
                              volume7d: 0,
                              builderFeeEarned: 0,
                            }))}
                            className="px-2 py-1 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
                            data-testid={`button-lock-search-${b.id}`}
                          >
                            Lock
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="sm:hidden space-y-2" data-testid="cards-market-builders-mobile">
              {filteredLeaderboard.map((entry, i) => {
                const pc = entry.priceChange24h ?? 0;
                const myPos = positionByBuilderId.get(entry.builder.id);
                return (
                  <div
                    key={entry.builder.id}
                    className="border-b border-foreground/5 py-3 hover:bg-foreground/[0.02] transition-colors"
                    data-testid={`card-market-builder-mobile-${entry.builder.id}`}
                  >
                    <div className="flex items-center gap-2.5 mb-2">
                      <span className="font-mono text-xs text-muted-foreground/40 w-5 shrink-0">{i + 1}</span>
                      <Link href={`/builder/${entry.builder.id}`} className="flex items-center gap-2 min-w-0 flex-1">
                        {entry.builder.imageUrl ? (
                          <img src={entry.builder.imageUrl} alt="" className="h-7 w-7 rounded-full object-cover border border-foreground/5 shrink-0" />
                        ) : (
                          <div className="h-7 w-7 rounded-full bg-primary/20 flex items-center justify-center text-[9px] font-bold text-primary shrink-0">{entry.builder.displayName.charAt(0)}</div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-mono text-sm font-medium truncate">{entry.builder.displayName}</p>
                            {entry.builder.domainTag && (
                              <span
                                className="inline-flex items-center gap-1 text-[9px] font-mono font-medium px-1.5 py-0.5 rounded-sm border border-foreground/8 shrink-0"
                                style={{ color: ARCHETYPE_COLORS[entry.builder.domainTag] ?? "#94a3b8" }}
                                data-testid={`badge-domain-mobile-${entry.builder.id}`}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: ARCHETYPE_COLORS[entry.builder.domainTag] ?? "#94a3b8" }}
                                />
                                {entry.builder.domainTag}
                              </span>
                            )}
                          </div>
                          {entry.builder.twitterHandle && <p className="text-[10px] text-muted-foreground/40">@{entry.builder.twitterHandle}</p>}
                        </div>
                      </Link>
                      <span className="text-primary font-mono font-semibold text-sm shrink-0">{entry.stats.normalizedScore.toFixed(1)}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 pl-[30px] font-mono text-[11px] min-w-0">
                      <span className="flex items-center justify-between gap-2 whitespace-nowrap"><span className="text-muted-foreground/50">Price</span><span>{entry.stats.sharePrice.toFixed(4)}</span></span>
                      <span className="flex items-center justify-between gap-2 whitespace-nowrap"><span className="text-muted-foreground/50">24h</span><span className={`font-medium ${pc >= 0 ? "text-green-500" : "text-red-500"}`}>{pc >= 0 ? "+" : ""}{pc.toFixed(1)}%</span></span>
                      <span
                        className="flex items-center justify-between gap-2 whitespace-nowrap text-muted-foreground/70"
                        title={entry.builder.bqiEvidenceDimensions === 0 ? "BQI is withheld: no eligible source evidence is available." : `Evidence present in ${entry.builder.bqiEvidenceDimensions ?? "some"} of 5 BQI dimensions.`}
                      >
                        <span className="text-muted-foreground/50">BQI</span><span>{entry.builder.bqiEvidenceDimensions === 0 ? "\u2014" : entry.builder.bqiScore ?? "\u2014"}</span>
                      </span>
                      <span className="flex items-center justify-between gap-2 whitespace-nowrap text-muted-foreground/70"><span className="text-muted-foreground/50">Radar</span><span>{entry.builder.radarScore ?? "\u2014"}</span></span>
                      <span className="col-span-2 flex items-center justify-between gap-3 whitespace-nowrap">
                        <span className="text-muted-foreground/50">Locked</span>
                        <span className="text-muted-foreground/70">{formatNum(entry.stats.totalScoutLocked)} SCOUT</span>
                      </span>
                      <div className="col-span-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground/50">7d</span>
                          {entry.sparkline7d && entry.sparkline7d.length > 1 ? (
                            <MiniSparkline data={entry.sparkline7d} color={entry.sparkline7d[entry.sparkline7d.length - 1] >= entry.sparkline7d[0] ? "#22c55e" : "#ef4444"} />
                          ) : <span className="text-muted-foreground/40">Collecting</span>}
                        </div>
                        <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => requireAuth(() => setLockTarget(entry))}
                          className="px-1.5 py-0.5 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 text-[10px] transition-colors inline-flex items-center gap-0.5 cursor-pointer"
                          data-testid={`button-lock-mobile-${entry.builder.id}`}
                        >
                          Lock
                        </button>
                        {isAuthenticated && myPos && (
                          <button
                            onClick={() => requireAuth(() => setUnlockTarget(myPos))}
                            className="px-1.5 py-0.5 border border-amber-500/20 text-amber-400/80 hover:bg-amber-500/10 text-[10px] transition-colors inline-flex items-center gap-0.5 cursor-pointer"
                            data-testid={`button-unlock-mobile-${entry.builder.id}`}
                          >
                            Unlock
                          </button>
                        )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full min-w-[1120px] font-mono text-sm" data-testid="table-market-builders">
                <thead>
                  <tr className="border-b border-foreground/5">
                    <th className="text-left py-2 pr-1 text-[11px] uppercase tracking-[0.08em] text-muted-foreground/60 font-medium w-8 whitespace-nowrap">#</th>
                    <th className="text-left py-2 pr-3 text-[11px] uppercase tracking-[0.08em] text-muted-foreground/60 font-medium min-w-[180px] whitespace-nowrap">Builder</th>
                    <SortHeader field="bqi" label="BQI" className="text-right" />
                    <SortHeader field="radar" label="Radar" className="text-right" />
                    <SortHeader field="score" label="Market" className="text-right" />
                    <SortHeader field="price" label="Price" className="text-right" />
                    <SortHeader field="change" label="24h" className="text-right hidden sm:table-cell" />
                    <SortHeader field="locked" label="Locked" className="text-right hidden sm:table-cell" />
                    <SortHeader field="volume" label="7d Vol" className="text-right hidden md:table-cell" />
                    <SortHeader field="backers" label="Backers" className="text-right hidden lg:table-cell" />
                    <th className="py-2 px-2 text-right text-[11px] uppercase tracking-[0.08em] text-muted-foreground/60 font-medium whitespace-nowrap hidden lg:table-cell">7d</th>
                    <th className="py-2 pl-2 text-right text-[11px] uppercase tracking-[0.08em] text-muted-foreground/60 font-medium w-32 whitespace-nowrap"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeaderboard.map((entry, i) => {
                    const pc = entry.priceChange24h ?? 0;
                    const myPos = positionByBuilderId.get(entry.builder.id);
                    return (
                      <tr
                        key={entry.builder.id}
                        className="border-b border-foreground/5 hover:bg-foreground/[0.02] transition-colors group"
                        data-testid={`row-market-builder-${entry.builder.id}`}
                      >
                        <td className="py-2.5 pr-1 text-xs text-muted-foreground/40" data-testid={`text-rank-${entry.builder.id}`}>{i + 1}</td>
                        <td className="py-2.5 pr-3">
                          <Link href={`/builder/${entry.builder.id}`} className="flex items-center gap-2.5 hover:text-primary/80 transition-colors" data-testid={`link-builder-profile-${entry.builder.id}`}>
                            {entry.builder.imageUrl ? (
                              <img src={entry.builder.imageUrl} alt="" className="h-8 w-8 rounded-full object-cover border border-foreground/5 shrink-0" />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                                {entry.builder.displayName.charAt(0)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-sm font-medium truncate">{entry.builder.displayName}</p>
                                {entry.builder.archetype && (
                                  <span
                                    className="hidden sm:inline-flex items-center gap-1 text-[9px] font-mono font-medium px-1.5 py-0.5 rounded-sm border shrink-0"
                                    style={{ color: ARCHETYPE_COLORS[entry.builder.archetype] ?? "#94a3b8", borderColor: `${ARCHETYPE_COLORS[entry.builder.archetype] ?? "#94a3b8"}30` }}
                                    data-testid={`badge-archetype-${entry.builder.id}`}
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: ARCHETYPE_COLORS[entry.builder.archetype] ?? "#94a3b8" }}
                                    />
                                    {entry.builder.archetype}
                                  </span>
                                )}
                                {entry.builder.domainTag && !entry.builder.archetype && (
                                  <span
                                    className="hidden sm:inline-flex items-center gap-1 text-[9px] font-mono font-medium px-1.5 py-0.5 rounded-sm border border-foreground/8 shrink-0"
                                    style={{ color: ARCHETYPE_COLORS[entry.builder.domainTag] ?? "#94a3b8" }}
                                    data-testid={`badge-domain-${entry.builder.id}`}
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: ARCHETYPE_COLORS[entry.builder.domainTag] ?? "#94a3b8" }}
                                    />
                                    {entry.builder.domainTag}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {entry.builder.twitterHandle && (
                                  <span className="text-[10px] text-muted-foreground/50">@{entry.builder.twitterHandle}</span>
                                )}
                                {entry.builder.rankPosition != null && (
                                  <span className="text-[9px] px-1 py-0.5 bg-blue-500/10 rounded text-blue-400 font-medium" data-testid={`badge-talent-${entry.builder.id}`}>
                                    #{entry.builder.rankPosition.toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </div>
                          </Link>
                        </td>
                        <td
                          className="py-2.5 px-2 text-right text-xs text-blue-400 tabular-nums whitespace-nowrap"
                          title={entry.builder.bqiEvidenceDimensions === 0 ? "BQI is withheld: no eligible source evidence is available." : `Evidence present in ${entry.builder.bqiEvidenceDimensions ?? "some"} of 5 BQI dimensions.`}
                        >
                          {entry.builder.bqiEvidenceDimensions === 0 ? "\u2014" : entry.builder.bqiScore ?? "\u2014"}
                        </td>
                        <td className="py-2.5 px-2 text-right text-xs text-violet-400 tabular-nums whitespace-nowrap" title="Talent Radar relative ranking">
                          {entry.builder.radarScore ?? "\u2014"}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <span className="text-primary font-semibold" data-testid={`text-market-score-${entry.builder.id}`}>
                            {entry.stats.normalizedScore.toFixed(1)}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right text-xs" data-testid={`text-market-price-${entry.builder.id}`}>{entry.stats.sharePrice.toFixed(4)}</td>
                        <td className="py-2.5 px-2 text-right hidden sm:table-cell">
                          <span className={`text-xs font-medium ${pc >= 0 ? "text-green-500" : "text-red-500"}`} data-testid={`text-price-change-${entry.builder.id}`}>
                            {pc >= 0 ? "+" : ""}{pc.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right text-xs hidden sm:table-cell" data-testid={`text-market-locked-${entry.builder.id}`}>{formatNum(entry.stats.totalScoutLocked)}</td>
                        <td className="py-2.5 px-2 text-right text-xs hidden md:table-cell" data-testid={`text-vol7d-${entry.builder.id}`}>{formatNum(entry.volume7d)}</td>
                        <td className="py-2.5 px-2 text-right text-xs hidden lg:table-cell" data-testid={`text-market-backers-${entry.builder.id}`}>{entry.stats.backersCount}</td>
                        <td className="py-2.5 px-2 text-right hidden lg:table-cell">
                          {entry.sparkline7d && entry.sparkline7d.length > 1 && (
                            <MiniSparkline data={entry.sparkline7d} color={entry.sparkline7d[entry.sparkline7d.length - 1] >= entry.sparkline7d[0] ? "#22c55e" : "#ef4444"} />
                          )}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => requireAuth(() => setLockTarget(entry))}
                              className="px-2 py-1 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 text-[10px] uppercase tracking-wider transition-colors inline-flex items-center gap-1 opacity-70 group-hover:opacity-100 cursor-pointer"
                              data-testid={`button-lock-${entry.builder.id}`}
                            >
                              Lock
                            </button>
                            {isAuthenticated && myPos && (
                              <button
                                onClick={() => requireAuth(() => setUnlockTarget(myPos))}
                                className="px-2 py-1 border border-amber-500/20 text-amber-400/80 hover:bg-amber-500/10 text-[10px] uppercase tracking-wider transition-colors inline-flex items-center gap-1 opacity-70 group-hover:opacity-100 cursor-pointer"
                                data-testid={`button-unlock-${entry.builder.id}`}
                              >
                                Unlock
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {leaderboardError && (
              <div className="text-center py-12" data-testid="error-leaderboard">
                <XCircle className="h-8 w-8 mx-auto text-red-400/40 mb-3" />
                <p className="font-mono text-sm text-red-400/60">Failed to load market data</p>
                <p className="font-mono text-xs text-muted-foreground/40 mt-1">Please try again later</p>
              </div>
            )}

            {!leaderboardError && filteredLeaderboard.length === 0 && (
              <div className="text-center py-16">
                <BarChart3 className="h-12 w-12 mx-auto text-muted-foreground/20 mb-4" />
                <p className="font-mono text-sm text-muted-foreground/60">No builders in the market yet</p>
                <p className="font-mono text-xs text-muted-foreground/40 mt-1">Search for a builder and lock SCOUT to get started</p>
              </div>
            )}

            {discoverBuilders.length > 0 && (
              <div className="space-y-3 mt-6">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-primary" />
                  <p className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground/60">
                    Undiscovered — be the first to back them
                  </p>
                </div>
                <div className="space-y-2">
                  {discoverBuilders.map(entry => (
                    <div
                      key={entry.builder.id}
                      className={`${CHART_BG} p-4 flex items-center justify-between gap-4`}
                      data-testid={`discover-builder-${entry.builder.id}`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Link href={`/builder/${entry.builder.id}`} data-testid={`link-discover-avatar-${entry.builder.id}`}>
                          {entry.builder.imageUrl ? (
                            <img src={entry.builder.imageUrl} alt="" className="h-10 w-10 rounded-full object-cover hover:ring-2 hover:ring-primary/50 transition-all" />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center font-mono text-sm font-bold text-primary hover:ring-2 hover:ring-primary/50 transition-all">
                              {entry.builder.displayName.charAt(0)}
                            </div>
                          )}
                        </Link>
                        <div className="min-w-0">
                          <Link href={`/builder/${entry.builder.id}`}>
                            <p className="font-mono text-sm font-medium truncate hover:text-primary transition-colors" data-testid={`text-discover-name-${entry.builder.id}`}>
                              {entry.builder.displayName}
                            </p>
                          </Link>
                          <div className="flex items-center gap-2 mt-0.5">
                            {entry.builder.mainRole && (
                              <span className="font-mono text-[10px] text-muted-foreground/50 truncate">{entry.builder.mainRole}</span>
                            )}
                            {entry.archetype && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded">{entry.archetype}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <p className="font-mono text-xs text-muted-foreground/50">BQI</p>
                          <p className="font-mono text-sm font-semibold text-blue-400" data-testid={`text-discover-bqi-${entry.builder.id}`}>{entry.bqiScore ?? "\u2014"}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-xs text-muted-foreground/50">Radar</p>
                          <p className="font-mono text-sm font-semibold text-violet-400" data-testid={`text-discover-radar-${entry.builder.id}`}>{entry.radarScore ?? "\u2014"}</p>
                        </div>
                        <button
                          onClick={() => requireAuth(() => {
                            const fakeEntry: LeaderboardEntry = {
                              stats: { id: 0, builderId: entry.builder.id, totalScoutLocked: 0, totalShares: 0, sharePrice: 1, normalizedScore: 0, backersCount: 0 },
                              builder: {
                                ...entry.builder,
                                bqiScore: entry.bqiScore,
                                radarScore: entry.radarScore,
                                domainTag: null,
                                archetype: entry.archetype,
                                rankPosition: null,
                              },
                              priceChange24h: 0,
                              sparkline7d: [],
                              scoreHistory7d: [],
                              talentScore: entry.builder.score ?? 0,
                              marketCap: 0,
                              volume7d: 0,
                              builderFeeEarned: 0,
                            };
                            setLockTarget(fakeEntry);
                          })}
                          className="px-3 py-1.5 bg-primary/10 text-primary font-mono text-xs rounded hover:bg-primary/20 transition-colors flex items-center gap-1 cursor-pointer"
                          data-testid={`btn-discover-lock-${entry.builder.id}`}
                        >
                          <Lock className="h-3 w-3" /> Lock
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "positions" && (
          <div className="space-y-6">
            {!isConnected ? (
              <div className="text-center py-16">
                <Wallet className="h-12 w-12 mx-auto text-muted-foreground/20 mb-4" />
                <p className="font-mono text-sm text-muted-foreground/60">Connect your wallet to view positions</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-4">
                  <StatCard label="Portfolio Value" value={`${formatNum(totalPortfolioValue)} SCOUT`} icon={Wallet} />
                  <StatCard
                    label="Total P&L"
                    value={`${totalPnl >= 0 ? "+" : ""}${formatNum(totalPnl)} SCOUT`}
                    icon={totalPnl >= 0 ? TrendingUp : TrendingDown}
                  />
                  <StatCard label="Positions" value={String(positions.length)} icon={Target} />
                </div>

                <div className="space-y-4">
                  {positions.map(pos => (
                    <div key={pos.position.id} className={`${CHART_BG} p-4`} data-testid={`card-position-${pos.position.id}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Link href={`/builder/${pos.builder.id}`} data-testid={`link-position-avatar-${pos.builder.id}`}>
                            {pos.builder.imageUrl ? (
                              <img src={pos.builder.imageUrl} alt="" className="h-10 w-10 rounded-full object-cover border border-foreground/5 hover:ring-2 hover:ring-primary/50 transition-all" />
                            ) : (
                              <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center font-mono text-sm font-bold text-primary hover:ring-2 hover:ring-primary/50 transition-all">{pos.builder.displayName.charAt(0)}</div>
                            )}
                          </Link>
                          <div>
                            <Link href={`/builder/${pos.builder.id}`} className="font-mono text-sm font-medium hover:text-primary/80 transition-colors" data-testid={`link-position-name-${pos.builder.id}`}>{pos.builder.displayName}</Link>
                            <p className="font-mono text-[10px] text-muted-foreground/50">{pos.position.shares.toFixed(2)} conviction units</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-sm font-semibold">{pos.currentValue.toFixed(2)} SCOUT</p>
                          <p className={`font-mono text-xs font-medium ${pos.pnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                            {pos.pnl >= 0 ? "+" : ""}{pos.pnl.toFixed(2)} ({pos.pnlPercent.toFixed(1)}%)
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t border-foreground/5">
                        <div>
                          <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Entry Price</p>
                          <p className="font-mono text-xs">{pos.position.avgEntryPrice.toFixed(4)}</p>
                        </div>
                        <div>
                          <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Current Price</p>
                          <p className="font-mono text-xs">{pos.currentPrice.toFixed(4)}</p>
                        </div>
                        <div>
                          <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Invested</p>
                          <p className="font-mono text-xs">{pos.position.totalScoutLocked.toFixed(2)} SCOUT</p>
                        </div>
                      </div>
                      <button
                        onClick={() => setUnlockTarget(pos)}
                        className="w-full mt-3 py-2 bg-amber-600/10 hover:bg-amber-600/20 text-amber-500 font-mono text-xs rounded transition-colors flex items-center justify-center gap-1.5"
                        data-testid={`button-unlock-${pos.position.id}`}
                      >
                        <Unlock className="h-3 w-3" />
                        Unlock Position
                      </button>
                    </div>
                  ))}

                  {positions.length === 0 && (
                    <div className="text-center py-16">
                      <Target className="h-12 w-12 mx-auto text-muted-foreground/20 mb-4" />
                      <p className="font-mono text-sm text-muted-foreground/60">No positions yet</p>
                      <p className="font-mono text-xs text-muted-foreground/40 mt-1">Go to the Market tab to lock SCOUT on builders</p>
                    </div>
                  )}
                </div>

                <div className={`${CHART_BG} p-4`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-blue-500" />
                      <p className="font-mono text-xs uppercase tracking-wide font-medium">Deposit & Withdrawal History</p>
                    </div>
                    {transactions.length > 3 && (
                      <button
                        onClick={() => setShowTxHistory(!showTxHistory)}
                        className="font-mono text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                        data-testid="button-toggle-tx-history"
                      >
                        {showTxHistory ? "Show less" : `Show all (${transactions.length})`}
                        {showTxHistory ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </button>
                    )}
                  </div>
                  {transactions.length > 0 ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-5 gap-2 font-mono text-[10px] text-muted-foreground/50 uppercase pb-2 border-b border-foreground/5">
                        <span>Type</span>
                        <span className="text-right">Amount</span>
                        <span>Status</span>
                        <span>Date</span>
                        <span className="text-right">Tx</span>
                      </div>
                      {(showTxHistory ? transactions : transactions.slice(0, 3)).map(tx => (
                        <div key={tx.id} className="grid grid-cols-5 gap-2 items-center py-1.5" data-testid={`row-transaction-${tx.id}`}>
                          <span className={`font-mono text-xs font-medium ${tx.type === "deposit" ? "text-primary" : "text-amber-500"}`}>
                            {tx.type === "deposit" ? "↓ Deposit" : "↑ Withdraw"}
                          </span>
                          <span className="font-mono text-xs text-right">{formatNum(tx.amount)} SCOUT</span>
                          <TransactionStatusBadge status={tx.status} />
                          <span className="font-mono text-[10px] text-muted-foreground/60">{formatDate(tx.createdAt)}</span>
                          <span className="text-right">
                            {tx.txHash ? (
                              <a
                                href={`https://basescan.org/tx/${tx.txHash}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-[10px] text-blue-400 hover:underline inline-flex items-center gap-0.5"
                                data-testid={`link-tx-${tx.id}`}
                              >
                                {tx.txHash.slice(0, 8)}… <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : (
                              <span className="font-mono text-[10px] text-muted-foreground/30">—</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="font-mono text-xs text-muted-foreground/40 text-center py-6">No deposit or withdrawal history yet</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "scouts" && (
          <div className="space-y-6">
            <div className={`${CHART_BG} p-4`}>
              <div className="flex items-center gap-2 mb-4">
                <Trophy className="h-4 w-4 text-amber-500" />
                <p className="font-mono text-xs uppercase tracking-wide font-medium flex items-center gap-1.5">Top Scouts by P&L <InfoTip text="Scouts ranked by total profit or loss across all their builder positions." /></p>
              </div>
              {topScouts.length > 0 ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-2 font-mono text-[10px] text-muted-foreground/50 uppercase pb-2 border-b border-foreground/5">
                    <span>Rank</span>
                    <span className="text-right">Total P&L</span>
                    <span className="text-right">Portfolio</span>
                    <span className="text-right">Positions</span>
                  </div>
                  {topScouts.map((scout, i) => (
                    <div key={scout.userId} className="grid grid-cols-4 gap-2 items-center py-1.5" data-testid={`row-top-scout-${i}`}>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground/40">#{i + 1}</span>
                        <span className="font-mono text-xs truncate">{scout.userId.slice(0, 8)}...</span>
                      </div>
                      <span className={`font-mono text-xs text-right font-medium ${scout.totalPnl >= 0 ? "text-green-500" : "text-red-500"}`}>
                        {scout.totalPnl >= 0 ? "+" : ""}{scout.totalPnl.toFixed(2)}
                      </span>
                      <span className="font-mono text-xs text-right">{formatNum(scout.totalValue)}</span>
                      <span className="font-mono text-xs text-right">{scout.totalPositions}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-mono text-xs text-muted-foreground/40 text-center py-8">No scout activity yet</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "ecosystem" && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Flame className="h-4 w-4 text-primary" />
                <p className="font-mono text-xs uppercase tracking-wide font-medium flex items-center gap-1.5">Conviction Heat Map <InfoTip text="Visual density of SCOUT locked per builder — brighter cells mean more conviction." /></p>
              </div>
              <div className={`${CHART_BG} p-4`}>
                <HeatMapGrid leaderboard={leaderboard} />
              </div>
            </div>

            <ScoutFlowView overview={overview} />

            {leaderboardLoading ? (
              <div className={`${CHART_BG} p-4`} data-testid="chart-score-distribution-loading">
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  <p className="font-mono text-xs uppercase tracking-wide font-medium">Score Distribution</p>
                </div>
                <div className="h-48 flex items-center justify-center">
                  <div className="space-y-2 w-full">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-6 bg-muted/20 animate-pulse rounded" style={{ width: `${40 + Math.random() * 50}%` }} />
                    ))}
                  </div>
                </div>
              </div>
            ) : leaderboard.length === 0 ? (
              <div className={`${CHART_BG} p-4`} data-testid="chart-score-distribution-empty">
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  <p className="font-mono text-xs uppercase tracking-wide font-medium">Score Distribution</p>
                </div>
                <div className="py-8 text-center">
                  <BarChart3 className="h-8 w-8 mx-auto text-muted-foreground/20 mb-2" />
                  <p className="font-mono text-xs text-muted-foreground/40">No builder data available yet</p>
                </div>
              </div>
            ) : (() => {
              const scoreBuckets = [
                { range: "0-10", min: 0, max: 10 },
                { range: "10-20", min: 10, max: 20 },
                { range: "20-30", min: 20, max: 30 },
                { range: "30-40", min: 30, max: 40 },
                { range: "40-50", min: 40, max: 50 },
                { range: "50-60", min: 50, max: 60 },
                { range: "60-70", min: 60, max: 70 },
                { range: "70-80", min: 70, max: 80 },
                { range: "80-90", min: 80, max: 90 },
                { range: "90-100", min: 90, max: 101 },
              ];
              const distData = scoreBuckets.map(b => ({
                range: b.range,
                count: leaderboard.filter(e => e.stats.normalizedScore >= b.min && e.stats.normalizedScore < b.max).length,
              })).filter(d => d.count > 0 || scoreBuckets.indexOf(scoreBuckets.find(b => b.range === d.range)!) < 5);

              return (
                <div className={`${CHART_BG} p-4`} data-testid="chart-score-distribution">
                  <div className="flex items-center gap-2 mb-3">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    <p className="font-mono text-xs uppercase tracking-wide font-medium">Score Distribution</p>
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground/50 mb-3">How builder market scores are spread across the ecosystem</p>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={distData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="range" tick={{ fontSize: 10, fontFamily: "monospace" }} />
                        <YAxis tick={{ fontSize: 10, fontFamily: "monospace" }} allowDecimals={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="count" fill={PRIMARY_HEX} name="Builders" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })()}

            {leaderboardLoading ? (
              <div className={`${CHART_BG} p-4`} data-testid="chart-archetype-loading">
                <div className="flex items-center gap-2 mb-3">
                  <Users className="h-4 w-4 text-purple-500" />
                  <p className="font-mono text-xs uppercase tracking-wide font-medium">Archetype Breakdown</p>
                </div>
                <div className="flex items-center gap-6">
                  <div className="h-48 w-48 shrink-0 flex items-center justify-center">
                    <div className="h-36 w-36 rounded-full bg-muted/20 animate-pulse" />
                  </div>
                  <div className="space-y-3 flex-1">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-4 bg-muted/20 animate-pulse rounded" style={{ width: `${60 + i * 10}%` }} />
                    ))}
                  </div>
                </div>
              </div>
            ) : leaderboard.length === 0 ? (
              <div className={`${CHART_BG} p-4`} data-testid="chart-archetype-empty">
                <div className="flex items-center gap-2 mb-3">
                  <Users className="h-4 w-4 text-purple-500" />
                  <p className="font-mono text-xs uppercase tracking-wide font-medium">Archetype Breakdown</p>
                </div>
                <div className="py-8 text-center">
                  <Users className="h-8 w-8 mx-auto text-muted-foreground/20 mb-2" />
                  <p className="font-mono text-xs text-muted-foreground/40">No builders in the ecosystem yet</p>
                </div>
              </div>
            ) : (() => {
              const roleMap: Record<string, string> = {
                "founder_ceo": "Full Stack",
                "developer": "Code-First",
                "marketing": "Social Builder",
                "defi_specialist": "Onchain Native",
              };
              const archetypeCounts: Record<string, number> = {};
              leaderboard.forEach(e => {
                const archetype = e.builder.mainRole
                  ? (roleMap[e.builder.mainRole] || "Emerging")
                  : "Emerging";
                archetypeCounts[archetype] = (archetypeCounts[archetype] || 0) + 1;
              });
              const ARCHETYPE_COLORS_MAP: Record<string, string> = {
                "Full Stack": PRIMARY_HEX,
                "Code-First": "#3b82f6",
                "Social Builder": "#f59e0b",
                "Onchain Native": "#8b5cf6",
                "Emerging": "#6b7280",
              };
              const pieData = Object.entries(archetypeCounts).map(([name, value]) => ({
                name,
                value,
                color: ARCHETYPE_COLORS_MAP[name] || "#6b7280",
              }));

              if (pieData.length === 0) return null;

              return (
                <div className={`${CHART_BG} p-4`} data-testid="chart-archetype-breakdown">
                  <div className="flex items-center gap-2 mb-3">
                    <Users className="h-4 w-4 text-purple-500" />
                    <p className="font-mono text-xs uppercase tracking-wide font-medium">Archetype Breakdown</p>
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground/50 mb-3">Builder classification by role and credentials</p>
                  <div className="flex items-center gap-6">
                    <div className="h-48 w-48 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={40}
                            outerRadius={70}
                            paddingAngle={2}
                            dataKey="value"
                            nameKey="name"
                          >
                            {pieData.map((entry, i) => (
                              <Cell key={i} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip content={<CustomTooltip />} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2 flex-1">
                      {pieData.map(d => (
                        <div key={d.name} className="flex items-center justify-between" data-testid={`archetype-${d.name.toLowerCase().replace(/\s/g, "-")}`}>
                          <div className="flex items-center gap-2">
                            <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                            <span className="font-mono text-xs">{d.name}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs font-medium">{d.value}</span>
                            <span className="font-mono text-[10px] text-muted-foreground/50">{((d.value / leaderboard.length) * 100).toFixed(0)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className={`${CHART_BG} p-4`} data-testid="chart-growth-trends">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="h-4 w-4 text-blue-500" />
                <p className="font-mono text-xs uppercase tracking-wide font-medium">Growth Trends</p>
              </div>
              <p className="font-mono text-[10px] text-muted-foreground/50 mb-3">Ecosystem metrics over time — SCOUT locked, active builders, avg score</p>
              {ecosystemLoading ? (
                <div className="h-56 flex items-center justify-center">
                  <div className="space-y-2 w-full">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-8 bg-muted/20 animate-pulse rounded" style={{ width: `${70 + Math.random() * 25}%` }} />
                    ))}
                  </div>
                </div>
              ) : ecosystemSnapshots.length >= 2 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="border border-foreground/5 p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wide text-primary whitespace-nowrap mb-2">SCOUT locked · √ scale</p>
                    <div className="h-44">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={ecosystemSnapshots.map(s => ({ ...s, date: s.date.slice(5) }))} margin={{ top: 5, right: 8, bottom: 2, left: -12 }}>
                          <defs>
                            <linearGradient id="gradLocked" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={PRIMARY_HEX} stopOpacity={0.3} />
                              <stop offset="95%" stopColor={PRIMARY_HEX} stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={18} tick={{ fontSize: 10, fontFamily: "monospace" }} />
                          <YAxis scale="sqrt" domain={[0, "auto"]} tickFormatter={(value) => formatNum(Number(value))} width={52} tick={{ fontSize: 10, fontFamily: "monospace" }} />
                          <Tooltip content={<CustomTooltip />} />
                          <Area type="monotone" dataKey="totalLocked" name="SCOUT locked" stroke={PRIMARY_HEX} fill="url(#gradLocked)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <div className="border border-foreground/5 p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wide text-blue-400 whitespace-nowrap mb-2">Average BQI · 0–100</p>
                    <div className="h-44">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={ecosystemSnapshots.map(s => ({ ...s, date: s.date.slice(5) }))} margin={{ top: 5, right: 8, bottom: 2, left: -12 }}>
                          <defs>
                            <linearGradient id="gradScore" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={18} tick={{ fontSize: 10, fontFamily: "monospace" }} />
                          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={40} tick={{ fontSize: 10, fontFamily: "monospace" }} />
                          <Tooltip content={<CustomTooltip />} />
                          <Area type="monotone" dataKey="avgScore" name="Average BQI" stroke="#3b82f6" fill="url(#gradScore)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <div className="border border-foreground/5 p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wide text-amber-400 whitespace-nowrap mb-2">Builders tracked</p>
                    <div className="h-44">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={ecosystemSnapshots.map(s => ({ ...s, date: s.date.slice(5) }))} margin={{ top: 5, right: 8, bottom: 2, left: -12 }}>
                          <defs>
                            <linearGradient id="gradBuilders" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={18} tick={{ fontSize: 10, fontFamily: "monospace" }} />
                          <YAxis domain={[0, "auto"]} allowDecimals={false} width={40} tick={{ fontSize: 10, fontFamily: "monospace" }} />
                          <Tooltip content={<CustomTooltip />} />
                          <Area type="monotone" dataKey="activeBuilders" name="Builders tracked" stroke="#f59e0b" fill="url(#gradBuilders)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center">
                  <TrendingUp className="h-8 w-8 mx-auto text-muted-foreground/20 mb-2" />
                  <p className="font-mono text-xs text-muted-foreground/40">Collecting ecosystem data — trends will appear after a few snapshots</p>
                </div>
              )}
              {ecosystemSnapshots.length >= 2 && (
                <p className="font-mono text-[9px] text-muted-foreground/40 mt-2">Locked SCOUT uses a square-root axis to keep large and small changes legible; hover for exact values. BQI remains on its fixed 0–100 scale.</p>
              )}
              {overview && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                  <div className="border border-foreground/5 p-3" data-testid="stat-eco-builders">
                    <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Builders</p>
                    <p className="font-mono text-lg font-semibold">{overview.totalBuilders}</p>
                  </div>
                  <div className="border border-foreground/5 p-3" data-testid="stat-eco-locked">
                    <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Total Locked</p>
                    <p className="font-mono text-lg font-semibold">{formatNum(overview.totalScoutLocked)}</p>
                  </div>
                  <div className="border border-foreground/5 p-3" data-testid="stat-eco-positions">
                    <p className="font-mono text-[10px] text-muted-foreground/50 uppercase">Positions</p>
                    <p className="font-mono text-lg font-semibold">{overview.totalPositions}</p>
                  </div>
                  <div className="border border-foreground/5 p-3" data-testid="stat-eco-burned">
                    <p className="font-mono text-[10px] text-muted-foreground/50 uppercase flex items-center gap-1.5">Burned <InfoTip text="SCOUT permanently removed from supply via unlock fees." /></p>
                    <p className="font-mono text-lg font-semibold">{formatNum(overview.totalBurned)}</p>
                  </div>
                </div>
              )}
            </div>

            {leaderboardLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="section-top-movers-loading">
                {[0, 1].map(i => (
                  <div key={i} className={`${CHART_BG} p-4`}>
                    <div className="flex items-center gap-2 mb-3">
                      {i === 0 ? <ArrowUpRight className="h-4 w-4 text-green-500" /> : <ArrowDownRight className="h-4 w-4 text-red-500" />}
                      <p className="font-mono text-xs uppercase tracking-wide font-medium">{i === 0 ? "Top Gainers (7d)" : "Top Decliners (7d)"}</p>
                    </div>
                    <div className="space-y-3">
                      {Array.from({ length: 3 }).map((_, j) => (
                        <div key={j} className="h-6 bg-muted/20 animate-pulse rounded" />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="section-top-movers-empty">
                <div className={`${CHART_BG} p-4`}>
                  <div className="flex items-center gap-2 mb-3">
                    <ArrowUpRight className="h-4 w-4 text-green-500" />
                    <p className="font-mono text-xs uppercase tracking-wide font-medium">Top Gainers (7d)</p>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground/40 py-4">No data available yet</p>
                </div>
                <div className={`${CHART_BG} p-4`}>
                  <div className="flex items-center gap-2 mb-3">
                    <ArrowDownRight className="h-4 w-4 text-red-500" />
                    <p className="font-mono text-xs uppercase tracking-wide font-medium">Top Decliners (7d)</p>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground/40 py-4">No data available yet</p>
                </div>
              </div>
            ) : (() => {
              const withChange = leaderboard
                .filter(e => e.scoreHistory7d && e.scoreHistory7d.length >= 2)
                .map(e => {
                  const hist = e.scoreHistory7d;
                  const first = hist[0] || 1;
                  const last = hist[hist.length - 1] || 1;
                  const changePct = first > 0 ? ((last - first) / first) * 100 : 0;
                  return { ...e, changePct };
                })
                .filter(e => Math.abs(e.changePct) > 0.01);

              const gainers = withChange.filter(e => e.changePct > 0).sort((a, b) => b.changePct - a.changePct).slice(0, 5);
              const losers = withChange.filter(e => e.changePct < 0).sort((a, b) => a.changePct - b.changePct).slice(0, 5);

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="section-top-movers">
                  <div className={`${CHART_BG} p-4`}>
                    <div className="flex items-center gap-2 mb-3">
                      <ArrowUpRight className="h-4 w-4 text-green-500" />
                      <p className="font-mono text-xs uppercase tracking-wide font-medium">Top Gainers (7d)</p>
                    </div>
                    {gainers.length === 0 ? (
                      <p className="font-mono text-xs text-muted-foreground/40 py-4">No gainers this week</p>
                    ) : (
                      <div className="space-y-2">
                        {gainers.map(e => (
                          <div key={e.builder.id} className="flex items-center justify-between" data-testid={`mover-gainer-${e.builder.id}`}>
                            <div className="flex items-center gap-2 min-w-0">
                              {e.builder.imageUrl ? (
                                <img src={e.builder.imageUrl} alt="" className="h-6 w-6 object-cover bg-muted shrink-0" />
                              ) : (
                                <div className="h-6 w-6 bg-muted shrink-0" />
                              )}
                              <span className="font-mono text-xs truncate">{e.builder.displayName}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <MiniSparkline data={e.scoreHistory7d} color={PRIMARY_HEX} />
                              <span className="font-mono text-xs font-medium text-green-500">+{e.changePct.toFixed(1)}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className={`${CHART_BG} p-4`}>
                    <div className="flex items-center gap-2 mb-3">
                      <ArrowDownRight className="h-4 w-4 text-red-500" />
                      <p className="font-mono text-xs uppercase tracking-wide font-medium">Top Decliners (7d)</p>
                    </div>
                    {losers.length === 0 ? (
                      <p className="font-mono text-xs text-muted-foreground/40 py-4">No decliners this week</p>
                    ) : (
                      <div className="space-y-2">
                        {losers.map(e => (
                          <div key={e.builder.id} className="flex items-center justify-between" data-testid={`mover-loser-${e.builder.id}`}>
                            <div className="flex items-center gap-2 min-w-0">
                              {e.builder.imageUrl ? (
                                <img src={e.builder.imageUrl} alt="" className="h-6 w-6 object-cover bg-muted shrink-0" />
                              ) : (
                                <div className="h-6 w-6 bg-muted shrink-0" />
                              )}
                              <span className="font-mono text-xs truncate">{e.builder.displayName}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <MiniSparkline data={e.scoreHistory7d} color="#ef4444" />
                              <span className="font-mono text-xs font-medium text-red-500">{e.changePct.toFixed(1)}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {builderEarnings.length > 0 && (
              <div className={`${CHART_BG} p-4`}>
                <div className="flex items-center gap-2 mb-3">
                  <Wallet className="h-4 w-4 text-amber-500" />
                  <p className="font-mono text-xs uppercase tracking-wide font-medium flex items-center gap-1.5">Builder Fee Earnings <InfoTip text="1% of every lock is paid to the builder — this tracks all fees distributed." /></p>
                </div>
                <p className="font-mono text-[10px] text-muted-foreground/50 mb-3">1% of every lock goes directly to the builder</p>
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-2 font-mono text-[10px] text-muted-foreground/50 uppercase pb-2 border-b border-foreground/5">
                    <span>Builder</span>
                    <span className="text-right">Total Fees</span>
                    <span className="text-right">Locks</span>
                    <span className="text-right">Avg Fee</span>
                  </div>
                  {builderEarnings.map((e) => {
                    const builder = leaderboard.find(l => l.builder.id === e.builderId);
                    return (
                      <div key={e.builderId} className="grid grid-cols-4 gap-2 items-center py-1.5" data-testid={`row-builder-earnings-${e.builderId}`}>
                        <span className="font-mono text-xs truncate">{builder?.builder.displayName || `Builder #${e.builderId}`}</span>
                        <span className="font-mono text-xs text-right font-medium text-amber-500">{formatNum(e.totalFees)} SCOUT</span>
                        <span className="font-mono text-xs text-right">{e.transactionCount}</span>
                        <span className="font-mono text-xs text-right text-muted-foreground/60">{(e.totalFees / e.transactionCount).toFixed(2)}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 pt-3 border-t border-foreground/5 flex justify-between font-mono text-xs">
                  <span className="text-muted-foreground/60">Total distributed</span>
                  <span className="font-medium text-amber-500">{formatNum(builderEarnings.reduce((s, e) => s + e.totalFees, 0))} SCOUT</span>
                </div>
              </div>
            )}

            <DivergenceTable leaderboard={leaderboard} />

            {leaderboard.length > 0 && (
              <div className={`${CHART_BG} p-4`}>
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="h-4 w-4 text-blue-500" />
                  <p className="font-mono text-xs uppercase tracking-wide font-medium flex items-center gap-1.5">Global Pool Allocation <InfoTip text="How the total SCOUT pool is distributed across builders." /></p>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={leaderboard.slice(0, 15).map(e => ({
                      name: e.builder.displayName.slice(0, 12),
                      locked: e.stats.totalScoutLocked,
                      score: e.stats.normalizedScore,
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fontFamily: "monospace" }} />
                      <YAxis tick={{ fontSize: 10, fontFamily: "monospace" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="locked" fill={PRIMARY_HEX} name="Conviction Allocation (SCOUT)" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {selectedBuilder && scoreChartData.length > 0 && (
              <div className={`${CHART_BG} p-4`}>
                <div className="flex items-center justify-between mb-3">
                  <p className="font-mono text-xs uppercase tracking-wide font-medium">Score History</p>
                  <button onClick={() => setSelectedBuilder(null)} className="font-mono text-xs text-muted-foreground hover:text-foreground">Close</button>
                </div>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={scoreChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="time" interval="preserveStartEnd" minTickGap={20} tick={{ fontSize: 9, fontFamily: "monospace" }} />
                      <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 9, fontFamily: "monospace" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="score" stroke={PRIMARY_HEX} fill={PRIMARY_HEX} fillOpacity={0.1} name="Market Score" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {selectedBuilder && radarData.length > 0 && (
              <div className={`${CHART_BG} p-4`}>
                <p className="font-mono text-xs uppercase tracking-wide font-medium mb-3 flex items-center gap-1.5">Market vs Machine <InfoTip text="Radar comparison of market conviction vs algorithm-based quality metrics." /></p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData}>
                      <PolarGrid stroke="rgba(255,255,255,0.1)" />
                      <PolarAngleAxis dataKey="axis" tick={{ fontSize: 10, fontFamily: "monospace" }} />
                      <PolarRadiusAxis tick={{ fontSize: 9, fontFamily: "monospace" }} />
                      <Radar name="Market" dataKey="market" stroke={PRIMARY_HEX} fill={PRIMARY_HEX} fillOpacity={0.2} />
                      <Radar name="BQI" dataKey="bqi" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.1} />
                      <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace" }} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {leaderboard.length > 0 && !selectedBuilder && (
              <div className={`${CHART_BG} p-4`}>
                <p className="font-mono text-xs text-muted-foreground/50 mb-3">Select a builder to view detailed charts:</p>
                <div className="flex flex-wrap gap-2">
                  {leaderboard.slice(0, 10).map(e => (
                    <button
                      key={e.builder.id}
                      onClick={() => setSelectedBuilder(e.builder.id)}
                      className="px-3 py-1.5 bg-foreground/5 border border-foreground/5 rounded font-mono text-xs hover:bg-foreground/10 transition-colors"
                      data-testid={`button-select-builder-${e.builder.id}`}
                    >
                      {e.builder.displayName}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <PublicFooter />

      <LockDialog
        builder={lockTarget}
        availableBalance={balance?.balance ?? 0}
        open={!!lockTarget}
        onOpenChange={(next) => {
          if (!next) {
            setLockTarget(null);
            lockMutation.reset();
          }
        }}
        onLock={(id, amt) => lockMutation.mutate({ builderId: id, amount: amt })}
        isPending={lockMutation.isPending}
        isSuccess={lockMutation.isSuccess}
        error={lockMutation.isError ? ((lockMutation.error instanceof Error ? lockMutation.error.message : "Lock failed")) : null}
      />
      <UnlockDialog
        position={unlockTarget}
        open={!!unlockTarget}
        onOpenChange={(next) => {
          if (!next) {
            setUnlockTarget(null);
            unlockMutation.reset();
          }
        }}
        onUnlock={(id, shares) => unlockMutation.mutate({ builderId: id, shares })}
        isPending={unlockMutation.isPending}
        isSuccess={unlockMutation.isSuccess}
        error={unlockMutation.isError ? ((unlockMutation.error instanceof Error ? unlockMutation.error.message : "Unlock failed")) : null}
      />
      {showDeposit && marketConfig && <DepositDialog onClose={() => setShowDeposit(false)} config={marketConfig} />}
      {showWithdraw && balance && <WithdrawDialog onClose={() => setShowWithdraw(false)} balance={balance} />}
    </div>
  );
}
