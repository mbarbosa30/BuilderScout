import { useEffect, useState } from "react";
import { useAppKit } from "@reown/appkit/react";
import { useAccount } from "wagmi";
import WalletRuntime from "./wallet-runtime";

function WalletNavPanelContent() {
  const { address, isConnected } = useAccount();
  const { open } = useAppKit();
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (!opened) {
      setOpened(true);
      open().catch(() => {});
    }
  }, [open, opened]);

  return (
    <button
      onClick={() => open()}
      className="font-mono text-[11px] uppercase tracking-[0.1em] text-foreground/70 hover:text-foreground transition-colors cursor-pointer"
      data-testid={isConnected ? "button-nav-wallet" : "button-nav-connect"}
    >
      {isConnected && address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "Connect"}
    </button>
  );
}

export default function WalletNavPanel() {
  return (
    <WalletRuntime>
      <WalletNavPanelContent />
    </WalletRuntime>
  );
}
