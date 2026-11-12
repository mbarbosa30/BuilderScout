import { Suspense, lazy, useState } from "react";

const WalletNavPanel = lazy(() => import("./wallet-nav-panel"));

function WalletNavControl() {
  const [activated, setActivated] = useState(false);

  if (activated) {
    return (
      <Suspense fallback={<span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">Loading wallet…</span>}>
        <WalletNavPanel />
      </Suspense>
    );
  }

  return (
    <button
      onClick={() => setActivated(true)}
      className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
      data-testid="button-nav-connect"
    >
      Connect
    </button>
  );
}

export default WalletNavControl;
