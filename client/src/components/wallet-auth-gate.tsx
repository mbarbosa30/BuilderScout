import { useEffect, useRef, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useAccount } from "wagmi";
import { useAppKit } from "@reown/appkit/react";
import { useAuth } from "@/hooks/use-auth";
import { useSiweSignIn } from "@/hooks/use-siwe-sign-in";

export default function WalletAuthGate({ children }: { children: ReactNode }) {
  const { isConnected, connector } = useAccount();
  const { isAuthenticated } = useAuth();
  const { open: openAppKit } = useAppKit();
  const { signIn, isSigning, error: siweError } = useSiweSignIn();
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (isConnected && connector && !isAuthenticated && !isSigning && !attemptedRef.current) {
      attemptedRef.current = true;
      const timer = setTimeout(() => {
        signIn().catch(() => {});
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isConnected, connector, isAuthenticated, isSigning, signIn]);

  useEffect(() => {
    if (!isConnected) attemptedRef.current = false;
  }, [isConnected]);

  if (isConnected && isAuthenticated) return <>{children}</>;

  if (isConnected && isSigning) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" data-testid="auth-gate-signing">
        <div className="flex flex-col items-center gap-6 max-w-sm text-center px-6">
          <div className="rounded-full bg-emerald-400/10 p-4">
            <Loader2 className="h-10 w-10 text-emerald-400 animate-spin" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-foreground font-mono">Sign in with your wallet</h1>
            <p className="text-sm text-muted-foreground">Please approve the signature request in your wallet.</p>
          </div>
        </div>
      </div>
    );
  }

  if (isConnected && siweError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" data-testid="auth-gate-error">
        <div className="flex flex-col items-center gap-6 max-w-sm text-center px-6">
          <div className="rounded-full bg-red-400/10 p-4">
            <Loader2 className="h-10 w-10 text-red-400" style={{ animation: "none" }} />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-foreground font-mono">Sign-in failed</h1>
            <p className="text-sm text-muted-foreground">{siweError}</p>
          </div>
          <button
            onClick={() => { attemptedRef.current = false; signIn().catch(() => {}); }}
            className="px-6 py-2.5 bg-emerald-400 text-black font-mono text-sm font-medium hover:bg-emerald-300 transition-colors cursor-pointer"
            data-testid="button-auth-retry"
          >
            Try Again
          </button>
          <a href="/" className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors" data-testid="link-auth-home">
            Back to home
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background" data-testid="auth-gate-prompt">
      <div className="flex flex-col items-center gap-6 max-w-sm text-center px-6">
        <div className="rounded-full bg-emerald-400/10 p-4">
          <Loader2 className="h-10 w-10 text-emerald-400" style={{ animation: "none" }} />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-foreground font-mono">Connect your wallet</h1>
          <p className="text-sm text-muted-foreground">Connect your wallet to access your builder dashboard.</p>
        </div>
        <button
          onClick={() => openAppKit()}
          className="px-6 py-2.5 bg-emerald-400 text-black font-mono text-sm font-medium hover:bg-emerald-300 transition-colors cursor-pointer"
          data-testid="button-auth-connect"
        >
          Connect Wallet
        </button>
        <a href="/" className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors" data-testid="link-auth-home">
          Back to home
        </a>
      </div>
    </div>
  );
}
