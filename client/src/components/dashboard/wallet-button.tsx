import { useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { base } from "wagmi/chains";
import { Wallet, Copy, Unplug, Link2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function WalletButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const [showConnectors, setShowConnectors] = useState(false);
  const isWrongChain = isConnected && chainId !== base.id;

  if (isConnected && address) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={`h-8 flex items-center gap-1.5 px-2 font-mono text-[10px] transition-colors border ${
              isWrongChain
                ? 'text-amber-400 border-amber-400/30 hover:border-amber-400/50'
                : 'text-muted-foreground hover:text-foreground border-foreground/10 hover:border-foreground/20'
            }`}
            data-testid="button-wallet-connected"
          >
            <Wallet className={`h-3 w-3 ${isWrongChain ? 'text-amber-400' : 'text-emerald-400'}`} />
            <span>{address.slice(0, 6)}...{address.slice(-4)}</span>
            {isWrongChain && <span className="text-[9px] text-amber-400">wrong chain</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isWrongChain && (
            <DropdownMenuItem
              onClick={() => switchChain({ chainId: base.id })}
              data-testid="button-switch-base"
            >
              <Link2 className="h-3.5 w-3.5 mr-2" /> Switch to Base
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => { navigator.clipboard.writeText(address); }}
            data-testid="button-copy-address"
          >
            <Copy className="h-3.5 w-3.5 mr-2" /> Copy Address
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => disconnect()} data-testid="button-disconnect-wallet">
            <Unplug className="h-3.5 w-3.5 mr-2" /> Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <DropdownMenu open={showConnectors} onOpenChange={setShowConnectors}>
      <DropdownMenuTrigger asChild>
        <button
          className="h-8 flex items-center gap-1.5 px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
          data-testid="button-connect-wallet"
        >
          <Wallet className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Connect</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {connectors.map((connector) => (
          <DropdownMenuItem
            key={connector.uid}
            onClick={() => { connect({ connector }); setShowConnectors(false); }}
            data-testid={`button-connector-${connector.id}`}
          >
            {connector.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
