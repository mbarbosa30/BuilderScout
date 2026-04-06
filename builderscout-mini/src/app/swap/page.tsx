"use client";
import {
  Swap,
  SwapAmountInput,
  SwapToggleButton,
  SwapButton,
  SwapMessage,
  SwapToast,
} from "@coinbase/onchainkit/swap";
import type { Token } from "@coinbase/onchainkit/token";
import { SCOUT_TOKEN, WETH_BASE, USDC_BASE } from "@/lib/constants";
import { getBuilderCodeSuffix } from "@/lib/builder-code";
import { useAccount } from "wagmi";
import { useMemo } from "react";

const scoutToken: Token = {
  address: SCOUT_TOKEN.address,
  chainId: SCOUT_TOKEN.chainId,
  decimals: SCOUT_TOKEN.decimals,
  name: SCOUT_TOKEN.name,
  symbol: SCOUT_TOKEN.symbol,
  image: "",
};

const ethToken: Token = {
  address: "",
  chainId: 8453,
  decimals: 18,
  name: "Ethereum",
  symbol: "ETH",
  image: "https://wallet-api-production.s3.amazonaws.com/uploads/tokens/eth_288.png",
};

const wethToken: Token = {
  address: WETH_BASE.address,
  chainId: WETH_BASE.chainId,
  decimals: WETH_BASE.decimals,
  name: WETH_BASE.name,
  symbol: WETH_BASE.symbol,
  image: "https://wallet-api-production.s3.amazonaws.com/uploads/tokens/eth_288.png",
};

const usdcToken: Token = {
  address: USDC_BASE.address,
  chainId: USDC_BASE.chainId,
  decimals: USDC_BASE.decimals,
  name: USDC_BASE.name,
  symbol: USDC_BASE.symbol,
  image: "https://d3r81g40ycuhqg.cloudfront.net/wallet/wais/44/2b/442b80bd16af0c0d9b22e03a16753823fe826e5bfd457292b55fa0ba8c1ba213-ZWUzYjJmZGUtMDYxNy00NDcyLTg0NjQtMWI4OGEwYjBiODE2",
};

const swappableTokens: Token[] = [ethToken, wethToken, usdcToken, scoutToken];

const uniswapUrl = `https://app.uniswap.org/swap?outputCurrency=${SCOUT_TOKEN.address}&chain=base`;

export default function SwapPage() {
  const { isConnected } = useAccount();

  const builderCodeSuffix = useMemo(() => getBuilderCodeSuffix(), []);

  return (
    <div className="px-4 py-6" data-testid="page-swap">
      <h2 className="text-base font-semibold text-white mb-1">Swap SCOUT</h2>
      <p className="text-xs text-zinc-500 mb-6">Trade SCOUT tokens on Base with ERC-8021 builder code attribution</p>

      {isConnected ? (
        <div className="w-full max-w-md mx-auto" data-testid="swap-widget">
          <Swap>
            <SwapAmountInput
              label="Sell"
              swappableTokens={swappableTokens}
              token={ethToken}
              type="from"
            />
            <SwapToggleButton />
            <SwapAmountInput
              label="Buy"
              swappableTokens={swappableTokens}
              token={scoutToken}
              type="to"
            />
            <SwapButton />
            <SwapMessage />
            <SwapToast />
          </Swap>

          {builderCodeSuffix && (
            <div className="mt-3 bg-zinc-900 border border-zinc-800 rounded p-3">
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">ERC-8021 Attribution</div>
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-500">Builder Code</span>
                <span className="font-mono text-emerald-400">bc_1ef2e021</span>
              </div>
              <div className="flex justify-between text-[11px] mt-1">
                <span className="text-zinc-500">Data Suffix</span>
                <span className="font-mono text-zinc-400 text-[9px] truncate max-w-[180px]">{builderCodeSuffix}</span>
              </div>
              <p className="text-[9px] text-zinc-600 mt-1.5">
                This suffix is appended to swap transaction calldata for onchain fee attribution
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-12" data-testid="swap-connect-prompt">
          <p className="text-zinc-500 text-sm mb-3">Connect your wallet to swap tokens</p>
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
          Or swap directly on Uniswap ↗
        </a>
      </div>

      <div className="mt-6 bg-zinc-900 border border-zinc-800 rounded p-4">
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
        </div>
      </div>
    </div>
  );
}
