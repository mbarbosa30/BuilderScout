import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAccount, useDisconnect } from "wagmi";
import { useAppKit } from "@reown/appkit/react";
import { Loader2, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { TrainingReadinessPanel } from "@/components/dashboard/training-readiness-panel";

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
    { value: "grok-4-20-beta", label: "Grok 4.20 Beta", desc: "Latest multi-agent reasoning, 2M context" },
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
  if (isAdmin) configSections.push({ id: "fees", label: "Fees" });
  if (isAdmin) configSections.push({ id: "rewards", label: "Rewards" });
  if (isAdmin) configSections.push({ id: "notifications", label: "Notifications" });
  if (isAdmin) configSections.push({ id: "x-refresh", label: "X Refresh" });
  if (isAdmin) configSections.push({ id: "traction-refresh", label: "Traction Refresh" });
  if (isAdmin) configSections.push({ id: "bootstrap", label: "Bootstrap" });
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

        {isAdmin && <FeeDistributionSection />}

        {isAdmin && <RewardsSection />}

        {isAdmin && <NotificationsSection />}

        {isAdmin && <XRefreshSection />}

        {isAdmin && <TractionRefreshSection />}
        {isAdmin && <BootstrapSection />}

        {isAdmin && <SystemHealthSection />}

        {isAdmin && <SeedMarketSection />}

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
  const { open } = useAppKit();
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
            <button
              onClick={() => open()}
              className="px-3 py-2 border border-foreground/10 hover:border-foreground/20 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-settings-connect-wallet"
            >
              Connect Wallet
            </button>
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

function XRefreshSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: status, isLoading } = useQuery({
    queryKey: ["/api/admin/x-refresh/status"],
    queryFn: () => apiRequest("GET", "/api/admin/x-refresh/status").then(r => r.json()),
    refetchInterval: (q) => q.state.data?.running ? 3000 : false,
  });

  const running = status?.running ?? false;
  const completedAt = status?.completedAt;
  const result = status?.result;
  const error = status?.error;

  async function handleRun() {
    try {
      const res = await apiRequest("POST", "/api/admin/x-refresh");
      if (res.status === 202) {
        toast({ title: "X refresh started", description: "Fetching engagement signals for all builders with a Twitter handle. Rate-limited to ~150 builders per 15 min window." });
        queryClient.invalidateQueries({ queryKey: ["/api/admin/x-refresh/status"] });
      } else if (res.status === 409) {
        toast({ title: "Already running", description: "An X refresh is already in progress.", variant: "destructive" });
      } else {
        toast({ title: "Failed to start", variant: "destructive" });
      }
    } catch {
      toast({ title: "Request failed", variant: "destructive" });
    }
  }

  return (
    <div id="config-x-refresh" className="scroll-mt-20 space-y-4 pt-8">
      <div>
        <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">X / Twitter Refresh</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Manually trigger the X engagement signal refresh — fetches like velocity, engagement rate, posting cadence, and momentum for all builders with a Twitter handle that are more than 3 days stale. Runs automatically once per day.
        </p>
      </div>
      <div className="border border-foreground/10 p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Signals</div>
            <div className="text-foreground">Velocity · Engagement · Cadence · Momentum</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Rate limit</div>
            <div className="text-foreground">~150 builders / 15 min</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Staleness</div>
            <div className="text-foreground">3-day window</div>
          </div>
        </div>

        {running && (
          <div className="flex items-center gap-2 text-xs text-amber-500 font-mono">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Running since {status?.startedAt ? new Date(status.startedAt).toLocaleTimeString() : "…"}
          </div>
        )}
        {!running && completedAt && !error && (
          <div className="text-xs text-green-500 font-mono">
            ✓ Completed at {new Date(completedAt).toLocaleTimeString()} — {result?.updated ?? 0} updated, {result?.failed ?? 0} failed of {result?.eligible ?? 0} eligible
          </div>
        )}
        {!running && error && (
          <div className="text-xs text-destructive font-mono">✗ {error}</div>
        )}

        <button
          onClick={handleRun}
          disabled={running || isLoading}
          className="h-9 px-4 font-mono text-[10px] uppercase tracking-[0.1em] border border-foreground/20 hover:border-primary hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          data-testid="button-x-refresh-run"
        >
          {running ? <><Loader2 className="h-3 w-3 animate-spin inline mr-2" />Running…</> : "Run X Refresh Now"}
        </button>
      </div>
    </div>
  );
}

function TractionRefreshSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: status, isLoading } = useQuery({
    queryKey: ["/api/admin/traction-refresh/status"],
    queryFn: () => apiRequest("GET", "/api/admin/traction-refresh/status").then(r => r.json()),
    refetchInterval: (q) => q.state.data?.running ? 4000 : false,
  });

  const running = status?.running ?? false;
  const completedAt = status?.completedAt;
  const result = status?.result;
  const error = status?.error;

  async function handleRun() {
    try {
      const res = await apiRequest("POST", "/api/admin/traction-refresh");
      if (res.status === 202) {
        toast({ title: "Traction refresh started", description: "Fetching GitHub traction signals. Skips builders analyzed within 30 days. X only fetched for builders with no X data yet." });
        queryClient.invalidateQueries({ queryKey: ["/api/admin/traction-refresh/status"] });
      } else if (res.status === 409) {
        toast({ title: "Already running", description: "A traction refresh is already in progress.", variant: "destructive" });
      } else {
        toast({ title: "Failed to start", variant: "destructive" });
      }
    } catch {
      toast({ title: "Request failed", variant: "destructive" });
    }
  }

  async function handleStop() {
    try {
      const res = await apiRequest("DELETE", "/api/admin/traction-refresh");
      if (res.ok) {
        toast({ title: "Traction refresh stopped" });
        queryClient.invalidateQueries({ queryKey: ["/api/admin/traction-refresh/status"] });
      }
    } catch {
      toast({ title: "Stop request failed", variant: "destructive" });
    }
  }

  return (
    <div id="config-traction-refresh" className="scroll-mt-20 space-y-4 pt-8">
      <div>
        <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Traction Refresh</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Fetch GitHub traction signals for builders without recent data (30-day window). X data fetched only for builders with no X data yet — never overwrites existing data.
        </p>
      </div>
      <div className="border border-foreground/10 p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Signals</div>
            <div className="text-foreground">Commits · Stars · PRs · Forks · X (first-time)</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Eligibility</div>
            <div className="text-foreground">Has GitHub handle</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Stale window</div>
            <div className="text-foreground">30 days (incremental)</div>
          </div>
        </div>

        {running && (
          <div className="flex items-center gap-2 text-xs text-amber-500 font-mono">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Running since {status?.startedAt ? new Date(status.startedAt).toLocaleTimeString() : "…"} — this can take several minutes
          </div>
        )}
        {!running && completedAt && !error && (
          <div className="text-xs text-green-500 font-mono">
            ✓ Completed at {new Date(completedAt).toLocaleTimeString()} — {result?.refreshed ?? 0} refreshed, {result?.failed ?? 0} failed, {result?.skipped ?? 0} skipped of {result?.eligible ?? 0} eligible
          </div>
        )}
        {!running && error && (
          <div className="text-xs text-destructive font-mono">✗ {error}</div>
        )}

        <div className="flex gap-2">
          <button
            onClick={handleRun}
            disabled={running || isLoading}
            className="h-9 px-4 font-mono text-[10px] uppercase tracking-[0.1em] border border-foreground/20 hover:border-primary hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="button-traction-refresh-run"
          >
            {running ? <><Loader2 className="h-3 w-3 animate-spin inline mr-2" />Running…</> : "Force Traction Refresh Now"}
          </button>
          {running && (
            <button
              onClick={handleStop}
              className="h-9 px-4 font-mono text-[10px] uppercase tracking-[0.1em] border border-destructive/50 text-destructive hover:border-destructive transition-colors"
              data-testid="button-traction-refresh-stop"
            >
              Stop
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function BootstrapSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: status, isLoading } = useQuery({
    queryKey: ["/api/admin/bootstrap/status"],
    queryFn: () => apiRequest("GET", "/api/admin/bootstrap/status").then(r => r.json()),
    refetchInterval: (q) => q.state.data?.running ? 5000 : false,
  });

  const running = status?.running ?? false;
  const completedAt = status?.completedAt;
  const result = status?.result;
  const error = status?.error;

  async function handleBootstrap() {
    try {
      const res = await apiRequest("POST", "/api/admin/bootstrap");
      if (res.status === 202) {
        toast({ title: "Bootstrap started", description: "Running full data refresh + calibration in background. This takes 10–30 min." });
        queryClient.invalidateQueries({ queryKey: ["/api/admin/bootstrap/status"] });
      } else if (res.status === 409) {
        toast({ title: "Already running", description: "A bootstrap cycle is already in progress.", variant: "destructive" });
      } else {
        toast({ title: "Failed to start", variant: "destructive" });
      }
    } catch {
      toast({ title: "Request failed", variant: "destructive" });
    }
  }

  return (
    <div id="config-bootstrap" className="scroll-mt-20 space-y-4 pt-8">
      <div>
        <h3 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Bootstrap</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Force a full data refresh across all builders (bypassing stale windows) and run model calibration immediately. Use this after the first deploy or when you want fresh data right away.
        </p>
      </div>
      <div className="border border-foreground/10 p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Talent Scores</div>
            <div className="text-foreground">100 / cycle</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">GitHub Traction</div>
            <div className="text-foreground">50 / cycle</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Farcaster</div>
            <div className="text-foreground">50 / cycle</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground uppercase tracking-[0.1em]">Onchain</div>
            <div className="text-foreground">20 / cycle</div>
          </div>
        </div>

        {running && (
          <div className="flex items-center gap-2 text-xs text-amber-500 font-mono">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Running since {status?.startedAt ? new Date(status.startedAt).toLocaleTimeString() : "…"}
          </div>
        )}
        {!running && completedAt && !error && (
          <div className="text-xs text-green-500 font-mono">
            ✓ Completed at {new Date(completedAt).toLocaleTimeString()} — scores: {result?.scores}, traction: {result?.traction}, farcaster: {result?.farcaster}, onchain: {result?.onchain}, calibrated: {result?.calibrated ? "yes" : "no"}
          </div>
        )}
        {!running && error && (
          <div className="text-xs text-destructive font-mono">✗ Error: {error}</div>
        )}

        <button
          onClick={handleBootstrap}
          disabled={running || isLoading}
          className="h-9 px-4 font-mono text-[10px] uppercase tracking-[0.1em] border border-foreground/20 hover:border-primary hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          data-testid="button-bootstrap-run"
        >
          {running ? <><Loader2 className="h-3 w-3 animate-spin inline mr-2" />Running…</> : "Run Bootstrap Now"}
        </button>
      </div>
    </div>
  );
}

function FeeDistributionSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  type Run = {
    id: number;
    runDate: string;
    status: string;
    claimJobId: string | null;
    scoutClaimed: number | null;
    wethClaimed: number | null;
    scoutToA: number | null;
    wethToA: number | null;
    scoutToB: number | null;
    wethToB: number | null;
    claimTxHash: string | null;
    claimTxHashes: string[] | null;
    transferATxHash: string | null;
    transferATxHashes: string[] | null;
    transferBTxHash: string | null;
    transferBTxHashes: string[] | null;
    error: string | null;
    startedAt: string;
    completedAt: string | null;
  };

  const { data: runs = [], isLoading } = useQuery<Run[]>({
    queryKey: ["/api/admin/fee-distribution/runs"],
    queryFn: () => apiRequest("GET", "/api/admin/fee-distribution/runs?limit=30").then(r => r.json()),
    refetchInterval: 15000,
  });

  const runMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/fee-distribution/run");
      return res.json();
    },
    onSuccess: (data: Run) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fee-distribution/runs"] });
      toast({ title: "Run completed", description: `Status: ${data.status}` });
    },
    onError: (err: Error) => {
      toast({ title: "Run failed", description: err.message, variant: "destructive" });
    },
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/fee-distribution/clear-postcondition");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/fee-distribution/runs"] });
      toast({ title: "Post-condition block cleared", description: "You can now retry the run." });
    },
    onError: (err: Error) => {
      toast({ title: "Clear failed", description: err.message, variant: "destructive" });
    },
  });

  const latest = runs[0];
  const fmt = (n: number | null) => n == null ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: 6 });
  const statusColor = (s: string) => s === "completed" ? "bg-emerald-400" : s === "failed" || s.endsWith("_failed") ? "bg-red-400" : "bg-amber-400";
  const isPostCondBlocked = !!(latest?.error && latest.error.startsWith("[POSTCOND]"));

  return (
    <div id="config-fees" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Fee Distribution — Daily SCOUT/WETH Co-Founder Split</p>
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Each day at 12:00 UTC, the fee wallet claims accumulated SCOUT + WETH trading fees and splits them 50/50 between the two co-founder wallets via the Bankr agent. Use "Run now" to trigger or resume a run manually.
        </p>

        <div className="flex items-center gap-3">
          <button
            onClick={() => runMutation.mutate()}
            disabled={runMutation.isPending}
            className="px-4 py-2 border border-emerald-400/40 text-emerald-400 hover:bg-emerald-400/5 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors disabled:opacity-50"
            data-testid="button-fee-dist-run"
          >
            {runMutation.isPending ? (
              <span className="flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> Running...</span>
            ) : "Run Now"}
          </button>
          {latest && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className={`h-2 w-2 ${statusColor(latest.status)}`} />
              <span className="font-mono text-[11px]">Last: {latest.runDate} — {latest.status}</span>
            </div>
          )}
          {isPostCondBlocked && (
            <button
              onClick={() => clearMutation.mutate()}
              disabled={clearMutation.isPending}
              className="px-3 py-2 border border-amber-400/40 text-amber-400 hover:bg-amber-400/5 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors disabled:opacity-50"
              data-testid="button-clear-postcond"
            >
              {clearMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin inline" /> : "Clear Post-Condition Block"}
            </button>
          )}
        </div>

        {isPostCondBlocked && (
          <div className="border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-[11px] text-amber-400/90 font-mono">
            ⚠ Today's run is blocked by a post-condition mismatch. Verify the linked tx hashes on BaseScan first. Only clear once you confirm the on-chain state is acceptable — auto-retry is intentionally disabled.
          </div>
        )}

        <div className="border border-foreground/10">
          <div className="grid grid-cols-12 gap-2 px-3 py-2 border-b border-foreground/10 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            <div className="col-span-2">Date</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2 text-right">SCOUT</div>
            <div className="col-span-2 text-right">WETH</div>
            <div className="col-span-2">Tx A</div>
            <div className="col-span-2">Tx B</div>
          </div>
          {isLoading ? (
            <div className="px-3 py-4 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin inline mr-2" />Loading...</div>
          ) : runs.length === 0 ? (
            <div className="px-3 py-4 text-xs text-muted-foreground">No runs yet.</div>
          ) : (
            runs.map(r => (
              <div key={r.id} className="grid grid-cols-12 gap-2 px-3 py-2 border-b border-foreground/5 last:border-b-0 text-xs items-center" data-testid={`row-fee-run-${r.id}`}>
                <div className="col-span-2 font-mono text-[11px]">{r.runDate}</div>
                <div className="col-span-2 flex items-center gap-2">
                  <div className={`h-1.5 w-1.5 ${statusColor(r.status)}`} />
                  <span className="font-mono text-[10px]">{r.status}</span>
                </div>
                <div className="col-span-2 text-right font-mono text-[11px]">{fmt(r.scoutClaimed)}</div>
                <div className="col-span-2 text-right font-mono text-[11px]">{fmt(r.wethClaimed)}</div>
                <div className="col-span-2 font-mono text-[11px] flex flex-col gap-0.5">
                  {(r.transferATxHashes && r.transferATxHashes.length > 0
                    ? r.transferATxHashes
                    : r.transferATxHash ? [r.transferATxHash] : []
                  ).map((h, i) => (
                    <a key={i} href={`https://basescan.org/tx/${h}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1" data-testid={`link-transfer-a-tx-${r.id}-${i}`}>
                      {h.slice(0, 6)}...{h.slice(-4)} <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ))}
                  {!r.transferATxHash && (!r.transferATxHashes || r.transferATxHashes.length === 0) && "—"}
                </div>
                <div className="col-span-2 font-mono text-[11px] flex flex-col gap-0.5">
                  {(r.transferBTxHashes && r.transferBTxHashes.length > 0
                    ? r.transferBTxHashes
                    : r.transferBTxHash ? [r.transferBTxHash] : []
                  ).map((h, i) => (
                    <a key={i} href={`https://basescan.org/tx/${h}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1" data-testid={`link-transfer-b-tx-${r.id}-${i}`}>
                      {h.slice(0, 6)}...{h.slice(-4)} <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ))}
                  {!r.transferBTxHash && (!r.transferBTxHashes || r.transferBTxHashes.length === 0) && "—"}
                </div>
                {(r.claimTxHashes && r.claimTxHashes.length > 0 ? r.claimTxHashes : r.claimTxHash ? [r.claimTxHash] : []).length > 0 && (
                  <div className="col-span-12 text-[10px] text-muted-foreground font-mono pl-1 pt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>claim:</span>
                    {(r.claimTxHashes && r.claimTxHashes.length > 0 ? r.claimTxHashes : [r.claimTxHash!]).map((h, i) => (
                      <a key={i} href={`https://basescan.org/tx/${h}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1" data-testid={`link-claim-tx-${r.id}-${i}`}>
                        {h.slice(0, 6)}...{h.slice(-4)} <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ))}
                  </div>
                )}
                {r.error && (
                  <div className="col-span-12 text-[10px] text-red-400/80 font-mono pl-1 pt-1">⚠ {r.error}</div>
                )}
              </div>
            ))
          )}
        </div>

        <p className="text-[11px] text-muted-foreground">
          Recipients & schedule are env-configurable via <span className="font-mono">FEE_RECIPIENT_A</span>, <span className="font-mono">FEE_RECIPIENT_B</span>, <span className="font-mono">FEE_DIST_HOUR_UTC</span>.
        </p>
      </div>
    </div>
  );
}

function RewardsSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [expandedRunId, setExpandedRunId] = useState<number | null>(null);

  type RewardRun = {
    id: number;
    runDate: string;
    status: string;
    totalBuilders: number | null;
    totalScoutAllocated: number | null;
    totalScoutSent: number | null;
    cappedAt: number | null;
    error: string | null;
    startedAt: string;
    completedAt: string | null;
  };

  type RewardEntry = {
    id: number;
    rewardId: number;
    builderId: number;
    walletAddress: string;
    bqiScore: number;
    scoutAmount: number;
    txHash: string | null;
    status: string;
    error: string | null;
    processedAt: string | null;
  };

  const { data: runs = [], isLoading } = useQuery<RewardRun[]>({
    queryKey: ["/api/admin/scout-rewards/runs"],
    queryFn: () => apiRequest("GET", "/api/admin/scout-rewards/runs?limit=30").then(r => r.json()),
    refetchInterval: 15000,
  });

  const { data: expandedEntries = [] } = useQuery<RewardEntry[]>({
    queryKey: ["/api/admin/scout-rewards/runs", expandedRunId, "entries"],
    queryFn: () => apiRequest("GET", `/api/admin/scout-rewards/runs/${expandedRunId}/entries`).then(r => r.json()),
    enabled: expandedRunId != null,
  });

  const runMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/scout-rewards/run");
      return res.json();
    },
    onSuccess: (data: RewardRun) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/scout-rewards/runs"] });
      toast({ title: "Rewards run completed", description: `Status: ${data.status} — sent ${data.totalScoutSent?.toFixed(1) ?? "0"} SCOUT` });
    },
    onError: (err: Error) => {
      toast({ title: "Run failed", description: err.message, variant: "destructive" });
    },
  });

  const resetBroadcastingMutation = useMutation({
    mutationFn: async (entryId: number) => {
      const res = await apiRequest("POST", `/api/admin/scout-rewards/entries/${entryId}/reset-broadcasting`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/scout-rewards/runs", expandedRunId, "entries"] });
      toast({ title: "Entry reset", description: "Broadcasting entry set to failed — it will retry on next run." });
    },
    onError: (err: Error) => {
      toast({ title: "Reset failed", description: err.message, variant: "destructive" });
    },
  });

  const latest = runs[0];
  const fmt = (n: number | null) => n == null ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  const statusColor = (s: string) =>
    s === "completed" ? "bg-emerald-400"
    : s === "failed" ? "bg-red-400"
    : s === "running" ? "bg-amber-400"
    : "bg-muted-foreground/30";
  const entryStatusColor = (s: string) =>
    s === "sent" ? "text-emerald-500"
    : s === "failed" ? "text-red-400"
    : "text-muted-foreground";

  return (
    <div id="config-rewards" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Daily SCOUT Rewards — Score-Based Builder Distribution</p>
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Each day at {10}:00 UTC, builders with a verified wallet and BQI score above the dust threshold receive SCOUT proportional to their score. Total emissions are capped at {(10000).toLocaleString()} SCOUT/day. Use "Run now" to trigger manually. Click a row to see per-builder entry detail.
        </p>
        <p className="text-[11px] text-muted-foreground">
          Schedule & cap: <span className="font-mono">SCOUT_REWARDS_HOUR_UTC</span> (default 10), <span className="font-mono">SCOUT_REWARDS_DAILY_CAP</span> (default 10,000), <span className="font-mono">SCOUT_REWARDS_DUST_THRESHOLD</span> (default 10).
        </p>

        <div className="flex items-center gap-3">
          <button
            onClick={() => runMutation.mutate()}
            disabled={runMutation.isPending}
            className="px-4 py-2 border border-emerald-400/40 text-emerald-400 hover:bg-emerald-400/5 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors disabled:opacity-50"
            data-testid="button-rewards-run"
          >
            {runMutation.isPending ? (
              <span className="flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> Running...</span>
            ) : "Run Now"}
          </button>
          {latest && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className={`h-2 w-2 ${statusColor(latest.status)}`} />
              <span className="font-mono text-[11px]">Last: {latest.runDate} — {latest.status}</span>
              {latest.totalScoutSent != null && (
                <span className="font-mono text-[11px] text-emerald-500/80">{fmt(latest.totalScoutSent)} SCOUT sent</span>
              )}
            </div>
          )}
        </div>

        <div className="border border-foreground/10">
          <div className="grid grid-cols-12 gap-2 px-3 py-2 border-b border-foreground/10 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            <div className="col-span-2">Date</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-1 text-right">Builders</div>
            <div className="col-span-2 text-right">Allocated</div>
            <div className="col-span-2 text-right">Sent</div>
            <div className="col-span-2 text-right">Cap</div>
            <div className="col-span-1">Duration</div>
          </div>
          {isLoading ? (
            <div className="px-3 py-4 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin inline mr-2" />Loading...</div>
          ) : runs.length === 0 ? (
            <div className="px-3 py-4 text-xs text-muted-foreground">No runs yet.</div>
          ) : (
            runs.map(r => {
              const durationMs = r.completedAt ? new Date(r.completedAt).getTime() - new Date(r.startedAt).getTime() : null;
              const durationStr = durationMs == null ? "—" : durationMs < 60000 ? `${Math.round(durationMs / 1000)}s` : `${Math.round(durationMs / 60000)}m`;
              const isExpanded = expandedRunId === r.id;
              return (
                <div key={r.id} className="border-b border-foreground/5 last:border-b-0">
                  <button
                    className="grid grid-cols-12 gap-2 px-3 py-2 text-xs items-center w-full text-left hover:bg-foreground/3 transition-colors"
                    onClick={() => setExpandedRunId(isExpanded ? null : r.id)}
                    data-testid={`row-rewards-run-${r.id}`}
                  >
                    <div className="col-span-2 font-mono text-[11px]">{r.runDate}</div>
                    <div className="col-span-2 flex items-center gap-2">
                      <div className={`h-1.5 w-1.5 ${statusColor(r.status)}`} />
                      <span className="font-mono text-[10px]">{r.status}</span>
                    </div>
                    <div className="col-span-1 text-right font-mono text-[11px]">{r.totalBuilders ?? "—"}</div>
                    <div className="col-span-2 text-right font-mono text-[11px]">{fmt(r.totalScoutAllocated)}</div>
                    <div className="col-span-2 text-right font-mono text-[11px] text-emerald-500/80">{fmt(r.totalScoutSent)}</div>
                    <div className="col-span-2 text-right font-mono text-[11px] text-amber-400/80">{r.cappedAt != null ? fmt(r.cappedAt) : "none"}</div>
                    <div className="col-span-1 font-mono text-[11px] text-muted-foreground">{durationStr}</div>
                    {r.error && (
                      <div className="col-span-12 text-[10px] text-red-400/80 font-mono pl-1 pt-0.5 text-left">⚠ {r.error}</div>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="bg-muted/20 border-t border-foreground/5 px-3 py-2" data-testid={`entries-run-${r.id}`}>
                      {expandedEntries.length === 0 ? (
                        <p className="text-[10px] text-muted-foreground font-mono">No entries for this run.</p>
                      ) : (
                        <div className="space-y-1">
                          <div className="grid grid-cols-12 gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground/60 pb-1">
                            <div className="col-span-4">Wallet</div>
                            <div className="col-span-1 text-right">BQI</div>
                            <div className="col-span-2 text-right">SCOUT</div>
                            <div className="col-span-2">Status</div>
                            <div className="col-span-3">Tx</div>
                          </div>
                          {expandedEntries.map(e => (
                            <div key={e.id} className="grid grid-cols-12 gap-2 font-mono text-[10px] items-center" data-testid={`entry-row-${e.id}`}>
                              <div className="col-span-4 text-muted-foreground truncate" title={e.walletAddress}>
                                {e.walletAddress.slice(0, 6)}…{e.walletAddress.slice(-4)}
                              </div>
                              <div className="col-span-1 text-right">{Math.round(e.bqiScore)}</div>
                              <div className="col-span-2 text-right text-emerald-500/80">{e.scoutAmount.toFixed(1)}</div>
                              <div className={`col-span-2 ${entryStatusColor(e.status)}`}>{e.status}</div>
                              <div className="col-span-3 flex items-center gap-1">
                                {e.txHash ? (
                                  <a
                                    href={`https://basescan.org/tx/${e.txHash}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary/60 hover:text-primary transition-colors flex items-center gap-1"
                                    data-testid={`link-entry-tx-${e.id}`}
                                  >
                                    {e.txHash.slice(0, 8)}… <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                ) : e.error ? (
                                  <span className="text-red-400/70 truncate" title={e.error}>err</span>
                                ) : (
                                  <span className="text-muted-foreground/30">—</span>
                                )}
                                {e.status === "broadcasting" && (
                                  <button
                                    onClick={(ev) => { ev.stopPropagation(); resetBroadcastingMutation.mutate(e.id); }}
                                    disabled={resetBroadcastingMutation.isPending}
                                    className="ml-1 px-1.5 py-0.5 text-[9px] font-mono border border-amber-400/40 text-amber-400 hover:bg-amber-400/10 transition-colors disabled:opacity-40"
                                    title="Verify on BaseScan first, then reset to allow retry"
                                    data-testid={`button-reset-broadcasting-${e.id}`}
                                  >
                                    reset
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function SystemHealthSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isRunningCalibration, setIsRunningCalibration] = useState(false);
  type Driver = {
    name: string;
    status: "idle" | "healthy" | "degraded" | "unhealthy" | "disabled";
    lastSuccessAt: number | null;
    lastFailureAt: number | null;
    lastError: string | null;
    failureStreak: number;
    successCount24h: number;
    failureCount24h: number;
    totalRuns: number;
    lastDurationMs: number | null;
    disabledReason: string | null;
  };
  type CalibrationMeta = {
    lastRunAt: string | null;
    populationSize: number | null;
    notes: string | null;
    bqiWeights: Record<string, number> | null;
    radarWeights: Record<string, number> | null;
  };
  type CoverageSignal = { key: string; label: string; count: number; pct: number };
  type CoverageData = { total: number; signals: CoverageSignal[] };
  type Publication = {
    latestCalibrationId: number | null; appliedCalibrationId: number | null;
    status: string; total: number; covered: number; pending: number; failed: number;
    oldestScoredAt: string | null; scoreAgeHours: number | null; staleScoreCount: number;
    lastError: string | null; startedAt: string | null; completedAt: string | null;
    failures: { builderId: number; error: string; attempts: number }[];
    calibrationAgeHours: number | null; activeCalibrationId: number | null;
    pendingBuilders: { builderId: number }[];
    retryPolicy: string; proxyCalibration: string; prospectiveValidation: string;
  };
  type HealthData = { drivers: Driver[]; calibration: CalibrationMeta; publication: Publication };

  const { data, isLoading } = useQuery<HealthData>({
    queryKey: ["/api/admin/system-health"],
    queryFn: () => apiRequest("GET", "/api/admin/system-health").then(r => r.json()),
    refetchInterval: 15000,
  });

  const { data: coverage, isLoading: coverageLoading } = useQuery<CoverageData>({
    queryKey: ["/api/admin/data-coverage"],
    queryFn: () => apiRequest("GET", "/api/admin/data-coverage").then(r => r.json()),
    refetchInterval: 60000,
  });
  const drivers = data?.drivers ?? [];
  const calibration = data?.calibration ?? null;

  const statusColor = (s: Driver["status"]) =>
    s === "healthy" ? "bg-emerald-400"
    : s === "degraded" ? "bg-amber-400"
    : s === "unhealthy" ? "bg-red-400"
    : s === "disabled" ? "bg-muted-foreground/40"
    : "bg-muted-foreground/30";

  const fmtTime = (t: number | null) => {
    if (!t) return "—";
    const ago = Date.now() - t;
    if (ago < 60_000) return `${Math.floor(ago / 1000)}s ago`;
    if (ago < 60 * 60_000) return `${Math.floor(ago / 60_000)}m ago`;
    if (ago < 24 * 60 * 60_000) return `${Math.floor(ago / 3_600_000)}h ago`;
    return `${Math.floor(ago / 86_400_000)}d ago`;
  };

  return (
    <div id="config-system-health" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">System Health — Background Drivers</p>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Live status of every scheduled background driver. Failures use exponential backoff (capped at 1h) and never crash the process. Drivers marked "disabled" are missing required secrets or config.
        </p>
        <div className="border border-foreground/10">
          <div className="grid grid-cols-12 gap-2 px-3 py-2 border-b border-foreground/10 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            <div className="col-span-3">Driver</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2">Last Success</div>
            <div className="col-span-2">Last Failure</div>
            <div className="col-span-1 text-right">24h ✓</div>
            <div className="col-span-1 text-right">24h ✗</div>
            <div className="col-span-1 text-right">Streak</div>
          </div>
          {isLoading ? (
            <div className="px-3 py-4 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin inline mr-2" />Loading...</div>
          ) : drivers.length === 0 ? (
            <div className="px-3 py-4 text-xs text-muted-foreground">No drivers reported yet.</div>
          ) : (
            drivers.map(d => (
              <div key={d.name} className="grid grid-cols-12 gap-2 px-3 py-2 border-b border-foreground/5 last:border-b-0 text-xs items-center" data-testid={`row-driver-${d.name}`}>
                <div className="col-span-3 font-mono text-[11px]">{d.name}</div>
                <div className="col-span-2 flex items-center gap-2">
                  <div className={`h-1.5 w-1.5 ${statusColor(d.status)}`} />
                  <span className="font-mono text-[10px]">{d.status}</span>
                </div>
                <div className="col-span-2 font-mono text-[11px] text-muted-foreground">{fmtTime(d.lastSuccessAt)}</div>
                <div className="col-span-2 font-mono text-[11px] text-muted-foreground">{fmtTime(d.lastFailureAt)}</div>
                <div className="col-span-1 text-right font-mono text-[11px]">{d.successCount24h}</div>
                <div className="col-span-1 text-right font-mono text-[11px]">{d.failureCount24h}</div>
                <div className="col-span-1 text-right font-mono text-[11px]">{d.failureStreak}</div>
                {d.disabledReason && (
                  <div className="col-span-12 text-[10px] text-muted-foreground/80 font-mono pl-1 pt-0.5">disabled: {d.disabledReason}</div>
                )}
                {d.lastError && d.failureStreak > 0 && (
                  <div className="col-span-12 text-[10px] text-red-400/80 font-mono pl-1 pt-0.5 break-all">⚠ {d.lastError}</div>
                )}
              </div>
            ))
          )}
        </div>

        {calibration && (
          <div className="border border-foreground/10 mt-4">
            <div className="px-3 py-2 border-b border-foreground/10 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              Model Calibration
            </div>
            <div className="px-3 py-3 space-y-2">
              <div className="flex items-center gap-4 text-xs">
                <span className="text-muted-foreground font-mono text-[10px]">Last run</span>
                <span className="font-mono text-[11px]" data-testid="text-calibration-last-run">
                  {calibration.lastRunAt
                    ? new Date(calibration.lastRunAt).toLocaleString()
                    : "Never"}
                </span>
                {calibration.populationSize != null && (
                  <>
                    <span className="text-muted-foreground font-mono text-[10px]">Population</span>
                    <span className="font-mono text-[11px]" data-testid="text-calibration-population">
                      {calibration.populationSize} builders
                    </span>
                  </>
                )}
              </div>
              {data?.publication && (
                <div className="space-y-2 rounded border p-3 text-xs" data-testid="model-publication-status">
                  <div className="font-medium">Score publication: {data.publication.status === "published" ? "Published" : "Pending / partial"}</div>
                  <div>Latest calibration: {data.publication.latestCalibrationId ?? "None"} · Fully applied calibration: {data.publication.appliedCalibrationId ?? "Not verified"}</div>
                  <div>Calibration freshness: {data.publication.calibrationAgeHours == null ? "No calibration" : `${Math.floor(data.publication.calibrationAgeHours)}h old${data.publication.calibrationAgeHours >= 72 ? " — stale" : ""}`} · Active publication: {data.publication.activeCalibrationId ?? "None"}</div>
                  <div>Score freshness: {data.publication.scoreAgeHours == null ? "No scored builders" : `${Math.floor(data.publication.scoreAgeHours)}h oldest · ${data.publication.staleScoreCount} older than 24h`}</div>
                  <div>Latest-version roster coverage: {data.publication.covered}/{data.publication.total} · Pending: {data.publication.pending} · Failed: {data.publication.failed}</div>
                  <div>Publication started: {data.publication.startedAt ? new Date(data.publication.startedAt).toLocaleString() : "Not started"} · Completed: {data.publication.completedAt ? new Date(data.publication.completedAt).toLocaleString() : "Not complete"}</div>
                  {data.publication.lastError && <div className="text-amber-500">{data.publication.lastError}</div>}
                  {data.publication.failures.map(failure => (
                    <div key={failure.builderId} className="text-amber-500">Builder {failure.builderId}: {failure.error} ({failure.attempts} attempts)</div>
                  ))}
                  {data.publication.pendingBuilders.length > 0 && <div>Pending builder IDs (first 20): {data.publication.pendingBuilders.map(builder => builder.builderId).join(", ")}</div>}
                  <div className="text-muted-foreground">{data.publication.retryPolicy}</div>
                  <div className="text-muted-foreground">Proxy calibration: {data.publication.proxyCalibration}</div>
                  <div className="text-muted-foreground">Prospective validation: {data.publication.prospectiveValidation}</div>
                </div>
              )}
              {calibration.notes && (
                <div className="text-[10px] text-muted-foreground font-mono" data-testid="text-calibration-notes">
                  {calibration.notes}
                </div>
              )}
              {calibration.bqiWeights && (
                <div>
                  <div className="font-mono text-[10px] text-muted-foreground mb-1">BQI Weights</div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(calibration.bqiWeights).map(([k, v]) => (
                      <span key={k} className="font-mono text-[10px] bg-foreground/5 px-1.5 py-0.5" data-testid={`text-bqi-weight-${k}`}>
                        {k}: {(v as number).toFixed(1)}pp
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {calibration.radarWeights && (
                <div>
                  <div className="font-mono text-[10px] text-muted-foreground mb-1">Radar Weights</div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(calibration.radarWeights).map(([k, v]) => (
                      <span key={k} className="font-mono text-[10px] bg-foreground/5 px-1.5 py-0.5" data-testid={`text-radar-weight-${k}`}>
                        {k}: {(v as number).toFixed(1)}pp
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="font-mono text-[11px] h-7"
                  data-testid="button-run-calibration"
                  disabled={isRunningCalibration}
                  onClick={async () => {
                    setIsRunningCalibration(true);
                    try {
                      const res = await fetch("/api/admin/calibration/run", {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ force: true }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || "Failed");
                      await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["/api/admin/system-health"] }),
                        queryClient.invalidateQueries({ queryKey: ["/api/admin/calibration/history"] }),
                        queryClient.invalidateQueries({ queryKey: ["/api/public/calibration-weights"] }),
                        queryClient.invalidateQueries({ queryKey: ["/api/public/intelligence-models"] }),
                        queryClient.invalidateQueries({ queryKey: ["/api/public/analytics-intelligence"] }),
                        queryClient.invalidateQueries({ queryKey: ["/api/talent-radar"] }),
                        queryClient.invalidateQueries({ queryKey: ["/api/market/overview"] }),
                        queryClient.invalidateQueries({ queryKey: ["/api/market/leaderboard"] }),
                      ]);
                      if (data.marketRefresh?.success === false) {
                        toast({
                          title: "Scores published; market refresh pending",
                          description: data.marketRefresh.error || "The scheduled retry will refresh market rankings.",
                          variant: "destructive",
                        });
                      } else {
                        toast({
                          title: "Models and rankings refreshed",
                          description: `Scores published for ${data.publication?.covered ?? 0}/${data.publication?.total ?? 0} builders; market rankings refreshed.`,
                        });
                      }
                    } catch (err) {
                      toast({ title: "Calibration failed", description: String(err), variant: "destructive" });
                    } finally {
                      setIsRunningCalibration(false);
                    }
                  }}
                >
                  {isRunningCalibration ? "Recalculating…" : "Refresh scores & rankings"}
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="border border-foreground/10 mt-4">
          <div className="px-3 py-2 border-b border-foreground/10 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground flex items-center justify-between">
            <span>Data Coverage</span>
            {coverage && <span className="text-[10px] text-muted-foreground">{coverage.total.toLocaleString()} builders</span>}
          </div>
          {coverageLoading ? (
            <div className="px-3 py-4 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin inline mr-2" />Loading...</div>
          ) : !coverage ? (
            <div className="px-3 py-4 text-xs text-muted-foreground">No data.</div>
          ) : (
            <div className="px-3 py-3 grid grid-cols-2 md:grid-cols-4 gap-3">
              {coverage.signals.map(s => (
                <div key={s.key} className="space-y-1" data-testid={`coverage-signal-${s.key}`}>
                  <div className="font-mono text-[10px] text-muted-foreground">{s.label}</div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1 bg-foreground/10 overflow-hidden">
                      <div
                        className={`h-full transition-all ${s.pct >= 80 ? "bg-emerald-400" : s.pct >= 40 ? "bg-amber-400" : "bg-red-400"}`}
                        style={{ width: `${s.pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] w-8 text-right">{s.pct}%</span>
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground/60">{s.count.toLocaleString()}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <TrainingReadinessPanel />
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
    emailVerified: boolean;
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
                      {u.emailVerified ? (
                        <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-emerald-500/30 text-emerald-500">Verified</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-amber-500/30 text-amber-500">Unverified</Badge>
                      )}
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

interface SeedBuilder {
  id: number;
  displayName: string;
  builderCode: string | null;
  score: number | null;
}

function SeedMarketSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedBuilderId, setSelectedBuilderId] = useState<number | null>(null);
  const [seedAmount, setSeedAmount] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);

  const { data: buildersData } = useQuery<SeedBuilder[]>({
    queryKey: ["/api/builders", "seed-list"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/builders?limit=500");
      return res.json();
    },
  });

  const builders = useMemo(() => {
    return buildersData || [];
  }, [buildersData]);

  const selectedBuilder = builders.find((b: SeedBuilder) => b.id === selectedBuilderId);

  const { data: builderStats } = useQuery<{ stats: { totalScoutLocked: number; totalShares: number; sharePrice: number } } | null>({
    queryKey: ["/api/market/leaderboard", selectedBuilderId],
    queryFn: async () => {
      if (selectedBuilderId == null) return null;
      const res = await apiRequest("GET", `/api/market/leaderboard?limit=500`);
      const all = await res.json();
      return all.find((e: { stats: { builderId: number } }) => e.stats.builderId === selectedBuilderId) ?? null;
    },
    enabled: selectedBuilderId != null,
  });

  const projectedUnits = useMemo(() => {
    const amt = parseFloat(seedAmount);
    if (!Number.isFinite(amt) || amt <= 0) return null;
    const scoreRatio = Math.max(0.01, (builderStats?.stats.sharePrice ?? 1));
    return amt / scoreRatio;
  }, [seedAmount, builderStats]);

  const seedMutation = useMutation({
    mutationFn: (data: { builderId: number; amount: number }) =>
      apiRequest("POST", "/api/market/admin/seed-pool", data).then(r => r.json()),
    onSuccess: (data) => {
      toast({
        title: "Pool seeded",
        description: `${seedAmount} SCOUT added to global pool for ${selectedBuilder?.displayName}. New unit price: ${data.stats.sharePrice.toFixed(4)}`,
      });
      setSeedAmount("");
      setSelectedBuilderId(null);
      setShowConfirm(false);
      queryClient.invalidateQueries({ queryKey: ["/api/market"] });
    },
    onError: (err: Error) => {
      toast({ title: "Seed failed", description: err.message, variant: "destructive" });
      setShowConfirm(false);
    },
  });

  const handleSeed = () => {
    if (selectedBuilderId == null || !seedAmount) return;
    seedMutation.mutate({ builderId: selectedBuilderId, amount: parseFloat(seedAmount) });
  };

  return (
    <div id="config-seed-market" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Seed Market Pool</p>
      <p className="text-xs text-muted-foreground mb-4">
        Add SCOUT to the global pool and mint conviction units for a builder. This creates liquidity without going through the normal lock flow. Unit prices are recalculated via global pool redistribution. Logged as "admin_seed" for auditability.
      </p>
      <div className="space-y-4 max-w-lg">
        <div className="space-y-2">
          <Label className="text-sm">Builder</Label>
          <select
            value={selectedBuilderId ?? ""}
            onChange={(e) => setSelectedBuilderId(e.target.value ? Number(e.target.value) : null)}
            className="w-full h-9 px-3 bg-foreground/5 border border-foreground/10 rounded font-mono text-sm focus:outline-none focus:border-primary"
            data-testid="select-seed-builder"
          >
            <option value="">Select a builder...</option>
            {builders.map((b: SeedBuilder) => (
              <option key={b.id} value={b.id}>
                {b.displayName}{b.builderCode ? ` (${b.builderCode})` : " (no builder code)"} — Score: {b.score ?? "N/A"}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label className="text-sm">SCOUT Amount</Label>
          <Input
            type="number"
            value={seedAmount}
            onChange={(e) => setSeedAmount(e.target.value)}
            placeholder="10000"
            min="1"
            step="any"
            className="h-9 text-sm font-mono"
            data-testid="input-seed-amount"
          />
        </div>
        <div className="flex gap-2">
          {[1000, 5000, 10000, 50000].map(v => (
            <button
              key={v}
              onClick={() => setSeedAmount(String(v))}
              className="flex-1 px-2 py-1.5 bg-foreground/5 border border-foreground/10 rounded font-mono text-xs hover:bg-foreground/10 transition-colors"
              data-testid={`button-seed-preset-${v}`}
            >
              {(v / 1000).toFixed(0)}K
            </button>
          ))}
        </div>
        <Button
          onClick={() => setShowConfirm(true)}
          disabled={!selectedBuilderId || !seedAmount || parseFloat(seedAmount) <= 0}
          className="w-full"
          data-testid="button-seed-pool"
        >
          Seed Pool
        </Button>
      </div>

      {showConfirm && selectedBuilder && parseFloat(seedAmount) > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" data-testid="dialog-confirm-seed">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowConfirm(false)} />
          <div className="relative w-full max-w-sm mx-4 bg-background border border-foreground/10 rounded-lg shadow-xl">
            <div className="px-4 py-3 border-b border-foreground/10">
              <h3 className="font-mono text-sm uppercase tracking-[0.15em] font-medium">Confirm Pool Seed</h3>
            </div>
            <div className="p-4 space-y-3">
              <div className="space-y-2">
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-muted-foreground">Builder</span>
                  <span data-testid="text-confirm-builder">{selectedBuilder.displayName}</span>
                </div>
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-muted-foreground">Builder Code</span>
                  <span className="text-muted-foreground/70">{selectedBuilder.builderCode || "Not required"}</span>
                </div>
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-muted-foreground">SCOUT Amount</span>
                  <span className="font-medium" data-testid="text-confirm-amount">{parseFloat(seedAmount).toLocaleString()} SCOUT</span>
                </div>
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-muted-foreground">Current Unit Price</span>
                  <span data-testid="text-current-price">{builderStats?.stats.sharePrice?.toFixed(4) ?? "N/A"} SCOUT/unit</span>
                </div>
                {projectedUnits != null && (
                  <div className="flex justify-between font-mono text-xs">
                    <span className="text-muted-foreground">Conviction Units Minted</span>
                    <span className="text-emerald-500 font-medium" data-testid="text-projected-units">≈ {projectedUnits.toFixed(2)}</span>
                  </div>
                )}
              </div>
              <p className="font-mono text-[10px] text-muted-foreground/60 border-t border-foreground/5 pt-2">
                This will add SCOUT to the global pool and mint conviction units for this builder. Unit prices are recalculated via pool redistribution. Logged as "admin_seed".
              </p>
              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  onClick={() => setShowConfirm(false)}
                  className="flex-1"
                  data-testid="button-cancel-seed"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSeed}
                  disabled={seedMutation.isPending}
                  className="flex-1"
                  data-testid="button-confirm-seed"
                >
                  {seedMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                  Confirm Seed
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NotificationsSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [logView, setLogView] = useState<"all" | "realtime" | "digest">("all");

  const { data: stats, isLoading: statsLoading } = useQuery<Record<string, number>>({
    queryKey: ["/api/admin/notifications/stats"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/admin/notifications/stats");
      return res.json();
    },
  });

  const { data: log, isLoading: logLoading } = useQuery<Array<{ id: number; displayName: string; type: string; subject: string; sentAt: string }>>({
    queryKey: ["/api/admin/notifications/log"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/admin/notifications/log?limit=100");
      return res.json();
    },
  });

  const { data: runs, isLoading: runsLoading } = useQuery<Array<{ id: number; ranAt: string; sent: number; skipped: number }>>({
    queryKey: ["/api/admin/notifications/runs"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/admin/notifications/runs");
      return res.json();
    },
  });

  const digestRun = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/notifications/digest-run");
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: `Digest sent: ${data.sent} emails, ${data.skipped} skipped` });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/notifications/log"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/notifications/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/notifications/runs"] });
    },
    onError: (err: Error) => toast({ title: "Digest failed", description: err.message, variant: "destructive" }),
  });

  const typeLabel: Record<string, string> = {
    realtime_lock: "Lock",
    realtime_score: "Score",
    realtime_fee: "Fee",
    realtime_milestone: "Milestone",
    digest: "Digest",
  };

  const typeColor: Record<string, string> = {
    realtime_lock: "bg-emerald-500/10 text-emerald-400",
    realtime_score: "bg-yellow-500/10 text-yellow-400",
    realtime_fee: "bg-purple-500/10 text-purple-400",
    realtime_milestone: "bg-orange-500/10 text-orange-400",
    digest: "bg-blue-500/10 text-blue-400",
  };

  const filteredLog = (log ?? []).filter((row) => {
    if (logView === "realtime") return row.type !== "digest";
    if (logView === "digest") return row.type === "digest";
    return true;
  });

  return (
    <div id="config-notifications" className="border-t border-foreground/10 py-6 scroll-mt-20">
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Email Notifications</p>

      {statsLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading...</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label: "Total Builders", value: stats?.total_builders ?? 0 },
            { label: "Email Verified", value: stats?.email_verified ?? 0 },
            { label: "Notif. Enabled", value: stats?.notifications_enabled ?? 0 },
            { label: "Active (both)", value: stats?.active ?? 0 },
          ].map((s) => (
            <div key={s.label} className="border border-foreground/10 p-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground mb-1">{s.label}</p>
              <p className="font-mono text-xl font-bold">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3 mb-6">
        <div className="border border-foreground/10 p-3 flex-1">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Last 7 days</p>
          <p className="font-mono text-xl font-bold">{stats?.last_7d ?? 0} sent</p>
          <p className="font-mono text-[10px] text-muted-foreground mt-0.5">{stats?.lock_alerts ?? 0} lock · {stats?.score_alerts ?? 0} score · {stats?.digests ?? 0} digest</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => digestRun.mutate()}
          disabled={digestRun.isPending}
          className="font-mono text-[10px] uppercase tracking-[0.1em] h-9 shrink-0"
          data-testid="button-run-digest"
        >
          {digestRun.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
          Run Digest Now
        </Button>
      </div>

      {/* Digest Run History */}
      <div className="border border-foreground/10 mb-6">
        <div className="flex items-center justify-between px-3 py-2 border-b border-foreground/10 bg-foreground/[0.02]">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Digest Run History (last 30)</p>
          <Button variant="ghost" size="sm" className="h-6 text-[9px] font-mono" onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/notifications/runs"] })} data-testid="button-refresh-runs">
            Refresh
          </Button>
        </div>
        {runsLoading ? (
          <div className="p-3 text-center text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin inline mr-2" />Loading...</div>
        ) : (runs ?? []).length === 0 ? (
          <p className="p-3 text-center text-sm text-muted-foreground">No digest runs yet.</p>
        ) : (
          <div className="divide-y divide-foreground/5">
            {(runs ?? []).slice(0, 10).map((run) => (
              <div key={run.id} className="flex items-center gap-3 px-3 py-2" data-testid={`row-digest-run-${run.id}`}>
                <span className="font-mono text-[10px] text-muted-foreground shrink-0">{new Date(run.ranAt).toLocaleString()}</span>
                <span className="text-xs font-medium text-emerald-500 shrink-0">{run.sent} sent</span>
                <span className="text-xs text-muted-foreground shrink-0">{run.skipped} skipped</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Email Log */}
      <div className="border border-foreground/10">
        <div className="flex items-center justify-between px-3 py-2 border-b border-foreground/10 bg-foreground/[0.02]">
          <div className="flex items-center gap-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Recent Emails</p>
            <div className="flex gap-1">
              {(["all", "realtime", "digest"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setLogView(v)}
                  className={`font-mono text-[9px] px-1.5 py-0.5 uppercase tracking-[0.05em] transition-colors ${logView === v ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
                  data-testid={`button-log-view-${v}`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <Button variant="ghost" size="sm" className="h-6 text-[9px] font-mono" onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/notifications/log"] })} data-testid="button-refresh-log">
            Refresh
          </Button>
        </div>
        {logLoading ? (
          <div className="p-4 text-center text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin inline mr-2" />Loading...</div>
        ) : filteredLog.length === 0 ? (
          <p className="p-4 text-center text-sm text-muted-foreground">No emails sent yet.</p>
        ) : (
          <div className="divide-y divide-foreground/5">
            {filteredLog.slice(0, 50).map((row) => (
              <div key={row.id} className="flex items-center gap-3 px-3 py-2" data-testid={`row-email-log-${row.id}`}>
                <span className={`font-mono text-[9px] px-1.5 py-0.5 shrink-0 ${typeColor[row.type] ?? "bg-foreground/10 text-muted-foreground"}`}>{typeLabel[row.type] ?? row.type}</span>
                <span className="text-xs font-medium truncate min-w-0">{row.displayName}</span>
                <span className="text-[11px] text-muted-foreground truncate flex-1 min-w-0">{row.subject}</span>
                <span className="font-mono text-[10px] text-muted-foreground shrink-0">{new Date(row.sentAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
