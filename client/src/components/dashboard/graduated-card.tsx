import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Package, ArrowRight, ExternalLink, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Winner } from "@shared/schema";
import { VestingStatusBadge, AirdropStatusBadge } from "@/components/dashboard/shared";

export function GraduatedCard({ winner, onToggleRef }: { winner: Winner; onToggleRef: (id: number, isRef: boolean) => void }) {
  const queryClient = useQueryClient();
  const updateTokenManager = useMutation({
    mutationFn: async (data: { vestingStatus?: string; airdropStatus?: string; tokenManagerUrl?: string }) => {
      const res = await apiRequest("PATCH", `/api/winners/${winner.id}/token-manager`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/winners"] });
    },
  });

  const vestingOptions = ["pending", "submitted", "active", "completed"];
  const airdropOptions = ["none", "planned", "distributed"];
  const currentVestingIdx = vestingOptions.indexOf(winner.vestingStatus || "pending");
  const currentAirdropIdx = airdropOptions.indexOf(winner.airdropStatus || "none");

  return (
    <div className={`border-t border-foreground/10 py-5 hover:bg-foreground/[0.02] transition-colors ${winner.isReference ? 'bg-primary/5 -mx-4 px-4' : ''}`} data-testid={`card-winner-${winner.id}`}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-3 mb-1">
            <span className="font-semibold">{winner.name}</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary">{winner.ticker}</span>
            {winner.isReference && <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary font-medium">Reference</span>}
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-muted-foreground">
            <span>{winner.author}</span>
            {winner.tokenAddress && (
              <>
                <span className="text-foreground/20">|</span>
                <span className="font-mono">{winner.tokenAddress.slice(0, 6)}...{winner.tokenAddress.slice(-4)}</span>
              </>
            )}
            {winner.volumeAtGraduation && (
              <>
                <span className="text-foreground/20">|</span>
                <span>Vol: {winner.volumeAtGraduation}</span>
              </>
            )}
            {winner.graduatedAt && (
              <>
                <span className="text-foreground/20">|</span>
                <span>{new Date(winner.graduatedAt).toLocaleDateString()}</span>
              </>
            )}
          </div>
        </div>
        <button
          className={`font-mono text-[10px] uppercase tracking-[0.1em] shrink-0 transition-colors ${winner.isReference ? 'text-primary font-medium' : 'text-muted-foreground hover:text-foreground underline'}`}
          onClick={() => onToggleRef(winner.id, !winner.isReference)}
          data-testid={`button-toggle-ref-${winner.id}`}
        >
          {winner.isReference ? "Reference" : "Set Ref"}
        </button>
      </div>

      {winner.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {winner.tags.map(tag => (
            <span key={tag} className="font-mono text-[10px] text-muted-foreground">{tag}</span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 mt-3">
        <div className="flex items-center gap-2" data-testid={`vesting-status-${winner.id}`}>
          <Package className="h-3 w-3 text-muted-foreground" />
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mr-1">Vesting:</span>
          <VestingStatusBadge status={winner.vestingStatus || "pending"} />
          {currentVestingIdx < vestingOptions.length - 1 && (
            <button
              className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
              onClick={() => updateTokenManager.mutate({ vestingStatus: vestingOptions[currentVestingIdx + 1] })}
              disabled={updateTokenManager.isPending}
              data-testid={`button-advance-vesting-${winner.id}`}
            >
              {updateTokenManager.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowRight className="h-3 w-3" />}
            </button>
          )}
        </div>

        <span className="text-foreground/10">|</span>

        <div className="flex items-center gap-2" data-testid={`airdrop-status-${winner.id}`}>
          <Send className="h-3 w-3 text-muted-foreground" />
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground mr-1">Airdrop:</span>
          <AirdropStatusBadge status={winner.airdropStatus || "none"} />
          {currentAirdropIdx < airdropOptions.length - 1 && (
            <button
              className="font-mono text-[10px] text-muted-foreground hover:text-foreground underline"
              onClick={() => updateTokenManager.mutate({ airdropStatus: airdropOptions[currentAirdropIdx + 1] })}
              disabled={updateTokenManager.isPending}
              data-testid={`button-advance-airdrop-${winner.id}`}
            >
              {updateTokenManager.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowRight className="h-3 w-3" />}
            </button>
          )}
        </div>

        <span className="text-foreground/10">|</span>

        <a
          href={winner.tokenManagerUrl || "https://tokenmanager.coinbase.com"}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline"
          data-testid={`link-token-manager-${winner.id}`}
        >
          <ExternalLink className="h-3 w-3" />
          Token Manager
        </a>
      </div>
    </div>
  );
}

export function AddWinnerCard({ onAdd, isPending }: { onAdd: (data: Record<string, unknown>) => void; isPending: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [ticker, setTicker] = useState("");
  const [tags, setTags] = useState("");
  const [tokenAddress, setTokenAddress] = useState("");
  const [volumeAtGraduation, setVolumeAtGraduation] = useState("");

  const handleSubmit = () => {
    if (!name || !author || !ticker) return;
    onAdd({
      name,
      author,
      ticker,
      tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      isReference: false,
      ...(tokenAddress && { tokenAddress }),
      ...(volumeAtGraduation && { volumeAtGraduation }),
      graduatedAt: new Date(),
    });
    setName(""); setAuthor(""); setTicker(""); setTags(""); setTokenAddress(""); setVolumeAtGraduation("");
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <button className="w-full text-left font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline" onClick={() => setIsOpen(true)} data-testid="button-add-winner">
        + Add Graduated Project
      </button>
    );
  }

  return (
    <div className="border border-foreground/10 p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Input placeholder="Project Name" value={name} onChange={(e) => setName(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-name" />
        <Input placeholder="@author" value={author} onChange={(e) => setAuthor(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-author" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input placeholder="$TICKER" value={ticker} onChange={(e) => setTicker(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-ticker" />
        <Input placeholder="0x... Token Address" value={tokenAddress} onChange={(e) => setTokenAddress(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-token-address" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input placeholder="Tags (comma separated)" value={tags} onChange={(e) => setTags(e.target.value)} className="h-9 text-sm" data-testid="input-winner-tags" />
        <Input placeholder="Volume at graduation" value={volumeAtGraduation} onChange={(e) => setVolumeAtGraduation(e.target.value)} className="h-9 text-sm font-mono" data-testid="input-winner-volume" />
      </div>
      <div className="flex gap-2">
        <Button size="sm" className="flex-1 h-8 text-xs font-mono uppercase tracking-[0.1em]" onClick={handleSubmit} disabled={isPending} data-testid="button-submit-winner">
          {isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
        </Button>
        <button className="h-8 text-xs font-mono uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline px-3" onClick={() => setIsOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
