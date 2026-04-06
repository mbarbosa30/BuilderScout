"use client";
import { useState } from "react";
import UnlockDialog from "./UnlockDialog";
import type { Position } from "@/lib/api";

export default function PositionCard({ pos }: { pos: Position }) {
  const [unlockOpen, setUnlockOpen] = useState(false);
  const { builder, currentValue, pnl, pnlPercent, currentPrice, position } = pos;
  const positive = pnl >= 0;

  return (
    <>
      <div
        className="px-4 py-3 border-b border-zinc-800/50"
        data-testid={`card-position-${builder.id}`}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-zinc-800 overflow-hidden flex-shrink-0">
            {builder.imageUrl ? (
              <img src={builder.imageUrl} alt={builder.displayName} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-500 text-xs">
                {builder.displayName.charAt(0)}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <span className="text-sm font-medium text-white truncate block" data-testid={`text-pos-name-${builder.id}`}>
              {builder.displayName}
            </span>
            <span className="text-[10px] text-zinc-500 font-mono">
              {position.shares.toFixed(4)} shares @ {position.avgEntryPrice.toFixed(4)}
            </span>
          </div>

          <div className="text-right">
            <div className="text-xs font-mono text-white" data-testid={`text-pos-value-${builder.id}`}>
              {currentValue.toFixed(2)} SCOUT
            </div>
            <div className={`text-[10px] font-mono ${positive ? "text-emerald-400" : "text-red-400"}`} data-testid={`text-pos-pnl-${builder.id}`}>
              {positive ? "+" : ""}{pnl.toFixed(2)} ({pnlPercent.toFixed(1)}%)
            </div>
          </div>
        </div>

        <button
          onClick={() => setUnlockOpen(true)}
          className="mt-2 w-full py-2 rounded text-xs font-medium border border-zinc-700 text-zinc-400 hover:text-red-400 hover:border-red-500/30 transition-colors"
          data-testid={`button-unlock-${builder.id}`}
        >
          Unlock
        </button>
      </div>

      <UnlockDialog
        builderId={builder.id}
        builderName={builder.displayName}
        sharePrice={currentPrice}
        maxShares={position.shares}
        open={unlockOpen}
        onClose={() => setUnlockOpen(false)}
      />
    </>
  );
}
