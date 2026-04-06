"use client";
import { SCOUT_TOKEN, WETH_BASE, USDC_BASE } from "@/lib/constants";
import { getBuilderCodeSuffix } from "@/lib/builder-code";
import { useAccount, useSendTransaction, useSwitchChain } from "wagmi";
import { base } from "wagmi/chains";
import { parseEther } from "viem";
import { useMemo, useState, useEffect, useRef } from "react";
import { API_URL } from "@/lib/constants";
import { useAuth } from "@/hooks/useAuth";
import {
  Swap,
  SwapAmountInput,
  SwapButton,
  SwapToggleButton,
  SwapMessage,
  SwapToast,
} from "@coinbase/onchainkit/swap";
import type { Token } from "@coinbase/onchainkit/token";

const UNIVERSAL_ROUTER = "0x2626664c2603336E57B271c5C0b26F421741e481" as const;

const ethToken: Token = {
  name: "Ethereum",
  address: "" as `0x${string}`,
  symbol: "ETH",
  decimals: 18,
  image: "https://wallet-api-production.s3.amazonaws.com/uploads/tokens/eth_288.png",
  chainId: base.id,
};

const wethToken: Token = {
  name: "Wrapped Ether",
  address: WETH_BASE.address,
  symbol: "WETH",
  decimals: 18,
  image: "https://wallet-api-production.s3.amazonaws.com/uploads/tokens/eth_288.png",
  chainId: base.id,
};

const usdcToken: Token = {
  name: "USD Coin",
  address: USDC_BASE.address,
  symbol: "USDC",
  decimals: 6,
  image: "https://d3r81g40ber1dg.cloudfront.net/wallet/wais/44/2b/442b80bd16af0c0d9b22e03a16753823fe826e5bfd457292b55fa0ba8c1ba213-ZDVkM2NjNmQtMWYzZC00NDQ3LTk3MmEtOGJmNjE1OWM2OGFi",
  chainId: base.id,
};

const scoutToken: Token = {
  name: "SCOUT",
  address: SCOUT_TOKEN.address as `0x${string}`,
  symbol: "SCOUT",
  decimals: 18,
  image: "",
  chainId: base.id,
};

const uniswapUrl = `https://app.uniswap.org/swap?outputCurrency=${SCOUT_TOKEN.address}&chain=base`;

type SwapTab = "widget" | "direct";

export default function SwapPage() {
  const { isConnected, address, chainId } = useAccount();
  const { switchChain } = useSwitchChain();
  const { sendTransaction, isPending, isSuccess, error: txError, data: txData, reset } = useSendTransaction();
  const { isAuthenticated, signIn, isSigning } = useAuth();

  const [ethAmount, setEthAmount] = useState("0.001");
  const [isQuoting, setIsQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SwapTab>("widget");
  const pendingSwapRef = useRef<{ amountIn: string } | null>(null);

  const builderCodeSuffix = useMemo(() => getBuilderCodeSuffix(), []);
  const isWrongChain = isConnected && chainId !== base.id;

  useEffect(() => {
    if (isSuccess && txData) {
      setTxHash(txData);
    }
    if (txError) {
      setQuoteError(txError.message.slice(0, 120));
      reset();
    }
  }, [isSuccess, txData, txError, reset]);

  const handleDirectSwap = async () => {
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

      const res = await fetch(`${API_URL}/api/uniswap/quote`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenIn: "ETH",
          tokenOut: SCOUT_TOKEN.address,
          amount: amountWei,
          type: "EXACT_INPUT",
          slippageTolerance: 1.0,
          recipient: address,
          builderCode: "bc_1ef2e021",
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ error: "Quote failed" }));
        throw new Error(errBody.error || "Quote failed");
      }

      const quote = await res.json() as { calldata: string; value: string; to?: string };
      const calldata = quote.calldata as `0x${string}`;
      const to = (quote.to || UNIVERSAL_ROUTER) as `0x${string}`;

      let value: bigint;
      if (quote.value && quote.value !== "0x0" && quote.value !== "0") {
        value = BigInt(quote.value);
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
    } finally {
      setIsQuoting(false);
    }
  };

  return (
    <div className="px-4 py-6" data-testid="page-swap">
      <h2 className="text-base font-semibold text-white mb-1">Swap SCOUT</h2>
      <p className="text-xs text-zinc-500 mb-4">Trade tokens on Base with ERC-8021 builder code attribution</p>

      <div className="flex gap-2 mb-4" data-testid="swap-tabs">
        <button
          onClick={() => setActiveTab("widget")}
          className={`px-3 py-1.5 text-xs rounded transition-colors ${activeTab === "widget" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "text-zinc-500 border border-zinc-800 hover:text-white"}`}
          data-testid="tab-widget"
        >
          Swap Widget
        </button>
        <button
          onClick={() => setActiveTab("direct")}
          className={`px-3 py-1.5 text-xs rounded transition-colors ${activeTab === "direct" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "text-zinc-500 border border-zinc-800 hover:text-white"}`}
          data-testid="tab-direct"
        >
          Direct Swap (with Attribution)
        </button>
      </div>

      {activeTab === "widget" && (
        <div className="w-full max-w-md mx-auto" data-testid="swap-widget-tab">
          {isConnected ? (
            <div className="space-y-4">
              <Swap>
                <SwapAmountInput
                  label="Sell"
                  swappableTokens={[ethToken, wethToken, usdcToken]}
                  token={ethToken}
                  type="from"
                />
                <SwapToggleButton />
                <SwapAmountInput
                  label="Buy"
                  swappableTokens={[scoutToken]}
                  token={scoutToken}
                  type="to"
                />
                <SwapButton />
                <SwapMessage />
                <SwapToast />
              </Swap>
              <p className="text-[9px] text-zinc-600 text-center">
                OnchainKit Swap routes via Coinbase API. For ERC-8021 builder code attribution, use the Direct Swap tab.
              </p>
            </div>
          ) : (
            <div className="text-center py-12" data-testid="swap-connect-prompt">
              <p className="text-zinc-500 text-sm mb-3">Connect your wallet to swap tokens</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "direct" && (
        <div className="w-full max-w-md mx-auto space-y-4" data-testid="swap-direct-tab">
          {!isConnected ? (
            <div className="text-center py-12">
              <p className="text-zinc-500 text-sm mb-3">Connect your wallet to swap tokens</p>
            </div>
          ) : !isAuthenticated ? (
            <div className="text-center py-12">
              <p className="text-zinc-500 text-sm mb-3">Sign in to use the attributed swap</p>
              <button
                onClick={signIn}
                disabled={isSigning}
                className="px-4 py-2 rounded text-xs font-medium border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-50"
                data-testid="button-signin-to-swap"
              >
                {isSigning ? "Signing in…" : "Sign In"}
              </button>
            </div>
          ) : txHash ? (
            <div className="bg-zinc-900 border border-emerald-500/30 rounded p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-emerald-400 text-sm font-medium">Swap Submitted</span>
              </div>
              <div className="font-mono text-[10px] text-zinc-400 break-all">{txHash}</div>
              <div className="flex gap-2">
                <a
                  href={`https://basescan.org/tx/${txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-emerald-400 hover:underline"
                  data-testid="link-basescan-tx"
                >
                  View on BaseScan
                </a>
                <button
                  onClick={() => { setTxHash(null); reset(); }}
                  className="text-xs text-zinc-500 hover:text-white"
                  data-testid="button-new-swap"
                >
                  New swap
                </button>
              </div>
            </div>
          ) : isWrongChain ? (
            <div className="bg-zinc-900 border border-yellow-500/30 rounded p-4 text-center">
              <p className="text-yellow-400 text-xs mb-3">Please switch to Base network</p>
              <button
                onClick={() => switchChain({ chainId: base.id })}
                className="px-4 py-2 rounded text-xs font-medium border border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/10"
                data-testid="button-switch-chain"
              >
                Switch to Base
              </button>
            </div>
          ) : (
            <div className="bg-zinc-900 border border-zinc-800 rounded p-4 space-y-3">
              <div>
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider">You Pay (ETH)</label>
                <input
                  type="number"
                  value={ethAmount}
                  onChange={(e) => setEthAmount(e.target.value)}
                  placeholder="0.001"
                  className="w-full mt-1 px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded text-white text-sm font-mono focus:outline-none focus:border-emerald-500/50"
                  data-testid="input-swap-amount"
                  min="0"
                  step="any"
                />
              </div>

              <div className="text-center text-zinc-600">↓</div>

              <div className="flex items-center justify-between px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded">
                <span className="text-sm text-white">SCOUT</span>
                <span className="text-[10px] text-zinc-500 font-mono">
                  {SCOUT_TOKEN.address.slice(0, 8)}…{SCOUT_TOKEN.address.slice(-6)}
                </span>
              </div>

              {quoteError && (
                <p className="text-red-400 text-xs" data-testid="text-swap-error">{quoteError}</p>
              )}

              <button
                onClick={handleDirectSwap}
                disabled={!ethAmount || parseFloat(ethAmount) <= 0 || isPending || isQuoting}
                className="w-full py-3 rounded font-medium text-sm border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                data-testid="button-swap"
              >
                {isQuoting ? "Getting quote…" : isPending ? "Confirm in wallet…" : "Swap ETH → SCOUT"}
              </button>
            </div>
          )}
        </div>
      )}

      {builderCodeSuffix && (
        <div className="max-w-md mx-auto mt-4 bg-zinc-900 border border-emerald-500/20 rounded p-3">
          <div className="flex items-center gap-2 mb-1">
            <div className="h-1.5 w-1.5 bg-emerald-400 rounded-full" />
            <span className="text-[10px] text-emerald-400/80">ERC-8021 Builder Code attribution</span>
          </div>
          <div className="flex justify-between text-[11px] mt-1">
            <span className="text-zinc-500">Builder Code</span>
            <span className="font-mono text-emerald-400">bc_1ef2e021</span>
          </div>
          <div className="flex justify-between text-[11px] mt-1">
            <span className="text-zinc-500">Data Suffix</span>
            <span className="font-mono text-zinc-400 text-[9px] truncate max-w-[180px]">{builderCodeSuffix}</span>
          </div>
          <p className="text-[9px] text-zinc-600 mt-1.5">
            Builder code is appended to swap calldata for onchain fee attribution (Direct Swap tab)
          </p>
        </div>
      )}

      <div className="mt-6 text-center">
        <a
          href={uniswapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-zinc-500 hover:text-emerald-400 transition-colors"
          data-testid="link-swap-uniswap"
        >
          Or swap directly on Uniswap
        </a>
      </div>

      <div className="mt-6 max-w-md mx-auto bg-zinc-900 border border-zinc-800 rounded p-4">
        <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Token Info</div>
        <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-zinc-500">Symbol</span>
            <span className="font-mono text-white">{SCOUT_TOKEN.symbol}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Chain</span>
            <span className="font-mono text-white">Base</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Contract</span>
            <span className="font-mono text-zinc-400 text-[10px]">
              {SCOUT_TOKEN.address.slice(0, 10)}…{SCOUT_TOKEN.address.slice(-8)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Pairs</span>
            <span className="font-mono text-white">ETH, WETH, USDC</span>
          </div>
        </div>
      </div>
    </div>
  );
}
