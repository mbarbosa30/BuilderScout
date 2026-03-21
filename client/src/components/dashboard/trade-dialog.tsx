import { useState, useEffect, useRef } from "react";
import { useAccount, useSwitchChain, useSendTransaction } from "wagmi";
import { useAppKit } from "@reown/appkit/react";
import { base } from "wagmi/chains";
import { parseEther } from "viem";
import { useBuilderCode, useBuilderCodeSuffix, useTokenBuilderCode } from "@/lib/builder-code";
import { Copy, Loader2, ExternalLink, CheckCircle } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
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
  const { open: openAppKit } = useAppKit();
  const { data: tokenBuilderCode } = useTokenBuilderCode(tokenAddress);
  const globalCode = useBuilderCode();
  const activeCode = tokenBuilderCode?.builderCode || globalCode || undefined;
  const dataSuffix = useBuilderCodeSuffix(activeCode);
  const { sendTransaction, isPending, isSuccess, error, data: txData, reset } = useSendTransaction();
  const { toast } = useToast();
  const isWrongChain = isConnected && chainId !== base.id;

  const [txHash, setTxHash] = useState<string | null>(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [ethAmount, setEthAmount] = useState("0.001");
  const pendingSwapRef = useRef<{ amountIn: string } | null>(null);

  const UNIVERSAL_ROUTER = "0x2626664c2603336E57B271c5C0b26F421741e481" as const;

  useEffect(() => {
    if (isSuccess && txData) {
      setTxHash(txData);
      toast({
        title: "Swap Submitted",
        description: "Transaction sent with Builder Code attribution.",
      });
      if (address) {
        apiRequest("POST", "/api/uniswap/swap-receipt", {
          txHash: txData,
          tokenIn: "ETH",
          tokenOut: tokenAddress,
          amountIn: pendingSwapRef.current?.amountIn ?? ethAmount,
          walletAddress: address,
          builderCode: activeCode || null,
          chainId: base.id,
        }).catch(() => {});
      }
    }
    if (error) {
      setQuoteError(error.message.slice(0, 120));
      toast({ title: "Transaction Failed", description: error.message.slice(0, 100), variant: "destructive" });
      reset();
    }
  }, [isSuccess, txData, error]);

  const handleProgrammaticSwap = async () => {
    if (!isConnected || !address) return;
    if (isWrongChain) {
      switchChain({ chainId: base.id });
      return;
    }

    setIsQuoting(true);
    setQuoteError(null);

    try {
      const amountWei = parseEther(ethAmount || "0.001").toString();
      pendingSwapRef.current = { amountIn: ethAmount || "0.001" };

      const res = await apiRequest("POST", "/api/uniswap/quote", {
        tokenIn: "ETH",
        tokenOut: tokenAddress,
        amount: amountWei,
        type: "EXACT_INPUT",
        slippageTolerance: 1.0,
        recipient: address,
        builderCode: activeCode || undefined,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ error: "Quote failed" })) as { error?: string };
        throw new Error(errBody.error || "Quote failed");
      }

      const quote = await res.json() as { calldata: string; value: string; to?: string; quote?: unknown };

      const calldata = quote.calldata as `0x${string}`;
      const valueHex = quote.value;
      const to = (quote.to || UNIVERSAL_ROUTER) as `0x${string}`;

      let value: bigint;
      if (valueHex && valueHex !== "0x0" && valueHex !== "0") {
        value = BigInt(valueHex);
      } else {
        value = parseEther(ethAmount || "0.001");
      }

      sendTransaction({
        to,
        data: calldata,
        value,
        chainId: base.id,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to get swap quote";
      setQuoteError(msg);
      toast({ title: "Quote Failed", description: msg.slice(0, 120), variant: "destructive" });
    } finally {
      setIsQuoting(false);
    }
  };

  const handleDeepLink = () => {
    const swapUrl = `https://app.uniswap.org/swap?outputCurrency=${tokenAddress}&chain=base`;
    window.open(swapUrl, "_blank");
    toast({
      title: "Opening Uniswap",
      description: "Token pre-selected on Uniswap with Base chain.",
    });
    onOpenChange(false);
  };

  const handleClose = () => {
    setTxHash(null);
    setQuoteError(null);
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm uppercase tracking-[0.1em]">Trade {tokenSymbol}</DialogTitle>
          <DialogDescription className="text-xs">
            Swap ETH for {tokenSymbol} on Base. {dataSuffix ? "Builder Code attribution active." : "No Builder Code configured."}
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

          {txHash ? (
            <div className="space-y-3 px-3 py-3 border border-emerald-400/30 bg-emerald-400/5">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="text-sm text-emerald-400 font-mono">Swap Submitted</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-muted-foreground truncate">{txHash}</span>
                <button onClick={() => navigator.clipboard.writeText(txHash)} className="shrink-0 text-muted-foreground hover:text-foreground">
                  <Copy className="h-3 w-3" />
                </button>
              </div>
              <a
                href={`https://basescan.org/tx/${txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 transition-colors font-mono"
                data-testid="link-basescan-tx"
              >
                <ExternalLink className="h-3 w-3" />
                View on BaseScan
              </a>
            </div>
          ) : (
            <>
              {isConnected && !isWrongChain && (
                <div className="space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">ETH Amount</p>
                  <input
                    type="number"
                    value={ethAmount}
                    onChange={e => setEthAmount(e.target.value)}
                    min="0.0001"
                    step="0.0001"
                    className="w-full px-3 py-2 border border-foreground/10 bg-foreground/[0.02] font-mono text-xs text-foreground focus:outline-none focus:border-foreground/20"
                    placeholder="0.001"
                    data-testid="input-eth-amount"
                  />
                </div>
              )}

              {quoteError && (
                <p className="text-xs text-destructive font-mono px-1" data-testid="text-quote-error">{quoteError}</p>
              )}

              {!isConnected ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Connect a wallet to trade</p>
                  <button
                    onClick={() => openAppKit()}
                    className="w-full px-3 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    data-testid="button-trade-connect-wallet"
                  >
                    Connect Wallet
                  </button>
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
                <div className="space-y-2">
                  <button
                    onClick={handleProgrammaticSwap}
                    disabled={isPending || isQuoting}
                    className="w-full h-10 text-sm font-mono uppercase tracking-[0.1em] border border-primary bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                    data-testid="button-trade-execute"
                  >
                    {isQuoting ? (
                      <><Loader2 className="h-3.5 w-3.5 animate-spin inline mr-2" />Getting Quote...</>
                    ) : isPending ? (
                      <><Loader2 className="h-3.5 w-3.5 animate-spin inline mr-2" />Confirm in Wallet...</>
                    ) : (
                      `Swap ${ethAmount} ETH → ${tokenSymbol}`
                    )}
                  </button>
                  <button
                    onClick={handleDeepLink}
                    className="w-full h-8 text-xs font-mono border border-foreground/10 text-muted-foreground hover:border-foreground/20 hover:text-foreground transition-colors"
                    data-testid="button-trade-deeplink"
                  >
                    Open on Uniswap app instead
                  </button>
                </div>
              )}
            </>
          )}

          <p className="text-[10px] text-muted-foreground text-center">
            Swaps executed via Uniswap Universal Router on Base
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
