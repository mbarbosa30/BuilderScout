import { useState } from "react";
import { Sun, Moon, Menu, X, User } from "lucide-react";
import { useAccount, useDisconnect, useSwitchChain } from "wagmi";
import { base } from "wagmi/chains";
import { useAppKit } from "@reown/appkit/react";
import { useAuth } from "@/hooks/use-auth";
import { AlertTriangle } from "lucide-react";

const LINK_CLASS = "font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer";

export function PublicNav({ currentPage }: { currentPage?: string }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isConnected, chainId } = useAccount();
  const { open: openAppKit } = useAppKit();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { user, isAuthenticated } = useAuth();
  const isBuilder = isAuthenticated && user?.role === "builder";
  const isWrongChain = isConnected && chainId !== base.id;

  const builderImage = user?.builder?.imageUrl || null;

  return (
    <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/5" data-testid="nav-public">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <a href="/" className="font-mono text-xs uppercase tracking-[0.2em] font-bold shrink-0" data-testid="link-nav-home">BuilderScout</a>
        <div className="hidden sm:flex items-center justify-center gap-4 flex-1 min-w-0">
          {currentPage !== "Market" && (
            <a href="/market" className={LINK_CLASS} data-testid="link-nav-market">Market</a>
          )}
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
          {isBuilder ? (
            <a
              href="/portal"
              className="inline-flex items-center cursor-pointer group"
              data-testid="link-nav-profile"
            >
              {builderImage ? (
                <img
                  src={builderImage}
                  alt={user?.builder?.displayName || "Profile"}
                  className="h-8 w-8 rounded-full object-cover border border-foreground/10 group-hover:border-foreground/30 transition-colors"
                  data-testid="img-nav-profile"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-foreground/10 flex items-center justify-center group-hover:bg-foreground/20 transition-colors" data-testid="img-nav-profile-fallback">
                  <User className="h-4 w-4 text-muted-foreground" />
                </div>
              )}
            </a>
          ) : (
            <button
              onClick={() => {
                if (isConnected) {
                  disconnect();
                } else {
                  openAppKit();
                }
              }}
              className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              data-testid="button-nav-connect"
            >
              {isConnected ? "Disconnect" : "Connect"}
            </button>
          )}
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
        <div className="sm:hidden border-t border-foreground/5 bg-background px-4 py-3 space-y-3" data-testid="nav-mobile-menu">
          {currentPage !== "Market" && (
            <a href="/market" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-market">Market</a>
          )}
          {isBuilder && currentPage !== "Profile" && (
            <a href="/portal" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-profile">Profile</a>
          )}
        </div>
      )}
    </nav>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-foreground/5 py-6" data-testid="footer-public">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        <span className="text-foreground/40 normal-case tracking-normal text-[11px]" data-testid="text-footer-tagline">
          Back builders. Earn from their growth.
        </span>
        <span>
          BuilderScout by{" "}
          <a href="https://zeno.vision" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-zeno">Zeno</a>
          {" "}&times;{" "}
          <a href="https://talent.app" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-talent">Talent</a>
          {" "}&mdash; {new Date().getFullYear()}
        </span>
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <a href="/how-it-works" className="hover:text-foreground transition-colors" data-testid="link-footer-how-it-works">How It Works</a>
          <a href="/scout" className="hover:text-foreground transition-colors" data-testid="link-footer-scout">$SCOUT</a>
          <a href="/faq" className="hover:text-foreground transition-colors" data-testid="link-footer-faq">FAQ</a>
          <a href="/whitepaper" className="hover:text-foreground transition-colors" data-testid="link-footer-whitepaper">Whitepaper</a>
          <a href="https://x.com/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-x">X</a>
          <a href="https://t.me/BuilderScout" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-telegram">Telegram</a>
          <a href="https://dexscreener.com/base/0xd67ac74cf4cec1f54fb529c66a1be3ab97a00aa7727d7b56ac19834c1fecbb9f" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors" data-testid="link-footer-dexscreener">DexScreener</a>
          <button
            onClick={() => {
              const isDark = document.documentElement.classList.toggle("dark");
              try { localStorage.setItem("theme", isDark ? "dark" : "light"); } catch {}
            }}
            className="hover:text-foreground transition-colors inline-flex items-center gap-1"
            aria-label="Toggle theme"
            data-testid="button-toggle-theme"
          >
            <Sun className="h-3 w-3 hidden dark:inline-block" />
            <Moon className="h-3 w-3 inline-block dark:hidden" />
          </button>
        </div>
      </div>
    </footer>
  );
}
