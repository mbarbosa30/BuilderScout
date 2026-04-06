"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { lockScout } from "@/lib/api";
import { LOCK_FEE_PERCENT } from "@/lib/constants";

interface LockDialogProps {
  builderId: number;
  builderName: string;
  sharePrice: number;
  open: boolean;
  onClose: () => void;
}

export default function LockDialog({ builderId, builderName, sharePrice, open, onClose }: LockDialogProps) {
  const [amount, setAmount] = useState("");
  const queryClient = useQueryClient();

  const lockMutation = useMutation({
    mutationFn: () => lockScout(builderId, parseFloat(amount)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["positions"] });
      queryClient.invalidateQueries({ queryKey: ["balance"] });
      onClose();
      setAmount("");
    },
  });

  if (!open) return null;

  const amountNum = parseFloat(amount) || 0;
  const fee = amountNum * (LOCK_FEE_PERCENT / 100);
  const netAmount = amountNum - fee;
  const sharesReceived = sharePrice > 0 ? netAmount / sharePrice : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onClose} data-testid="lock-dialog">
      <div className="w-full max-w-md bg-zinc-900 border-t border-zinc-700 rounded-t-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-white">Lock SCOUT on {builderName}</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-lg" data-testid="button-close-lock">×</button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[10px] text-zinc-500 uppercase tracking-wider">Amount (SCOUT)</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full mt-1 px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded text-white text-sm font-mono focus:outline-none focus:border-emerald-500/50"
              data-testid="input-lock-amount"
              min="0"
              step="any"
            />
          </div>

          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between text-zinc-500">
              <span>Builder fee ({LOCK_FEE_PERCENT}%)</span>
              <span className="font-mono">{fee.toFixed(4)} SCOUT</span>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Net locked</span>
              <span className="font-mono">{netAmount.toFixed(4)} SCOUT</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Shares received</span>
              <span className="font-mono">{sharesReceived.toFixed(4)}</span>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Share price</span>
              <span className="font-mono">{sharePrice.toFixed(4)}</span>
            </div>
          </div>

          {lockMutation.error && (
            <p className="text-red-400 text-xs" data-testid="text-lock-error">
              {(lockMutation.error as Error).message}
            </p>
          )}

          <button
            onClick={() => lockMutation.mutate()}
            disabled={amountNum <= 0 || lockMutation.isPending}
            className="w-full py-3 rounded font-medium text-sm border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            data-testid="button-confirm-lock"
          >
            {lockMutation.isPending ? "Locking…" : "Lock SCOUT"}
          </button>
        </div>
      </div>
    </div>
  );
}
