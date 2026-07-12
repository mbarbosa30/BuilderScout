import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { useState, useEffect } from "react";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function timeAgo(date: string | Date): string {
  const now = new Date();
  const d = new Date(date);
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatTimestamp(date: string | Date): string {
  const d = new Date(date);
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

export function formatUsd(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return "$0.00";
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(2)}K`;
  return `$${val.toFixed(2)}`;
}

export function formatPrice(val: string | number | null | undefined): string {
  if (val == null || val === "") return "\u2014";
  const n = typeof val === "number" ? val : parseFloat(val);
  if (isNaN(n)) return "\u2014";
  if (n < 0.000001) return `$${n.toExponential(2)}`;
  if (n < 0.01) return `$${n.toFixed(8)}`;
  if (n < 1) return `$${n.toFixed(6)}`;
  return `$${n.toFixed(2)}`;
}

export function scoreColor(score: number): string {
  if (score >= 80) return "#22c55e";
  if (score >= 60) return "#eab308";
  if (score >= 40) return "#f97316";
  return "#ef4444";
}

export function tractionLevelColor(level: string): string {
  if (level === "high") return "text-emerald-400";
  if (level === "medium") return "text-amber-400";
  if (level === "low") return "text-orange-400";
  return "text-muted-foreground";
}

export function activityStatusColor(status: string): string {
  if (status === "very_active") return "text-emerald-400";
  if (status === "active") return "text-green-400";
  if (status === "moderate") return "text-amber-400";
  return "text-muted-foreground";
}

export function formatNumber(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export function formatDaysAgo(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "1 day ago";
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)}+ years ago`;
}

export const EVENT_TYPE_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  basename_created: { label: "Basename Created", color: "text-foreground bg-muted border-border/60", icon: "🏷️" },
  smart_contract_deployed: { label: "Contract Deployed", color: "text-primary bg-primary/5 border-primary/20", icon: "📜" },
  github_contribution: { label: "GitHub Contribution", color: "text-foreground bg-muted border-border/60", icon: "💻" },
  wallet_created: { label: "Wallet Created", color: "text-foreground bg-muted border-border/60", icon: "👛" },
  token_transfer: { label: "Token Transfer", color: "text-foreground bg-muted border-border/60", icon: "💸" },
  nft_mint: { label: "NFT Minted", color: "text-foreground bg-muted border-border/60", icon: "🎨" },
};

export function getEventConfig(type: string) {
  return EVENT_TYPE_CONFIG[type] || { label: type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()), color: "text-muted-foreground bg-muted/30 border-border/50", icon: "⚡" };
}

export function formatEventDate(dateStr: string) {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffHours < 1) return "just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const VERIFICATION_METHOD_LABELS: Record<string, string> = {
  coinbase_verified_account: "Coinbase",
  self_verification: "Self",
  world_id_human: "World ID",
};

export const ANALYTICS_COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16",
];

export const ANALYTICS_CHART_BG = "bg-foreground/[0.02] border border-foreground/8";

export const ARCHETYPE_COLORS: Record<string, string> = {
  "Code-First": "#3b82f6",
  "Social Builder": "#f59e0b",
  "Onchain Native": "#8b5cf6",
  "Full Stack": "#10b981",
  "Emerging": "#94a3b8",
  "Open Source Maintainer": "#14b8a6",
  "Consistent Shipper": "#84cc16",
  "AI Builder": "#8b5cf6",
  "DeFi Protocol": "#10b981",
  "NFT/GameFi": "#ec4899",
  "Infrastructure": "#0ea5e9",
  "Data/Analytics": "#f59e0b",
  "Security": "#ef4444",
  "Serial Launcher": "#f97316",
};

export const DOMAIN_COLORS: Record<string, string> = {
  "AI Builder": "#8b5cf6",
  "DeFi Protocol": "#10b981",
  "NFT/GameFi": "#ec4899",
  "Infrastructure": "#0ea5e9",
  "Data/Analytics": "#f59e0b",
  "Security": "#ef4444",
  "Serial Launcher": "#f97316",
};

export function formatAnalyticsNum(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return "0";
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(1);
}

export function formatShortDate(ts: string): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
