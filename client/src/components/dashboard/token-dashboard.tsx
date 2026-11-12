import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip, Legend, AreaChart, Area,
} from "recharts";
import {
  ExternalLink, TrendingUp, TrendingDown, Activity, Loader2, DollarSign,
  BarChart3, Coins, Copy, MoreVertical, Pencil, Trash2, ArrowUpRight,
} from "lucide-react";
import { formatUsd, formatPrice } from "@/lib/utils";
import { smoothPath, smoothFillPath } from "@/lib/dashboard-utils";
import { PriceChange, HealthBadge, SkeletonRow } from "@/components/dashboard/shared";
import { TradeDialog } from "@/components/dashboard/trade-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import type { Scout } from "@shared/schema";
import { EditScoutForm } from "@/components/dashboard/edit-scout-form";

interface TokenData {
  scoutId: number;
  project: string;
  ticker: string | null;
  tokenAddress: string;
  author: string;
  pair: {
    chainId: string;
    dexId: string;
    pairAddress: string;
    url: string;
    baseToken: { address: string; name: string; symbol: string };
    priceUsd: string | null;
    volume: { h1: number | null; h6: number | null; h24: number | null };
    priceChange: { h1: number | null; h6: number | null; h24: number | null };
    liquidity: { usd: number | null };
    fdv: number | null;
    marketCap: number | null;
    txns: { h1: { buys: number; sells: number }; h24: { buys: number; sells: number } };
  } | null;
}

interface ScoutTokenData {
  tokenAddress: string;
  poolWallet: string;
  price: string | null;
  marketCap: number | null;
  fdv: number | null;
  priceChange: { h1: number | null; h6: number | null; h24: number | null } | null;
  txns: { h1: { buys: number; sells: number }; h24: { buys: number; sells: number } } | null;
  totalVolume: { h1: number; h6: number; h24: number };
  totalLiquidity: number;
  pairCount: number;
  pairs: Array<{
    pairAddress: string;
    url: string;
    baseToken: { address: string; name: string; symbol: string };
    quoteToken: { address: string; name: string; symbol: string };
    priceUsd: string | null;
    volume: { h1: number | null; h6: number | null; h24: number | null };
    priceChange: { h1: number | null; h6: number | null; h24: number | null };
    liquidity: { usd: number | null };
    txns: { h1: { buys: number; sells: number }; h24: { buys: number; sells: number } };
    marketCap: number | null;
    capitalEfficiency: number | null;
  }>;
}

interface PortfolioItem {
  id: number;
  name: string;
  ticker: string;
  tokenAddress: string;
  author: string;
  graduatedAt: string | null;
  pair: {
    priceUsd: string | null;
    volume: { h24: number | null };
    priceChange: { h24: number | null };
    liquidity: { usd: number | null };
    url: string;
  } | null;
  scoutChange24h: number | null;
}

export interface SnapshotPoint {
  id: number;
  tokenAddress: string;
  symbol: string | null;
  priceUsd: string | null;
  marketCap: number | null;
  volume24h: number | null;
  liquidity: number | null;
  priceChange24h: number | null;
  snapshotAt: string;
}

interface AnalyticsData {
  liquidityDepth: number | null;
  volumeLiquidityRatio: number | null;
  buyPressure: { h1: number | null; h24: number | null };
  hhi: number;
  concentrationRisk: string;
  poolDominance: Array<{ pair: string; quote: string; share: number; liquidity: number; volume24h: number; volumeShare: number; capitalEfficiency: number | null }>;
  mcLiquidityRatio: number | null;
  partnerAnalytics: Array<{
    partnerToken: { symbol: string; address: string; name: string };
    pairLabel: string;
    price: string | null;
    volume24h: number;
    liquidity: number;
    priceChange24h: number | null;
    buys24h: number;
    sells24h: number;
    poolShare: number;
    volumeShare: number;
    liquidityDepth: number | null;
    priceImpact100: number | null;
    priceImpact1000: number | null;
    scoutPriceChange24h: number | null;
    correlationDirection: string | null;
  }>;
  aggregateByQuote: Array<{
    quote: string;
    poolCount: number;
    totalLiquidity: number;
    totalVolume24h: number;
    liquidityShare: number;
    volumeShare: number;
  }>;
}

interface HistoricalAnalytics {
  vwap: number | null;
  volatility: number | null;
  priceVsVwap: number | null;
  currentPrice: number | null;
  snapshotCount: number;
  rsi: number | null;
  maxDrawdown: number | null;
  sharpeRatio: number | null;
  tokenVelocity: number | null;
  builderBetas: Array<{ name: string; ticker: string; beta: number | null; tokenAddress: string }>;
  macd: { timestamps: string[]; line: number[]; signal: number[]; histogram: number[] } | null;
  volumeProfile: Array<{ priceLevel: number; volume: number }> | null;
  comparativePerformance: { timestamps: string[]; scoutIndexed: number[]; ethIndexed: number[] } | null;
}

interface ValuationsData {
  treasury: {
    totalValue: number;
    composition: Array<{
      pool: string; quote: string; liquidity: number; scoutSideValue: number;
      partnerSideValue: number; allocationPercent: number; feeYieldPercent: number | null;
    }>;
    partnerExposure: Array<{
      symbol: string; address: string; marketCap: number | null;
      scoutLiquidityExposure: number; portfolioWeight: number;
      priceChange24h: number | null; correlationToScout: string | null;
      impactScenarios: Array<{ label: string; multiplier: number; impliedPoolValue: number }>;
    }>;
  };
  nav: {
    portfolioValue: number;
    portfolioTokens: Array<{ name: string; ticker: string; marketCap: number | null; liquidityExposure: number | null }>;
    navPremiumDiscount: number | null;
    graduatedCount: number;
  };
  feeYield: {
    annualizedFees: number;
    feeYieldPercent: number | null;
    pFeeRatio: number | null;
    dailyFees: number;
    swapFeeRate: number;
    poolFees: Array<{ pair: string; quote: string; volume24h: number; dailyFees: number; annualizedFees: number; feeShare: number; liquidity: number }>;
  };
  volumeBased: {
    volumeMcRatio: number | null;
    currentVolume24h: number;
    projections: Array<{ label: string; projectedVolume: number; impliedMc: number | null }>;
  };
  builderGrowth: {
    currentBuilders: number;
    valuePerBuilder: number | null;
    projections: Array<{ label: string; totalBuilders: number; impliedMc: number | null }>;
  };
  liquidityCoverage: {
    ratio: number | null;
    health: string;
    marketCap: number;
    totalLiquidity: number;
  };
  nvt: {
    ratio: number | null;
    signal: string;
  };
  platformMetrics: {
    revenuePerBuilder: number | null;
    liquidityPerBuilder: number | null;
    fairLaunchPremium: number | null;
    graduatedCount: number;
  };
  advancedProjections: {
    liquidityTargets: Array<{ label: string; targetLiquidity: number; growthNeeded: number | null; impliedMcAtCurrentRatio: number | null; impliedAnnualFees: number }>;
    diversifiedMcEstimate: number | null;
  };
  summary: { price: number; marketCap: number; fdv: number };
}

export interface FairLaunchScore {
  scores: Array<{ name: string; score: number; benchmark: number; raw: string }>;
  overall: number;
  grade: string;
}

interface HistoryResponse {
  snapshots: SnapshotPoint[];
  liquidityFlow: Array<{ timestamp: string; delta: number; cumulativeFlow: number }>;
  bollingerBands: Array<{ timestamp: string; sma: number; upper: number; lower: number }>;
  volumeFlow: Array<{ timestamp: string; value: number }>;
  feeRevenue: Array<{ timestamp: string; hourlyFees: number; cumulativeFees: number }>;
}

interface CorrelationMatrixData {
  tokens: string[];
  matrix: number[][];
}

interface BuilderRevenueData {
  builders: Array<{ name: string; ticker: string; dailyRevenue: number; annualizedRevenue: number }>;
  totalDailyRevenue: number;
  totalAnnualizedRevenue: number;
  builderFeeShare: number;
  swapFeeRate: number;
  scoutEcosystemDailyFees: number;
}

export function MiniChart({ data, dataKey, color = "currentColor", height = 48, bands }: { data: SnapshotPoint[]; dataKey: "priceUsd" | "volume24h" | "liquidity"; color?: string; height?: number; bands?: Array<{sma: number; upper: number; lower: number}> }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (data.length < 2) {
    return (
      <div className="flex items-center justify-center text-muted-foreground/40 font-mono text-[10px]" style={{ height }}>
        collecting data...
      </div>
    );
  }

  const values = data.map(d => {
    if (dataKey === "priceUsd") return parseFloat(d.priceUsd || "0");
    return (d[dataKey] as number) || 0;
  });

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 300;
  const pad = 2;

  const getY = (v: number) => height - ((v - min) / range) * (height - pad * 2) - pad;

  const pointCoords = values.map((v, i) => ({
    x: (i / (values.length - 1)) * w,
    y: getY(v),
  }));

  const points = pointCoords.map(p => `${p.x},${p.y}`).join(" ");

  const lastVal = values[values.length - 1];
  const firstVal = values[0];
  const trending = lastVal >= firstVal;
  const strokeColor = color === "currentColor" ? (trending ? "#16a34a" : "#dc2626") : color;
  const gradId = `grad-${dataKey}-${trending ? "up" : "down"}`;

  const areaFillD = smoothFillPath(points, height, 0, w);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * w;
    let closest = 0;
    let closestDist = Infinity;
    for (let i = 0; i < pointCoords.length; i++) {
      const dist = Math.abs(pointCoords[i].x - mouseX);
      if (dist < closestDist) { closestDist = dist; closest = i; }
    }
    setHoverIdx(closest);
  };

  const handleMouseLeave = () => setHoverIdx(null);

  const bandsData = bands && bands.length === values.length ? bands : null;
  const bandSmaPoints = bandsData ? bandsData.map((b, i) => `${(i / (bandsData.length - 1)) * w},${getY(b.sma)}`).join(" ") : null;
  const bandUpperPoints = bandsData ? bandsData.map((b, i) => `${(i / (bandsData.length - 1)) * w},${getY(b.upper)}`).join(" ") : null;
  const bandLowerPoints = bandsData ? bandsData.map((b, i) => `${(i / (bandsData.length - 1)) * w},${getY(b.lower)}`).join(" ") : null;

  const formatVal = (v: number) => {
    if (dataKey === "priceUsd") return formatPrice(v).replace("$", "");
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
    if (v < 0.01) return v.toFixed(6);
    if (v < 1) return v.toFixed(4);
    return v.toFixed(2);
  };

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${w} ${height}`}
        className="w-full"
        style={{ height }}
        preserveAspectRatio="none"
        data-testid="chart-mini"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={trending ? "#16a34a" : "#dc2626"} stopOpacity="0.3" />
            <stop offset="100%" stopColor={trending ? "#16a34a" : "#dc2626"} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaFillD} fill={`url(#${gradId})`} />
        {bandsData && bandUpperPoints && (
          <path d={smoothPath(bandUpperPoints)} fill="none" stroke="#6366f1" strokeWidth="1" strokeDasharray="4,3" opacity="0.4" />
        )}
        {bandsData && bandLowerPoints && (
          <path d={smoothPath(bandLowerPoints)} fill="none" stroke="#6366f1" strokeWidth="1" strokeDasharray="4,3" opacity="0.4" />
        )}
        {bandsData && bandSmaPoints && (
          <path d={smoothPath(bandSmaPoints)} fill="none" stroke="#6366f1" strokeWidth="1.5" opacity="0.5" strokeLinejoin="round" />
        )}
        <path
          d={smoothPath(points)}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {hoverIdx !== null && pointCoords[hoverIdx] && (
          <>
            <line x1={pointCoords[hoverIdx].x} y1={0} x2={pointCoords[hoverIdx].x} y2={height} stroke={strokeColor} strokeWidth="1" opacity="0.4" strokeDasharray="2,2" />
            <circle cx={pointCoords[hoverIdx].x} cy={pointCoords[hoverIdx].y} r="3" fill={strokeColor} stroke="white" strokeWidth="1" />
          </>
        )}
        <text x="2" y="10" fontSize="8" fill="currentColor" opacity="0.3" className="font-mono">{formatVal(max)}</text>
        <text x="2" y={height - 2} fontSize="8" fill="currentColor" opacity="0.3" className="font-mono">{formatVal(min)}</text>
      </svg>
      {hoverIdx !== null && pointCoords[hoverIdx] && (
        <div
          className="absolute top-0 pointer-events-none bg-background/90 border border-foreground/10 px-1.5 py-0.5 font-mono text-[10px]"
          style={{ left: `${(pointCoords[hoverIdx].x / w) * 100}%`, transform: "translateX(-50%)" }}
        >
          {formatVal(values[hoverIdx])}
        </div>
      )}
    </div>
  );
}

export function RadarChart({ scores, overall, grade }: FairLaunchScore) {
  const w = 340;
  const h = 280;
  const cx = w / 2;
  const cy = h / 2;
  const maxR = 85;
  const levels = [25, 50, 75, 100];
  const n = scores.length;
  const angleStep = (2 * Math.PI) / n;
  const startAngle = -Math.PI / 2;

  const getPoint = (index: number, value: number) => {
    const angle = startAngle + index * angleStep;
    const r = (value / 100) * maxR;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };

  const polygonPoints = scores.map((s, i) => getPoint(i, s.score)).map(p => `${p.x},${p.y}`).join(" ");
  const benchmarkPoints = scores.map((s, i) => getPoint(i, s.benchmark)).map(p => `${p.x},${p.y}`).join(" ");

  const fillColor = overall > 70 ? "#16a34a" : overall > 40 ? "#f59e0b" : "#dc2626";

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-[320px]" style={{ overflow: "visible" }} data-testid="chart-radar">
        {levels.map(level => {
          const pts = Array.from({ length: n }, (_, i) => getPoint(i, level));
          return <polygon key={level} points={pts.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="0.5" className="text-foreground/10" />;
        })}
        {scores.map((_, i) => {
          const end = getPoint(i, 100);
          return <line key={i} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="currentColor" strokeWidth="0.5" className="text-foreground/10" />;
        })}
        <polygon points={benchmarkPoints} fill="none" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3,3" opacity="0.4" />
        <polygon points={polygonPoints} fill={fillColor} fillOpacity="0.15" stroke={fillColor} strokeWidth="1.5" />
        {scores.map((s, i) => {
          const p = getPoint(i, s.score);
          return <circle key={i} cx={p.x} cy={p.y} r="3" fill={fillColor} />;
        })}
        {scores.map((s, i) => {
          const labelR = maxR + 22;
          const angle = startAngle + i * angleStep;
          const lx = cx + labelR * Math.cos(angle);
          const ly = cy + labelR * Math.sin(angle);
          const anchor = Math.abs(angle + Math.PI / 2) < 0.1 || Math.abs(angle - Math.PI / 2) < 0.1 ? "middle" : Math.cos(angle) > 0 ? "start" : "end";
          return (
            <text key={i} x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" className="fill-muted-foreground" fontSize="9" fontFamily="monospace">
              {s.name}
            </text>
          );
        })}
        <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" fill={fillColor} fontSize="18" fontFamily="monospace" fontWeight="bold">
          {overall.toFixed(0)}
        </text>
        <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground" fontSize="9" fontFamily="monospace">
          {grade}
        </text>
      </svg>
    </div>
  );
}

export function DonutChart({ segments, totalValue }: { segments: Array<{ label: string; value: number; percent: number; color: string; apy?: number | null }>; totalValue: number }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 80;
  const innerR = 55;

  const arcs: Array<{ d: string; color: string; idx: number }> = [];
  let cumAngle = -Math.PI / 2;

  segments.forEach((seg, idx) => {
    const sweep = (seg.percent / 100) * 2 * Math.PI;
    const startX = cx + outerR * Math.cos(cumAngle);
    const startY = cy + outerR * Math.sin(cumAngle);
    const endAngle = cumAngle + sweep;
    const endX = cx + outerR * Math.cos(endAngle);
    const endY = cy + outerR * Math.sin(endAngle);
    const innerStartX = cx + innerR * Math.cos(endAngle);
    const innerStartY = cy + innerR * Math.sin(endAngle);
    const innerEndX = cx + innerR * Math.cos(cumAngle);
    const innerEndY = cy + innerR * Math.sin(cumAngle);
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M ${startX} ${startY} A ${outerR} ${outerR} 0 ${large} 1 ${endX} ${endY} L ${innerStartX} ${innerStartY} A ${innerR} ${innerR} 0 ${large} 0 ${innerEndX} ${innerEndY} Z`;
    arcs.push({ d, color: seg.color, idx });
    cumAngle = endAngle;
  });

  return (
    <div className="flex items-center gap-4">
      <div className="relative flex-shrink-0">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-[180px] h-[180px]" data-testid="chart-donut">
          {arcs.map((arc) => (
            <path
              key={arc.idx}
              d={arc.d}
              fill={arc.color}
              opacity={hovered === null || hovered === arc.idx ? 1 : 0.4}
              className="transition-opacity cursor-pointer"
              onMouseEnter={() => setHovered(arc.idx)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
          <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" className="fill-foreground" fontSize="14" fontFamily="monospace" fontWeight="bold">
            {formatUsd(totalValue)}
          </text>
          <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground" fontSize="8" fontFamily="monospace">
            total value
          </text>
        </svg>
      </div>
      <div className="flex-1 space-y-1">
        {segments.map((seg, i) => (
          <div
            key={i}
            className={`flex items-center justify-between py-1 transition-opacity ${hovered !== null && hovered !== i ? "opacity-40" : ""}`}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: seg.color }} />
              <span className="font-mono text-[11px]">{seg.label}</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className="text-muted-foreground/60">{formatUsd(seg.value)}</span>
              {seg.apy != null && (
                <span className={seg.apy > 100 ? "text-green-600" : "text-muted-foreground/40"}>{seg.apy.toFixed(0)}%</span>
              )}
              <span className="font-medium w-10 text-right">{seg.percent.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TokenDashboard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: tokens = [], isLoading } = useQuery<TokenData[]>({
    queryKey: ["/api/dex/tokens-bulk"],
    staleTime: 10 * 60 * 1000,
  });

  const [editingTokenId, setEditingTokenId] = useState<number | null>(null);
  const [deletingToken, setDeletingToken] = useState<TokenData | null>(null);
  const [tradingToken, setTradingToken] = useState<{ address: string; symbol: string } | null>(null);

  const { data: scouts = [] } = useQuery<Scout[]>({
    queryKey: ["/api/scouts"],
  });

  const updateScout = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Record<string, unknown> }) => {
      const res = await apiRequest("PATCH", `/api/scouts/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dex/tokens-bulk"] });
      toast({ title: "Updated", description: "Token has been updated." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update token.", variant: "destructive" });
    },
  });

  const deleteScout = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/scouts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dex/tokens-bulk"] });
      toast({ title: "Removed", description: "Token has been removed." });
    },
    onError: () => {
      setDeletingToken(null);
      toast({ title: "Error", description: "Failed to remove token.", variant: "destructive" });
    },
  });

  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    toast({ title: "Copied", description: "Token address copied to clipboard." });
  };

  const tokensWithPairs = tokens.filter(t => t.pair);
  const tokensWithoutPairs = tokens.filter(t => !t.pair);

  const totalMarketCap = tokensWithPairs.reduce((sum, t) => sum + (t.pair?.marketCap || 0), 0);
  const totalVolume24h = tokensWithPairs.reduce((sum, t) => sum + (t.pair?.volume?.h24 || 0), 0);
  const totalLiquidity = tokensWithPairs.reduce((sum, t) => sum + (t.pair?.liquidity?.usd || 0), 0);

  return (
    <div className="space-y-6" data-testid="panel-token-dashboard">
      <div>
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Token Dashboard</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Builder-token market tracking is disabled. SCOUT market data remains available in SCOUT Analytics.
        </p>
      </div>

      {isLoading ? (
        <div data-testid="skeleton-tokens">
          <div className="flex items-baseline gap-8 border-t border-foreground/10 py-4 animate-pulse">
            <div><div className="h-3 w-16 bg-foreground/[0.04] mb-2" /><div className="h-7 w-24 bg-foreground/[0.06]" /></div>
            <span className="text-muted-foreground/30 font-mono">|</span>
            <div><div className="h-3 w-16 bg-foreground/[0.04] mb-2" /><div className="h-7 w-20 bg-foreground/[0.06]" /></div>
            <span className="text-muted-foreground/30 font-mono">|</span>
            <div><div className="h-3 w-16 bg-foreground/[0.04] mb-2" /><div className="h-7 w-20 bg-foreground/[0.06]" /></div>
          </div>
          <SkeletonRow lines={3} />
          <SkeletonRow lines={3} />
          <SkeletonRow lines={3} />
        </div>
      ) : tokens.length === 0 ? (
        <div className="border-t border-foreground/10 py-16 text-center">
          <Coins className="h-8 w-8 text-muted-foreground/20 mx-auto mb-3" />
          <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-2">No Historical Token Records</p>
          <p className="text-sm text-muted-foreground">Builder-token price tracking is disabled.</p>
        </div>
      ) : tokensWithPairs.length === 0 ? (
        <div className="border-t border-foreground/10 py-16 text-center">
          <Coins className="h-8 w-8 text-muted-foreground/20 mx-auto mb-3" />
          <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-2">Live Tracking Disabled</p>
          <p className="text-sm text-muted-foreground">{tokens.length} existing token records are preserved; their market prices are no longer polled.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-4 sm:gap-8 border-t border-foreground/10 py-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Cap</p>
              <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-total-mcap">{formatUsd(totalMarketCap)}</p>
            </div>
            <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Volume</p>
              <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-total-volume">{formatUsd(totalVolume24h)}</p>
            </div>
            <span className="text-muted-foreground/30 font-mono hidden sm:inline">|</span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
              <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-total-liquidity">{formatUsd(totalLiquidity)}</p>
            </div>
          </div>

          <div>
            {tokensWithPairs.map((token) => {
              const scoutData = scouts.find(s => s.id === token.scoutId);
              if (editingTokenId === token.scoutId && scoutData) {
                return (
                  <EditScoutForm
                    key={token.scoutId}
                    scout={scoutData}
                    onSave={(data) => {
                      updateScout.mutate({ id: token.scoutId, data }, {
                        onSuccess: () => setEditingTokenId(null),
                      });
                    }}
                    isPending={updateScout.isPending}
                    onCancel={() => setEditingTokenId(null)}
                  />
                );
              }
              return (
              <div key={token.scoutId} className="border-t border-foreground/10 py-4 group hover:bg-foreground/[0.02] transition-colors" data-testid={`card-token-${token.scoutId}`}>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <h3 className="font-semibold text-foreground">{token.project}</h3>
                      {token.ticker && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary">{token.ticker}</span>
                      )}
                      <span className="font-mono text-[10px] text-muted-foreground">{token.pair!.chainId}</span>
                    </div>
                    <p className="font-mono text-[10px] text-muted-foreground mt-1">{token.author}</p>
                    <div className="flex items-center gap-1 mt-1">
                      <span className="text-[10px] font-mono text-muted-foreground truncate max-w-[200px]">{token.tokenAddress}</span>
                      <button className="h-5 w-5 p-0 text-muted-foreground hover:text-foreground" onClick={() => copyAddress(token.tokenAddress)} data-testid={`button-copy-address-${token.scoutId}`}>
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Price</p>
                      <p className="font-mono text-xl font-bold" data-testid={`text-price-${token.scoutId}`}>{formatPrice(token.pair!.priceUsd)}</p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity" data-testid={`button-token-actions-${token.scoutId}`}>
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setEditingTokenId(token.scoutId)} data-testid={`button-token-edit-${token.scoutId}`}>
                          <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setDeletingToken(token)} className="text-red-400 focus:text-red-400" data-testid={`button-token-delete-${token.scoutId}`}>
                          <Trash2 className="h-3.5 w-3.5 mr-2" /> Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-6 gap-y-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">MCap</p>
                    <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.marketCap)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Vol 24h</p>
                    <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.volume.h24)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Liq</p>
                    <p className="text-sm font-mono font-medium">{formatUsd(token.pair!.liquidity.usd)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">1h</p>
                    <PriceChange value={token.pair!.priceChange.h1} />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">24h</p>
                    <PriceChange value={token.pair!.priceChange.h24} />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Txns</p>
                    <p className="text-xs font-mono">
                      <span className="text-green-600">{token.pair!.txns.h24.buys}B</span>
                      {" / "}
                      <span className="text-red-600">{token.pair!.txns.h24.sells}S</span>
                    </p>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-3">
                  {token.pair!.url && (
                    <a href={token.pair!.url} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline" data-testid={`button-dex-${token.scoutId}`}>
                      DexScreener
                    </a>
                  )}
                  {token.pair!.pairAddress && (
                    <button
                      onClick={() => setTradingToken({ address: token.tokenAddress, symbol: token.ticker || token.project })}
                      className="font-mono text-[10px] text-primary hover:text-primary/80 underline inline-flex items-center gap-1"
                      data-testid={`button-trade-${token.scoutId}`}
                    >
                      Trade <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
              );
            })}

            {tokensWithoutPairs.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-muted-foreground">No DexScreener data found</h3>
                {tokensWithoutPairs.map((token) => {
                  const scoutData = scouts.find(s => s.id === token.scoutId);
                  if (editingTokenId === token.scoutId && scoutData) {
                    return (
                      <EditScoutForm
                        key={token.scoutId}
                        scout={scoutData}
                        onSave={(data) => {
                          updateScout.mutate({ id: token.scoutId, data }, {
                            onSuccess: () => setEditingTokenId(null),
                          });
                        }}
                        isPending={updateScout.isPending}
                        onCancel={() => setEditingTokenId(null)}
                      />
                    );
                  }
                  return (
                  <div key={token.scoutId} className="border-t border-dashed border-foreground/10 py-3 flex items-center justify-between group" data-testid={`card-token-nodata-${token.scoutId}`}>
                    <div>
                      <span className="text-sm font-medium">{token.project}</span>
                      {token.ticker && <span className="font-mono text-[10px] text-muted-foreground ml-2">{token.ticker}</span>}
                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{token.tokenAddress}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">No pair</span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity" data-testid={`button-nodata-actions-${token.scoutId}`}>
                            <MoreVertical className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setEditingTokenId(token.scoutId)} data-testid={`button-nodata-edit-${token.scoutId}`}>
                            <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDeletingToken(token)} className="text-red-400 focus:text-red-400" data-testid={`button-nodata-delete-${token.scoutId}`}>
                            <Trash2 className="h-3.5 w-3.5 mr-2" /> Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <AlertDialog open={!!deletingToken} onOpenChange={(open) => !open && setDeletingToken(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this token?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove <strong>{deletingToken?.project}</strong> ({deletingToken?.ticker}) from tracking. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingToken) {
                  deleteScout.mutate(deletingToken.scoutId, {
                    onSuccess: () => setDeletingToken(null),
                  });
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleteScout.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {tradingToken && (
        <TradeDialog
          tokenAddress={tradingToken.address}
          tokenSymbol={tradingToken.symbol}
          open={!!tradingToken}
          onOpenChange={(open) => { if (!open) setTradingToken(null); }}
        />
      )}
    </div>
  );
}
