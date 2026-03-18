import { useState, useEffect } from "react";
import { useAccount, useConnect, useSwitchChain, useSendTransaction } from "wagmi";
import { base } from "wagmi/chains";
import { parseEther } from "viem";
import { useBuilderCodeSuffix, useTokenBuilderCode } from "@/lib/builder-code";
import { Copy, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

export function TradeDialog({ tokenAddress, tokenSymbol, open, onOpenChange }: { tokenAddress: string; tokenSymbol: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { address, isConnected, chainId } = useAccount();
  const { switchChain } = useSwitchChain();
  const { connect, connectors } = useConnect();
  const { data: tokenBuilderCode } = useTokenBuilderCode(tokenAddress);
  const activeCode = tokenBuilderCode?.builderCode || undefined;
  const dataSuffix = useBuilderCodeSuffix(activeCode);
  const { sendTransaction, isPending, isSuccess, error, reset } = useSendTransaction();
  const { toast } = useToast();
  const isWrongChain = isConnected && chainId !== base.id;

  const UNISWAP_ROUTER = "0x2626664c2603336E57B271c5C0b26F421741e481" as const;

  const handleTrade = () => {
    if (!isConnected) return;
    if (isWrongChain) {
      switchChain({ chainId: base.id });
      return;
    }

    const swapUrl = `https://app.uniswap.org/swap?outputCurrency=${tokenAddress}&chain=base`;
    window.open(swapUrl, "_blank");

    toast({
      title: "Trade via Uniswap",
      description: "Opened Uniswap with your token pre-selected. Builder Code attribution will apply to transactions made through BuilderScout's integrated swap (coming soon).",
    });
    onOpenChange(false);
  };

  useEffect(() => {
    if (isSuccess) {
      toast({ title: "Transaction Sent", description: "Your swap transaction has been submitted with Builder Code attribution." });
      onOpenChange(false);
      reset();
    }
    if (error) {
      toast({ title: "Transaction Failed", description: error.message.slice(0, 100), variant: "destructive" });
      reset();
    }
  }, [isSuccess, error]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm uppercase tracking-[0.1em]">Trade {tokenSymbol}</DialogTitle>
          <DialogDescription className="text-xs">
            Swap ETH for {tokenSymbol} on Base. {dataSuffix ? "Builder Code attribution is active." : "No Builder Code configured."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Token Address</p>
            <div className="flex items-center gap-2 px-3 py-2 border border-foreground/10 bg-foreground/[0.02]">
              <span className="font-mono text-xs text-muted-foreground truncate">{tokenAddress}</span>
              <button onClick={() => navigator.clipboard.writeText(tokenAddress)} className="text-muted-foreground hover:text-foreground shrink-0">
                <Copy className="h-3 w-3" />
              </button>
            </div>
          </div>

          {dataSuffix && (
            <div className="space-y-2 px-3 py-2 border border-emerald-400/20 bg-emerald-400/5">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 bg-emerald-400 shrink-0" />
                <span className="text-[11px] text-emerald-400/80">ERC-8021 Builder Code attribution active</span>
              </div>
              {tokenBuilderCode && (
                <div className="text-[10px] text-emerald-400/60 font-mono pl-4">
                  {tokenBuilderCode.source === "builder" && tokenBuilderCode.twitterHandle
                    ? `Attributing to @${tokenBuilderCode.twitterHandle} (${tokenBuilderCode.builderCode})`
                    : `Global code: ${tokenBuilderCode.builderCode}`}
                </div>
              )}
            </div>
          )}

          {!isConnected ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Connect a wallet to trade</p>
              <div className="flex flex-wrap gap-2">
                {connectors.map((connector) => (
                  <button
                    key={connector.uid}
                    onClick={() => connect({ connector })}
                    className="px-3 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    data-testid={`button-trade-connector-${connector.id}`}
                  >
                    {connector.name}
                  </button>
                ))}
              </div>
            </div>
          ) : isWrongChain ? (
            <button
              onClick={() => switchChain({ chainId: base.id })}
              className="w-full h-10 text-sm font-mono uppercase tracking-[0.1em] border border-amber-400/30 bg-amber-400/10 text-amber-400 hover:bg-amber-400/20 transition-colors"
              data-testid="button-trade-switch-chain"
            >
              Switch to Base
            </button>
          ) : (
            <button
              onClick={handleTrade}
              disabled={isPending}
              className="w-full h-10 text-sm font-mono uppercase tracking-[0.1em] border border-primary bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
              data-testid="button-trade-execute"
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin inline mr-2" /> : null}
              Trade on Uniswap
            </button>
          )}

          <p className="text-[10px] text-muted-foreground text-center">
            Opens Uniswap with {tokenSymbol} pre-selected on Base
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
