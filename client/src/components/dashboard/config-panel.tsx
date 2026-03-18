import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { Loader2, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

interface ConfigPanelProps {
  configData: Record<string, string>;
  updateConfig: { mutate: (data: Record<string, string>) => void; isPending: boolean };
  isAdmin?: boolean;
}

export function ConfigPanel({ configData, updateConfig, isAdmin }: ConfigPanelProps) {
  const [threshold, setThreshold] = useState(parseInt(configData.minThreshold || "85"));
  const [maxLaunches, setMaxLaunches] = useState(parseInt(configData.maxDailyLaunches || "5"));
  const [frequency, setFrequency] = useState(configData.scoutFrequency || "6h");
  const [autoLaunch, setAutoLaunch] = useState(configData.autoLaunch !== "false");
  const [autoCollab, setAutoCollab] = useState(configData.autoCollabDM !== "false");
  const [manualApproval, setManualApproval] = useState(configData.requireApproval === "true");

  const [xHandle, setXHandle] = useState(configData.xHandle || "");
  const [studioName, setStudioName] = useState(configData.studioName || "Zeno");
  const [studioBio, setStudioBio] = useState(configData.studioBio || "");

  const [watchAccounts, setWatchAccounts] = useState(configData.watchAccounts || "");
  const [keywords, setKeywords] = useState(configData.keywords || "");
  const [followerNetworks, setFollowerNetworks] = useState(configData.followerNetworks || "");

  const [aiModel, setAiModel] = useState(configData.aiModel || "grok-4-1-fast");
  const [builderCode, setBuilderCode] = useState(configData.builderCode || "bc_h8a7i5lp");
  const [poolWalletAddress, setPoolWalletAddress] = useState(configData.poolWalletAddress || "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2");
  const [poolPositionTokenIds, setPoolPositionTokenIds] = useState(configData.poolPositionTokenIds || "");

  useEffect(() => {
    setThreshold(parseInt(configData.minThreshold || "85"));
    setMaxLaunches(parseInt(configData.maxDailyLaunches || "5"));
    setFrequency(configData.scoutFrequency || "6h");
    setAutoLaunch(configData.autoLaunch !== "false");
    setAutoCollab(configData.autoCollabDM !== "false");
    setManualApproval(configData.requireApproval === "true");
    setXHandle(configData.xHandle || "");
    setStudioName(configData.studioName || "Zeno");
    setStudioBio(configData.studioBio || "");
    setWatchAccounts(configData.watchAccounts || "");
    setKeywords(configData.keywords || "");
    setFollowerNetworks(configData.followerNetworks || "");
    setAiModel(configData.aiModel || "grok-4-1-fast");
    setBuilderCode(configData.builderCode || "bc_h8a7i5lp");
    setPoolWalletAddress(configData.poolWalletAddress || "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2");
    setPoolPositionTokenIds(configData.poolPositionTokenIds || "");
  }, [configData]);

  const handleSave = () => {
    updateConfig.mutate({
      minThreshold: String(threshold),
      maxDailyLaunches: String(maxLaunches),
      scoutFrequency: frequency,
      autoLaunch: String(autoLaunch),
      autoCollabDM: String(autoCollab),
      requireApproval: String(manualApproval),
      xHandle,
      studioName,
      studioBio,
      watchAccounts,
      keywords,
      followerNetworks,
      aiModel,
      builderCode,
      poolWalletAddress,
      poolPositionTokenIds,
    });
  };

  const AI_MODELS = [
    { value: "grok-4-1-fast", label: "Grok 4.1 Fast", desc: "Latest frontier model, 2M context" },
    { value: "grok-4", label: "Grok 4", desc: "Flagship, most intelligent" },
    { value: "grok-3", label: "Grok 3", desc: "Superior reasoning" },
    { value: "grok-3-mini-fast", label: "Grok 3 Mini Fast", desc: "Budget-friendly, fast" },
  ];

  const hasUnsavedChanges = useMemo(() => {
    return (
      String(threshold) !== (configData.minThreshold || "85") ||
      String(maxLaunches) !== (configData.maxDailyLaunches || "5") ||
      frequency !== (configData.scoutFrequency || "6h") ||
      String(autoLaunch) !== (configData.autoLaunch !== "false" ? "true" : "false") ||
      String(autoCollab) !== (configData.autoCollabDM !== "false" ? "true" : "false") ||
      String(manualApproval) !== (configData.requireApproval === "true" ? "true" : "false") ||
      xHandle !== (configData.xHandle || "") ||
      studioName !== (configData.studioName || "Zeno") ||
      studioBio !== (configData.studioBio || "") ||
      watchAccounts !== (configData.watchAccounts || "") ||
      keywords !== (configData.keywords || "") ||
      followerNetworks !== (configData.followerNetworks || "") ||
      aiModel !== (configData.aiModel || "grok-4-1-fast") ||
      builderCode !== (configData.builderCode || "bc_h8a7i5lp") ||
      poolWalletAddress !== (configData.poolWalletAddress || "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2") ||
      poolPositionTokenIds !== (configData.poolPositionTokenIds || "")
    );
  }, [threshold, maxLaunches, frequency, autoLaunch, autoCollab, manualApproval, xHandle, studioName, studioBio, watchAccounts, keywords, followerNetworks, aiModel, builderCode, poolWalletAddress, poolPositionTokenIds, configData]);

  const configSections = [
    { id: "identity", label: "Identity" },
    { id: "targets", label: "Targets" },
    { id: "engine", label: "Engine" },
    { id: "ai-model", label: "AI Model" },
    { id: "behavior", label: "Behavior" },
    { id: "onchain", label: "Onchain" },
    { id: "signals", label: "Signals" },
    { id: "pools", label: "Pools" },
  ];
  if (isAdmin) configSections.push({ id: "users", label: "Users" });

  const scrollToSection = (id: string) => {
    document.getElementById(`config-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Settings</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Changes take effect on the next cycle.
            {hasUnsavedChanges && (
              <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.1em] text-primary">Unsaved changes</span>
            )}
          </p>
        </div>
      </div>

      <div className="sticky top-0 z-10 bg-background border-b border-foreground/10 -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8">
        <div className="flex items-center gap-0 overflow-x-auto scrollbar-none">
          {configSections.map((s) => (
            <button
              key={s.id}
              onClick={() => scrollToSection(s.id)}
              className="px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
              data-testid={`config-nav-${s.id}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      
      <div className="max-w-4xl space-y-0">

        <div id="config-identity" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Identity</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-sm">Your X Handle</Label>
              <Input 
                value={xHandle} 
                onChange={(e) => setXHandle(e.target.value)} 
                placeholder="@yourhandle" 
                className="h-9 text-sm font-mono" 
                data-testid="input-x-handle" 
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Studio Name</Label>
              <Input 
                value={studioName} 
                onChange={(e) => setStudioName(e.target.value)} 
                placeholder="Zeno" 
                className="h-9 text-sm font-mono" 
                data-testid="input-studio-name" 
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Bio / Context</Label>
              <Input 
                value={studioBio} 
                onChange={(e) => setStudioBio(e.target.value)} 
                placeholder="Web3 venture studio on Base" 
                className="h-9 text-sm" 
                data-testid="input-studio-bio" 
              />
            </div>
          </div>
        </div>

        <div id="config-targets" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Scouting Targets</p>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-sm">Accounts to Watch</Label>
              <Textarea 
                value={watchAccounts} 
                onChange={(e) => setWatchAccounts(e.target.value)} 
                placeholder="@account1, @account2, @account3..."
                className="text-sm min-h-[60px] resize-none font-mono"
                data-testid="input-watch-accounts"
              />
              <p className="text-xs text-muted-foreground">Comma-separated X handles to monitor for new projects.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Keywords & Hashtags</Label>
              <Textarea 
                value={keywords} 
                onChange={(e) => setKeywords(e.target.value)} 
                placeholder="#AI, #Base, #agents, open-source, launched..."
                className="text-sm min-h-[60px] resize-none font-mono"
                data-testid="input-keywords"
              />
              <p className="text-xs text-muted-foreground">Comma-separated keywords and hashtags to track in posts.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Follower Networks</Label>
              <Textarea 
                value={followerNetworks} 
                onChange={(e) => setFollowerNetworks(e.target.value)} 
                placeholder="@influencer1, @influencer2..."
                className="text-sm min-h-[60px] resize-none font-mono"
                data-testid="input-follower-networks"
              />
              <p className="text-xs text-muted-foreground">Scan followers of these accounts for builder activity.</p>
            </div>
          </div>
        </div>

        <div id="config-engine" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Scouting Engine</p>
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="flex justify-between">
                <Label className="text-sm">Minimum Score Threshold</Label>
                <span className="font-mono text-sm font-bold" data-testid="text-threshold">{threshold}</span>
              </div>
              <Slider value={[threshold]} onValueChange={([v]) => setThreshold(v)} max={100} step={1} className="py-2" data-testid="slider-threshold" />
            </div>
            <div className="space-y-4">
              <div className="flex justify-between">
                <Label className="text-sm">Max Daily Launches</Label>
                <span className="font-mono text-sm font-bold" data-testid="text-max-launches">{maxLaunches}</span>
              </div>
              <Slider value={[maxLaunches]} onValueChange={([v]) => setMaxLaunches(v)} max={20} step={1} className="py-2" data-testid="slider-max-launches" />
            </div>
            <div className="space-y-3">
              <Label className="text-sm">Scout Frequency</Label>
              <div className="flex gap-2">
                {["6h", "12h", "24h"].map(f => (
                  <button 
                    key={f} 
                    className={`flex-1 h-9 border font-mono text-xs uppercase tracking-[0.1em] transition-colors ${
                      frequency === f 
                        ? 'border-primary bg-primary text-primary-foreground' 
                        : 'border-foreground/10 text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => setFrequency(f)}
                    data-testid={`button-freq-${f}`}
                  >
                    Every {f}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 md:gap-8">
          <div id="config-ai-model" className="border-t border-foreground/10 py-6 scroll-mt-20">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">AI Model</p>
            <div className="space-y-2">
              {AI_MODELS.map(m => (
                <button
                  key={m.value}
                  onClick={() => setAiModel(m.value)}
                  className={`w-full text-left p-3 border transition-colors ${
                    aiModel === m.value 
                      ? 'border-primary bg-primary/5' 
                      : 'border-foreground/10 hover:border-foreground/20'
                  }`}
                  data-testid={`button-model-${m.value}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{m.label}</span>
                    {aiModel === m.value && (
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-primary">Active</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">{m.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div id="config-behavior" className="border-t border-foreground/10 py-6 scroll-mt-20">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Public Behavior</p>
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Auto-Launch Reply</Label>
                  <p className="text-xs text-muted-foreground">Reply directly using @bankrbot</p>
                </div>
                <Switch checked={autoLaunch} onCheckedChange={setAutoLaunch} data-testid="switch-auto-launch" />
              </div>
              <div className="border-t border-foreground/10" />
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Auto-Collab DMs</Label>
                  <p className="text-xs text-muted-foreground">Warm private DM after launch</p>
                </div>
                <Switch checked={autoCollab} onCheckedChange={setAutoCollab} data-testid="switch-auto-collab" />
              </div>
              <div className="border-t border-foreground/10" />
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 mr-4">
                  <Label className="text-sm">Require Manual Approval</Label>
                  <p className="text-xs text-muted-foreground">Review before launching</p>
                </div>
                <Switch checked={manualApproval} onCheckedChange={setManualApproval} data-testid="switch-manual-approval" />
              </div>
            </div>
          </div>

          <OnchainSection builderCode={builderCode} setBuilderCode={setBuilderCode} />
        </div>

        <BankrSignalsSection />

        <div id="config-pools" className="border-t border-foreground/10 py-6 scroll-mt-20">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Platform Pools — Uniswap v4 LP Positions</p>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-sm">Pool Wallet Address</Label>
              <p className="text-xs text-muted-foreground mb-2">
                The wallet that holds the platform's Uniswap v4 LP position NFTs for SCOUT pairs.
              </p>
              <Input
                value={poolWalletAddress}
                onChange={(e) => setPoolWalletAddress(e.target.value)}
                placeholder="0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2"
                className="h-9 text-sm font-mono max-w-lg"
                data-testid="input-pool-wallet-address"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Position Token IDs</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Comma-separated Uniswap v4 position NFT token IDs held by the pool wallet. These are displayed on the public SCOUT analytics page.
              </p>
              <Input
                value={poolPositionTokenIds}
                onChange={(e) => setPoolPositionTokenIds(e.target.value)}
                placeholder="1987741,1980268,..."
                className="h-9 text-sm font-mono max-w-lg"
                data-testid="input-pool-position-token-ids"
              />
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Find token IDs on{" "}
                <a
                  href={`https://app.uniswap.org/positions?chain=base&address=${poolWalletAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline inline-flex items-center gap-1"
                >
                  Uniswap Positions <ExternalLink className="h-3 w-3" />
                </a>
                <span className="mx-2 text-foreground/20">|</span>
                <a
                  href={`https://base.blockscout.com/address/${poolWalletAddress}?tab=tokens_nfts`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground hover:underline inline-flex items-center gap-1"
                >
                  View on Blockscout <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            </div>
          </div>
        </div>

      </div>

      <div className={`sticky bottom-0 z-10 max-w-4xl border-t border-foreground/10 pt-4 pb-4 bg-background transition-all ${hasUnsavedChanges ? 'border-t-primary/50' : ''}`}>
        <button className={`w-full h-10 text-sm font-mono uppercase tracking-[0.1em] border transition-colors ${hasUnsavedChanges ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90' : 'border-foreground/10 bg-foreground/5 text-muted-foreground'}`} onClick={handleSave} disabled={updateConfig.isPending || !hasUnsavedChanges} data-testid="button-save-config">
          {updateConfig.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin inline mr-2" /> : null}
          {hasUnsavedChanges ? "Save All Settings" : "All Saved"}
        </button>
      </div>

      {isAdmin && <div id="config-users" className="scroll-mt-20"><UserManagement /></div>}
    </div>
  );
}

function OnchainSection({ builderCode, setBuilderCode }: { builderCode: string; setBuilderCode: (v: string) => void }) {
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();

  return (
    <div id="config-onchain" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Onchain — Base Builder Codes</p>
      <div className="space-y-5">
        <div className="space-y-2">
          <Label className="text-sm">Builder Code</Label>
          <p className="text-xs text-muted-foreground mb-2">
            Your ERC-8021 Builder Code from Base. Every transaction BuilderScout facilitates will carry this attribution suffix, earning rewards and visibility on base.dev.
          </p>
          <Input
            value={builderCode}
            onChange={(e) => setBuilderCode(e.target.value)}
            placeholder="bc_h8a7i5lp"
            className="h-9 text-sm font-mono max-w-md"
            data-testid="input-builder-code"
          />
          <p className="text-[11px] text-muted-foreground mt-1.5">
            <a
              href="https://base.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline inline-flex items-center gap-1"
            >
              Get your code at base.dev <ExternalLink className="h-3 w-3" />
            </a>
            <span className="mx-2 text-foreground/20">|</span>
            <a
              href="https://docs.base.org/base-chain/builder-codes/builder-codes"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground hover:underline inline-flex items-center gap-1"
            >
              Learn more <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>

        <div className="border-t border-foreground/10 pt-5">
          <Label className="text-sm">Connected Wallet</Label>
          <p className="text-xs text-muted-foreground mb-3">
            Connect a wallet to enable onchain transactions with Builder Code attribution.
          </p>
          {isConnected && address ? (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-2 border border-foreground/10 bg-foreground/[0.02] font-mono text-sm">
                <div className="h-2 w-2 bg-emerald-400" />
                <span>{address.slice(0, 6)}...{address.slice(-4)}</span>
                <span className="text-[10px] text-muted-foreground ml-1">Base</span>
              </div>
              <button
                onClick={() => disconnect()}
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors"
                data-testid="button-settings-disconnect"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {connectors.map((connector) => (
                <button
                  key={connector.uid}
                  onClick={() => connect({ connector })}
                  className="px-3 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                  data-testid={`button-settings-connector-${connector.id}`}
                >
                  {connector.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {builderCode && (
          <div className="border-t border-foreground/10 pt-5">
            <Label className="text-sm">Attribution Status</Label>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-2 w-2 bg-emerald-400" />
              <span className="text-sm text-muted-foreground">
                Builder Code <span className="font-mono text-foreground">"{builderCode}"</span> will be appended to all transactions
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              <a
                href="https://base.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground hover:underline inline-flex items-center gap-1"
              >
                View attribution stats on base.dev <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function BankrSignalsSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: signalsStatus, isLoading, isError } = useQuery<{ registered: boolean; wallet: string | null; error?: string }>({
    queryKey: ["/api/bankr/signals-status"],
    queryFn: () => apiRequest("GET", "/api/bankr/signals-status").then(r => r.json()),
    retry: false,
  });

  const registerMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bankr/signals-register");
      return res.json();
    },
    onSuccess: (data: { message?: string }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/bankr/signals-status"] });
      toast({ title: "Registered as signal provider", description: data.message ?? "Success" });
    },
    onError: (err: Error) => {
      toast({ title: "Registration failed", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div id="config-signals" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Bankr Signals — Verified Trading Signals</p>
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Publish token launches as transaction-verified trading signals on Bankr Signals. Other agents and traders can subscribe to BuilderScout's launch feed with on-chain verified track records.
        </p>

        <div className="flex items-center gap-3">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Checking status...</span>
            </div>
          ) : isError ? (
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 bg-red-400" />
              <span className="text-sm text-muted-foreground">
                Unable to check status — Bankr API may not be configured
              </span>
            </div>
          ) : signalsStatus?.registered ? (
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 bg-emerald-400" />
              <span className="text-sm text-muted-foreground">
                Registered as signal provider
              </span>
              {signalsStatus.wallet && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  ({signalsStatus.wallet.slice(0, 6)}...{signalsStatus.wallet.slice(-4)})
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 bg-amber-400" />
                <span className="text-sm text-muted-foreground">Not registered</span>
              </div>
              <button
                onClick={() => registerMutation.mutate()}
                disabled={registerMutation.isPending}
                className="px-4 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                data-testid="button-register-signals"
              >
                {registerMutation.isPending ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> Registering...</span>
                ) : (
                  "Register as Signal Provider"
                )}
              </button>
            </div>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground">
          Once registered, token launches will automatically be published as verified signals.{" "}
          <a
            href="https://bankrsignals.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline inline-flex items-center gap-1"
          >
            View Dashboard <ExternalLink className="h-3 w-3" />
          </a>
        </p>
      </div>
    </div>
  );
}

function UserManagement() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [makeAdmin, setMakeAdmin] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  type ManagedUser = {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    isAdmin: boolean;
    createdAt: string | null;
  };

  const { data: managedUsers = [], isLoading } = useQuery<ManagedUser[]>({
    queryKey: ["/api/admin/users"],
  });

  const createUser = useMutation({
    mutationFn: async (data: { email: string; password: string; firstName?: string; lastName?: string; isAdmin?: boolean }) => {
      const res = await apiRequest("POST", "/api/admin/users", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      setEmail(""); setPassword(""); setFirstName(""); setLastName(""); setMakeAdmin(false); setShowForm(false);
      toast({ title: "User created" });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const toggleAdmin = useMutation({
    mutationFn: async ({ id, isAdmin }: { id: string; isAdmin: boolean }) => {
      const res = await apiRequest("PATCH", `/api/admin/users/${id}`, { isAdmin });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "User updated" });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteUser = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/users/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "User deleted" });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="max-w-4xl mt-8 border-t border-foreground/10 pt-6">
      <div className="flex items-center justify-between mb-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">User Management</p>
        <button
          className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground underline"
          onClick={() => setShowForm(!showForm)}
          data-testid="button-toggle-add-user"
        >
          {showForm ? "Cancel" : "Add User"}
        </button>
      </div>
      <div className="space-y-4">
          {showForm && (
            <div className="p-4 border border-foreground/10 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-sm">First name</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="John" className="h-9 text-sm font-mono" data-testid="input-new-user-first" />
                </div>
                <div className="space-y-1">
                  <Label className="text-sm">Last name</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Doe" className="h-9 text-sm font-mono" data-testid="input-new-user-last" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-sm">Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" className="h-9 text-sm font-mono" required data-testid="input-new-user-email" />
              </div>
              <div className="space-y-1">
                <Label className="text-sm">Password</Label>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" className="h-9 text-sm" required data-testid="input-new-user-password" />
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2">
                  <Switch checked={makeAdmin} onCheckedChange={setMakeAdmin} data-testid="switch-new-user-admin" />
                  <Label className="text-sm">Make admin</Label>
                </div>
                <Button
                  size="sm"
                  onClick={() => createUser.mutate({ email, password, firstName: firstName || undefined, lastName: lastName || undefined, isAdmin: makeAdmin })}
                  disabled={!email || !password || createUser.isPending}
                  data-testid="button-create-user"
                >
                  {createUser.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                  Create User
                </Button>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div>
              {managedUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-3 border-t border-foreground/10" data-testid={`row-user-${u.id}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">{u.email}</span>
                      {u.isAdmin && <Badge variant="default" className="text-[10px] h-5 px-1.5">Admin</Badge>}
                    </div>
                    {(u.firstName || u.lastName) && (
                      <p className="text-xs text-muted-foreground truncate">{[u.firstName, u.lastName].filter(Boolean).join(" ")}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 ml-3 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => toggleAdmin.mutate({ id: u.id, isAdmin: !u.isAdmin })}
                      data-testid={`button-toggle-admin-${u.id}`}
                    >
                      {u.isAdmin ? "Remove Admin" : "Make Admin"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      onClick={() => deleteUser.mutate(u.id)}
                      data-testid={`button-delete-user-${u.id}`}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
              {managedUsers.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">No users found.</p>
              )}
            </div>
          )}
      </div>
    </div>
  );
}
