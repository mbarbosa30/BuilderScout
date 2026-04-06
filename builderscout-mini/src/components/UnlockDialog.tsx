"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unlockScout } from "@/lib/api";
import { UNLOCK_BURN_PERCENT } from "@/lib/constants";

interface UnlockDialogProps {
  builderId: number;
  builderName: string;
  sharePrice: number;
  maxShares: number;
  open: boolean;
  onClose: () => void;
}

export default function UnlockDialog({ builderId, builderName, sharePrice, maxShares, open, onClose }: UnlockDialogProps) {
  const [shares, setShares] = useState("");
  const queryClient = useQueryClient();

  const unlockMutation = useMutation({
    mutationFn: () => unlockScout(builderId, parseFloat(shares)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["positions"] });
      queryClient.invalidateQueries({ queryKey: ["balance"] });
      onClose();
      setShares("");
    },
  });

  if (!open) return null;

  const sharesNum = parseFloat(shares) || 0;
  const grossReturn = sharesNum * sharePrice;
  const burn = grossReturn * (UNLOCK_BURN_PERCENT / 100);
  const netReturn = grossReturn - burn;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onClose} data-testid="unlock-dialog">
      <div className="w-full max-w-md bg-zinc-900 border-t border-zinc-700 rounded-t-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-white">Unlock from {builderName}</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-lg" data-testid="button-close-unlock">×</button>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <label className="text-[10px] text-zinc-500 uppercase tracking-wider">Shares to unlock</label>
              <button
                onClick={() => setShares(maxShares.toString())}
                className="text-[10px] text-emerald-400 hover:underline"
                data-testid="button-max-shares"
              >
                Max: {maxShares.toFixed(4)}
              </button>
            </div>
            <input
              type="number"
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              placeholder="0.00"
              className="w-full mt-1 px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded text-white text-sm font-mono focus:outline-none focus:border-emerald-500/50"
              data-testid="input-unlock-shares"
              min="0"
              max={maxShares}
              step="any"
            />
          </div>

          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between text-zinc-500">
              <span>Gross return</span>
              <span className="font-mono">{grossReturn.toFixed(4)} SCOUT</span>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Burn ({UNLOCK_BURN_PERCENT}%)</span>
              <span className="font-mono">{burn.toFixed(4)} SCOUT</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Net return</span>
              <span className="font-mono">{netReturn.toFixed(4)} SCOUT</span>
            </div>
          </div>

          {unlockMutation.error && (
            <p className="text-red-400 text-xs" data-testid="text-unlock-error">
              {(unlockMutation.error as Error).message}
            </p>
          )}

          <button
            onClick={() => unlockMutation.mutate()}
            disabled={sharesNum <= 0 || sharesNum > maxShares || unlockMutation.isPending}
            className="w-full py-3 rounded font-medium text-sm border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            data-testid="button-confirm-unlock"
          >
            {unlockMutation.isPending ? "Unlocking…" : "Unlock SCOUT"}
          </button>
        </div>
      </div>
    </div>
  );
}
