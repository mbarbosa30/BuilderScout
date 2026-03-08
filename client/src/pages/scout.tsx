import { useState, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  TrendingUp,
  TrendingDown,
  ExternalLink,
  Copy,
  ArrowLeft,
} from "lucide-react";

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

interface SnapshotPoint {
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

interface LiquidityFlowPoint {
  timestamp: string;
  delta: number;
  cumulativeFlow: number;
}

interface BollingerBandPoint {
  timestamp: string;
  sma: number;
  upper: number;
  lower: number;
}

interface HistoryResponse {
  snapshots: SnapshotPoint[];
  liquidityFlow: LiquidityFlowPoint[];
  bollingerBands: BollingerBandPoint[];
  volumeFlow: { timestamp: string; value: number }[];
  feeRevenue: { timestamp: string; hourlyFees: number; cumulativeFees: number }[];
}

interface CorrelationMatrixData {
  tokens: string[];
  matrix: number[][];
}

interface BuilderRevenueData {
  builders: Array<{ name: string; ticker: string; tokenAddress: string; dailyRevenue: number; annualizedRevenue: number; volume24h: number; liquidity: number }>;
  totalDailyRevenue: number;
  totalAnnualizedRevenue: number;
  builderFeeShare: number;
  swapFeeRate: number;
  scoutEcosystemDailyFees: number;
}

interface HoldersData {
  holders: Array<{ address: string; quantity: number; percentage: number }>;
  totalHolders: number;
  topHolderConcentration: number;
}

interface PriceImpactData {
  poolImpacts: Array<{ pair: string; tradeSize: number; priceImpactPercent: number }>;
  aggregateImpacts: Array<{ tradeSize: number; priceImpactPercent: number }>;
  totalLiquidity: number;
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
  builderBetas: Array<{ name: string; ticker: string; beta: number | null; tokenAddress: string }>;
  rsi: number | null;
  maxDrawdown: number | null;
  sharpeRatio: number | null;
  tokenVelocity: number | null;
  macd: { timestamps: string[]; line: number[]; signal: number[]; histogram: number[] } | null;
  volumeProfile: { priceLevel: number; volume: number }[] | null;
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

interface FairLaunchScore {
  scores: Array<{ name: string; score: number; benchmark: number; raw: string }>;
  overall: number;
  grade: string;
}

function formatUsd(val: number | null | undefined): string {
  if (val == null) return "\u2014";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

function formatPrice(val: string | null | undefined): string {
  if (!val) return "\u2014";
  const num = parseFloat(val);
  if (num < 0.0001) return `$${num.toExponential(2)}`;
  if (num < 1) return `$${num.toFixed(6)}`;
  return `$${num.toFixed(2)}`;
}

function PriceChange({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground text-sm">{"\u2014"}</span>;
  const isPositive = value >= 0;
  return (
    <span className={`text-sm font-medium flex items-center gap-0.5 ${isPositive ? "text-green-600" : "text-red-600"}`}>
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {isPositive ? "+" : ""}{value.toFixed(1)}%
    </span>
  );
}

interface BandPoint {
  sma: number;
  upper: number;
  lower: number;
}

let miniChartCounter = 0;

function MiniChart({ data, dataKey, color = "currentColor", height = 48, bands }: { data: SnapshotPoint[]; dataKey: "priceUsd" | "volume24h" | "liquidity"; color?: string; height?: number; bands?: BandPoint[] }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const handleMouseLeave = useCallback(() => setHoverIndex(null), []);
  const [chartId] = useState(() => `mc-${++miniChartCounter}`);

  if (data.length < 2) {
    return (
      <div className="flex items-center justify-center text-muted-foreground/60 font-mono text-xs" style={{ height }}>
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

  const pointCoords = values.map((v, i) => ({
    x: (i / (values.length - 1)) * w,
    y: height - ((v - min) / range) * (height - 4) - 2,
    value: v,
  }));

  const points = pointCoords.map(p => `${p.x},${p.y}`).join(" ");
  const areaPoints = `${pointCoords[0].x},${height} ${points} ${pointCoords[pointCoords.length - 1].x},${height}`;

  const lastVal = values[values.length - 1];
  const firstVal = values[0];
  const trending = lastVal >= firstVal;
  const lineColor = color === "currentColor" ? (trending ? "#16a34a" : "#dc2626") : color;
  const gradientId = `${chartId}-${dataKey}-${trending ? "up" : "down"}`;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * w;
    let closest = 0;
    let closestDist = Infinity;
    for (let i = 0; i < pointCoords.length; i++) {
      const dist = Math.abs(pointCoords[i].x - relX);
      if (dist < closestDist) {
        closestDist = dist;
        closest = i;
      }
    }
    setHoverIndex(closest);
  };

  const formatVal = (v: number) => {
    if (dataKey === "priceUsd") return formatPrice(String(v));
    return formatUsd(v);
  };

  let bandPolylines = null;
  if (bands && bands.length === values.length) {
    const bandMin = Math.min(min, ...bands.map(b => b.lower));
    const bandMax = Math.max(max, ...bands.map(b => b.upper));
    const bandRange = bandMax - bandMin || 1;
    const toY = (v: number) => height - ((v - bandMin) / bandRange) * (height - 4) - 2;
    const smaPoints = bands.map((b, i) => `${(i / (bands.length - 1)) * w},${toY(b.sma)}`).join(" ");
    const upperPoints = bands.map((b, i) => `${(i / (bands.length - 1)) * w},${toY(b.upper)}`).join(" ");
    const lowerPoints = bands.map((b, i) => `${(i / (bands.length - 1)) * w},${toY(b.lower)}`).join(" ");
    bandPolylines = (
      <>
        <polyline points={smaPoints} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinejoin="round" opacity="0.5" />
        <polyline points={upperPoints} fill="none" stroke="#94a3b8" strokeWidth="1" strokeLinejoin="round" strokeDasharray="4,3" opacity="0.3" />
        <polyline points={lowerPoints} fill="none" stroke="#94a3b8" strokeWidth="1" strokeLinejoin="round" strokeDasharray="4,3" opacity="0.3" />
      </>
    );
  }

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${w} ${height}`}
        className="w-full"
        style={{ height }}
        preserveAspectRatio="none"
        data-testid="chart-mini"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={trending ? "#16a34a" : "#dc2626"} stopOpacity="0.3" />
            <stop offset="100%" stopColor={trending ? "#16a34a" : "#dc2626"} stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={areaPoints} fill={`url(#${gradientId})`} />
        {bandPolylines}
        <polyline
          points={points}
          fill="none"
          stroke={lineColor}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {hoverIndex !== null && (
          <>
            <line x1={pointCoords[hoverIndex].x} y1={0} x2={pointCoords[hoverIndex].x} y2={height} stroke="#94a3b8" strokeWidth="1" strokeDasharray="2,2" opacity="0.5" />
            <circle cx={pointCoords[hoverIndex].x} cy={pointCoords[hoverIndex].y} r="3" fill={lineColor} stroke="#fff" strokeWidth="1" />
          </>
        )}
        <text x={w - 2} y={10} textAnchor="end" className="fill-muted-foreground/70" fontSize="9" fontFamily="monospace">{formatVal(max)}</text>
        <text x={w - 2} y={height - 2} textAnchor="end" className="fill-muted-foreground/70" fontSize="9" fontFamily="monospace">{formatVal(min)}</text>
      </svg>
      {hoverIndex !== null && (
        <div
          className="absolute top-0 pointer-events-none bg-background/90 border border-foreground/10 px-2 py-1 font-mono text-xs z-10"
          style={{
            left: `${(pointCoords[hoverIndex].x / w) * 100}%`,
            transform: "translateX(-50%)",
          }}
        >
          <div className="font-medium">{formatVal(pointCoords[hoverIndex].value)}</div>
          <div className="text-muted-foreground/70 text-[10px]">{new Date(data[hoverIndex].snapshotAt).toLocaleString()}</div>
        </div>
      )}
    </div>
  );
}

function LiquidityFlowChart({ data, height = 64 }: { data: LiquidityFlowPoint[]; height?: number }) {
  if (data.length < 2) {
    return (
      <div className="flex items-center justify-center text-muted-foreground/60 font-mono text-xs" style={{ height }}>
        collecting data...
      </div>
    );
  }

  const deltas = data.map(d => d.delta);
  const maxAbs = Math.max(Math.abs(Math.min(...deltas)), Math.abs(Math.max(...deltas)), 1);
  const w = 300;
  const midY = height / 2;

  const coordsAbove: string[] = [];
  const coordsBelow: string[] = [];

  data.forEach((d, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = midY - (d.delta / maxAbs) * (midY - 2);
    if (d.delta >= 0) {
      coordsAbove.push(`${x},${y}`);
    } else {
      coordsBelow.push(`${x},${y}`);
    }
  });

  const allCoords = data.map((d, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = midY - (d.delta / maxAbs) * (midY - 2);
    return { x, y };
  });

  const aboveArea = `${allCoords[0].x},${midY} ${allCoords.map(c => `${c.x},${Math.min(c.y, midY)}`).join(" ")} ${allCoords[allCoords.length - 1].x},${midY}`;
  const belowArea = `${allCoords[0].x},${midY} ${allCoords.map(c => `${c.x},${Math.max(c.y, midY)}`).join(" ")} ${allCoords[allCoords.length - 1].x},${midY}`;

  const netFlow = deltas.reduce((s, d) => s + d, 0);

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none" data-testid="chart-liquidity-flow">
        <defs>
          <linearGradient id="lf-green" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16a34a" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#16a34a" stopOpacity="0.05" />
          </linearGradient>
          <linearGradient id="lf-red" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dc2626" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#dc2626" stopOpacity="0.4" />
          </linearGradient>
        </defs>
        <polygon points={aboveArea} fill="url(#lf-green)" />
        <polygon points={belowArea} fill="url(#lf-red)" />
        <line x1={0} y1={midY} x2={w} y2={midY} stroke="#94a3b8" strokeWidth="0.5" opacity="0.3" />
        <polyline
          points={allCoords.map(c => `${c.x},${c.y}`).join(" ")}
          fill="none"
          stroke={netFlow >= 0 ? "#16a34a" : "#dc2626"}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <p className={`font-mono text-xs mt-1 ${netFlow >= 0 ? "text-green-600" : "text-red-500"}`} data-testid="text-net-flow">
        {netFlow >= 0 ? "+" : ""}{formatUsd(netFlow)} net {netFlow >= 0 ? "inflow" : "outflow"}
      </p>
    </div>
  );
}

function SkeletonRow({ lines = 2, className = "" }: { lines?: number; className?: string }) {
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

function HealthBadge({ value, thresholds, format = "percent" }: { value: number | null; thresholds: [number, number]; format?: "percent" | "ratio" | "number" }) {
  if (value == null) return <span className="font-mono text-sm text-muted-foreground/60">{"\u2014"}</span>;
  let color: string;
  if (format === "ratio") {
    color = value <= thresholds[0] ? "text-green-600" : value <= thresholds[1] ? "text-amber-500" : "text-red-500";
  } else {
    color = value >= thresholds[1] ? "text-green-600" : value >= thresholds[0] ? "text-amber-500" : "text-red-500";
  }
  const display = format === "percent" ? `${(value * 100).toFixed(1)}%` : value.toFixed(2);
  return <span className={`font-mono text-sm font-medium ${color}`}>{display}</span>;
}

function RadarChart({ scores, overall, grade }: FairLaunchScore) {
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
            <text key={i} x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" className="fill-muted-foreground" fontSize="10" fontFamily="monospace">
              {s.name}
            </text>
          );
        })}
        <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" fill={fillColor} fontSize="18" fontFamily="monospace" fontWeight="bold">
          {overall.toFixed(0)}
        </text>
        <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground" fontSize="10" fontFamily="monospace">
          {grade}
        </text>
      </svg>
    </div>
  );
}

function DonutChart({ segments, totalValue }: { segments: Array<{ label: string; value: number; percent: number; color: string; apy?: number | null }>; totalValue: number }) {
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
          <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground" fontSize="9" fontFamily="monospace">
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
                <span className={seg.apy > 100 ? "text-green-600" : "text-muted-foreground/60"}>{seg.apy.toFixed(0)}%</span>
              )}
              <span className="font-medium w-10 text-right">{seg.percent.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DataFreshness({ dataUpdatedAt }: { dataUpdatedAt: number | undefined }) {
  const [secondsAgo, setSecondsAgo] = useState(0);

  useEffect(() => {
    if (!dataUpdatedAt) return;
    const update = () => setSecondsAgo(Math.floor((Date.now() - dataUpdatedAt) / 1000));
    update();
    const interval = setInterval(update, 5000);
    return () => clearInterval(interval);
  }, [dataUpdatedAt]);

  if (!dataUpdatedAt) return null;

  const label = secondsAgo < 60 ? `${secondsAgo}s ago` : `${Math.floor(secondsAgo / 60)}m ago`;

  return (
    <span className="font-mono text-[11px] text-muted-foreground/60 ml-2" data-testid="text-data-freshness">
      Updated {label}
    </span>
  );
}

export default function ScoutPage() {
  const { toast } = useToast();
  const [historyDays, setHistoryDays] = useState(7);
  const [bbEnabled, setBbEnabled] = useState(false);

  const { data: scoutData, isLoading, dataUpdatedAt } = useQuery<ScoutTokenData>({
    queryKey: ["/api/scout-token"],
    refetchInterval: 60000,
  });

  const { data: portfolio = [] } = useQuery<PortfolioItem[]>({
    queryKey: ["/api/scout-token/portfolio"],
    refetchInterval: 60000,
  });

  const { data: historyData } = useQuery<HistoryResponse>({
    queryKey: ["/api/scout-token/history", historyDays],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/history?days=${historyDays}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const history = historyData?.snapshots ?? [];
  const liquidityFlow = historyData?.liquidityFlow ?? [];
  const bollingerBands = historyData?.bollingerBands ?? [];

  const { data: analytics } = useQuery<AnalyticsData>({
    queryKey: ["/api/scout-token/analytics"],
    refetchInterval: 60000,
  });

  const { data: historicalAnalytics } = useQuery<HistoricalAnalytics>({
    queryKey: ["/api/scout-token/analytics/historical", historyDays],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/analytics/historical?days=${historyDays}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const { data: valuations } = useQuery<ValuationsData>({
    queryKey: ["/api/scout-token/valuations"],
    refetchInterval: 300000,
  });

  const { data: fairLaunchScore } = useQuery<FairLaunchScore>({
    queryKey: ["/api/scout-token/fair-launch-score"],
    refetchInterval: 300000,
  });

  const { data: correlationMatrix } = useQuery<CorrelationMatrixData>({
    queryKey: ["/api/scout-token/correlation-matrix", historyDays],
    queryFn: async () => {
      const res = await fetch(`/api/scout-token/correlation-matrix?days=${historyDays}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 300000,
  });

  const { data: builderRevenue } = useQuery<BuilderRevenueData>({
    queryKey: ["/api/scout-token/builder-revenue"],
    refetchInterval: 300000,
  });

  const { data: holders } = useQuery<HoldersData>({
    queryKey: ["/api/scout-token/holders"],
    refetchInterval: 300000,
  });

  const { data: priceImpact } = useQuery<PriceImpactData>({
    queryKey: ["/api/scout-token/price-impact"],
    refetchInterval: 300000,
  });

  const { data: poolPositions } = useQuery<{
    positions: Array<{
      tokenId: number;
      pairName: string;
      token0: { symbol: string; address: string };
      token1: { symbol: string; address: string };
      feeTier: string;
      liquidityUSD: number | null;
      volume24h: number | null;
      priceChange24h: number | null;
      estimatedDailyFees: number | null;
      dexScreenerUrl: string | null;
      buys24h: number | null;
      sells24h: number | null;
    }>;
    summary: {
      totalLiquidityUSD: number;
      totalVolume24h: number;
      totalEstimatedDailyFees: number;
      poolCount: number;
      poolWallet: string;
    };
  }>({
    queryKey: ["/api/public/pool-positions"],
    refetchInterval: 60000,
  });

  const volumeFlow = historyData?.volumeFlow ?? [];
  const feeRevenue = historyData?.feeRevenue ?? [];

  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    toast({ title: "Copied", description: "Address copied to clipboard." });
  };

  const sortedPairs = scoutData ? [...scoutData.pairs].sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0)) : [];
  const portfolioWithPairs = portfolio.filter(p => p.pair);

  const bbBands: BandPoint[] | undefined = bbEnabled && bollingerBands.length > 0
    ? (() => {
        const offset = history.length - bollingerBands.length;
        const padded: BandPoint[] = [];
        for (let i = 0; i < history.length; i++) {
          if (i < offset) {
            const first = bollingerBands[0];
            padded.push({ sma: first.sma, upper: first.upper, lower: first.lower });
          } else {
            const b = bollingerBands[i - offset];
            padded.push({ sma: b.sma, upper: b.upper, lower: b.lower });
          }
        }
        return padded;
      })()
    : undefined;

  const maxCapEff = analytics?.poolDominance
    ? Math.max(...analytics.poolDominance.map(p => p.capitalEfficiency ?? 0))
    : 0;

  return (
    <div className="min-h-screen bg-background relative" style={{ zIndex: 1 }}>
      <header className="border-b border-foreground/10">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="/" className="text-muted-foreground hover:text-foreground transition-colors" data-testid="link-back-home">
              <ArrowLeft className="h-4 w-4" />
            </a>
            <span className="font-mono text-sm font-medium tracking-tight">BuilderScout</span>
            <span className="text-foreground/20 font-mono">|</span>
            <span className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground">$SCOUT Analytics</span>
            <DataFreshness dataUpdatedAt={dataUpdatedAt} />
          </div>
          <a
            href="https://dexscreener.com/base/0xd67ac74cf4cec1f54fb529c66a1be3ab97a00aa7727d7b56ac19834c1fecbb9f"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
            data-testid="link-dexscreener"
          >
            DexScreener <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {isLoading ? (
          <div className="space-y-6" data-testid="panel-scout-token">
            <div>
              <h2 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">$SCOUT Analytics</h2>
              <p className="text-sm text-muted-foreground mt-1">Loading token data...</p>
            </div>
            <SkeletonRow lines={3} />
            <SkeletonRow lines={3} />
            <SkeletonRow lines={3} />
          </div>
        ) : !scoutData ? (
          <div className="space-y-6" data-testid="panel-scout-token">
            <div>
              <h2 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">$SCOUT Analytics</h2>
              <p className="text-sm text-muted-foreground mt-1">Unable to load token data. Try again later.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-6" data-testid="panel-scout-token">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">$SCOUT Analytics</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Builder index token on Base. {scoutData.pairCount} active pools. Data from DexScreener, refreshes every 60s.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyAddress(scoutData.tokenAddress)}
                  className="text-xs font-mono text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                  data-testid="button-copy-scout-address"
                >
                  <Copy className="h-3 w-3" />
                  {scoutData.tokenAddress.slice(0, 6)}...{scoutData.tokenAddress.slice(-4)}
                </button>
                <a
                  href={`https://dexscreener.com/base/${scoutData.tokenAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  data-testid="link-dexscreener-scout"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-4 sm:gap-8 border-t border-foreground/10 py-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">Price</p>
                <p className="font-mono text-2xl sm:text-3xl font-bold" data-testid="text-scout-price">{formatPrice(scoutData.price)}</p>
              </div>
              <span className="text-muted-foreground/50 font-mono hidden sm:inline">|</span>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">Market Cap</p>
                <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-scout-mcap">{formatUsd(scoutData.marketCap)}</p>
              </div>
              <span className="text-muted-foreground/50 font-mono hidden sm:inline">|</span>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Volume</p>
                <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-scout-volume">{formatUsd(scoutData.totalVolume.h24)}</p>
              </div>
              <span className="text-muted-foreground/50 font-mono hidden sm:inline">|</span>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
                <p className="font-mono text-lg sm:text-2xl font-bold" data-testid="text-scout-liquidity">{formatUsd(scoutData.totalLiquidity)}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 border-t border-foreground/10 py-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">1h</p>
                <PriceChange value={scoutData.priceChange?.h1 ?? null} />
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">6h</p>
                <PriceChange value={scoutData.priceChange?.h6 ?? null} />
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">24h</p>
                <PriceChange value={scoutData.priceChange?.h24 ?? null} />
              </div>
              <span className="text-muted-foreground/50 font-mono hidden sm:inline">|</span>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">FDV</p>
                <p className="font-mono text-sm font-medium" data-testid="text-scout-fdv">{formatUsd(scoutData.fdv)}</p>
              </div>
              {scoutData.txns && (
                <>
                  <span className="text-muted-foreground/50 font-mono hidden sm:inline">|</span>
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">Txns 1h</p>
                    <p className="font-mono text-sm">
                      <span className="text-green-600">{scoutData.txns.h1.buys}B</span>
                      <span className="text-muted-foreground/50 mx-1">/</span>
                      <span className="text-red-600">{scoutData.txns.h1.sells}S</span>
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground mb-1">Txns 24h</p>
                    <p className="font-mono text-sm">
                      <span className="text-green-600">{scoutData.txns.h24.buys}B</span>
                      <span className="text-muted-foreground/50 mx-1">/</span>
                      <span className="text-red-600">{scoutData.txns.h24.sells}S</span>
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="border-t border-foreground/10 py-4">
              <div className="flex items-center justify-between mb-3">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground">Price History</p>
                <div className="flex items-center gap-1">
                  {[1, 7, 30].map(d => (
                    <button
                      key={d}
                      onClick={() => setHistoryDays(d)}
                      className={`font-mono text-xs px-2 py-0.5 transition-colors ${historyDays === d ? "text-foreground bg-foreground/10" : "text-muted-foreground hover:text-foreground"}`}
                      data-testid={`button-history-${d}d`}
                    >
                      {d}D
                    </button>
                  ))}
                  <button
                    onClick={() => setBbEnabled(!bbEnabled)}
                    className={`font-mono text-xs px-2 py-0.5 transition-colors ml-1 ${bbEnabled ? "text-blue-400 bg-blue-500/10" : "text-muted-foreground hover:text-foreground"}`}
                    data-testid="button-bb-toggle"
                  >
                    BB
                  </button>
                </div>
              </div>
              <MiniChart data={history} dataKey="priceUsd" height={64} bands={bbBands} />
              {history.length >= 2 && (
                <div className="flex justify-between mt-1">
                  <span className="font-mono text-[11px] text-muted-foreground/50">
                    {new Date(history[0].snapshotAt).toLocaleDateString()}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground/50">
                    {new Date(history[history.length - 1].snapshotAt).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>

            <div className="border-t border-foreground/10 py-4">
              <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                Pool Breakdown ({sortedPairs.length} pools)
              </p>
              <div className="space-y-0">
                {sortedPairs.map((pair, idx) => (
                  <div
                    key={pair.pairAddress}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 border-t border-foreground/8 first:border-t-0 hover:bg-foreground/[0.03] transition-colors"
                    data-testid={`row-pool-${idx}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-medium">{pair.baseToken.symbol}</span>
                        <span className="text-muted-foreground/50 font-mono text-xs">/</span>
                        <span className="font-mono text-xs text-muted-foreground">{pair.quoteToken.symbol}</span>
                      </div>
                      <a
                        href={pair.url || `https://dexscreener.com/base/${pair.pairAddress}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-muted-foreground/60 hover:text-foreground transition-colors"
                        data-testid={`link-pool-${idx}`}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="flex items-center gap-4 sm:gap-6 text-right">
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Price</p>
                        <p className="font-mono text-xs">{formatPrice(pair.priceUsd)}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Vol 24h</p>
                        <p className="font-mono text-xs">{formatUsd(pair.volume?.h24)}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Liq</p>
                        <p className="font-mono text-xs">{formatUsd(pair.liquidity?.usd)}</p>
                      </div>
                      {pair.capitalEfficiency != null && (
                        <div>
                          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">APY</p>
                          <p className={`font-mono text-xs font-medium ${
                            pair.capitalEfficiency > 100 ? "text-green-600" :
                            pair.capitalEfficiency > 50 ? "text-amber-500" : "text-muted-foreground"
                          }`}>
                            {pair.capitalEfficiency.toFixed(0)}%
                          </p>
                        </div>
                      )}
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">24h</p>
                        <PriceChange value={pair.priceChange?.h24 ?? null} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {poolPositions && poolPositions.positions.length > 0 && (
              <div className="border-t border-foreground/10 py-4" data-testid="section-platform-pools">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                  Platform Pools ({poolPositions.summary.poolCount} v4 positions)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                  <div className="bg-foreground/[0.03] border border-foreground/8 p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">Total Liquidity</p>
                    <p className="font-mono text-sm font-medium" data-testid="text-platform-pools-liquidity">{formatUsd(poolPositions.summary.totalLiquidityUSD)}</p>
                  </div>
                  <div className="bg-foreground/[0.03] border border-foreground/8 p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">24h Volume</p>
                    <p className="font-mono text-sm font-medium" data-testid="text-platform-pools-volume">{formatUsd(poolPositions.summary.totalVolume24h)}</p>
                  </div>
                  <div className="bg-foreground/[0.03] border border-foreground/8 p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">Est. Daily Fees</p>
                    <p className="font-mono text-sm font-medium text-green-500" data-testid="text-platform-pools-fees">{formatUsd(poolPositions.summary.totalEstimatedDailyFees)}</p>
                  </div>
                  <div className="bg-foreground/[0.03] border border-foreground/8 p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">Pool Wallet</p>
                    <p className="font-mono text-xs text-muted-foreground truncate" data-testid="text-platform-pools-wallet">
                      <a
                        href={`https://base.blockscout.com/address/${poolPositions.summary.poolWallet}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-foreground transition-colors"
                      >
                        {poolPositions.summary.poolWallet.slice(0, 6)}...{poolPositions.summary.poolWallet.slice(-4)}
                      </a>
                    </p>
                  </div>
                </div>
                <div className="space-y-0">
                  {poolPositions.positions.map((pos, idx) => (
                    <div
                      key={pos.tokenId}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 border-t border-foreground/8 first:border-t-0 hover:bg-foreground/[0.03] transition-colors"
                      data-testid={`row-platform-pool-${idx}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-medium">{pos.token0.symbol}</span>
                          <span className="text-muted-foreground/50 font-mono text-xs">/</span>
                          <span className="font-mono text-xs text-muted-foreground">{pos.token1.symbol}</span>
                        </div>
                        <span className="font-mono text-[9px] px-1.5 py-0.5 border border-foreground/10 text-muted-foreground/60">v4 {pos.feeTier}</span>
                        {pos.dexScreenerUrl && (
                          <a
                            href={pos.dexScreenerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-muted-foreground/60 hover:text-foreground transition-colors"
                            data-testid={`link-platform-pool-${idx}`}
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-4 sm:gap-6 text-right">
                        <div>
                          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Liquidity</p>
                          <p className="font-mono text-xs">{pos.liquidityUSD != null ? formatUsd(pos.liquidityUSD) : "—"}</p>
                        </div>
                        <div>
                          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Volume 24h</p>
                          <p className="font-mono text-xs">{pos.volume24h != null ? formatUsd(pos.volume24h) : "—"}</p>
                        </div>
                        <div>
                          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Est. Fees</p>
                          <p className="font-mono text-xs text-green-500">{pos.estimatedDailyFees != null ? formatUsd(pos.estimatedDailyFees) : "—"}</p>
                        </div>
                        <div>
                          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">24h</p>
                          <PriceChange value={pos.priceChange24h ?? null} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-foreground/10 py-4">
              <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Volume Breakdown</p>
              <div className="flex items-baseline gap-6 mt-2">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">1h</p>
                  <p className="font-mono text-sm font-medium" data-testid="text-scout-vol-1h">{formatUsd(scoutData.totalVolume.h1)}</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">6h</p>
                  <p className="font-mono text-sm font-medium" data-testid="text-scout-vol-6h">{formatUsd(scoutData.totalVolume.h6)}</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-0.5">24h</p>
                  <p className="font-mono text-sm font-medium" data-testid="text-scout-vol-24h">{formatUsd(scoutData.totalVolume.h24)}</p>
                </div>
              </div>
              <MiniChart data={history} dataKey="volume24h" color="#6366f1" height={48} />
            </div>

            {liquidityFlow.length > 0 && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Liquidity Flow</p>
                <LiquidityFlowChart data={liquidityFlow} height={64} />
              </div>
            )}

            {portfolio.length > 0 && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                  Portfolio Exposure ({portfolioWithPairs.length} tokens)
                </p>
                <p className="text-xs text-muted-foreground/60 mb-3">
                  Graduated builder tokens paired with $SCOUT in liquidity pools. Shows correlation between each token and SCOUT 24h performance.
                </p>
                <div className="space-y-0">
                  {portfolioWithPairs.map((item) => {
                    const itemChange = item.pair?.priceChange?.h24 ?? null;
                    const scoutChange = item.scoutChange24h;
                    const sameDirection = itemChange !== null && scoutChange !== null && ((itemChange >= 0 && scoutChange >= 0) || (itemChange < 0 && scoutChange < 0));

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 border-t border-foreground/8 first:border-t-0 hover:bg-foreground/[0.03] transition-colors"
                        data-testid={`row-portfolio-${item.id}`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium">{item.name}</span>
                            <span className="font-mono text-xs text-primary">{item.ticker}</span>
                          </div>
                          <p className="font-mono text-xs text-muted-foreground mt-0.5">{item.author}</p>
                        </div>
                        <div className="flex items-center gap-4 sm:gap-6">
                          <div className="text-right">
                            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Price</p>
                            <p className="font-mono text-xs">{formatPrice(item.pair?.priceUsd)}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Vol 24h</p>
                            <p className="font-mono text-xs">{formatUsd(item.pair?.volume?.h24)}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">24h</p>
                            <PriceChange value={itemChange} />
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Corr</p>
                            {itemChange !== null && scoutChange !== null ? (
                              <span className={`font-mono text-xs font-medium ${sameDirection ? "text-green-600" : "text-amber-500"}`}>
                                {sameDirection ? "aligned" : "diverged"}
                              </span>
                            ) : (
                              <span className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</span>
                            )}
                          </div>
                          {item.pair?.url && (
                            <a
                              href={item.pair.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-muted-foreground/60 hover:text-foreground transition-colors"
                              data-testid={`link-portfolio-${item.id}`}
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {portfolio.filter(p => !p.pair).length > 0 && (
                  <p className="font-mono text-xs text-muted-foreground/60 mt-2">
                    {portfolio.filter(p => !p.pair).length} token(s) without market data
                  </p>
                )}
              </div>
            )}

            {analytics && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Health Metrics</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div data-testid="metric-liquidity-depth">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Liquidity Depth</p>
                    <HealthBadge value={analytics.liquidityDepth} thresholds={[0.05, 0.15]} />
                    <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">liq / mcap</p>
                    {analytics.liquidityDepth != null && analytics.liquidityDepth > 0.33 && (
                      <p className="font-mono text-[10px] text-green-600 mt-0.5">Strong organic backing</p>
                    )}
                  </div>
                  <div data-testid="metric-volume-liquidity">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Trading Velocity</p>
                    <HealthBadge value={analytics.volumeLiquidityRatio} thresholds={[1, 5]} format="number" />
                    <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">vol / liq</p>
                  </div>
                  <div data-testid="metric-buy-pressure">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Buy Pressure 24h</p>
                    {analytics.buyPressure.h24 != null ? (
                      <div>
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 h-1.5 bg-foreground/5 overflow-hidden">
                            <div
                              className={`h-full transition-all ${analytics.buyPressure.h24 >= 0.5 ? "bg-green-600" : "bg-red-500"}`}
                              style={{ width: `${analytics.buyPressure.h24 * 100}%` }}
                            />
                          </div>
                          <span className={`font-mono text-xs font-medium ${analytics.buyPressure.h24 >= 0.5 ? "text-green-600" : "text-red-500"}`}>
                            {(analytics.buyPressure.h24 * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</span>
                    )}
                  </div>
                  <div data-testid="metric-hhi">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Pool Concentration</p>
                    <HealthBadge value={analytics.hhi} thresholds={[0.5, 0.9]} format="ratio" />
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <p className="font-mono text-xs text-muted-foreground/50">HHI</p>
                      <span className={`font-mono text-xs font-medium ${
                        analytics.concentrationRisk === "diversified" ? "text-green-600" :
                        analytics.concentrationRisk === "concentrated" ? "text-amber-500" : "text-red-500"
                      }`}>{analytics.concentrationRisk}</span>
                    </div>
                    {analytics.concentrationRisk === "diversified" && (
                      <p className="font-mono text-[10px] text-green-600 mt-0.5">Organic market-making</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {historicalAnalytics && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Technical Indicators</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div data-testid="metric-vwap">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">VWAP</p>
                    {historicalAnalytics.vwap != null ? (
                      <div>
                        <p className="font-mono text-xs font-medium">{formatPrice(String(historicalAnalytics.vwap))}</p>
                        {historicalAnalytics.priceVsVwap != null && (
                          <span className={`font-mono text-xs ${historicalAnalytics.priceVsVwap >= 0 ? "text-green-600" : "text-red-500"}`}>
                            {historicalAnalytics.priceVsVwap >= 0 ? "above" : "below"} VWAP ({historicalAnalytics.priceVsVwap >= 0 ? "+" : ""}{historicalAnalytics.priceVsVwap.toFixed(1)}%)
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-muted-foreground/60">collecting data...</p>
                    )}
                  </div>
                  <div data-testid="metric-volatility">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Rolling Volatility</p>
                    {historicalAnalytics.volatility != null ? (
                      <div>
                        <p className="font-mono text-xs font-medium">{historicalAnalytics.volatility.toFixed(1)}%</p>
                        <div className="w-full h-1.5 bg-foreground/5 mt-1 overflow-hidden">
                          <div
                            className={`h-full transition-all ${historicalAnalytics.volatility < 5 ? "bg-green-600" : historicalAnalytics.volatility < 20 ? "bg-amber-500" : "bg-red-500"}`}
                            style={{ width: `${Math.min(historicalAnalytics.volatility, 100)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-muted-foreground/60">collecting data...</p>
                    )}
                  </div>
                  <div data-testid="metric-snapshots">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Data Points</p>
                    <p className="font-mono text-xs font-medium">{historicalAnalytics.snapshotCount} snapshots</p>
                    <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">1 per hour</p>
                  </div>
                  <div data-testid="metric-rsi">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">RSI (14)</p>
                    {historicalAnalytics.rsi != null ? (
                      <div>
                        <p className={`font-mono text-sm font-medium ${
                          historicalAnalytics.rsi < 30 ? "text-green-600" :
                          historicalAnalytics.rsi > 70 ? "text-red-500" : "text-amber-500"
                        }`}>
                          {historicalAnalytics.rsi.toFixed(1)}
                        </p>
                        <div className="relative w-full h-1.5 bg-foreground/5 mt-1 overflow-visible">
                          <div className="absolute left-[30%] top-0 w-px h-1.5 bg-green-600/30" />
                          <div className="absolute left-[70%] top-0 w-px h-1.5 bg-red-500/30" />
                          <div
                            className={`absolute top-[-1px] w-2 h-2 rounded-full ${
                              historicalAnalytics.rsi < 30 ? "bg-green-600" :
                              historicalAnalytics.rsi > 70 ? "bg-red-500" : "bg-amber-500"
                            }`}
                            style={{ left: `${Math.min(Math.max(historicalAnalytics.rsi, 0), 100)}%`, transform: "translateX(-50%)" }}
                          />
                        </div>
                        <p className={`font-mono text-xs mt-1 ${
                          historicalAnalytics.rsi < 30 ? "text-green-600" :
                          historicalAnalytics.rsi > 70 ? "text-red-500" : "text-muted-foreground/60"
                        }`}>
                          {historicalAnalytics.rsi < 30 ? "oversold" : historicalAnalytics.rsi > 70 ? "overbought" : "neutral"}
                        </p>
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-muted-foreground/60">collecting data...</p>
                    )}
                  </div>
                </div>

                {historicalAnalytics.builderBetas.length > 0 && (
                  <div className="mt-4">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Builder Beta</p>
                    <p className="text-xs text-muted-foreground/60 mb-2">&gt;1 amplified · &lt;1 dampened · negative = inverse to SCOUT</p>
                    <div className="space-y-0">
                      {historicalAnalytics.builderBetas.map((b) => (
                        <div key={b.tokenAddress} className="flex items-center justify-between py-1.5 border-t border-foreground/8 first:border-t-0" data-testid={`row-beta-${b.ticker}`}>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium">{b.name}</span>
                            <span className="font-mono text-[11px] text-primary">{b.ticker}</span>
                          </div>
                          {b.beta != null ? (
                            <span className={`font-mono text-xs font-medium ${b.beta > 1 ? "text-red-500" : b.beta > 0 ? "text-green-600" : "text-amber-500"}`}>
                              {b.beta.toFixed(2)}x
                            </span>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {historicalAnalytics && (historicalAnalytics.maxDrawdown != null || historicalAnalytics.sharpeRatio != null || historicalAnalytics.tokenVelocity != null) && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Risk Metrics</p>
                <div className="grid grid-cols-3 gap-4">
                  <div data-testid="metric-max-drawdown">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Max Drawdown</p>
                    {historicalAnalytics.maxDrawdown != null ? (
                      <div>
                        <p className="font-mono text-sm font-medium text-red-500">{historicalAnalytics.maxDrawdown.toFixed(1)}%</p>
                        <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">peak-to-trough</p>
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</p>
                    )}
                  </div>
                  <div data-testid="metric-sharpe-ratio">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Sharpe Ratio</p>
                    {historicalAnalytics.sharpeRatio != null ? (
                      <div>
                        <p className={`font-mono text-sm font-medium ${
                          historicalAnalytics.sharpeRatio > 1 ? "text-green-600" :
                          historicalAnalytics.sharpeRatio >= 0 ? "text-amber-500" : "text-red-500"
                        }`}>
                          {historicalAnalytics.sharpeRatio.toFixed(2)}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">
                          {historicalAnalytics.sharpeRatio > 1 ? "good risk-adjusted" : historicalAnalytics.sharpeRatio >= 0 ? "moderate" : "negative returns"}
                        </p>
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</p>
                    )}
                  </div>
                  <div data-testid="metric-token-velocity">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Token Velocity</p>
                    {historicalAnalytics.tokenVelocity != null ? (
                      <div>
                        <p className={`font-mono text-sm font-medium ${
                          historicalAnalytics.tokenVelocity > 5 ? "text-red-500" :
                          historicalAnalytics.tokenVelocity >= 1 ? "text-amber-500" : "text-green-600"
                        }`}>
                          {historicalAnalytics.tokenVelocity.toFixed(2)}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">
                          {historicalAnalytics.tokenVelocity > 5 ? "speculative" : historicalAnalytics.tokenVelocity >= 1 ? "active" : "holder"}
                        </p>
                        {historicalAnalytics.tokenVelocity < 1 && (
                          <p className="font-mono text-[10px] text-green-600 mt-0.5">Community-driven, not speculative</p>
                        )}
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {analytics && analytics.poolDominance.length > 0 && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Pool Dominance</p>
                <div className="flex h-4 w-full overflow-hidden bg-foreground/5" data-testid="chart-pool-dominance">
                  {analytics.poolDominance.map((p, i) => {
                    const colors = ["bg-primary", "bg-blue-500", "bg-indigo-500", "bg-purple-500", "bg-pink-500", "bg-emerald-500", "bg-amber-500", "bg-red-500"];
                    return (
                      <div
                        key={i}
                        className={`h-full ${colors[i % colors.length]} transition-all`}
                        style={{ width: `${p.share}%` }}
                        title={`${p.pair}: ${p.share.toFixed(1)}%`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2 space-y-0">
                  {analytics.poolDominance.map((p, i) => {
                    const colors = ["text-primary", "text-blue-500", "text-indigo-500", "text-purple-500", "text-pink-500", "text-emerald-500", "text-amber-500", "text-red-500"];
                    const isTopEfficiency = p.capitalEfficiency != null && p.capitalEfficiency === maxCapEff && maxCapEff > 0;
                    return (
                      <div key={i} className="flex items-center justify-between py-1 border-t border-foreground/8 first:border-t-0" data-testid={`row-pool-${i}`}>
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs ${colors[i % colors.length]}`}>{"\u25CF"}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">{p.pair}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-[11px] text-muted-foreground/60">{formatUsd(p.liquidity)} liq</span>
                          <span className="font-mono text-[11px] text-muted-foreground/60">{formatUsd(p.volume24h)} vol</span>
                          {p.capitalEfficiency != null && (
                            <span className={`font-mono text-[11px] ${isTopEfficiency ? "text-green-600 font-medium" : "text-muted-foreground/60"}`}>
                              {p.capitalEfficiency.toFixed(0)}% APY
                              {isTopEfficiency && <span className="ml-0.5 text-[10px]">★</span>}
                            </span>
                          )}
                          <span className="font-mono text-[11px] font-medium">{p.share.toFixed(1)}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {analytics.aggregateByQuote && analytics.aggregateByQuote.length > 1 && (
                  <div className="mt-3 pt-2 border-t border-foreground/8">
                    <p className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground/60 mb-1.5">By Quote Asset</p>
                    <div className="flex flex-wrap gap-3">
                      {analytics.aggregateByQuote.map((q) => (
                        <div key={q.quote} className="font-mono text-[11px] text-muted-foreground">
                          {q.quote}: {q.liquidityShare.toFixed(1)}% liq · {q.volumeShare.toFixed(1)}% vol
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {analytics && analytics.partnerAnalytics && analytics.partnerAnalytics.length > 0 && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Partner Token Analytics</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {analytics.partnerAnalytics.map((pa) => (
                    <div key={pa.partnerToken.address} className="border border-foreground/8 p-3" data-testid={`partner-${pa.partnerToken.symbol}`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs font-medium">{pa.pairLabel}</span>
                        {pa.correlationDirection && (
                          <span className={`font-mono text-xs px-1.5 py-0.5 ${
                            pa.correlationDirection === "aligned" ? "bg-green-600/10 text-green-600" : "bg-amber-500/10 text-amber-500"
                          }`}>{pa.correlationDirection}</span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div>
                          <p className="font-mono text-xs text-muted-foreground/60">Price</p>
                          <p className="font-mono text-xs">{pa.price ? `$${parseFloat(pa.price).toFixed(6)}` : "\u2014"}</p>
                        </div>
                        <div>
                          <p className="font-mono text-xs text-muted-foreground/60">24h Change</p>
                          <p className={`font-mono text-xs ${(pa.priceChange24h ?? 0) >= 0 ? "text-green-600" : "text-red-500"}`}>
                            {pa.priceChange24h != null ? `${pa.priceChange24h >= 0 ? "+" : ""}${pa.priceChange24h.toFixed(1)}%` : "\u2014"}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-xs text-muted-foreground/60">Liquidity</p>
                          <p className="font-mono text-xs">{formatUsd(pa.liquidity)}</p>
                        </div>
                        <div>
                          <p className="font-mono text-xs text-muted-foreground/60">Volume 24h</p>
                          <p className="font-mono text-xs">{formatUsd(pa.volume24h)}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground/50 border-t border-foreground/8 pt-1.5">
                        <span>{pa.poolShare.toFixed(1)}% of liq</span>
                        <span>{pa.volumeShare.toFixed(1)}% of vol</span>
                        <span>{pa.buys24h}B / {pa.sells24h}S</span>
                      </div>
                      {(pa.priceImpact100 != null || pa.priceImpact1000 != null) && (
                        <div className="flex gap-3 mt-1.5 text-xs text-muted-foreground/60">
                          {pa.priceImpact100 != null && <span>$100 impact: {pa.priceImpact100.toFixed(2)}%</span>}
                          {pa.priceImpact1000 != null && <span>$1K impact: {pa.priceImpact1000.toFixed(2)}%</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {fairLaunchScore && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">Fair Launch Health</p>
                <p className="text-xs text-muted-foreground/60 mb-4">
                  Multi-dimensional scoring vs typical fair launch benchmarks (dashed line). No pre-mine, no VC allocation, 100% community-driven.
                </p>
                <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-4" data-testid="fair-launch-health">
                  <RadarChart scores={fairLaunchScore.scores} overall={fairLaunchScore.overall} grade={fairLaunchScore.grade} />
                  <div className="mt-3 pt-3 border-t border-foreground/8">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {fairLaunchScore.scores.map((s) => (
                        <div key={s.name} className="flex items-center justify-between">
                          <span className="font-mono text-[11px] text-muted-foreground/60">{s.name}</span>
                          <div className="flex items-center gap-2">
                            <span className={`font-mono text-[11px] font-medium ${s.score > 70 ? "text-green-600" : s.score > 40 ? "text-amber-500" : "text-red-500"}`}>
                              {s.score.toFixed(0)}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground/50">{s.raw}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {historicalAnalytics?.macd && historicalAnalytics.macd.line.length > 1 && (() => {
              const macd = historicalAnalytics.macd!;
              const allVals = [...macd.line, ...macd.signal, ...macd.histogram];
              const macdMin = Math.min(...allVals);
              const macdMax = Math.max(...allVals);
              const macdRange = macdMax - macdMin || 1;
              const w = 600;
              const h = 120;
              const n = macd.line.length;
              const toX = (i: number) => (i / (n - 1)) * w;
              const toY = (v: number) => h - ((v - macdMin) / macdRange) * (h - 8) - 4;
              const zeroY = toY(0);
              const linePoints = macd.line.map((v, i) => `${toX(i)},${toY(v)}`).join(" ");
              const signalPoints = macd.signal.map((v, i) => `${toX(i)},${toY(v)}`).join(" ");
              const barWidth = Math.max(w / n * 0.6, 1);
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-macd">
                  <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">MACD (12, 26, 9)</p>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 120 }} preserveAspectRatio="none">
                    {macd.histogram.map((v, i) => (
                      <rect
                        key={i}
                        x={toX(i) - barWidth / 2}
                        y={v >= 0 ? toY(v) : zeroY}
                        width={barWidth}
                        height={Math.abs(toY(v) - zeroY)}
                        fill={v >= 0 ? "#16a34a" : "#dc2626"}
                        opacity={0.5}
                      />
                    ))}
                    <line x1={0} y1={zeroY} x2={w} y2={zeroY} stroke="#94a3b8" strokeWidth="0.5" opacity="0.3" />
                    <polyline points={linePoints} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeLinejoin="round" />
                    <polyline points={signalPoints} fill="none" stroke="#f97316" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                  <div className="flex gap-4 mt-2">
                    <span className="font-mono text-xs flex items-center gap-1"><span className="w-3 h-0.5 bg-[#3b82f6] inline-block" />MACD</span>
                    <span className="font-mono text-xs flex items-center gap-1"><span className="w-3 h-0.5 bg-[#f97316] inline-block" />Signal</span>
                    <span className="font-mono text-xs flex items-center gap-1"><span className="w-3 h-2 bg-[#16a34a]/50 inline-block" />Histogram</span>
                  </div>
                </div>
              );
            })()}

            {volumeFlow.length > 1 && (() => {
              const adData = volumeFlow;
              const values = adData.map(d => d.value);
              const adMin = Math.min(...values);
              const adMax = Math.max(...values);
              const adRange = adMax - adMin || 1;
              const w = 600;
              const h = 100;
              const n = adData.length;
              const toX = (i: number) => (i / (n - 1)) * w;
              const toY = (v: number) => h - ((v - adMin) / adRange) * (h - 8) - 4;
              const points = values.map((v, i) => `${toX(i)},${toY(v)}`).join(" ");
              const lastVal = values[values.length - 1];
              const firstVal = values[0];
              const trending = lastVal >= firstVal;
              const lineColor = trending ? "#16a34a" : "#dc2626";
              const areaPoints = `${toX(0)},${h} ${points} ${toX(n - 1)},${h}`;
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-accumulation-distribution">
                  <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Volume Flow</p>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 100 }} preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="ad-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={lineColor} stopOpacity="0.3" />
                        <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <polygon points={areaPoints} fill="url(#ad-grad)" />
                    <polyline points={points} fill="none" stroke={lineColor} strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                  <p className={`font-mono text-xs mt-1 ${trending ? "text-green-600" : "text-red-500"}`}>
                    {trending ? "Accumulation phase" : "Distribution phase"}
                  </p>
                </div>
              );
            })()}

            {feeRevenue.length > 1 && (() => {
              const frData = feeRevenue;
              const cumulativeValues = frData.map(d => d.cumulativeFees);
              const frMax = Math.max(...cumulativeValues);
              const frMin = Math.min(...cumulativeValues);
              const frRange = frMax - frMin || 1;
              const w = 600;
              const h = 120;
              const n = frData.length;
              const toX = (i: number) => (i / (n - 1)) * w;
              const toY = (v: number) => h - ((v - frMin) / frRange) * (h - 8) - 4;
              const points = cumulativeValues.map((v, i) => `${toX(i)},${toY(v)}`).join(" ");
              const areaPoints = `${toX(0)},${h} ${points} ${toX(n - 1)},${h}`;
              const totalCumulative = cumulativeValues[cumulativeValues.length - 1];
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-fee-revenue">
                  <div className="flex items-baseline justify-between mb-3">
                    <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground">Fee Revenue</p>
                    <span className="font-mono text-xs text-green-600 font-medium">{formatUsd(totalCumulative)} total</span>
                  </div>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 120 }} preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="fee-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#16a34a" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#16a34a" stopOpacity="0.05" />
                      </linearGradient>
                    </defs>
                    <polygon points={areaPoints} fill="url(#fee-grad)" />
                    <polyline points={points} fill="none" stroke="#16a34a" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                </div>
              );
            })()}

            {correlationMatrix && correlationMatrix.tokens.length > 1 && (() => {
              const tokens = correlationMatrix.tokens;
              const matrix = correlationMatrix.matrix;
              const n = tokens.length;
              const cellSize = 40;
              const labelWidth = 50;
              const labelHeight = 50;
              const svgW = labelWidth + n * cellSize;
              const svgH = labelHeight + n * cellSize;
              const getColor = (v: number) => {
                if (v > 0) return `rgba(22, 163, 74, ${Math.abs(v) * 0.8})`;
                if (v < 0) return `rgba(220, 38, 38, ${Math.abs(v) * 0.8})`;
                return "rgba(148, 163, 184, 0.2)";
              };
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-correlation-matrix">
                  <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Correlation Matrix</p>
                  <div className="overflow-x-auto">
                    <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full" style={{ minWidth: svgW, maxHeight: 400 }}>
                      {tokens.map((t, i) => (
                        <text key={`xt-${i}`} x={labelWidth + i * cellSize + cellSize / 2} y={labelHeight - 5} textAnchor="middle" className="fill-muted-foreground" fontSize="10" fontFamily="monospace">{t}</text>
                      ))}
                      {tokens.map((t, i) => (
                        <text key={`yt-${i}`} x={labelWidth - 5} y={labelHeight + i * cellSize + cellSize / 2 + 3} textAnchor="end" className="fill-muted-foreground" fontSize="10" fontFamily="monospace">{t}</text>
                      ))}
                      {matrix.map((row, ri) =>
                        row.map((val, ci) => (
                          <g key={`cell-${ri}-${ci}`}>
                            <rect
                              x={labelWidth + ci * cellSize}
                              y={labelHeight + ri * cellSize}
                              width={cellSize}
                              height={cellSize}
                              fill={getColor(val)}
                              stroke="currentColor"
                              strokeWidth="0.5"
                              className="text-foreground/5"
                              data-testid={`cell-corr-${ri}-${ci}`}
                            />
                            <text
                              x={labelWidth + ci * cellSize + cellSize / 2}
                              y={labelHeight + ri * cellSize + cellSize / 2 + 3}
                              textAnchor="middle"
                              className="fill-foreground"
                              fontSize="9"
                              fontFamily="monospace"
                            >
                              {val.toFixed(2)}
                            </text>
                          </g>
                        ))
                      )}
                    </svg>
                  </div>
                </div>
              );
            })()}

            {historicalAnalytics?.volumeProfile && historicalAnalytics.volumeProfile.length > 0 && (() => {
              const vp = historicalAnalytics.volumeProfile!;
              const maxVol = Math.max(...vp.map(v => v.volume));
              const currentPrice = historicalAnalytics.currentPrice;
              const barH = 16;
              const labelW = 70;
              const chartW = 500;
              const svgW = labelW + chartW;
              const svgH = vp.length * (barH + 2) + 4;
              let closestIdx = 0;
              if (currentPrice != null) {
                let minDist = Infinity;
                vp.forEach((v, i) => {
                  const dist = Math.abs(v.priceLevel - currentPrice);
                  if (dist < minDist) { minDist = dist; closestIdx = i; }
                });
              }
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-volume-profile">
                  <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Volume Profile</p>
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full" style={{ maxHeight: 300 }}>
                    {vp.map((v, i) => {
                      const y = i * (barH + 2) + 2;
                      const barW = maxVol > 0 ? (v.volume / maxVol) * (chartW - 10) : 0;
                      const isCurrentLevel = currentPrice != null && i === closestIdx;
                      return (
                        <g key={i}>
                          <text x={labelW - 5} y={y + barH / 2 + 3} textAnchor="end" className="fill-muted-foreground" fontSize="9" fontFamily="monospace">
                            {formatPrice(String(v.priceLevel))}
                          </text>
                          <rect
                            x={labelW}
                            y={y}
                            width={barW}
                            height={barH}
                            fill={isCurrentLevel ? "#3b82f6" : "#6366f1"}
                            opacity={isCurrentLevel ? 0.8 : 0.4}
                            rx={1}
                          />
                          {isCurrentLevel && (
                            <text x={labelW + barW + 4} y={y + barH / 2 + 3} className="fill-blue-500" fontSize="9" fontFamily="monospace">◄ current</text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              );
            })()}

            {builderRevenue && (() => {
              const br = builderRevenue;
              const maxRev = Math.max(...br.builders.map(b => b.dailyRevenue), 0.001);
              const barChartW = 600;
              const barChartH = Math.max(br.builders.length * 28 + 10, 60);
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-builder-revenue">
                  <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                    Builder Revenue ({(br.builderFeeShare * 100).toFixed(0)}% Fee Share)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                    <div className="bg-foreground/[0.03] border border-foreground/8 p-3" data-testid="stat-daily-revenue">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Daily Revenue</p>
                      <p className="font-mono text-sm font-medium text-green-600">{formatUsd(br.totalDailyRevenue)}</p>
                    </div>
                    <div className="bg-foreground/[0.03] border border-foreground/8 p-3" data-testid="stat-annual-revenue">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Annualized</p>
                      <p className="font-mono text-sm font-medium">{formatUsd(br.totalAnnualizedRevenue)}</p>
                    </div>
                    <div className="bg-foreground/[0.03] border border-foreground/8 p-3" data-testid="stat-ecosystem-fees">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Ecosystem Fees/Day</p>
                      <p className="font-mono text-sm font-medium">{formatUsd(br.scoutEcosystemDailyFees)}</p>
                    </div>
                  </div>
                  {br.builders.length > 0 && (
                    <div>
                      <svg viewBox={`0 0 ${barChartW} ${barChartH}`} className="w-full" style={{ maxHeight: 300 }}>
                        {br.builders.map((b, i) => {
                          const y = i * 28 + 5;
                          const barW = maxRev > 0 ? (b.dailyRevenue / maxRev) * (barChartW - 160) : 0;
                          return (
                            <g key={b.tokenAddress}>
                              <text x={0} y={y + 12} className="fill-muted-foreground" fontSize="10" fontFamily="monospace">{b.name}</text>
                              <text x={75} y={y + 12} className="fill-primary" fontSize="9" fontFamily="monospace">{b.ticker}</text>
                              <rect x={110} y={y + 2} width={barW} height={16} fill="#16a34a" opacity={0.5} rx={1} />
                              <text x={115 + barW} y={y + 13} className="fill-foreground" fontSize="9" fontFamily="monospace">{formatUsd(b.dailyRevenue)}/d</text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  )}
                </div>
              );
            })()}

            {historicalAnalytics?.comparativePerformance && historicalAnalytics.comparativePerformance.scoutIndexed.length > 1 && (() => {
              const cp = historicalAnalytics.comparativePerformance!;
              const allVals = [...cp.scoutIndexed, ...cp.ethIndexed];
              const cpMin = Math.min(...allVals);
              const cpMax = Math.max(...allVals);
              const cpRange = cpMax - cpMin || 1;
              const w = 600;
              const h = 140;
              const n = cp.scoutIndexed.length;
              const toX = (i: number) => (i / (n - 1)) * w;
              const toY = (v: number) => h - ((v - cpMin) / cpRange) * (h - 12) - 6;
              const baselineY = toY(100);
              const scoutPoints = cp.scoutIndexed.map((v, i) => `${toX(i)},${toY(v)}`).join(" ");
              const ethPoints = cp.ethIndexed.map((v, i) => `${toX(i)},${toY(v)}`).join(" ");
              const scoutLast = cp.scoutIndexed[cp.scoutIndexed.length - 1];
              const ethLast = cp.ethIndexed[cp.ethIndexed.length - 1];
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-comparative-performance">
                  <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">SCOUT vs ETH Performance (Indexed)</p>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 140 }} preserveAspectRatio="none">
                    {baselineY >= 0 && baselineY <= h && (
                      <line x1={0} y1={baselineY} x2={w} y2={baselineY} stroke="#94a3b8" strokeWidth="0.5" strokeDasharray="4,3" opacity="0.4" />
                    )}
                    <polyline points={ethPoints} fill="none" stroke="#627eea" strokeWidth="1.5" strokeLinejoin="round" opacity="0.7" />
                    <polyline points={scoutPoints} fill="none" stroke="#16a34a" strokeWidth="2" strokeLinejoin="round" />
                  </svg>
                  <div className="flex gap-6 mt-2">
                    <span className="font-mono text-xs flex items-center gap-1">
                      <span className="w-3 h-0.5 bg-[#16a34a] inline-block" />
                      SCOUT <span className={scoutLast >= 100 ? "text-green-600" : "text-red-500"}>{scoutLast.toFixed(1)}</span>
                    </span>
                    <span className="font-mono text-xs flex items-center gap-1">
                      <span className="w-3 h-0.5 bg-[#627eea] inline-block" />
                      ETH <span className={ethLast >= 100 ? "text-green-600" : "text-red-500"}>{ethLast.toFixed(1)}</span>
                    </span>
                    <span className="font-mono text-xs text-muted-foreground/60">100 = starting point</span>
                  </div>
                </div>
              );
            })()}

            {(priceImpact || holders) && (
              <div className="border-t border-foreground/10 py-4" data-testid="section-liquidity-depth-holders">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">Liquidity Depth & Distribution</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {priceImpact && priceImpact.aggregateImpacts.length > 0 && (
                    <div data-testid="chart-price-impact">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Price Impact (Slippage)</p>
                      {(() => {
                        const impacts = priceImpact.aggregateImpacts;
                        const maxImpact = Math.max(...impacts.map(i => i.priceImpactPercent), 0.01);
                        const stepW = 400;
                        const stepH = impacts.length * 28 + 10;
                        return (
                          <svg viewBox={`0 0 ${stepW} ${stepH}`} className="w-full" style={{ maxHeight: 200 }}>
                            {impacts.map((imp, i) => {
                              const y = i * 28 + 5;
                              const barW = (imp.priceImpactPercent / maxImpact) * (stepW - 130);
                              const label = imp.tradeSize >= 1000 ? `$${(imp.tradeSize / 1000).toFixed(0)}K` : `$${imp.tradeSize}`;
                              const impactColor = imp.priceImpactPercent < 1 ? "#16a34a" : imp.priceImpactPercent < 5 ? "#f59e0b" : "#dc2626";
                              return (
                                <g key={i}>
                                  <text x={0} y={y + 13} className="fill-muted-foreground" fontSize="10" fontFamily="monospace">{label}</text>
                                  <rect x={50} y={y + 2} width={barW} height={16} fill={impactColor} opacity={0.5} rx={1} />
                                  <text x={55 + barW} y={y + 13} fill={impactColor} fontSize="9" fontFamily="monospace">{imp.priceImpactPercent.toFixed(2)}%</text>
                                </g>
                              );
                            })}
                          </svg>
                        );
                      })()}
                      <p className="font-mono text-xs text-muted-foreground/50 mt-1">Total liquidity: {formatUsd(priceImpact.totalLiquidity)}</p>
                    </div>
                  )}
                  {holders && holders.holders.length > 0 && (
                    <div data-testid="chart-holder-distribution">
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">
                        Top Holders ({holders.totalHolders} total · {holders.topHolderConcentration.toFixed(1)}% top concentration)
                      </p>
                      <div className="space-y-0">
                        {holders.holders.slice(0, 20).map((h, i) => {
                          const truncAddr = `${h.address.slice(0, 6)}...${h.address.slice(-4)}`;
                          return (
                            <div key={i} className="flex items-center gap-2 py-1 border-t border-foreground/8 first:border-t-0" data-testid={`row-holder-${i}`}>
                              <span className="font-mono text-[10px] text-muted-foreground/60 w-5 text-right">{i + 1}</span>
                              <span className="font-mono text-[11px] text-muted-foreground w-24 truncate">{truncAddr}</span>
                              <div className="flex-1 h-2 bg-foreground/5 overflow-hidden">
                                <div className="h-full bg-primary/60" style={{ width: `${Math.min(h.percentage, 100)}%` }} />
                              </div>
                              <span className="font-mono text-[11px] font-medium w-14 text-right">{h.percentage.toFixed(1)}%</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {valuations && (
              <div className="border-t border-foreground/10 py-4">
                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-4">Treasury</p>

                <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-4 mb-4" data-testid="treasury-composition">
                  <div className="flex items-baseline justify-between mb-3">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60">Pool Composition</p>
                  </div>
                  {valuations.treasury.composition.length > 0 && (
                    <DonutChart
                      totalValue={valuations.treasury.totalValue}
                      segments={valuations.treasury.composition.map((c, i) => {
                        const colors = ["#6366f1", "#3b82f6", "#8b5cf6", "#a855f7", "#ec4899", "#10b981"];
                        return {
                          label: c.pool,
                          value: c.liquidity,
                          percent: c.allocationPercent,
                          color: colors[i % colors.length],
                          apy: c.feeYieldPercent,
                        };
                      })}
                    />
                  )}
                </div>

                {valuations.treasury.partnerExposure.length > 0 && (
                  <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3 mb-4" data-testid="partner-exposure">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Partner Token Exposure</p>
                    {valuations.treasury.partnerExposure.map((pe) => (
                      <div key={pe.address} className="py-2 border-t border-foreground/8 first:border-t-0">
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium">{pe.symbol}</span>
                            <span className="font-mono text-xs text-muted-foreground/60">{pe.portfolioWeight.toFixed(1)}% weight</span>
                            {pe.correlationToScout && (
                              <span className={`font-mono text-xs px-1 ${pe.correlationToScout === "aligned" ? "bg-green-600/10 text-green-600" : "bg-amber-500/10 text-amber-500"}`}>
                                {pe.correlationToScout}
                              </span>
                            )}
                          </div>
                          <span className={`font-mono text-[11px] ${(pe.priceChange24h ?? 0) >= 0 ? "text-green-600" : "text-red-500"}`}>
                            {pe.priceChange24h != null ? `${pe.priceChange24h >= 0 ? "+" : ""}${pe.priceChange24h.toFixed(1)}%` : ""}
                          </span>
                        </div>
                        <div className="flex gap-3 text-xs text-muted-foreground/50">
                          <span>Exposure: {formatUsd(pe.scoutLiquidityExposure)}</span>
                          {pe.marketCap != null && <span>MCap: {formatUsd(pe.marketCap)}</span>}
                        </div>
                        <div className="flex gap-2 mt-1.5">
                          {pe.impactScenarios.map((s) => (
                            <div key={s.label} className="flex-1 bg-foreground/5 p-1.5 text-center">
                              <p className="font-mono text-xs text-muted-foreground/60">{s.label} {pe.symbol}</p>
                              <p className="font-mono text-[11px] font-medium">{formatUsd(s.impliedPoolValue)}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <p className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-4 mt-6">Valuations</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3" data-testid="valuation-nav">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Net Asset Value</p>
                    <p className="font-mono text-sm font-medium">{formatUsd(valuations.nav.portfolioValue)}</p>
                    <p className="font-mono text-[11px] text-muted-foreground mt-1">{valuations.nav.graduatedCount} builder tokens</p>
                    {valuations.nav.navPremiumDiscount != null && (
                      <p className={`font-mono text-xs mt-1 ${valuations.nav.navPremiumDiscount >= 0 ? "text-amber-500" : "text-green-600"}`}>
                        {valuations.nav.navPremiumDiscount >= 0 ? "+" : ""}{valuations.nav.navPremiumDiscount.toFixed(1)}% {valuations.nav.navPremiumDiscount >= 0 ? "premium" : "discount"} to NAV
                      </p>
                    )}
                  </div>

                  <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3" data-testid="valuation-fee-yield">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Fee Yield</p>
                    <div className="flex items-baseline gap-3">
                      <div>
                        <p className="font-mono text-sm font-medium">{valuations.feeYield.feeYieldPercent != null ? `${valuations.feeYield.feeYieldPercent.toFixed(1)}%` : "\u2014"}</p>
                        <p className="font-mono text-xs text-muted-foreground/50">annual yield</p>
                      </div>
                      <div>
                        <p className="font-mono text-xs">{valuations.feeYield.pFeeRatio != null ? `${valuations.feeYield.pFeeRatio.toFixed(1)}x` : "\u2014"}</p>
                        <p className="font-mono text-xs text-muted-foreground/50">P/Fee</p>
                      </div>
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground mt-1">
                      {formatUsd(valuations.feeYield.dailyFees)}/day · {formatUsd(valuations.feeYield.annualizedFees)}/yr
                    </p>
                    <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">{(valuations.feeYield.swapFeeRate * 100).toFixed(1)}% swap fee</p>
                    <p className="font-mono text-[10px] text-green-600 mt-1">Revenue flows to community LPs, not team/VCs</p>
                  </div>
                </div>

                {valuations.nvt && (
                  <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3 mb-4" data-testid="valuation-nvt">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Network Value to Transactions (NVT)</p>
                    <div className="flex items-baseline gap-3">
                      <div>
                        <p className="font-mono text-sm font-medium">{valuations.nvt.ratio != null ? valuations.nvt.ratio.toFixed(2) : "\u2014"}</p>
                        <p className="font-mono text-xs text-muted-foreground/50">NVT ratio</p>
                      </div>
                      <span className={`font-mono text-xs font-medium px-1.5 py-0.5 ${
                        valuations.nvt.signal === "undervalued" ? "bg-green-600/10 text-green-600" :
                        valuations.nvt.signal === "fair" ? "bg-amber-500/10 text-amber-500" :
                        "bg-red-500/10 text-red-500"
                      }`}>
                        {valuations.nvt.signal}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground/60 mt-1">
                      {valuations.nvt.signal === "undervalued" ? "High transaction activity relative to market cap" :
                       valuations.nvt.signal === "fair" ? "Transaction activity proportional to valuation" :
                       "Speculative premium exceeds transaction volume"}
                    </p>
                  </div>
                )}

                {valuations.platformMetrics && (
                  <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3 mb-4" data-testid="platform-metrics">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Platform Metrics</p>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <p className="font-mono text-xs text-muted-foreground/60 mb-0.5">Revenue / Builder</p>
                        {valuations.platformMetrics.revenuePerBuilder != null ? (
                          <p className="font-mono text-sm font-medium">{formatUsd(valuations.platformMetrics.revenuePerBuilder)}<span className="text-muted-foreground/50 text-xs">/yr</span></p>
                        ) : (
                          <p className="font-mono text-xs text-muted-foreground/60">Awaiting first graduation</p>
                        )}
                      </div>
                      <div>
                        <p className="font-mono text-xs text-muted-foreground/60 mb-0.5">Liquidity / Builder</p>
                        {valuations.platformMetrics.liquidityPerBuilder != null ? (
                          <p className="font-mono text-sm font-medium">{formatUsd(valuations.platformMetrics.liquidityPerBuilder)}</p>
                        ) : (
                          <p className="font-mono text-xs text-muted-foreground/60">Awaiting first graduation</p>
                        )}
                      </div>
                      <div>
                        <p className="font-mono text-xs text-muted-foreground/60 mb-0.5">Fair Launch Premium</p>
                        {valuations.platformMetrics.fairLaunchPremium != null ? (
                          <div>
                            <p className={`font-mono text-sm font-medium ${valuations.platformMetrics.fairLaunchPremium > 0 ? "text-green-600" : "text-amber-500"}`}>
                              {(valuations.platformMetrics.fairLaunchPremium * 100).toFixed(1)}%
                            </p>
                            <p className="font-mono text-[10px] text-muted-foreground/50">
                              {valuations.platformMetrics.fairLaunchPremium > 0 ? "MC exceeds liquidity backing" : "MC below liquidity backing"}
                            </p>
                          </div>
                        ) : (
                          <p className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {valuations.feeYield.poolFees && valuations.feeYield.poolFees.length > 0 && (
                  <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3 mb-4" data-testid="pool-fee-breakdown">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Pool Fee Breakdown</p>
                    <div className="space-y-0">
                      {valuations.feeYield.poolFees.map((pf, i) => (
                        <div key={i} className="flex items-center justify-between py-1.5 border-t border-foreground/8 first:border-t-0" data-testid={`fee-pool-${i}`}>
                          <span className="font-mono text-[11px]">{pf.pair}</span>
                          <div className="flex items-center gap-3 font-mono text-[11px]">
                            <span className="text-muted-foreground/60">{formatUsd(pf.dailyFees)}/d</span>
                            <span className="text-muted-foreground/60">{formatUsd(pf.annualizedFees)}/yr</span>
                            <span className="font-medium w-12 text-right">{pf.feeShare.toFixed(1)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3 mb-4" data-testid="valuation-liquidity">
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Liquidity Coverage</p>
                  <div className="flex items-baseline gap-4">
                    <div>
                      <p className="font-mono text-sm font-medium">{valuations.liquidityCoverage.ratio?.toFixed(1) ?? "\u2014"}x</p>
                      <p className="font-mono text-xs text-muted-foreground/50">MC / liquidity</p>
                    </div>
                    <span className={`font-mono text-xs font-medium ${
                      valuations.liquidityCoverage.health === "strong" ? "text-green-600" :
                      valuations.liquidityCoverage.health === "moderate" ? "text-amber-500" : "text-red-500"
                    }`}>
                      {valuations.liquidityCoverage.health}
                    </span>
                  </div>
                  {valuations.liquidityCoverage.health === "strong" && (
                    <p className="font-mono text-[10px] text-green-600 mt-1">Strong organic backing — fair launch advantage</p>
                  )}
                </div>

                <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3 mb-4" data-testid="valuation-projections">
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Growth Projections</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="font-mono text-xs uppercase text-muted-foreground/60 mb-1.5">Volume Scenarios</p>
                      {valuations.volumeBased.projections.map((p) => (
                        <div key={p.label} className="flex items-center justify-between py-1 border-t border-foreground/8 first:border-t-0">
                          <span className="font-mono text-[11px] text-muted-foreground">{p.label}</span>
                          <span className="font-mono text-xs font-medium">{p.impliedMc != null ? formatUsd(p.impliedMc) : "\u2014"}</span>
                        </div>
                      ))}
                    </div>
                    <div>
                      <p className="font-mono text-xs uppercase text-muted-foreground/60 mb-1.5">Builder Expansion</p>
                      {valuations.builderGrowth.projections.map((p) => (
                        <div key={p.label} className="flex items-center justify-between py-1 border-t border-foreground/8 first:border-t-0">
                          <span className="font-mono text-[11px] text-muted-foreground">{p.label} ({p.totalBuilders})</span>
                          <span className="font-mono text-xs font-medium">{p.impliedMc != null ? formatUsd(p.impliedMc) : "\u2014"}</span>
                        </div>
                      ))}
                      <p className="font-mono text-xs text-muted-foreground/50 mt-1">
                        {formatUsd(valuations.builderGrowth.valuePerBuilder)} per builder
                      </p>
                    </div>
                  </div>
                </div>

                {valuations.advancedProjections && (
                  <div className="bg-foreground/[0.03] border border-foreground/8 rounded-sm p-3 mb-4" data-testid="advanced-projections">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-2">Liquidity Growth Targets</p>
                    <div className="space-y-0">
                      {valuations.advancedProjections.liquidityTargets.map((t, i) => (
                        <div key={i} className="flex items-center justify-between py-1.5 border-t border-foreground/8 first:border-t-0">
                          <div>
                            <span className="font-mono text-xs font-medium">{t.label} liquidity</span>
                            {t.growthNeeded != null && (
                              <span className="font-mono text-xs text-muted-foreground/60 ml-2">
                                {t.growthNeeded > 0 ? "+" : ""}{t.growthNeeded.toFixed(0)}% growth
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 font-mono text-[11px]">
                            <span className="text-muted-foreground/60">fees: {formatUsd(t.impliedAnnualFees)}/yr</span>
                            {t.impliedMcAtCurrentRatio != null && (
                              <span className="font-medium">MC: {formatUsd(t.impliedMcAtCurrentRatio)}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    {valuations.advancedProjections.diversifiedMcEstimate != null && (
                      <div className="mt-2 pt-2 border-t border-foreground/8">
                        <p className="font-mono text-xs text-muted-foreground/60">
                          Diversified MC estimate (equal volume distribution): <span className="text-foreground font-medium">{formatUsd(valuations.advancedProjections.diversifiedMcEstimate)}</span>
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

          </div>
        )}
      </main>
    </div>
  );
}
