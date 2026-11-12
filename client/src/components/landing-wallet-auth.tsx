import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useAccount, useDisconnect } from "wagmi";
import { useAppKit } from "@reown/appkit/react";
import { AlertCircle, Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useSiweSignIn } from "@/hooks/use-siwe-sign-in";
import WalletRuntime from "./wallet-runtime";

function LandingWalletAuthContent() {
  const { address, isConnected } = useAccount();
  const { open } = useAppKit();
  const { disconnect } = useDisconnect();
  const { user, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const openedRef = useRef(false);
  const isAuthenticatedBuilder = isAuthenticated && user?.role === "builder";
  const { signIn, isSigning, error: walletError, clearError: clearWalletError } = useSiweSignIn({
    onSuccess: verifiedUser => {
      navigate(verifiedUser?.needsOnboarding ? "/onboarding" : "/portal");
    },
  });

  useEffect(() => {
    if (!isConnected && !openedRef.current) {
      openedRef.current = true;
      open();
    }
  }, [isConnected, open]);

  return (
    <div>
      <h3 className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4" data-testid="text-auth-title">
        Wallet Sign-In
      </h3>

      {walletError && (
        <div className="flex items-center gap-2 p-3 mb-4 bg-destructive/10 text-destructive text-sm border border-destructive/20" data-testid="text-wallet-error">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {walletError}
        </div>
      )}

      {isAuthenticatedBuilder ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 border border-primary/30 bg-primary/5">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-primary" />
              <span className="font-mono text-xs text-foreground" data-testid="text-wallet-address-authed">
                {user?.walletAddress?.slice(0, 6)}...{user?.walletAddress?.slice(-4)}
              </span>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary" data-testid="text-authenticated-badge">Connected</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a href="/portal" className="h-12 font-mono text-xs uppercase tracking-[0.1em] bg-primary text-primary-foreground hover:bg-primary/90 rounded-md inline-flex items-center justify-center transition-colors" data-testid="link-go-to-profile">
              My Profile
            </a>
            <a href="/market" className="h-12 font-mono text-xs uppercase tracking-[0.1em] border border-border text-foreground hover:bg-muted rounded-md inline-flex items-center justify-center transition-colors" data-testid="link-go-to-market">
              Market
            </a>
          </div>
        </div>
      ) : !isConnected ? (
        <div className="space-y-3">
          <Button onClick={() => open()} className="w-full h-12 font-mono text-xs uppercase tracking-[0.1em]" data-testid="button-connect-wallet">
            <Wallet className="h-4 w-4 mr-2" />
            Connect Wallet
          </Button>
          <p className="text-[11px] text-muted-foreground text-center leading-relaxed" data-testid="text-talent-recommendation">
            You can join without Talent Protocol. Connect optional public sources later to improve evidence coverage when attribution is supported.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 border border-border bg-background">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-primary" />
              <span className="font-mono text-xs text-foreground" data-testid="text-wallet-address">
                {address?.slice(0, 6)}...{address?.slice(-4)}
              </span>
            </div>
            <button
              onClick={() => { disconnect(); clearWalletError(); }}
              className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-disconnect-wallet"
            >
              Disconnect
            </button>
          </div>
          <Button onClick={() => signIn().catch(() => {})} disabled={isSigning} className="w-full h-12 font-mono text-xs uppercase tracking-[0.1em]" data-testid="button-sign-enter">
            {isSigning ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Verifying...</> : "Sign & Enter"}
          </Button>
        </div>
      )}
    </div>
  );
}

export default function LandingWalletAuth() {
  return (
    <WalletRuntime>
      <LandingWalletAuthContent />
    </WalletRuntime>
  );
}
