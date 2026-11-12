import { Suspense, lazy, useState } from "react";
import { Loader2, Wallet } from "lucide-react";

const LandingWalletAuth = lazy(() => import("./landing-wallet-auth"));

export default function LandingWalletEntry() {
  const [activated, setActivated] = useState(false);

  if (activated) {
    return (
      <Suspense fallback={<div className="flex items-center justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}>
        <LandingWalletAuth />
      </Suspense>
    );
  }

  return (
    <div className="space-y-3">
      <button
        onClick={() => setActivated(true)}
        className="w-full h-12 font-mono text-xs uppercase tracking-[0.1em] bg-primary text-primary-foreground hover:bg-primary/90 rounded-md inline-flex items-center justify-center transition-colors"
        data-testid="button-connect-wallet"
      >
        <Wallet className="h-4 w-4 mr-2" />
        Connect Wallet
      </button>
      <p className="text-[11px] text-muted-foreground text-center leading-relaxed" data-testid="text-talent-recommendation">
        You can join without Talent Protocol. Connect optional public sources later to improve evidence coverage when attribution is supported.
      </p>
    </div>
  );
}
