import { useState } from "react";
import { Sun, Moon, Menu, X, User } from "lucide-react";
import { useAppKit } from "@reown/appkit/react";
import { useAccount } from "wagmi";
import { useAuth } from "@/hooks/use-auth";

const LINK_CLASS = "font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer";

function truncateAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function PublicNav({ currentPage }: { currentPage?: string }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { open: openAppKit } = useAppKit();
  const { user, isAuthenticated } = useAuth();
  const { address, isConnected } = useAccount();
  const isBuilder = isAuthenticated && user?.role === "builder";

  const builderImage = user?.builder?.imageUrl || null;

  return (
    <nav className="fixed top-0 w-full z-50 bg-background border-b border-foreground/5" data-testid="nav-public">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <a href="/" className="font-mono text-xs uppercase tracking-[0.2em] font-bold shrink-0" data-testid="link-nav-home">BuilderScout</a>
        <div className="hidden sm:flex items-center justify-center gap-4 flex-1 min-w-0">
          {currentPage !== "Market" && (
            <a href="/market" className={LINK_CLASS} data-testid="link-nav-market">Market</a>
          )}
          {currentPage !== "Market" && currentPage !== "Intelligence" && (
            <span className="text-foreground/20 select-none" aria-hidden="true">|</span>
          )}
          {currentPage !== "Intelligence" && (
            <a href="/intelligence" className={LINK_CLASS} data-testid="link-nav-intelligence">Intelligence</a>
          )}
          {currentPage !== "Developers" && (
            <>
              <span className="text-foreground/20 select-none" aria-hidden="true">|</span>
              <a href="/developers" className={LINK_CLASS} data-testid="link-nav-developers">Developers</a>
            </>
          )}
          {currentPage !== "SCOUT Networks" && (
            <>
              <span className="text-foreground/20 select-none" aria-hidden="true">|</span>
              <a href="/migration" className={LINK_CLASS} data-testid="link-nav-migration">SCOUT Networks</a>
            </>
          )}
          {currentPage !== "Dashboard" && (
            <span className="text-foreground/20 select-none" aria-hidden="true">|</span>
          )}
          {currentPage !== "Dashboard" && (
            <a href="/portal" className={LINK_CLASS} data-testid="link-nav-dashboard">Dashboard</a>
          )}
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
          ) : isConnected && address ? (
            <button
              onClick={() => openAppKit()}
              className="font-mono text-[11px] uppercase tracking-[0.1em] text-foreground/70 hover:text-foreground transition-colors cursor-pointer"
              data-testid="button-nav-wallet"
            >
              {truncateAddress(address)}
            </button>
          ) : (
            <button
              onClick={() => openAppKit()}
              className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              data-testid="button-nav-connect"
            >
              Connect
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
          {currentPage !== "Intelligence" && (
            <a href="/intelligence" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-intelligence">Intelligence</a>
          )}
          {currentPage !== "Developers" && (
            <a href="/developers" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-developers">Developers</a>
          )}
          {currentPage !== "SCOUT Networks" && (
            <a href="/migration" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-migration">SCOUT Networks</a>
          )}
          {currentPage !== "Dashboard" && (
            <a href="/portal" onClick={() => setMobileMenuOpen(false)} className={`block ${LINK_CLASS} py-2`} data-testid="link-mobile-dashboard">Dashboard</a>
          )}
          {isBuilder && currentPage !== "Profile" && currentPage !== "Dashboard" && (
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
          <a href="/whitepaper" className="hover:text-foreground transition-colors" data-testid="link-footer-scout">$SCOUT</a>
          <a href="/faq" className="hover:text-foreground transition-colors" data-testid="link-footer-faq">FAQ</a>
          <a href="/developers" className="hover:text-foreground transition-colors" data-testid="link-footer-developers">API &amp; Models</a>
          <a href="/migration" className="hover:text-foreground transition-colors" data-testid="link-footer-migration">SCOUT Networks</a>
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
