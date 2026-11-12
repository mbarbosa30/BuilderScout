import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, useChainId, useSwitchChain, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "@wagmi/core";
import { parseUnits, type Address } from "viem";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import { apiRequest } from "@/lib/queryClient";
import { wagmiConfig } from "@/lib/web3";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, Clipboard, Clock, Download, ExternalLink, Loader2, LockKeyhole, Upload, XCircle } from "lucide-react";

interface NetworkAsset {
  id: "base-v2-scout" | "celo-scout" | "solana-scout";
  network: "base" | "celo" | "solana";
  chainId: number | null;
  tokenAddress: string;
  decimals: 6;
  displayName: string;
  explorerUrl: string;
  treasuryAddress: string | null;
  depositAddress: string | null;
  depositEnabled: boolean;
  withdrawEnabled: boolean;
  reason: string | null;
}

interface NetworkAssetBalance {
  assetId: NetworkAsset["id"];
  network: NetworkAsset["network"];
  balance: string;
  totalDeposited: string;
  totalWithdrawn: string;
}

interface NetworkAssetTransaction {
  id: number;
  assetId: NetworkAsset["id"];
  network: NetworkAsset["network"];
  type: "deposit" | "withdraw";
  amount: string;
  txHash: string | null;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}

interface LinkedSolanaWallet {
  network: "solana";
  walletAddress: string | null;
}

interface SolanaProvider {
  isPhantom?: boolean;
  publicKey?: PublicKey;
  connect: () => Promise<{ publicKey: PublicKey }>;
  signMessage: (message: Uint8Array, encoding?: "utf8") => Promise<{ signature: Uint8Array }>;
  signAndSendTransaction: (transaction: Transaction, options?: { commitment?: "confirmed" | "finalized" }) => Promise<{ signature: string }>;
}

declare global {
  interface Window {
    solana?: SolanaProvider;
    phantom?: { solana?: SolanaProvider };
  }
}

const TOKEN_ABI = [{
  type: "function",
  name: "transfer",
  stateMutability: "nonpayable",
  inputs: [
    { name: "to", type: "address" },
    { name: "amount", type: "uint256" },
  ],
  outputs: [{ name: "", type: "bool" }],
}] as const;

function shortAddress(address: string | null | undefined): string {
  if (!address) return "Not configured";
  if (address.length < 18) return address;
  return `${address.slice(0, 7)}…${address.slice(-6)}`;
}

function formatAmount(value: string | undefined): string {
  const amount = Number(value || 0);
  return Number.isFinite(amount)
    ? amount.toLocaleString(undefined, { maximumFractionDigits: 6 })
    : "0";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

async function getPhantomProvider(): Promise<{ provider: SolanaProvider; address: string }> {
  const provider = window.phantom?.solana || window.solana;
  if (!provider?.connect || !provider.signMessage || !provider.signAndSendTransaction) {
    throw new Error("Open this page in Phantom’s in-app browser or install the Phantom wallet.");
  }
  const connected = await provider.connect();
  const address = connected.publicKey.toBase58();
  return { provider, address };
}

async function linkSolanaWallet(provider: SolanaProvider, address: string): Promise<void> {
  const response = await apiRequest("POST", "/api/market/assets/solana/link/challenge", { address });
  const { message } = await response.json() as { message: string };
  const signed = await provider.signMessage(new TextEncoder().encode(message), "utf8");
  const signature = bs58.encode(signed.signature);
  const verification = await apiRequest("POST", "/api/market/assets/solana/link/verify", { address, signature });
  if (!verification.ok) throw new Error("Could not verify the Solana wallet connection.");
}

export function NetworkScoutAssets({
  isAuthenticated,
  evmWalletAddress,
  onRequireAuth,
}: {
  isAuthenticated: boolean;
  evmWalletAddress: string | null;
  onRequireAuth: (action: () => void) => void;
}) {
  const { address: connectedAddress, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedAssetId, setSelectedAssetId] = useState<NetworkAsset["id"]>("base-v2-scout");
  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingDeposit, setPendingDeposit] = useState<{ assetId: NetworkAsset["id"]; txHash: string } | null>(null);
  const withdrawalRequestKey = useRef<string | null>(null);

  const { data: assets = [], isLoading: configLoading } = useQuery<NetworkAsset[]>({
    queryKey: ["/api/market/assets/config"],
    queryFn: async () => {
      const response = await fetch("/api/market/assets/config", { credentials: "include" });
      if (!response.ok) throw new Error("Network status is unavailable.");
      return response.json();
    },
    staleTime: 10_000,
    refetchInterval: 15_000,
  });
  const { data: balances = [] } = useQuery<NetworkAssetBalance[]>({
    queryKey: ["/api/market/assets/balances"],
    queryFn: async () => {
      const response = await fetch("/api/market/assets/balances", { credentials: "include" });
      if (!response.ok) throw new Error("Could not load balances.");
      return response.json();
    },
    enabled: isAuthenticated,
    staleTime: 15_000,
  });
  const { data: linkedSolana } = useQuery<LinkedSolanaWallet>({
    queryKey: ["/api/market/assets/wallet"],
    queryFn: async () => {
      const response = await fetch("/api/market/assets/wallet", { credentials: "include" });
      if (!response.ok) throw new Error("Could not load linked Solana wallet.");
      return response.json();
    },
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
  const { data: transactions = [] } = useQuery<NetworkAssetTransaction[]>({
    queryKey: ["/api/market/assets/transactions"],
    queryFn: async () => {
      const response = await fetch("/api/market/assets/transactions", { credentials: "include" });
      if (!response.ok) throw new Error("Could not load network asset history.");
      return response.json();
    },
    enabled: isAuthenticated,
    staleTime: 15_000,
  });

  const selectedAsset = useMemo(
    () => assets.find(asset => asset.id === selectedAssetId),
    [assets, selectedAssetId],
  );
  const selectedBalance = balances.find(balance => balance.assetId === selectedAssetId);

  const refreshAssetData = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/market/assets/balances"] });
    queryClient.invalidateQueries({ queryKey: ["/api/market/assets/transactions"] });
    queryClient.invalidateQueries({ queryKey: ["/api/market/assets/wallet"] });
    queryClient.invalidateQueries({ queryKey: ["/api/market/assets/config"] });
  };

  const verifyDeposit = async (assetId: NetworkAsset["id"], txHash: string) => {
    const response = await apiRequest("POST", "/api/market/assets/deposit", { assetId, txHash });
    const result = await response.json() as { status?: string; amount?: string; message?: string; error?: string };
    if (response.status === 202 || result.status === "pending") {
      setPendingDeposit({ assetId, txHash });
      setNotice(result.message || "Waiting for final network confirmation.");
      return;
    }
    setPendingDeposit(null);
    setNotice(`Credited ${formatAmount(result.amount)} SCOUT on ${assetId === "solana-scout" ? "Solana" : assetId === "celo-scout" ? "Celo" : "Base"}.`);
    setAmount("");
    refreshAssetData();
    toast({ title: "SCOUT deposit confirmed", description: result.amount ? `${formatAmount(result.amount)} SCOUT credited to the selected network balance.` : undefined });
  };

  const submitDeposit = async () => {
    if (!selectedAsset || !selectedAsset.depositEnabled) {
      setError(selectedAsset?.reason || "Deposits are not available for this network.");
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const rawAmount = parseUnits(amount, 6);
      if (selectedAsset.network === "solana") {
        const { provider, address } = await getPhantomProvider();
        if (linkedSolana?.walletAddress !== address) {
          await linkSolanaWallet(provider, address);
          await queryClient.invalidateQueries({ queryKey: ["/api/market/assets/wallet"] });
        }
        const owner = new PublicKey(address);
        const mint = new PublicKey(selectedAsset.tokenAddress);
        const destination = new PublicKey(selectedAsset.depositAddress!);
        const source = getAssociatedTokenAddressSync(mint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
        const treasuryOwner = new PublicKey(selectedAsset.treasuryAddress!);
        const connection = new Connection("https://api.mainnet-beta.solana.com", "confirmed");
        const transaction = new Transaction();
        transaction.add(createAssociatedTokenAccountIdempotentInstruction(
          owner,
          destination,
          treasuryOwner,
          mint,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID,
        ));
        transaction.add(createTransferCheckedInstruction(
          source,
          mint,
          destination,
          owner,
          rawAmount,
          6,
          [],
          TOKEN_PROGRAM_ID,
        ));
        const latestBlockhash = await connection.getLatestBlockhash("confirmed");
        transaction.feePayer = owner;
        transaction.recentBlockhash = latestBlockhash.blockhash;
        const result = await provider.signAndSendTransaction(transaction, { commitment: "confirmed" });
        const signature = result.signature;
        const confirmation = await connection.confirmTransaction({
          signature,
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        }, "finalized");
        if (confirmation.value.err) throw new Error("The Solana transfer did not finalize.");
        await verifyDeposit(selectedAsset.id, signature);
      } else {
        if (!isConnected || !connectedAddress) throw new Error("Connect the EVM wallet linked to your account first.");
        const targetChain = selectedAsset.chainId!;
        if (chainId !== targetChain) await switchChainAsync({ chainId: targetChain });
        const txHash = await writeContractAsync({
          address: selectedAsset.tokenAddress as Address,
          abi: TOKEN_ABI,
          functionName: "transfer",
          args: [selectedAsset.treasuryAddress as Address, rawAmount],
          chainId: targetChain,
        });
        await waitForTransactionReceipt(wagmiConfig, { hash: txHash, chainId: targetChain, confirmations: 5 });
        await verifyDeposit(selectedAsset.id, txHash);
      }
    } catch (depositError) {
      setError(errorMessage(depositError));
    } finally {
      setBusy(false);
    }
  };

  const withdrawalMutation = useMutation({
    mutationFn: async (requestKey: string) => {
      if (!selectedAsset) throw new Error("Choose a network first.");
      const response = await apiRequest("POST", "/api/market/assets/withdraw", {
        assetId: selectedAsset.id,
        amount,
        requestKey,
      });
      return response.json() as Promise<{ status: string; amount: string; network: string }>;
    },
    onSuccess: result => {
      setNotice(`Withdrawal of ${formatAmount(result.amount)} SCOUT is queued on ${result.network}.`);
      setAmount("");
      setError("");
      withdrawalRequestKey.current = null;
      refreshAssetData();
      toast({ title: "SCOUT withdrawal queued", description: "It will be sent to your verified wallet on the same network." });
    },
    onError: withdrawError => setError(errorMessage(withdrawError)),
  });

  const handleSubmit = () => {
    if (!isAuthenticated) {
      onRequireAuth(() => {
        if (mode === "deposit") void submitDeposit();
        else {
          if (!withdrawalRequestKey.current) withdrawalRequestKey.current = crypto.randomUUID();
          withdrawalMutation.mutate(withdrawalRequestKey.current);
        }
      });
      return;
    }
    if (mode === "deposit") void submitDeposit();
    else {
      setError("");
      setNotice("");
      if (!withdrawalRequestKey.current) withdrawalRequestKey.current = crypto.randomUUID();
      withdrawalMutation.mutate(withdrawalRequestKey.current);
    }
  };

  const copyAddress = async () => {
    if (!selectedAsset?.depositAddress) return;
    try {
      await navigator.clipboard.writeText(selectedAsset.depositAddress);
      toast({ title: "Deposit address copied" });
    } catch {
      setError("Could not copy the address. Select and copy it manually.");
    }
  };

  return (
    <section className="mb-6 border border-foreground/10 bg-foreground/[0.02] p-4 sm:p-5" data-testid="panel-network-scout-assets">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <LockKeyhole className="h-4 w-4 text-primary" />
            <h2 className="font-mono text-xs sm:text-sm uppercase tracking-[0.12em] font-semibold">SCOUT network balances</h2>
          </div>
          <p className="mt-1 max-w-3xl font-mono text-[10px] sm:text-xs leading-relaxed text-muted-foreground/60">
            Each chain is held and withdrawn separately. These balances are not the legacy Base market balance used to back builders.
          </p>
        </div>
        <div className="rounded border border-primary/15 px-2 py-1 font-mono text-[9px] uppercase tracking-wide text-primary/80">
          Custodied by BuilderScout
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-4">
        {assets.map(asset => {
          const balance = balances.find(item => item.assetId === asset.id);
          const selected = selectedAssetId === asset.id;
          return (
            <button
              key={asset.id}
              type="button"
              onClick={() => {
                setSelectedAssetId(asset.id);
                setError("");
                setNotice("");
                withdrawalRequestKey.current = null;
              }}
              className={`min-w-0 border p-3 text-left transition-colors ${selected ? "border-primary/40 bg-primary/[0.06]" : "border-foreground/10 hover:border-foreground/20"}`}
              data-testid={`network-asset-${asset.network}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium">{asset.displayName}</span>
                <span className={`shrink-0 font-mono text-[9px] uppercase ${asset.depositEnabled ? "text-emerald-500" : "text-amber-500"}`}>
                  {asset.depositEnabled ? "Ready" : asset.reason?.startsWith("Checking") ? "Checking" : "Unavailable"}
                </span>
              </span>
              <span className="mt-2 block font-mono text-lg font-semibold">{formatAmount(balance?.balance)} <span className="text-xs text-muted-foreground/50">SCOUT</span></span>
              <span className="mt-1 block truncate font-mono text-[9px] text-muted-foreground/45">
                {asset.network === "solana" ? "Mint" : "Token"} {shortAddress(asset.tokenAddress)}
              </span>
            </button>
          );
        })}
        {!assets.length && (
          <div className="md:col-span-3 border border-foreground/10 p-3 font-mono text-xs text-muted-foreground/60">
            {configLoading ? "Checking network availability…" : "Network status is unavailable. Existing market balances are unaffected."}
          </div>
        )}
      </div>

      {selectedAsset && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => { setMode("deposit"); setError(""); setNotice(""); }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[10px] uppercase border ${mode === "deposit" ? "border-primary/30 bg-primary/10 text-primary" : "border-foreground/10 text-muted-foreground"}`}
                data-testid="button-network-deposit-mode"
              >
                <Download className="h-3 w-3" /> Deposit
              </button>
              <button
                type="button"
                onClick={() => { setMode("withdraw"); setError(""); setNotice(""); }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[10px] uppercase border ${mode === "withdraw" ? "border-amber-500/30 bg-amber-500/10 text-amber-500" : "border-foreground/10 text-muted-foreground"}`}
                data-testid="button-network-withdraw-mode"
              >
                <Upload className="h-3 w-3" /> Withdraw
              </button>
              <span className="font-mono text-[10px] text-muted-foreground/50">
                {selectedAsset.network === "solana" ? "Solana mainnet" : selectedAsset.network === "base" ? "Base mainnet" : "Celo mainnet"} · 6 decimals
              </span>
            </div>

            {mode === "deposit" ? (
              <>
                <div className="border border-foreground/10 bg-background/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-muted-foreground/50">
                      {selectedAsset.network === "solana" ? "SCOUT token account" : "Treasury address"}
                    </span>
                    {selectedAsset.depositAddress && (
                      <button type="button" onClick={() => void copyAddress()} className="inline-flex items-center gap-1 font-mono text-[9px] text-primary hover:underline">
                        <Clipboard className="h-3 w-3" /> Copy
                      </button>
                    )}
                  </div>
                  <p className="mt-1 break-all font-mono text-[10px] leading-relaxed" data-testid="text-network-deposit-address">
                    {selectedAsset.depositAddress || "Not configured"}
                  </p>
                  <p className="mt-2 break-all font-mono text-[9px] text-muted-foreground/45">
                    Asset {selectedAsset.tokenAddress}
                  </p>
                </div>
                {selectedAsset.network === "solana" && isAuthenticated && (
                  <div className="font-mono text-[10px] text-muted-foreground/55">
                  Verified wallet: {linkedSolana?.walletAddress ? shortAddress(linkedSolana.walletAddress) : "Not linked"}
                  </div>
                )}
                {selectedAsset.network !== "solana" && isAuthenticated && (
                  <div className="font-mono text-[10px] text-muted-foreground/55">
                    Account wallet: {evmWalletAddress ? shortAddress(evmWalletAddress) : "Link an EVM wallet in your profile"}
                    {connectedAddress && evmWalletAddress && connectedAddress.toLowerCase() !== evmWalletAddress.toLowerCase()
                      ? <span className="ml-1 text-amber-500">· connected wallet does not match</span>
                      : null}
                  </div>
                )}
              </>
            ) : (
              <div className="border border-foreground/10 bg-background/40 p-3">
                <p className="font-mono text-[9px] uppercase text-muted-foreground/50">Withdraw to verified wallet</p>
                <p className="mt-1 break-all font-mono text-[10px] leading-relaxed">
                  {selectedAsset.network === "solana"
                    ? linkedSolana?.walletAddress ? shortAddress(linkedSolana.walletAddress) : "Link a Solana wallet first"
                    : evmWalletAddress ? shortAddress(evmWalletAddress) : "Link an EVM wallet first"}
                </p>
                <p className="mt-2 font-mono text-[9px] text-muted-foreground/45">Payouts always stay on the selected chain.</p>
              </div>
            )}

            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[150px] flex-1">
                <span className="font-mono text-[9px] uppercase text-muted-foreground/55">Amount · SCOUT</span>
                <input
                  type="number"
                  min="0"
                  step="0.000001"
                  value={amount}
                  onChange={event => {
                    setAmount(event.target.value);
                    withdrawalRequestKey.current = null;
                  }}
                  placeholder="0.000000"
                  className="mt-1 w-full border border-foreground/10 bg-background px-3 py-2 font-mono text-xs outline-none focus:border-primary/40"
                  data-testid="input-network-scout-amount"
                />
              </label>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={busy || withdrawalMutation.isPending || (mode === "deposit" ? !selectedAsset.depositEnabled : !selectedAsset.withdrawEnabled || Number(amount) <= 0)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground disabled:opacity-40 font-mono text-[10px] uppercase"
                data-testid={mode === "deposit" ? "button-submit-network-deposit" : "button-submit-network-withdraw"}
              >
                {busy || withdrawalMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : mode === "deposit" ? <Download className="h-3 w-3" /> : <Upload className="h-3 w-3" />}
                {mode === "deposit" ? "Deposit" : "Request withdrawal"}
              </button>
            </div>

            {!isAuthenticated && (
              <button type="button" onClick={() => onRequireAuth(() => undefined)} className="font-mono text-[10px] text-primary hover:underline">
                Sign in to use network balances
              </button>
            )}
            {!configLoading && !selectedAsset.depositEnabled && mode === "deposit" && (
              <p className="font-mono text-[10px] leading-relaxed text-amber-500/80" data-testid="text-network-unavailable">
                {selectedAsset.reason || "Transfers are not configured."}
              </p>
            )}
            {!configLoading && !selectedAsset.withdrawEnabled && mode === "withdraw" && (
              <p className="font-mono text-[10px] leading-relaxed text-amber-500/80">
                {selectedAsset.reason || "No withdrawable pool balance is available on this network."}
              </p>
            )}
            {error && <p className="font-mono text-[10px] leading-relaxed text-red-400" role="alert">{error}</p>}
            {notice && (
              <p className="flex items-center gap-1.5 font-mono text-[10px] leading-relaxed text-emerald-500" role="status">
                <CheckCircle2 className="h-3 w-3 shrink-0" /> {notice}
              </p>
            )}
            {pendingDeposit && pendingDeposit.assetId === selectedAsset.id && (
              <button
                type="button"
                onClick={() => { setBusy(true); void verifyDeposit(pendingDeposit.assetId, pendingDeposit.txHash).catch(error => setError(errorMessage(error))).finally(() => setBusy(false)); }}
                disabled={busy}
                className="font-mono text-[10px] text-primary underline disabled:opacity-50"
              >
                Check deposit confirmation
              </button>
            )}
          </div>

          <div className="border border-foreground/10 bg-background/30 p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="font-mono text-[9px] uppercase tracking-wide text-muted-foreground/55">Recent network activity</h3>
              <button type="button" onClick={refreshAssetData} className="font-mono text-[9px] text-primary hover:underline">Refresh</button>
            </div>
            {!isAuthenticated ? (
              <p className="font-mono text-[10px] text-muted-foreground/45">Sign in to view your activity.</p>
            ) : transactions.filter(tx => tx.assetId === selectedAsset.id).length === 0 ? (
              <p className="font-mono text-[10px] text-muted-foreground/45">No transactions on this network yet.</p>
            ) : (
              <ul className="space-y-2 max-h-44 overflow-y-auto">
                {transactions.filter(tx => tx.assetId === selectedAsset.id).slice(0, 8).map(tx => (
                  <li key={tx.id} className="flex items-start justify-between gap-3 border-b border-foreground/5 pb-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px]">
                        {tx.type === "deposit" ? "Deposit" : "Withdrawal"} · {formatAmount(tx.amount)} SCOUT
                      </p>
                      <p className="mt-0.5 font-mono text-[9px] text-muted-foreground/45">{new Date(tx.createdAt).toLocaleString()}</p>
                      {tx.errorMessage && <p className="mt-0.5 font-mono text-[9px] text-red-400">{tx.errorMessage}</p>}
                    </div>
                    <span className={`shrink-0 font-mono text-[9px] uppercase ${tx.status === "completed" || tx.status === "confirmed" ? "text-emerald-500" : tx.status === "failed" ? "text-red-400" : "text-amber-500"}`}>
                      {tx.status === "pending" || tx.status === "processing" ? <Clock className="inline h-2.5 w-2.5 mr-1" /> : tx.status === "failed" ? <XCircle className="inline h-2.5 w-2.5 mr-1" /> : null}
                      {tx.status}
                    </span>
                    {tx.txHash && (
                      <a
                        href={`${selectedAsset.explorerUrl}${tx.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open transaction in explorer"
                        className="shrink-0 text-muted-foreground/45 hover:text-primary"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
