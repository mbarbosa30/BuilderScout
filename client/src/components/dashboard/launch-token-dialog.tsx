import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { CheckCircle2, Loader2, Rocket } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { Scout } from "@shared/schema";

export function LaunchTokenDialog({ scout, onClose }: { scout: Scout | null; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tokenName, setTokenName] = useState("");
  const [tokenSymbol, setTokenSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [tweetUrl, setTweetUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [feeType, setFeeType] = useState<"x" | "wallet">("x");
  const [feeValue, setFeeValue] = useState("");
  const [simulateResult, setSimulateResult] = useState<any>(null);
  const [deployResult, setDeployResult] = useState<any>(null);

  useEffect(() => {
    if (scout) {
      setTokenName(scout.project || "");
      setTokenSymbol(scout.ticker || "");
      setDescription(scout.description || "");
      setTweetUrl(scout.tweetUrl || "");
      setFeeType("x");
      setFeeValue(scout.author?.replace("@", "") || "");
      setImageUrl("");
      setWebsiteUrl("");
      setSimulateResult(null);
      setDeployResult(null);
    }
  }, [scout]);

  const { data: partnerStatus } = useQuery({
    queryKey: ["/api/bankr/partner-status"],
    queryFn: () => apiRequest("GET", "/api/bankr/partner-status").then(r => r.json()),
  });

  const simulateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bankr/simulate", {
        tokenName,
        tokenSymbol: tokenSymbol || undefined,
        description: description || undefined,
        image: imageUrl || undefined,
        tweetUrl: tweetUrl || undefined,
        websiteUrl: websiteUrl || undefined,
        feeRecipient: { type: feeType, value: feeValue },
      });
      return res.json();
    },
    onSuccess: (data) => {
      setSimulateResult(data);
      toast({ title: "Simulation complete", description: "Review the results below." });
    },
    onError: () => {
      toast({ title: "Simulation failed", description: "Check parameters and try again.", variant: "destructive" });
    },
  });

  const deployMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bankr/deploy", {
        tokenName,
        tokenSymbol: tokenSymbol || undefined,
        description: description || undefined,
        image: imageUrl || undefined,
        tweetUrl: tweetUrl || undefined,
        websiteUrl: websiteUrl || undefined,
        feeRecipient: { type: feeType, value: feeValue },
        scoutId: scout?.id,
      });
      return res.json();
    },
    onSuccess: (data) => {
      setDeployResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/scouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
      toast({ title: "Token deployed", description: `${tokenName} is live on Base!` });
    },
    onError: () => {
      toast({ title: "Deploy failed", description: "Something went wrong. Check the logs.", variant: "destructive" });
    },
  });

  const isValid = tokenName.trim() && feeValue.trim();

  return (
    <Dialog open={!!scout} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-mono text-xs uppercase tracking-[0.15em]">Launch Token via Bankr</DialogTitle>
          <DialogDescription>
            Deploy a fair token on Base for {scout?.project} by {scout?.author}. No presale, no insiders.
          </DialogDescription>
        </DialogHeader>

        {!partnerStatus?.configured ? (
          <div className="py-4 text-sm text-muted-foreground" data-testid="launch-not-configured">
            Bankr Partner API is not configured. Add BANKR_PARTNER_KEY to your secrets.
          </div>
        ) : deployResult?.success ? (
          <div className="space-y-4 py-2" data-testid="launch-success">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-500" />
              <span className="font-mono text-sm font-medium">Token Deployed</span>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span className="text-muted-foreground">Token Address</span>
                <span className="font-mono text-[11px] truncate max-w-[250px]">{deployResult.tokenAddress}</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span className="text-muted-foreground">Pool ID</span>
                <span className="font-mono text-[11px] truncate max-w-[250px]">{deployResult.poolId}</span>
              </div>
              {deployResult.txHash && (
                <div className="flex justify-between border-b border-foreground/5 pb-1">
                  <span className="text-muted-foreground">Tx Hash</span>
                  <a
                    href={`https://basescan.org/tx/${deployResult.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[11px] text-primary underline truncate max-w-[250px]"
                  >
                    {deployResult.txHash.slice(0, 10)}...{deployResult.txHash.slice(-8)}
                  </a>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Chain</span>
                <span className="font-mono text-[11px]">{deployResult.chain}</span>
              </div>
            </div>
            <Button onClick={onClose} className="w-full" data-testid="button-launch-done">
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-3">
              <div>
                <Label className="text-xs">Token Name *</Label>
                <Input
                  value={tokenName}
                  onChange={(e) => setTokenName(e.target.value)}
                  placeholder="e.g. Builder Token"
                  className="font-mono text-xs mt-1"
                  data-testid="input-launch-name"
                />
              </div>
              <div>
                <Label className="text-xs">Symbol</Label>
                <Input
                  value={tokenSymbol}
                  onChange={(e) => setTokenSymbol(e.target.value)}
                  placeholder="e.g. BUILD"
                  className="font-mono text-xs mt-1"
                  maxLength={10}
                  data-testid="input-launch-symbol"
                />
              </div>
              <div>
                <Label className="text-xs">Description</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description of the project..."
                  className="font-mono text-xs mt-1 resize-none"
                  rows={2}
                  maxLength={500}
                  data-testid="input-launch-description"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Image URL</Label>
                  <Input
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="font-mono text-xs mt-1"
                    data-testid="input-launch-image"
                  />
                </div>
                <div>
                  <Label className="text-xs">Website URL</Label>
                  <Input
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://..."
                    className="font-mono text-xs mt-1"
                    data-testid="input-launch-website"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Tweet URL</Label>
                <Input
                  value={tweetUrl}
                  onChange={(e) => setTweetUrl(e.target.value)}
                  placeholder="https://x.com/..."
                  className="font-mono text-xs mt-1"
                  data-testid="input-launch-tweet"
                />
              </div>
              <div className="border-t border-foreground/10 pt-3">
                <Label className="text-xs font-medium">Fee Recipient *</Label>
                <p className="text-[10px] text-muted-foreground mb-2">Who receives the builder's share of trading fees</p>
                <div className="flex gap-2 mb-2">
                  <Button
                    variant={feeType === "x" ? "default" : "outline"}
                    size="sm"
                    className="text-[10px] h-6"
                    onClick={() => setFeeType("x")}
                    data-testid="button-fee-type-x"
                  >
                    X Handle
                  </Button>
                  <Button
                    variant={feeType === "wallet" ? "default" : "outline"}
                    size="sm"
                    className="text-[10px] h-6"
                    onClick={() => setFeeType("wallet")}
                    data-testid="button-fee-type-wallet"
                  >
                    Wallet
                  </Button>
                </div>
                <Input
                  value={feeValue}
                  onChange={(e) => setFeeValue(e.target.value)}
                  placeholder={feeType === "x" ? "username (without @)" : "0x..."}
                  className="font-mono text-xs"
                  data-testid="input-launch-fee-value"
                />
              </div>
            </div>

            {simulateResult && (
              <div className="border border-foreground/10 p-3 space-y-2" data-testid="launch-simulate-result">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Simulation Result</p>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Token Address</span>
                  <span className="font-mono text-[11px]">{simulateResult.tokenAddress || "—"}</span>
                </div>
                {simulateResult.feeDistribution && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-muted-foreground mt-1">Fee Distribution</p>
                    {Object.entries(simulateResult.feeDistribution).map(([key, val]: [string, any]) => (
                      <div key={key} className="flex justify-between text-xs">
                        <span className="text-muted-foreground capitalize">{key}</span>
                        <span className="font-mono">{val?.percentage != null ? `${val.percentage}%` : "—"}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => simulateMutation.mutate()}
                disabled={!isValid || simulateMutation.isPending}
                className="flex-1"
                data-testid="button-launch-simulate"
              >
                {simulateMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                Simulate
              </Button>
              <Button
                onClick={() => deployMutation.mutate()}
                disabled={!isValid || deployMutation.isPending}
                className="flex-1"
                data-testid="button-launch-deploy"
              >
                {deployMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Rocket className="w-3 h-3 mr-1" />}
                Deploy
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
