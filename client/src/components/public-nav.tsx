import { useState } from "react";
import { Sun, Moon, Menu, X, Wallet, User, AlertTriangle, TrendingUp, TrendingDown } from "lucide-react";
import { useAccount, useDisconnect, useSwitchChain } from "wagmi";
import { base } from "wagmi/chains";
import { useAppKit } from "@reown/appkit/react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";

const NAV_LINKS = [
  { href: "/market", label: "Market" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/whitepaper", label: "Whitepaper" },
  { href: "/scout", label: "$SCOUT" },
];

const LINK_CLASS = "font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer";

interface ScoutSummary {
  price: string | null;
  priceChange24h: number | null;
  volume24h: number;
  liquidity: number;
  marketCap: number | null;
}

interface ScoutBalance {
  id: number;
  userId: string;
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  lastClaimedAt: string | null;
}

function formatScoutPrice(price: string | null): string {
  if (!price) return "—";
  const num = parseFloat(price);
  if (isNaN(num)) return "—";
  if (num < 0.0001) return `$${num.toExponential(2)}`;
  if (num < 0.01) return `$${num.toFixed(5)}`;
  if (num < 1) return `$${num.toFixed(4)}`;
  return `$${num.toFixed(2)}`;
}

function formatScoutBalance(balance: number): string {
  if (balance === 0) return "0 SCOUT";
  if (balance >= 1_000_000) return `${(balance / 1_000_000).toFixed(1)}M SCOUT`;
  if (balance >= 1_000) return `${balance.toLocaleString()} SCOUT`;
  return `${balance} SCOUT`;
}

function ScoutPricePill({ price, priceChange24h }: { price: string | null; priceChange24h: number | null }) {
  const isPositive = priceChange24h !== null && priceChange24h > 0;
  const isNegative = priceChange24h !== null && priceChange24h < 0;

  return (
    <div
      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground"
      data-testid="nav-scout-price"
    >
      <span className="text-foreground/70">{formatScoutPrice(price)}</span>
      {priceChange24h !== null && (
        <span
          className={`inline-flex items-center gap-0.5 ${isPositive ? "text-emerald-500" : isNegative ? "text-red-400" : "text-muted-foreground"}`}
          data-testid="nav-scout-price-change"
        >
          {isPositive ? <TrendingUp className="h-2.5 w-2.5" /> : isNegative ? <TrendingDown className="h-2.5 w-2.5" /> : null}
          {Math.abs(priceChange24h).toFixed(1)}%
        </span>
      )}
    </div>
  );
}

export function PublicNav({ currentPage }: { currentPage?: string }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { address, isConnected, chainId } = useAccount();
  const { open: openAppKit } = useAppKit();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { user, isAuthenticated } = useAuth();
  const isBuilder = isAuthenticated && user?.role === "builder";
  const isWrongChain = isConnected && chainId !== base.id;

  const { data: scoutSummary } = useQuery<ScoutSummary>({
    queryKey: ["/api/scout-token/summary"],
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 1,
  });

  const { data: scoutBalance, isLoading: balanceLoading } = useQuery<ScoutBalance>({
    queryKey: ["/api/market/balance"],
    enabled: isAuthenticated && isConnected,
    staleTime: 30_000,
    retry: 1,
  });

  return (
    <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/10" data-testid="nav-public">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-4 shrink-0">
          <a href="/" className="font-mono text-xs uppercase tracking-[0.2em] font-bold" data-testid="link-nav-home">BuilderScout</a>
          {currentPage && (
            <>
              <span className="text-foreground/20 hidden sm:inline">|</span>
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hidden sm:inline">{currentPage}</span>
            </>
          )}
        </div>
        <div className="hidden sm:flex items-center justify-center gap-4 flex-1 min-w-0">
          {NAV_LINKS.filter(l => l.label !== currentPage).map(link => (
            <a
              key={link.href}
              href={link.href}
              className={LINK_CLASS}
              data-testid={`link-nav-${link.href.replace("/", "")}`}
            >
              {link.label}
            </a>
          ))}
          <ScoutPricePill
            price={scoutSummary?.price ?? null}
            priceChange24h={scoutSummary?.priceChange24h ?? null}
          />
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isBuilder && currentPage !== "Portal" && (
            <a
              href="/portal"
              className="font-mono text-[11px] uppercase tracking-[0.1em] text-foreground font-semibold hover:text-primary transition-colors hidden sm:inline-flex items-center gap-1 cursor-pointer"
              data-testid="link-nav-portal"
            >
              <User className="h-3 w-3" />
              Portal
            </a>
          )}
          {isAuthenticated && isConnected && (
            <span
              className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground"
              data-testid="nav-scout-balance"
            >
              {balanceLoading ? "— SCOUT" : scoutBalance ? formatScoutBalance(scoutBalance.balance) : "0 SCOUT"}
            </span>
          )}
          {isWrongChain && (
            <button
              onClick={() => switchChain({ chainId: base.id })}
              className="h-8 px-3 sm:px-4 font-mono text-[10px] uppercase tracking-[0.1em] bg-amber-600 text-white hover:bg-amber-500 rounded-md inline-flex items-center gap-1 sm:gap-1.5 transition-colors"
              data-testid="button-nav-switch-chain"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Switch to Base</span>
              <span className="sm:hidden">Base</span>
            </button>
          )}
          <button
            onClick={() => {
              if (isConnected) {
                disconnect();
              } else {
                openAppKit();
              }
            }}
            className={`h-8 px-3 sm:px-4 font-mono text-[10px] uppercase tracking-[0.1em] rounded-md inline-flex items-center gap-1 sm:gap-1.5 transition-colors ${
              isWrongChain
                ? "border border-amber-500/30 text-amber-400 hover:border-amber-500/50"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
            data-testid="button-nav-connect"
          >
            <Wallet className="h-3.5 w-3.5" />
            {isConnected ? `${address?.slice(0, 4)}...${address?.slice(-3)}` : "Connect"}
          </button>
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
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors sm:hidden"
            aria-label="Toggle menu"
            data-testid="button-mobile-menu"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>
      {mobileMenuOpen && (
        <div className="sm:hidden border-t border-foreground/10 bg-background px-4 py-3 space-y-3" data-testid="nav-mobile-menu">
          <a href="/" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-home">Home</a>
          {isBuilder && currentPage !== "Portal" && (
            <a href="/portal" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-portal">
              My Portal
            </a>
          )}
          {NAV_LINKS.filter(l => l.label !== currentPage).map(link => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className={`block ${LINK_CLASS} py-2`}
              data-testid={`link-mobile-${link.href.replace("/", "")}`}
            >
              {link.label}
            </a>
          ))}
          <div className="pt-1 border-t border-foreground/10 flex flex-col gap-2" data-testid="nav-mobile-scout-info">
            <div className="flex items-center justify-between py-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">$SCOUT Price</span>
              <ScoutPricePill
                price={scoutSummary?.price ?? null}
                priceChange24h={scoutSummary?.priceChange24h ?? null}
              />
            </div>
            {isAuthenticated && isConnected && (
              <div className="flex items-center justify-between py-1" data-testid="nav-mobile-scout-balance">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">Balance</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-foreground/70">
                  {balanceLoading ? "— SCOUT" : scoutBalance ? formatScoutBalance(scoutBalance.balance) : "0 SCOUT"}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-foreground/10 py-6" data-testid="footer-public">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        <span>
          BuilderScout by{" "}
          <a href="https://zeno.vision" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-zeno">Zeno</a>
          {" "}&times;{" "}
          <a href="https://talent.app" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-talent">Talent</a>
          {" "}&mdash; {new Date().getFullYear()}
        </span>
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <a href="/how-it-works" className="hover:text-foreground transition-colors" data-testid="link-footer-how-it-works">How It Works</a>
          <a href="/faq" className="hover:text-foreground transition-colors" data-testid="link-footer-faq">FAQ</a>
          <a href="/whitepaper" className="hover:text-foreground transition-colors" data-testid="link-footer-whitepaper">Whitepaper</a>
          <a href="https://x.com/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-x">X</a>
          <a href="https://t.me/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-telegram">Telegram</a>
          <a href="https://dexscreener.com/base/0xd67ac74cf4cec1f54fb529c66a1be3ab97a00aa7727d7b56ac19834c1fecbb9f" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-dexscreener">DexScreener</a>
        </div>
      </div>
    </footer>
  );
}
