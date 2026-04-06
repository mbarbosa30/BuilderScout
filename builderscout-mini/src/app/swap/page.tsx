"use client";
import { SCOUT_TOKEN, WETH_BASE, USDC_BASE } from "@/lib/constants";

export default function SwapPage() {
  const uniswapUrl = `https://app.uniswap.org/swap?outputCurrency=${SCOUT_TOKEN.address}&chain=base`;

  return (
    <div className="px-4 py-6" data-testid="page-swap">
      <h2 className="text-base font-semibold text-white mb-1">Swap SCOUT</h2>
      <p className="text-xs text-zinc-500 mb-6">Trade SCOUT tokens on Uniswap (Base)</p>

      <div className="space-y-3 mb-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded p-4">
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

        <div className="bg-zinc-900 border border-zinc-800 rounded p-4">
          <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Available Pairs</div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white font-medium">SCOUT / WETH</span>
              <span className="font-mono text-zinc-400 text-[10px]">{WETH_BASE.address.slice(0, 10)}…</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-white font-medium">SCOUT / USDC</span>
              <span className="font-mono text-zinc-400 text-[10px]">{USDC_BASE.address.slice(0, 10)}…</span>
            </div>
          </div>
        </div>
      </div>

      <a
        href={uniswapUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block w-full py-3 rounded font-medium text-sm text-center border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors"
        data-testid="link-swap-uniswap"
      >
        Swap on Uniswap ↗
      </a>

      <p className="text-[10px] text-zinc-600 text-center mt-3">
        Swaps include ERC-8021 builder code attribution for fee tracking
      </p>
    </div>
  );
}
