import { useState, useEffect, useCallback, useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useAccount, useConnect } from "wagmi";
import { injected } from "wagmi/connectors";
import {
  Swap,
  SwapAmountInput,
  SwapToggleButton,
  SwapButton,
  SwapMessage,
  SwapToast,
} from "@coinbase/onchainkit/swap";
import type { Token } from "@coinbase/onchainkit/token";
import {
  TrendingUp,
  TrendingDown,
  ExternalLink,
  Copy,
  ArrowLeft,
  Info,
  X,
} from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";

const ETH_TOKEN: Token = {
  address: "",
  chainId: 8453,
  decimals: 18,
  name: "Ethereum",
  symbol: "ETH",
  image: "https://wallet-api-production.s3.amazonaws.com/uploads/tokens/eth_288.png",
};

const SCOUT_TOKEN: Token = {
  address: "0x8fe435d4f6900bbbe6b48431b91833f69beacba3",
  chainId: 8453,
  decimals: 18,
  name: "Scout",
  symbol: "SCOUT",
  image: "https://builderscout.ai/builderscout-agent.jpg",
};

const SWAP_TOKENS: Token[] = [ETH_TOKEN, SCOUT_TOKEN];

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

interface AnalyticsData {
  liquidityDepth: number | null;
  volumeLiquidityRatio: number | null;
  buyPressure: { h1: number | null; h24: number | null };
  hhi: number;
  concentrationRisk: string;
  poolDominance: Array<{ pair: string; quote: string; share: number; liquidity: number; volume24h: number; volumeShare: number; capitalEfficiency: number | null }>;
  mcLiquidityRatio: number | null;
  partnerAnalytics: Array<any>;
  aggregateByQuote: Array<any>;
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

function SectionHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span>{title}</span>
      <Popover>
        <PopoverTrigger asChild>
          <button className="text-muted-foreground/40 hover:text-muted-foreground transition-colors" data-testid={`info-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
            <Info className="h-3.5 w-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="text-sm text-muted-foreground" side="top" align="start">
          {description}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function ScoutSwapDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { isConnected } = useAccount();
  const { connect } = useConnect();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" data-testid="dialog-swap-scout">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md mx-0 sm:mx-4 bg-background border border-foreground/10 rounded-t-lg sm:rounded-lg shadow-xl max-h-[85vh] sm:max-h-none flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/10">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Buy $SCOUT</h3>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            data-testid="button-close-swap"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4">
          {!isConnected ? (
            <div className="text-center py-8 space-y-4">
              <p className="text-sm text-muted-foreground">Connect your wallet to swap tokens on Base.</p>
              <button
                onClick={() => connect({ connector: injected() })}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-mono rounded transition-colors"
                data-testid="button-connect-wallet-swap"
              >
                Connect Wallet
              </button>
            </div>
          ) : (
            <div>
              <Swap>
                <SwapAmountInput
                  label="Sell"
                  swappableTokens={SWAP_TOKENS}
                  token={ETH_TOKEN}
                  type="from"
                />
                <SwapToggleButton />
                <SwapAmountInput
                  label="Buy"
                  swappableTokens={SWAP_TOKENS}
                  token={SCOUT_TOKEN}
                  type="to"
                />
                <SwapButton />
                <SwapMessage />
                <SwapToast />
              </Swap>
            </div>
          )}
        </div>
        <div className="px-4 py-3 border-t border-foreground/10">
          <p className="text-[11px] text-muted-foreground/60 font-mono text-center">
            Powered by Uniswap on Base. Swap fees apply.
          </p>
        </div>
      </div>
    </div>
  );
}

function MiniChart({ data, dataKey, color = "currentColor", height = 48, bands }: { data: SnapshotPoint[]; dataKey: "priceUsd" | "volume24h" | "liquidity"; color?: string; height?: number; bands?: BandPoint[] }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const handleMouseLeave = useCallback(() => setHoverIndex(null), []);
  const chartId = useId();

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

  const nonZeroValues = values.filter(v => v > 0);
  const minNonZero = nonZeroValues.length > 0 ? Math.min(...nonZeroValues) : 0;

  const displayValues = dataKey === "volume24h"
    ? values.map(v => v === 0 ? minNonZero * 0.1 : v)
    : values;

  let min = Math.min(...displayValues);
  let max = Math.max(...displayValues);

  if (bands && bands.length === displayValues.length) {
    const bandLow = Math.min(...bands.map(b => b.lower));
    const bandHigh = Math.max(...bands.map(b => b.upper));
    min = Math.min(min, bandLow);
    max = Math.max(max, bandHigh);
  }

  const range = max - min || 1;
  const w = 600;

  const pointCoords = displayValues.map((v, i) => ({
    x: (i / (displayValues.length - 1)) * w,
    y: height - ((v - min) / range) * (height - 4) - 2,
    value: values[i],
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
  if (bands && bands.length === displayValues.length) {
    const toY = (v: number) => height - ((v - min) / range) * (height - 4) - 2;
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
  const w = 600;
  const midY = height / 2;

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
  usePageMeta({
    title: "$SCOUT Token — Builder Index on Base | BuilderScout",
    description: "$SCOUT is the builder conviction market index token on Base (ERC-20). Fair launch via Bankr with locked liquidity. Track price, volume, liquidity, portfolio, and builder project tokens. Deflationary — 1% burn on every unlock.",
    ogTitle: "$SCOUT Token — Builder Index on Base",
    ogDescription: "The $SCOUT builder index token on Base. Fair launch, locked liquidity, deflationary burn mechanics. Real-time price, volume, and portfolio tracking.",
  });

  const { toast } = useToast();
  const [historyDays, setHistoryDays] = useState(7);
  const [bbEnabled, setBbEnabled] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const feeGradientId = useId();

  const { data: scoutData, isLoading, isError: scoutError, dataUpdatedAt } = useQuery<ScoutTokenData>({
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

  const showBuilderRevenue = builderRevenue && builderRevenue.totalDailyRevenue > 0.01;
  const showFeeRevenue = feeRevenue.length > 1 && feeRevenue[feeRevenue.length - 1].cumulativeFees > 0.01;
  const hasHealthData = analytics && (analytics.liquidityDepth != null || analytics.volumeLiquidityRatio != null || analytics.buyPressure.h24 != null);

  return (
    <div className="min-h-screen bg-background relative" style={{ zIndex: 1 }}>
      <header className="border-b border-foreground/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <a href="/" className="text-muted-foreground hover:text-foreground transition-colors shrink-0" data-testid="link-back-home">
              <ArrowLeft className="h-4 w-4" />
            </a>
            <span className="font-mono text-sm font-medium tracking-tight shrink-0">BuilderScout</span>
            <span className="text-foreground/20 font-mono hidden sm:inline">|</span>
            <span className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground hidden sm:inline">$SCOUT Analytics</span>
            <DataFreshness dataUpdatedAt={dataUpdatedAt} />
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={() => setSwapOpen(true)}
              className="px-2 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] sm:text-xs font-mono uppercase tracking-[0.1em] rounded transition-colors"
              data-testid="button-buy-scout"
            >
              Buy $SCOUT
            </button>
            <a
              href="/market"
              className="font-mono text-[10px] sm:text-xs uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              data-testid="link-market"
            >
              Market
            </a>
            <a
              href="https://dexscreener.com/base/0xd67ac74cf4cec1f54fb529c66a1be3ab97a00aa7727d7b56ac19834c1fecbb9f"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors items-center gap-1 hidden sm:flex"
              data-testid="link-dexscreener"
            >
              DexScreener <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </header>
      <ScoutSwapDialog open={swapOpen} onClose={() => setSwapOpen(false)} />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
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
        ) : scoutError ? (
          <div className="space-y-6" data-testid="panel-scout-error">
            <div>
              <h2 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">$SCOUT Analytics</h2>
              <p className="text-sm text-destructive mt-1">Failed to load token data. Please try refreshing the page.</p>
            </div>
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

            {/* Price History */}
            <div className="border-t border-foreground/10 py-4">
              <div className="flex items-center justify-between mb-3">
                <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground">
                  <SectionHeader title="Price History" description="Historical price movement of $SCOUT over time. Toggle Bollinger Bands to see volatility range." />
                </div>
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

            {/* Pool Breakdown */}
            <div className="border-t border-foreground/10 py-4">
              <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                <SectionHeader title={`Pool Breakdown (${sortedPairs.length} pools)`} description="All active DEX pools for $SCOUT, sorted by liquidity. Shows where trading is happening." />
              </div>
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
                        href={`https://app.uniswap.org/swap?outputCurrency=${pair.baseToken.address}&chain=base`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
                        data-testid={`link-swap-pool-breakdown-${idx}`}
                      >
                        Swap
                      </a>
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

            {/* Platform Pools */}
            {poolPositions && poolPositions.positions.length > 0 && (
              <div className="border-t border-foreground/10 py-4" data-testid="section-platform-pools">
                <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                  <SectionHeader title={`Platform Pools (${poolPositions.summary.poolCount} v4 positions)`} description="Uniswap v4 LP positions managed by the platform wallet. Shows platform-owned liquidity and estimated fee revenue." />
                </div>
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
                        <a
                          href={`https://app.uniswap.org/swap?outputCurrency=${pos.token0.symbol === "WETH" || pos.token0.symbol === "USDC" ? pos.token1.address : pos.token0.address}&chain=base`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
                          data-testid={`link-swap-pool-${idx}`}
                        >
                          Swap
                        </a>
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

            {/* Volume Breakdown */}
            <div className="border-t border-foreground/10 py-4">
              <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-1">
                <SectionHeader title="Volume Breakdown" description="Trading volume across all $SCOUT pools broken down by time period." />
              </div>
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

            {/* Liquidity Flow */}
            {liquidityFlow.length > 0 && (
              <div className="border-t border-foreground/10 py-4">
                <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                  <SectionHeader title="Liquidity Flow" description="Net liquidity added or removed from $SCOUT pools over time." />
                </div>
                <LiquidityFlowChart data={liquidityFlow} height={64} />
              </div>
            )}

            {/* Portfolio Exposure */}
            {portfolio.length > 0 && (
              <div className="border-t border-foreground/10 py-4">
                <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                  <SectionHeader title={`Portfolio Exposure (${portfolioWithPairs.length} tokens)`} description="Builder tokens paired with $SCOUT that have graduated from Bankr launches." />
                </div>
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
                          <a
                            href={`https://app.uniswap.org/swap?outputCurrency=${item.tokenAddress}&chain=base`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
                            data-testid={`link-swap-portfolio-${item.id}`}
                          >
                            Swap
                          </a>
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

            {/* Health Metrics */}
            {hasHealthData && (
              <div className="border-t border-foreground/10 py-4">
                <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                  <SectionHeader title="Health Metrics" description="Key indicators of $SCOUT market health — liquidity depth, trading activity, buy/sell pressure, and pool concentration." />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div data-testid="metric-liquidity-depth">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Liquidity Depth</p>
                    <HealthBadge value={analytics!.liquidityDepth} thresholds={[0.05, 0.15]} />
                    <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">liq / mcap</p>
                    {analytics!.liquidityDepth != null && analytics!.liquidityDepth > 0.33 && (
                      <p className="font-mono text-[10px] text-green-600 mt-0.5">Strong organic backing</p>
                    )}
                  </div>
                  <div data-testid="metric-volume-liquidity">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Trading Velocity</p>
                    <HealthBadge value={analytics!.volumeLiquidityRatio} thresholds={[1, 5]} format="number" />
                    <p className="font-mono text-xs text-muted-foreground/50 mt-0.5">vol / liq</p>
                  </div>
                  <div data-testid="metric-buy-pressure">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Buy Pressure 24h</p>
                    {analytics!.buyPressure.h24 != null ? (
                      <div>
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 h-1.5 bg-foreground/5 overflow-hidden">
                            <div
                              className={`h-full transition-all ${analytics!.buyPressure.h24 >= 0.5 ? "bg-green-600" : "bg-red-500"}`}
                              style={{ width: `${analytics!.buyPressure.h24 * 100}%` }}
                            />
                          </div>
                          <span className={`font-mono text-xs font-medium ${analytics!.buyPressure.h24 >= 0.5 ? "text-green-600" : "text-red-500"}`}>
                            {(analytics!.buyPressure.h24 * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="font-mono text-xs text-muted-foreground/60">{"\u2014"}</span>
                    )}
                  </div>
                  <div data-testid="metric-hhi">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/60 mb-1">Pool Concentration</p>
                    <HealthBadge value={analytics!.hhi} thresholds={[0.5, 0.9]} format="ratio" />
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <p className="font-mono text-xs text-muted-foreground/50">HHI</p>
                      <span className={`font-mono text-xs font-medium ${
                        analytics!.concentrationRisk === "diversified" ? "text-green-600" :
                        analytics!.concentrationRisk === "concentrated" ? "text-amber-500" : "text-red-500"
                      }`}>{analytics!.concentrationRisk}</span>
                    </div>
                    {analytics!.concentrationRisk === "diversified" && (
                      <p className="font-mono text-[10px] text-green-600 mt-0.5">Organic market-making</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Fee Revenue */}
            {showFeeRevenue && (() => {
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
                    <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground">
                      <SectionHeader title="Fee Revenue" description="Cumulative swap fees generated by $SCOUT pools. Fees are split between builders (50%) and the platform via Bankr." />
                    </div>
                    <span className="font-mono text-xs text-green-600 font-medium">{formatUsd(totalCumulative)} total</span>
                  </div>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 120 }} preserveAspectRatio="none">
                    <defs>
                      <linearGradient id={feeGradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#16a34a" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#16a34a" stopOpacity="0.05" />
                      </linearGradient>
                    </defs>
                    <polygon points={areaPoints} fill={`url(#${feeGradientId})`} />
                    <polyline points={points} fill="none" stroke="#16a34a" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                </div>
              );
            })()}

            {/* Builder Revenue */}
            {showBuilderRevenue && (() => {
              const br = builderRevenue!;
              const maxRev = Math.max(...br.builders.map(b => b.dailyRevenue), 0.001);
              const barChartW = 600;
              const barChartH = Math.max(br.builders.length * 28 + 10, 60);
              return (
                <div className="border-t border-foreground/10 py-4" data-testid="section-builder-revenue">
                  <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                    <SectionHeader title={`Builder Revenue (${(br.builderFeeShare * 100).toFixed(0)}% Fee Share)`} description="Estimated revenue earned by builders from trading fees on their tokens." />
                  </div>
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

            {/* Liquidity & Holders */}
            {(priceImpact || holders) && (
              <div className="border-t border-foreground/10 py-4" data-testid="section-liquidity-depth-holders">
                <div className="font-mono text-sm uppercase tracking-[0.15em] text-muted-foreground mb-3">
                  <SectionHeader title="Liquidity Depth & Distribution" description="Price impact analysis for different trade sizes, and distribution of top token holders." />
                </div>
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

          </div>
        )}
      </main>
    </div>
  );
}
