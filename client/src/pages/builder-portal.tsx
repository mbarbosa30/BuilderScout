import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  ChevronRight,
} from "lucide-react";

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
  tags: string[];
  mainRole: string | null;
  rankPosition: number | null;
  score: number | null;
  twitterHandle: string | null;
  githubHandle: string | null;
  traction: any;
  credentials: any;
  discoveredAt: string;
  updatedAt: string;
}

interface FeedItem {
  id: number;
  type: string;
  author: string;
  project: string;
  ticker: string | null;
  tokenAddress: string | null;
  score: number;
  status: string;
  description: string;
  tweetUrl: string | null;
  createdAt: string;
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

export default function BuilderPortal() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [codeInput, setCodeInput] = useState("");
  const [editingCode, setEditingCode] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const { data: profile, isLoading: profileLoading } = useQuery<BuilderProfile>({
    queryKey: ["/api/builder/profile"],
    queryFn: async () => {
      const res = await fetch("/api/builder/profile", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch profile");
      return res.json();
    },
    enabled: user?.role === "builder",
  });

  const { data: feed = [], isLoading: feedLoading } = useQuery<FeedItem[]>({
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
      toast({ title: "Profile refreshed", description: "Latest Talent Protocol data synced." });
    },
    onError: () => {
      toast({ title: "Refresh failed", description: "Could not reach Talent Protocol.", variant: "destructive" });
    },
  });

  const updateCodeMutation = useMutation({
    mutationFn: async (builderCode: string) => {
      const res = await fetch("/api/builder/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ builderCode }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/profile"] });
      setEditingCode(false);
      setCodeInput("");
      toast({ title: "Builder code updated", description: "Your ERC-8021 builder code has been registered." });
    },
    onError: (err: Error) => {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    },
  });

  function copyText(text: string, field: string) {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  }

  const credentialItems = profile?.credentials
    ? Object.entries(profile.credentials as Record<string, any>)
        .filter(([_, v]) => v != null && v !== 0 && v !== "")
        .slice(0, 8)
    : [];

  return (
    <div className="min-h-screen bg-background text-foreground" style={{ zIndex: 1 }} data-testid="builder-portal">
      <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/10">
        <div className="max-w-4xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-[0.2em] font-bold" data-testid="text-logo">BuilderScout</span>
            <span className="text-foreground/20 font-mono">|</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Builder Portal</span>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/scout"
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
              data-testid="link-scout-analytics"
            >
              $SCOUT
            </a>
            <button
              onClick={() => {
                const isDark = document.documentElement.classList.toggle("dark");
                try { localStorage.setItem("theme", isDark ? "dark" : "light"); } catch {}
              }}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Toggle theme"
              data-testid="button-toggle-theme"
            >
              <Sun className="h-4 w-4 hidden dark:block" />
              <Moon className="h-4 w-4 block dark:hidden" />
            </button>
            <button
              onClick={() => logout()}
              className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Sign out"
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-4xl mx-auto px-6 pt-20 pb-16">
        {profileLoading ? (
          <div className="space-y-6">
            <div className="h-32 bg-muted/30 animate-pulse" />
            <div className="h-48 bg-muted/30 animate-pulse" />
          </div>
        ) : profile ? (
          <div className="space-y-8">
            <section className="border border-border bg-card p-6" data-testid="section-profile">
              <div className="flex items-start justify-between mb-6">
                <div className="flex items-center gap-4">
                  {profile.imageUrl ? (
                    <img
                      src={profile.imageUrl}
                      alt={profile.displayName}
                      className="h-14 w-14 object-cover bg-muted"
                      data-testid="img-avatar"
                    />
                  ) : (
                    <div className="h-14 w-14 bg-muted flex items-center justify-center">
                      <Wallet className="h-6 w-6 text-muted-foreground" />
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl font-bold" data-testid="text-display-name">{profile.displayName}</h1>
                      {profile.humanCheckmark && (
                        <Shield className="h-4 w-4 text-green-500" data-testid="icon-human-checkmark" />
                      )}
                    </div>
                    {profile.mainRole && (
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mt-0.5" data-testid="text-role">
                        {profile.mainRole}
                      </p>
                    )}
                    {profile.bio && (
                      <p className="text-sm text-muted-foreground mt-1 max-w-md" data-testid="text-bio">{profile.bio}</p>
                    )}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refreshMutation.mutate()}
                  disabled={refreshMutation.isPending}
                  className="font-mono text-[10px] uppercase tracking-[0.1em]"
                  data-testid="button-refresh-profile"
                >
                  <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${refreshMutation.isPending ? "animate-spin" : ""}`} />
                  Sync
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-foreground/10 pt-4">
                <div data-testid="stat-score">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Builder Score</p>
                  <p className="text-2xl font-bold font-mono">{profile.score ?? "—"}</p>
                </div>
                <div data-testid="stat-rank">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Rank</p>
                  <p className="text-2xl font-bold font-mono">{profile.rankPosition ? `#${profile.rankPosition}` : "—"}</p>
                </div>
                <div data-testid="stat-verified">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Wallet</p>
                  <p className="text-sm font-mono font-medium flex items-center gap-1">
                    {profile.walletVerified ? (
                      <><Check className="h-3.5 w-3.5 text-green-500" /> Verified</>
                    ) : (
                      "Unverified"
                    )}
                  </p>
                </div>
                <div data-testid="stat-human">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Human</p>
                  <p className="text-sm font-mono font-medium flex items-center gap-1">
                    {profile.humanCheckmark ? (
                      <><Shield className="h-3.5 w-3.5 text-green-500" /> Verified</>
                    ) : (
                      "—"
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 border-t border-foreground/10 pt-4 mt-4">
                {profile.mainWallet && (
                  <button
                    onClick={() => copyText(profile.mainWallet!, "wallet")}
                    className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                    data-testid="button-copy-wallet"
                  >
                    <Wallet className="h-3 w-3" />
                    {truncateAddress(profile.mainWallet)}
                    {copiedField === "wallet" ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                  </button>
                )}
                {profile.twitterHandle && (
                  <a
                    href={`https://x.com/${profile.twitterHandle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                    data-testid="link-twitter"
                  >
                    @{profile.twitterHandle} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {profile.githubHandle && (
                  <a
                    href={`https://github.com/${profile.githubHandle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                    data-testid="link-github"
                  >
                    {profile.githubHandle} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {profile.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {profile.tags.map((tag) => (
                    <span key={tag} className="font-mono text-[10px] px-2 py-0.5 bg-muted text-muted-foreground" data-testid={`tag-${tag}`}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section className="border border-border bg-card p-6" data-testid="section-builder-code">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
                    <Code className="h-4 w-4" /> ERC-8021 Builder Code
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Register your builder code to earn swap fees on your token trades.
                  </p>
                </div>
              </div>

              {profile.builderCode && !editingCode ? (
                <div className="flex items-center gap-3 mt-3">
                  <code className="font-mono text-sm bg-muted px-3 py-1.5" data-testid="text-builder-code">
                    {profile.builderCode}
                  </code>
                  <button
                    onClick={() => { setEditingCode(true); setCodeInput(profile.builderCode || ""); }}
                    className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground"
                    data-testid="button-edit-code"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 mt-3">
                  <Input
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="bc_yourcode"
                    className="h-9 font-mono text-sm max-w-[200px]"
                    data-testid="input-builder-code"
                  />
                  <Button
                    size="sm"
                    onClick={() => updateCodeMutation.mutate(codeInput)}
                    disabled={updateCodeMutation.isPending || !codeInput.startsWith("bc_")}
                    className="font-mono text-[10px] uppercase tracking-[0.1em]"
                    data-testid="button-save-code"
                  >
                    {updateCodeMutation.isPending ? "Saving..." : "Register"}
                  </Button>
                  {editingCode && (
                    <button
                      onClick={() => { setEditingCode(false); setCodeInput(""); }}
                      className="font-mono text-[10px] text-muted-foreground hover:text-foreground"
                      data-testid="button-cancel-code"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </section>

            {credentialItems.length > 0 && (
              <section className="border border-border bg-card p-6" data-testid="section-credentials">
                <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-4 flex items-center gap-2">
                  <Star className="h-4 w-4" /> Talent Credentials
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {credentialItems.map(([key, value]) => (
                    <div key={key} className="border border-border p-3" data-testid={`credential-${key}`}>
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">
                        {key.replace(/_/g, " ")}
                      </p>
                      <p className="font-mono text-sm font-medium">
                        {typeof value === "number" ? value.toLocaleString() : String(value)}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tokenData && (
              <section className="border border-border bg-card p-6" data-testid="section-token">
                <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium mb-4">Your Token</h2>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="font-bold text-lg" data-testid="text-token-name">{tokenData.name}</p>
                    <p className="font-mono text-xs text-muted-foreground" data-testid="text-token-ticker">${tokenData.ticker}</p>
                  </div>
                  {tokenData.url && (
                    <a
                      href={tokenData.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground flex items-center gap-1"
                      data-testid="link-token-dex"
                    >
                      DexScreener <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                {tokenData.priceUsd && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-foreground/10 pt-3">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Price</p>
                      <p className="font-mono text-sm font-medium" data-testid="text-token-price">${parseFloat(tokenData.priceUsd).toFixed(6)}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Volume</p>
                      <p className="font-mono text-sm font-medium" data-testid="text-token-volume">{formatUsd(tokenData.volume24h)}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">Liquidity</p>
                      <p className="font-mono text-sm font-medium" data-testid="text-token-liquidity">{formatUsd(tokenData.liquidity)}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1">24h Change</p>
                      {tokenData.priceChange24h != null ? (
                        <p className={`font-mono text-sm font-medium flex items-center gap-1 ${tokenData.priceChange24h >= 0 ? "text-green-500" : "text-red-500"}`} data-testid="text-token-change">
                          {tokenData.priceChange24h >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          {tokenData.priceChange24h >= 0 ? "+" : ""}{tokenData.priceChange24h.toFixed(1)}%
                        </p>
                      ) : (
                        <p className="font-mono text-sm text-muted-foreground">—</p>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            <section className="border border-border bg-card" data-testid="section-feed">
              <div className="p-6 border-b border-foreground/10">
                <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Scout Feed</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Projects discovered by BuilderScout's AI agent.
                </p>
              </div>

              {feedLoading ? (
                <div className="p-6">
                  <div className="h-24 bg-muted/30 animate-pulse" />
                </div>
              ) : feed.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No projects scouted yet.
                </div>
              ) : (
                <div>
                  {feed.slice(0, 20).map((item) => (
                    <div key={item.id} className="px-6 py-4 border-b border-foreground/5 last:border-0 hover:bg-muted/20 transition-colors" data-testid={`feed-item-${item.id}`}>
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium text-sm" data-testid={`text-project-${item.id}`}>{item.project}</span>
                            {item.ticker && (
                              <span className="font-mono text-[10px] text-muted-foreground">${item.ticker}</span>
                            )}
                            <span className={`font-mono text-[10px] px-1.5 py-0.5 ${
                              item.status === "Approved" ? "bg-green-500/10 text-green-500" :
                              item.status === "Rejected" ? "bg-red-500/10 text-red-500" :
                              "bg-yellow-500/10 text-yellow-500"
                            }`} data-testid={`badge-status-${item.id}`}>
                              {item.status}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2">{item.description}</p>
                          <div className="flex items-center gap-3 mt-2">
                            <span className="font-mono text-[10px] text-muted-foreground">
                              by @{item.author}
                            </span>
                            {item.score > 0 && (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                Score: {item.score}
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {timeAgo(item.createdAt)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 ml-3 shrink-0">
                          {item.tweetUrl && (
                            <a
                              href={item.tweetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-muted-foreground hover:text-foreground"
                              data-testid={`link-tweet-${item.id}`}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {item.tokenAddress && (
                            <a
                              href={`https://dexscreener.com/base/${item.tokenAddress}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1"
                              data-testid={`link-token-${item.id}`}
                            >
                              Chart <ChevronRight className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="text-center py-20">
            <p className="text-muted-foreground">Unable to load your builder profile.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refreshMutation.mutate()}
              className="mt-4 font-mono text-[10px] uppercase tracking-[0.1em]"
              data-testid="button-retry-profile"
            >
              Retry
            </Button>
          </div>
        )}
      </main>

      <footer className="border-t border-foreground/10 py-6">
        <div className="max-w-4xl mx-auto px-6 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <span>
            BuilderScout by{" "}
            <a href="https://zeno.vision" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Zeno</a>
            {" "}&times;{" "}
            <a href="https://talent.app" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Talent</a>
          </span>
          <a href="/scout" className="hover:text-foreground transition-colors" data-testid="link-footer-scout">$SCOUT Analytics</a>
        </div>
      </footer>
    </div>
  );
}
