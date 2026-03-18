import { useState, useRef, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, Wallet, Copy, Send, ExternalLink, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

interface BankrWallet { chain: string; address: string }
interface BankrSocial { platform: string; username: string }
interface BankrTokenBalance { token?: { baseToken?: { symbol?: string; name?: string }; balance?: number | string; balanceUSD?: string } }
interface BankrChainData { nativeUsd?: string; nativeBalance?: string; tokenBalances?: BankrTokenBalance[] }
interface BankrBalanceItem { symbol?: string; token?: string; balance?: string; chain?: string }

export function BankrAgentPanel() {
  const { toast } = useToast();
  const [promptText, setPromptText] = useState("");
  const [jobResponse, setJobResponse] = useState<string | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const pollingRef = useRef<{ cancelled: boolean }>({ cancelled: false });

  useEffect(() => {
    return () => {
      pollingRef.current.cancelled = true;
    };
  }, []);

  const { data: bankrStatus } = useQuery({
    queryKey: ["/api/bankr/status"],
    queryFn: () => apiRequest("GET", "/api/bankr/status").then(r => r.json()),
  });

  const { data: bankrInfo, isLoading: infoLoading } = useQuery({
    queryKey: ["/api/bankr/info"],
    queryFn: () => apiRequest("GET", "/api/bankr/info").then(r => r.json()),
    enabled: !!bankrStatus?.configured,
  });

  const { data: partnerStatus } = useQuery({
    queryKey: ["/api/bankr/partner-status"],
    queryFn: () => apiRequest("GET", "/api/bankr/partner-status").then(r => r.json()),
  });

  const { data: bankrBalances, isLoading: balancesLoading } = useQuery({
    queryKey: ["/api/bankr/balances"],
    queryFn: () => apiRequest("GET", "/api/bankr/balances").then(r => r.json()),
    enabled: !!bankrStatus?.configured,
  });

  const promptMutation = useMutation({
    mutationFn: async (prompt: string) => {
      const res = await apiRequest("POST", "/api/bankr/prompt", { prompt });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.jobId) {
        pollingRef.current.cancelled = true;
        setIsPolling(true);
        setJobResponse(null);
        pollJob(data.jobId);
      }
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Prompt failed";
      toast({ title: "Prompt failed", description: message, variant: "destructive" });
    },
  });

  const pollJob = useCallback(async (jobId: string) => {
    const tracker = { cancelled: false };
    pollingRef.current = tracker;
    let attempts = 0;
    const maxAttempts = 30;
    const interval = 2000;

    const poll = async () => {
      if (tracker.cancelled) return;
      try {
        const res = await apiRequest("GET", `/api/bankr/job/${jobId}`);
        const data = await res.json();
        if (tracker.cancelled) return;
        if (data.status === "completed") {
          setJobResponse(data.response || JSON.stringify(data, null, 2));
          setIsPolling(false);
          return;
        }
        if (data.status === "failed" || data.status === "error") {
          setJobResponse(`Error: ${data.response || "Job failed"}`);
          setIsPolling(false);
          return;
        }
        attempts++;
        if (attempts < maxAttempts) {
          setTimeout(poll, interval);
        } else {
          setJobResponse("Timed out waiting for response.");
          setIsPolling(false);
        }
      } catch {
        if (tracker.cancelled) return;
        setJobResponse("Failed to poll job status.");
        setIsPolling(false);
      }
    };

    poll();
  }, []);

  const handleSubmitPrompt = () => {
    if (!promptText.trim()) return;
    promptMutation.mutate(promptText.trim());
    setPromptText("");
  };

  const configured = bankrStatus?.configured;
  const wallets = bankrInfo?.wallets || [];
  const socials = bankrInfo?.socialAccounts || [];
  const balances = bankrBalances?.balances || {};

  return (
    <div className="space-y-0" data-testid="panel-bankr">
      <div className="mb-8">
        <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Bankr Agent</h2>
        <p className="text-sm text-muted-foreground mt-1">Monitor the Bankr agent wallet, token balances, and send commands to the Bankr agent directly.</p>
      </div>

      <div className="border-t border-foreground/10 py-6">
        <div className="flex items-center gap-3 mb-4">
          <div className={`w-2 h-2 rounded-full ${configured ? 'bg-green-500' : 'bg-red-500'}`} />
          <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium">
            {configured ? "Connected" : "Not Connected"}
          </p>
        </div>
        {!configured && (
          <p className="text-sm text-muted-foreground">
            Add your BANKR_API_KEY in Secrets to connect. Get your API key from{" "}
            <a href="https://bankr.bot" target="_blank" rel="noopener noreferrer" className="text-primary underline">bankr.bot</a>.
          </p>
        )}
      </div>

      {configured && (
        <>
          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4">Account Info</p>
            {infoLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-3 h-3 animate-spin" />
                Loading...
              </div>
            ) : (
              <div className="space-y-4">
                {wallets.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Wallets</p>
                    <div className="space-y-1">
                      {wallets.map((w: BankrWallet, i: number) => (
                        <div key={i} className="flex items-center gap-2 text-sm" data-testid={`bankr-wallet-${i}`}>
                          <Wallet className="w-3 h-3 text-muted-foreground" />
                          <span className="font-mono text-xs">{w.chain}</span>
                          <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[300px]">{w.address}</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5"
                            onClick={() => {
                              navigator.clipboard.writeText(w.address);
                              toast({ title: "Copied", description: "Address copied to clipboard" });
                            }}
                            data-testid={`button-copy-wallet-${i}`}
                            aria-label="Copy wallet address"
                          >
                            <Copy className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {socials.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Linked Accounts</p>
                    <div className="space-y-1">
                      {socials.map((s: BankrSocial, i: number) => (
                        <div key={i} className="flex items-center gap-2 text-sm" data-testid={`bankr-social-${i}`}>
                          <User className="w-3 h-3 text-muted-foreground" />
                          <span className="font-mono text-xs uppercase">{s.platform}</span>
                          <span className="text-xs text-muted-foreground">@{s.username}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {bankrInfo?.bankrClub && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Bankr Club</p>
                    <Badge variant={bankrInfo.bankrClub.active ? "default" : "secondary"} data-testid="bankr-club-status">
                      {bankrInfo.bankrClub.active ? "Active" : "Inactive"}
                      {bankrInfo.bankrClub.subscriptionType && ` — ${bankrInfo.bankrClub.subscriptionType}`}
                    </Badge>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-4">Token Balances</p>
            {balancesLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-3 h-3 animate-spin" />
                Loading balances...
              </div>
            ) : (
              <div className="space-y-3">
                {typeof balances === "object" && !Array.isArray(balances) ? (
                  Object.entries(balances as Record<string, BankrChainData>).map(([chain, chainData]) => (
                    <div key={chain} className="border border-foreground/10 p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs uppercase tracking-[0.1em] font-medium">{chain}</span>
                        {chainData?.nativeUsd && (
                          <span className="font-mono text-xs text-muted-foreground">${parseFloat(chainData.nativeUsd).toFixed(2)}</span>
                        )}
                      </div>
                      {chainData?.nativeBalance && (
                        <p className="text-xs text-muted-foreground mb-2">
                          Native: {parseFloat(chainData.nativeBalance).toFixed(6)}
                        </p>
                      )}
                      {chainData?.tokenBalances && Array.isArray(chainData.tokenBalances) && chainData.tokenBalances.length > 0 && (
                        <div className="space-y-1">
                          {chainData.tokenBalances.slice(0, 10).map((tb: BankrTokenBalance, i: number) => (
                            <div key={i} className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground truncate max-w-[200px]">
                                {tb.token?.baseToken?.symbol || tb.token?.baseToken?.name || "Unknown"}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono">{typeof tb.token?.balance === "number" ? tb.token.balance.toFixed(4) : tb.token?.balance}</span>
                                {tb.token?.balanceUSD != null && (
                                  <span className="text-muted-foreground font-mono">${parseFloat(tb.token.balanceUSD).toFixed(2)}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {(!chainData?.tokenBalances || chainData.tokenBalances.length === 0) && !chainData?.nativeBalance && (
                        <p className="text-xs text-muted-foreground">No tokens found</p>
                      )}
                    </div>
                  ))
                ) : Array.isArray(balances) && balances.length > 0 ? (
                  balances.map((b: BankrBalanceItem, i: number) => (
                    <div key={i} className="flex items-center justify-between text-sm border-b border-foreground/5 pb-1">
                      <span className="font-mono text-xs">{b.symbol || b.token}</span>
                      <span className="font-mono text-xs text-muted-foreground">{b.balance} ({b.chain})</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground">No balance data available</p>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-2">Agent Prompt</p>
            <p className="text-xs text-muted-foreground mb-4">
              Send natural language commands to the Bankr agent — check prices, view launched tokens, query fees, or perform swaps.
            </p>
            <div className="flex gap-2 mb-4">
              <Input
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="e.g. show my launched tokens, check fees for TOKEN..."
                className="font-mono text-xs"
                onKeyDown={(e) => e.key === "Enter" && handleSubmitPrompt()}
                disabled={promptMutation.isPending || isPolling}
                data-testid="input-bankr-prompt"
              />
              <Button
                onClick={handleSubmitPrompt}
                disabled={!promptText.trim() || promptMutation.isPending || isPolling}
                size="sm"
                data-testid="button-bankr-submit"
              >
                {promptMutation.isPending || isPolling ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Send className="w-3 h-3" />
                )}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1 mb-4">
              {["show my launched tokens", "what is the price of ETH?", "check my balances", "show my fees"].map((q) => (
                <Button
                  key={q}
                  variant="outline"
                  size="sm"
                  className="text-[10px] h-6 font-mono"
                  onClick={() => {
                    setPromptText(q);
                  }}
                  disabled={promptMutation.isPending || isPolling}
                  data-testid={`button-bankr-quick-${q.replace(/\s+/g, "-")}`}
                >
                  {q}
                </Button>
              ))}
            </div>
            {isPolling && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground border border-foreground/10 p-3" data-testid="bankr-polling">
                <Loader2 className="w-3 h-3 animate-spin" />
                Processing...
              </div>
            )}
            {jobResponse && !isPolling && (
              <div className="border border-foreground/10 p-3" data-testid="bankr-response">
                <p className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground mb-2">Response</p>
                <pre className="text-xs whitespace-pre-wrap text-foreground leading-relaxed">{jobResponse}</pre>
              </div>
            )}
          </div>

          <div className="border-t border-foreground/10 py-6">
            <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium mb-2">Fee Economics</p>
            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Swap Fee</span>
                <span className="font-mono text-foreground">1.2%</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Builder Share</span>
                <span className="font-mono text-foreground">57%</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Bankr</span>
                <span className="font-mono text-foreground">36.1%</span>
              </div>
              <div className="flex justify-between border-b border-foreground/5 pb-1">
                <span>Ecosystem</span>
                <span className="font-mono text-foreground">1.9%</span>
              </div>
              <div className="flex justify-between">
                <span>Protocol</span>
                <span className="font-mono text-foreground">5%</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Fees are claimed in ETH/WETH. Use the prompt above or visit{" "}
              <a href="https://bankr.bot" target="_blank" rel="noopener noreferrer" className="text-primary underline">bankr.bot</a>{" "}
              to claim earned fees.
            </p>
          </div>

          <div className="border-t border-foreground/10 py-6">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-2 h-2 rounded-full ${partnerStatus?.configured ? 'bg-green-500' : 'bg-red-500'}`} />
              <p className="font-mono text-xs uppercase tracking-[0.1em] font-medium">
                Partner API {partnerStatus?.configured ? "Connected" : "Not Connected"}
              </p>
            </div>
            {partnerStatus?.configured ? (
              <div className="space-y-2 text-sm">
                {partnerStatus.deployWallet && (
                  <div className="flex justify-between border-b border-foreground/5 pb-1">
                    <span className="text-muted-foreground">Deploy Wallet</span>
                    <span className="font-mono text-[11px] truncate max-w-[250px]">{partnerStatus.deployWallet}</span>
                  </div>
                )}
                {partnerStatus.feeWallet && (
                  <div className="flex justify-between border-b border-foreground/5 pb-1">
                    <span className="text-muted-foreground">Fee Wallet</span>
                    <span className="font-mono text-[11px] truncate max-w-[250px]">{partnerStatus.feeWallet}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Partner Fee Split</span>
                  <span className="font-mono text-foreground">{partnerStatus.feeSplit}%</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Use "Launch Token" from the Scout Feed to deploy tokens via the Partner API.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Add BANKR_PARTNER_KEY to enable programmatic token launches from the dashboard.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
