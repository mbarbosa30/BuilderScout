import bs58 from "bs58";
import nacl from "tweetnacl";
import {
  AccountLayout,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  createPublicClient,
  decodeEventLog,
  erc20Abi,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseUnits,
  type Address,
  type Hash,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base, celo } from "viem/chains";
import { scoutAssetBalances, scoutAssetTransactions, scoutAssetWallets, users } from "@shared/schema";
import { db } from "../db";

export type ScoutAssetId = "base-v2-scout" | "celo-scout" | "solana-scout";
export type ScoutAssetNetwork = "base" | "celo" | "solana";

export interface ScoutAssetDefinition {
  id: ScoutAssetId;
  network: ScoutAssetNetwork;
  chainId: number | null;
  tokenAddress: string;
  decimals: 6;
  displayName: string;
  explorerUrl: string;
}

export interface ScoutAssetStatus extends ScoutAssetDefinition {
  treasuryAddress: string | null;
  depositAddress: string | null;
  depositEnabled: boolean;
  withdrawEnabled: boolean;
  reason: string | null;
}

const ASSETS: Record<ScoutAssetId, ScoutAssetDefinition> = {
  "base-v2-scout": {
    id: "base-v2-scout",
    network: "base",
    chainId: base.id,
    tokenAddress: "0xB1A47e3762315fE8A78088d6302c73FE55489cfD",
    decimals: 6,
    displayName: "SCOUT · Base",
    explorerUrl: "https://basescan.org/tx/",
  },
  "celo-scout": {
    id: "celo-scout",
    network: "celo",
    chainId: celo.id,
    tokenAddress: "0x26cBA79b7A4384Ea3a422d737047cE1543c6d86F",
    decimals: 6,
    displayName: "SCOUT · Celo",
    explorerUrl: "https://celoscan.io/tx/",
  },
  "solana-scout": {
    id: "solana-scout",
    network: "solana",
    chainId: null,
    tokenAddress: "2WrhezpS8GYymUgpoRibvGzHURkXEE8PbGnfqjwghray",
    decimals: 6,
    displayName: "SCOUT · Solana",
    explorerUrl: "https://explorer.solana.com/tx/",
  },
};

const POOL_ENV: Record<ScoutAssetNetwork, string> = {
  base: "SCOUT_BASE_V2_POOL_WALLET",
  celo: "SCOUT_CELO_POOL_WALLET",
  solana: "SCOUT_SOLANA_POOL_WALLET",
};
const MIN_CONFIRMATIONS = 5n;
const ASSET_CONFIG_CACHE_MS = 30_000;
let statusCache: { expiresAt: number; value: ScoutAssetStatus[] } | null = null;
let statusRefresh: Promise<ScoutAssetStatus[]> | null = null;

export function getScoutAssetDefinition(assetId: string): ScoutAssetDefinition {
  if (!(assetId in ASSETS)) throw new Error("Unsupported SCOUT asset.");
  return ASSETS[assetId as ScoutAssetId];
}

export function getScoutAssetDefinitions(): ScoutAssetDefinition[] {
  return Object.values(ASSETS);
}

function getPoolAddress(network: ScoutAssetNetwork): string | null {
  const value = process.env[POOL_ENV[network]]?.trim();
  if (!value) return null;
  if (network === "solana") {
    try {
      return new PublicKey(value).toBase58();
    } catch {
      return null;
    }
  }
  if (!isAddress(value)) return null;
  return getAddress(value);
}

export function getScoutAssetEvmRpcUrl(network: "base" | "celo"): string {
  if (network === "base") {
    return process.env.SCOUT_BASE_RPC_URL?.trim()
      || (process.env.ALCHEMY_API_KEY
        ? `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
        : "https://mainnet.base.org");
  }
  return process.env.SCOUT_CELO_RPC_URL?.trim() || "https://forno.celo.org";
}

export function getSolanaRpcUrl(): string {
  return process.env.SCOUT_SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

export function getEvmPublicClient(network: "base" | "celo") {
  const chain = network === "base" ? base : celo;
  return createPublicClient({ chain, transport: http(getScoutAssetEvmRpcUrl(network), { timeout: 8_000 }) });
}

export function getSolanaConnection(commitment: "confirmed" | "finalized" = "confirmed"): Connection {
  return new Connection(getSolanaRpcUrl(), { commitment, confirmTransactionInitialTimeout: 30_000 });
}

function getEvmSigner(network: "base" | "celo") {
  const secret = process.env.POOL_WALLET_PRIVATE_KEY?.trim();
  if (!secret || !/^0x[0-9a-f]{64}$/i.test(secret)) return null;
  try {
    const account = privateKeyToAccount(secret as `0x${string}`);
    const configured = getPoolAddress(network);
    if (!configured || account.address.toLowerCase() !== configured.toLowerCase()) return null;
    return account;
  } catch {
    return null;
  }
}

export async function parseSolanaKeypairSecret(secret: string): Promise<Keypair> {
  const trimmed = secret.trim();
  let bytes: Uint8Array;
  if (trimmed.startsWith("[")) {
    const values: unknown = JSON.parse(trimmed);
    if (!Array.isArray(values) || values.length !== 64 || values.some(value => !Number.isInteger(value) || value < 0 || value > 255)) {
      throw new Error("The Solana signer keypair must contain 64 bytes.");
    }
    bytes = Uint8Array.from(values as number[]);
  } else {
    bytes = bs58.decode(trimmed);
  }
  if (bytes.length !== 64) throw new Error("The Solana signer keypair must contain 64 bytes.");
  return Keypair.fromSecretKey(bytes);
}

export async function getSolanaPoolKeypair(): Promise<Keypair | null> {
  const secret = process.env.SCOUT_SOLANA_POOL_PRIVATE_KEY?.trim();
  const configured = getPoolAddress("solana");
  if (!secret || !configured) return null;
  try {
    const keypair = await parseSolanaKeypairSecret(secret);
    return keypair.publicKey.toBase58() === configured ? keypair : null;
  } catch {
    return null;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("RPC request timed out.")), ms);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); },
    );
  });
}

async function getEvmAssetStatus(asset: ScoutAssetDefinition): Promise<ScoutAssetStatus> {
  const network = asset.network as "base" | "celo";
  const treasuryAddress = getPoolAddress(network);
  let reason: string | null = null;
  let rpcReady = false;
  let tokenVerified = false;
  let gasReady = false;
  let tokenBalance = 0n;

  if (!treasuryAddress) reason = "The network treasury address is missing or invalid.";
  else if (!getEvmSigner(network)) reason = "The configured EVM signer does not match the treasury address.";
  else {
    try {
      const client = getEvmPublicClient(network);
      const tokenAddress = getAddress(asset.tokenAddress);
      const [chainId, code, decimals, balance, nativeBalance, gasPrice] = await withTimeout(Promise.all([
        client.getChainId(),
        client.getCode({ address: tokenAddress as Address }),
        client.readContract({ address: tokenAddress as Address, abi: erc20Abi, functionName: "decimals" }),
        client.readContract({
          address: tokenAddress as Address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [treasuryAddress as Address],
        }),
        client.getBalance({ address: treasuryAddress as Address }),
        client.getGasPrice(),
      ]), 8_500);
      if (chainId !== asset.chainId) throw new Error("RPC returned the wrong chain.");
      rpcReady = true;
      tokenVerified = !!code && code !== "0x" && Number(decimals) === asset.decimals;
      tokenBalance = balance;
      gasReady = nativeBalance >= gasPrice * 70_000n;
      if (!tokenVerified) reason = "The SCOUT contract did not pass the network and decimal checks.";
      else if (!gasReady) {
        const nativeSymbol = network === "base" ? "ETH" : "CELO";
        const required = formatUnits(gasPrice * 70_000n, 18);
        reason = `The treasury needs at least ${required} ${nativeSymbol} for an estimated withdrawal fee reserve.`;
      }
      else reason = null;
    } catch {
      reason = "The network RPC or SCOUT contract check is unavailable.";
    }
  }

  const ready = !!treasuryAddress && !!getEvmSigner(network) && rpcReady && tokenVerified && gasReady;
  return {
    ...asset,
    treasuryAddress,
    depositAddress: treasuryAddress,
    depositEnabled: ready,
    withdrawEnabled: ready && tokenBalance > 0n,
    reason: ready ? null : reason || "This network is not configured for safe transfers.",
  };
}

async function getSolanaAssetStatus(asset: ScoutAssetDefinition): Promise<ScoutAssetStatus> {
  const treasuryAddress = getPoolAddress("solana");
  const keypair = await getSolanaPoolKeypair();
  let reason: string | null = null;
  let depositAddress: string | null = null;
  let rpcReady = false;
  let tokenVerified = false;
  let gasReady = false;
  let tokenBalance = 0n;

  if (treasuryAddress) {
    try {
      const owner = new PublicKey(treasuryAddress);
      const mint = new PublicKey(asset.tokenAddress);
      depositAddress = getAssociatedTokenAddressSync(mint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID).toBase58();
    } catch {
      reason = "The Solana treasury or SCOUT mint address is invalid.";
    }
  } else {
    reason = "The Solana treasury address is missing or invalid.";
  }

  if (treasuryAddress && !keypair) reason = "The Solana payout signer is missing or does not match the treasury address.";
  if (treasuryAddress && keypair) {
    try {
      const connection = getSolanaConnection("confirmed");
      const mint = new PublicKey(asset.tokenAddress);
      const [mintInfo, nativeBalance, rentMinimum, tokenAccounts, latestBlockhash] = await withTimeout(Promise.all([
        getMint(connection, mint, "confirmed", TOKEN_PROGRAM_ID),
        connection.getBalance(keypair.publicKey, "confirmed"),
        connection.getMinimumBalanceForRentExemption(AccountLayout.span, "confirmed"),
        connection.getTokenAccountsByOwner(keypair.publicKey, { mint }, "confirmed"),
        connection.getLatestBlockhash("confirmed"),
      ]), 8_500);
      tokenVerified = mintInfo.decimals === asset.decimals && mintInfo.address.equals(mint);
      tokenBalance = tokenAccounts.value.reduce((total, item) => {
        const data = Buffer.from(item.account.data);
        return total + data.readBigUInt64LE(64);
      }, 0n);
      rpcReady = !!latestBlockhash.blockhash;
      gasReady = nativeBalance >= BigInt(rentMinimum) + 5_000n;
      if (!tokenVerified) reason = "The Solana SCOUT mint did not pass the token-program and decimal checks.";
      else if (!gasReady) {
        const requiredSol = formatUnits(BigInt(rentMinimum) + 5_000n, 9);
        reason = `The Solana treasury needs at least ${requiredSol} SOL for one withdrawal and a recipient token account.`;
      }
      else reason = null;
    } catch {
      reason = "The Solana RPC or SCOUT mint check is unavailable.";
    }
  }

  const ready = !!treasuryAddress && !!keypair && rpcReady && tokenVerified && gasReady;
  return {
    ...asset,
    treasuryAddress,
    depositAddress,
    depositEnabled: ready,
    withdrawEnabled: ready && tokenBalance > 0n,
    reason: ready ? null : reason || "Solana transfers are not configured for safe processing.",
  };
}

function getCheckingStatuses(): ScoutAssetStatus[] {
  return Object.values(ASSETS).map(asset => {
    const treasuryAddress = getPoolAddress(asset.network);
    let depositAddress = treasuryAddress;
    if (asset.network === "solana" && treasuryAddress) {
      try {
        depositAddress = getAssociatedTokenAddressSync(
          new PublicKey(asset.tokenAddress),
          new PublicKey(treasuryAddress),
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID,
        ).toBase58();
      } catch {
        depositAddress = null;
      }
    }
    return {
      ...asset,
      treasuryAddress,
      depositAddress,
      depositEnabled: false,
      withdrawEnabled: false,
      reason: "Checking treasury, signer, token contract, and network fees…",
    };
  });
}

export async function refreshScoutAssetStatuses(): Promise<ScoutAssetStatus[]> {
  if (statusRefresh) return statusRefresh;
  statusRefresh = Promise.all(Object.values(ASSETS).map(asset =>
    asset.network === "solana" ? getSolanaAssetStatus(asset) : getEvmAssetStatus(asset),
  )).then(assets => {
    statusCache = { expiresAt: Date.now() + ASSET_CONFIG_CACHE_MS, value: assets };
    return assets;
  }).finally(() => {
    statusRefresh = null;
  });
  return statusRefresh;
}

export async function getScoutAssetStatuses(forceRefresh = false): Promise<ScoutAssetStatus[]> {
  if (!forceRefresh && statusCache && statusCache.expiresAt > Date.now()) return statusCache.value;
  if (forceRefresh || !statusRefresh) {
    void refreshScoutAssetStatuses().catch(() => undefined);
  }
  return statusCache?.value ?? getCheckingStatuses();
}

export async function getScoutAssetStatus(assetId: ScoutAssetId): Promise<ScoutAssetStatus> {
  return (await getScoutAssetStatuses()).find(asset => asset.id === assetId)!;
}

export async function getLinkedScoutWallet(userId: string, network: ScoutAssetNetwork): Promise<string | null> {
  if (network === "solana") {
    const [wallet] = await db.select({ walletAddress: scoutAssetWallets.walletAddress })
      .from(scoutAssetWallets)
      .where(and(eq(scoutAssetWallets.userId, userId), eq(scoutAssetWallets.network, network)))
      .limit(1);
    return wallet?.walletAddress ?? null;
  }
  const [user] = await db.select({ walletAddress: users.walletAddress }).from(users).where(eq(users.id, userId)).limit(1);
  const address = user?.walletAddress?.trim();
  return address && isAddress(address) ? getAddress(address) : null;
}

export function getSolanaAssociatedTokenAddress(ownerAddress: string): string {
  const owner = new PublicKey(ownerAddress);
  const mint = new PublicKey(ASSETS["solana-scout"].tokenAddress);
  return getAssociatedTokenAddressSync(mint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID).toBase58();
}

export function verifySolanaWalletMessage(address: string, message: string, signature: string): boolean {
  try {
    const publicKey = new PublicKey(address);
    const signatureBytes = bs58.decode(signature);
    return signatureBytes.length === 64
      && nacl.sign.detached.verify(Buffer.from(message, "utf8"), signatureBytes, publicKey.toBytes());
  } catch {
    return false;
  }
}

interface ParsedSolanaInstruction {
  program?: string;
  parsed?: {
    type?: string;
    info?: {
      mint?: string;
      destination?: string;
      authority?: string;
      tokenAmount?: { amount?: string; decimals?: number };
    };
  };
}

export function getVerifiedSolanaTransferAmount(
  parsedTransaction: any,
  signature: string,
  expectedSender: string,
  expectedMint: string,
  expectedDestination: string,
): string | null {
  if (!parsedTransaction?.meta || parsedTransaction.meta.err) return null;
  const signatures: string[] = parsedTransaction.transaction?.signatures || [];
  if (!signatures.includes(signature)) return null;
  const accountKeys: Array<string | { pubkey: string; signer?: boolean }> = parsedTransaction.transaction?.message?.accountKeys || [];
  const senderSigned = accountKeys.some(key =>
    typeof key !== "string" && key.pubkey === expectedSender && key.signer === true,
  );
  if (!senderSigned) return null;

  const instructions: ParsedSolanaInstruction[] = [
    ...(parsedTransaction.transaction?.message?.instructions || []),
    ...(parsedTransaction.meta?.innerInstructions || []).flatMap((group: any) => group.instructions || []),
  ];
  let total = 0n;
  for (const instruction of instructions) {
    if (instruction.program !== "spl-token" || instruction.parsed?.type !== "transferChecked") continue;
    const info = instruction.parsed.info;
    if (
      info?.mint !== expectedMint
      || info.destination !== expectedDestination
      || info.authority !== expectedSender
      || info.tokenAmount?.decimals !== 6
      || !info.tokenAmount.amount
    ) continue;
    try {
      const amount = BigInt(info.tokenAmount.amount);
      if (amount > 0n) total += amount;
    } catch {
      continue;
    }
  }
  return total > 0n ? formatUnits(total, 6) : null;
}

export function getVerifiedEvmTransferAmount(
  logs: readonly { address: string; data: `0x${string}`; topics: readonly `0x${string}`[] }[],
  expectedTokenAddress: string,
  expectedSender: string,
  expectedDestination: string,
): string | null {
  const token = expectedTokenAddress.toLowerCase();
  const sender = expectedSender.toLowerCase();
  const destination = expectedDestination.toLowerCase();
  let total = 0n;
  for (const log of logs) {
    if (log.address.toLowerCase() !== token) continue;
    if (!log.topics.length) continue;
    try {
      const topics = [...log.topics] as [`0x${string}`, ...`0x${string}`[]];
      const decoded = decodeEventLog({ abi: erc20Abi, data: log.data, topics, strict: false });
      if (decoded.eventName !== "Transfer") continue;
      const args = decoded.args as { from: Address; to: Address; value: bigint };
      if (args.from.toLowerCase() === sender && args.to.toLowerCase() === destination && args.value > 0n) {
        total += args.value;
      }
    } catch {
      // Ignore non-Transfer logs emitted by the same contract.
    }
  }
  return total > 0n ? formatUnits(total, 6) : null;
}

export async function verifyScoutAssetDeposit(
  assetId: ScoutAssetId,
  txHash: string,
  sender: string,
): Promise<{ status: "pending" | "confirmed"; amount: string }> {
  const asset = ASSETS[assetId];
  const status = await getScoutAssetStatus(assetId);
  if (!status.depositEnabled || !status.treasuryAddress || !status.depositAddress) {
    throw new Error(status.reason || "Deposits are not available for this network.");
  }

  if (asset.network === "solana") {
    let parsedTransaction: any;
    try {
      const response = await fetch(getSolanaRpcUrl(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getTransaction",
          params: [txHash, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }],
        }),
      });
      const payload = await response.json() as { result?: any; error?: { message?: string } };
      if (!response.ok || payload.error) throw new Error(payload.error?.message || "Solana RPC request failed.");
      parsedTransaction = payload.result;
    } catch {
      throw new Error("Could not verify the Solana transaction right now.");
    }
    if (!parsedTransaction) return { status: "pending", amount: "0.000000" };
    const amount = getVerifiedSolanaTransferAmount(
      parsedTransaction,
      txHash,
      sender,
      asset.tokenAddress,
      status.depositAddress,
    );
    if (!amount) throw new Error("The finalized Solana transaction does not contain a matching SCOUT transfer.");
    return { status: "confirmed", amount };
  }

  if (!/^0x[0-9a-f]{64}$/i.test(txHash)) throw new Error("Enter a valid transaction hash for this network.");
  const client = getEvmPublicClient(asset.network);
  let receipt;
  try {
    receipt = await client.getTransactionReceipt({ hash: txHash as Hash });
  } catch {
    return { status: "pending", amount: "0.000000" };
  }
  if (receipt.status !== "success") throw new Error("The EVM transaction did not succeed.");
  const currentBlock = await client.getBlockNumber();
  if (currentBlock - receipt.blockNumber + 1n < MIN_CONFIRMATIONS) return { status: "pending", amount: "0.000000" };

  const amount = getVerifiedEvmTransferAmount(receipt.logs, asset.tokenAddress, sender, status.depositAddress);
  if (!amount) throw new Error("The confirmed transaction has no matching SCOUT transfer to the configured treasury.");
  return { status: "confirmed", amount };
}

export async function recordScoutAssetDeposit(
  userId: string,
  assetId: ScoutAssetId,
  txHash: string,
  amount: string,
  walletAddress: string,
): Promise<{ duplicate: boolean }> {
  const asset = ASSETS[assetId];
  const inserted = await db.transaction(async tx => {
    const [transaction] = await tx.insert(scoutAssetTransactions).values({
      userId,
      assetId,
      network: asset.network,
      chainId: asset.chainId,
      tokenAddress: asset.tokenAddress,
      type: "deposit",
      amount,
      txHash,
      status: "confirmed",
      walletAddress,
      processedAt: new Date(),
    }).onConflictDoNothing().returning({ id: scoutAssetTransactions.id });
    if (!transaction) return false;
    await tx.insert(scoutAssetBalances).values({
      userId,
      assetId,
      network: asset.network,
      chainId: asset.chainId,
      tokenAddress: asset.tokenAddress,
      balance: amount,
      totalDeposited: amount,
      totalWithdrawn: "0",
    }).onConflictDoUpdate({
      target: [scoutAssetBalances.userId, scoutAssetBalances.assetId],
      set: {
        balance: sql`${scoutAssetBalances.balance} + ${amount}`,
        totalDeposited: sql`${scoutAssetBalances.totalDeposited} + ${amount}`,
        updatedAt: new Date(),
      },
    });
    return true;
  });
  return { duplicate: !inserted };
}

export async function getScoutAssetBalances(userId: string) {
  const rows = await db.select().from(scoutAssetBalances).where(eq(scoutAssetBalances.userId, userId));
  return Object.values(ASSETS).map(asset => {
    const row = rows.find(item => item.assetId === asset.id);
    return {
      assetId: asset.id,
      network: asset.network,
      chainId: asset.chainId,
      tokenAddress: asset.tokenAddress,
      balance: row?.balance ?? "0.000000",
      totalDeposited: row?.totalDeposited ?? "0.000000",
      totalWithdrawn: row?.totalWithdrawn ?? "0.000000",
    };
  });
}

export async function getScoutAssetTransactions(userId: string, limit = 30) {
  return db.select().from(scoutAssetTransactions)
    .where(eq(scoutAssetTransactions.userId, userId))
    .orderBy(desc(scoutAssetTransactions.createdAt))
    .limit(Math.max(1, Math.min(limit, 100)));
}

export async function requestScoutAssetWithdrawal(
  userId: string,
  assetId: ScoutAssetId,
  amountInput: string,
  requestKey: string,
  walletAddress: string,
) {
  const asset = ASSETS[assetId];
  const status = await getScoutAssetStatus(assetId);
  if (!status.withdrawEnabled) throw new Error(status.reason || "Withdrawals are not available for this network.");
  const amountRaw = parseUnits(amountInput, asset.decimals);
  if (amountRaw <= 0n) throw new Error("Withdrawal amount must be greater than zero.");
  const amount = formatUnits(amountRaw, asset.decimals);

  try {
    return await db.transaction(async tx => {
      const [existing] = await tx.select().from(scoutAssetTransactions)
        .where(and(
          eq(scoutAssetTransactions.userId, userId),
          eq(scoutAssetTransactions.requestKey, requestKey),
        ))
        .limit(1);
      if (existing) return existing;

      const [balance] = await tx.update(scoutAssetBalances).set({
        balance: sql`${scoutAssetBalances.balance} - ${amount}`,
        totalWithdrawn: sql`${scoutAssetBalances.totalWithdrawn} + ${amount}`,
        updatedAt: new Date(),
      }).where(and(
        eq(scoutAssetBalances.userId, userId),
        eq(scoutAssetBalances.assetId, assetId),
        sql`${scoutAssetBalances.balance} >= ${amount}`,
      )).returning({ id: scoutAssetBalances.id });
      if (!balance) throw new Error("Insufficient SCOUT balance for this network.");

      const [transaction] = await tx.insert(scoutAssetTransactions).values({
        userId,
        assetId,
        network: asset.network,
        chainId: asset.chainId,
        tokenAddress: asset.tokenAddress,
        type: "withdraw",
        amount,
        requestKey,
        status: "pending",
        walletAddress,
      }).returning();
      return transaction;
    });
  } catch (error) {
    const [existing] = await db.select().from(scoutAssetTransactions)
      .where(and(
        eq(scoutAssetTransactions.userId, userId),
        eq(scoutAssetTransactions.requestKey, requestKey),
      ))
      .limit(1);
    if (existing) return existing;
    throw error;
  }
}

export async function getPendingScoutAssetWithdrawals(limit = 20) {
  return db.select().from(scoutAssetTransactions)
    .where(and(
      eq(scoutAssetTransactions.type, "withdraw"),
      eq(scoutAssetTransactions.status, "pending"),
    ))
    .orderBy(scoutAssetTransactions.createdAt)
    .limit(limit);
}

export async function claimScoutAssetWithdrawal(id: number) {
  const [row] = await db.update(scoutAssetTransactions)
    .set({ status: "processing" })
    .where(and(
      eq(scoutAssetTransactions.id, id),
      eq(scoutAssetTransactions.status, "pending"),
    ))
    .returning();
  return row ?? null;
}

export async function persistScoutAssetBroadcast(id: number, txHash: string) {
  await db.update(scoutAssetTransactions)
    .set({ txHash, status: "processing" })
    .where(and(
      eq(scoutAssetTransactions.id, id),
      eq(scoutAssetTransactions.status, "processing"),
    ));
}

export async function completeScoutAssetWithdrawal(id: number, txHash: string) {
  await db.update(scoutAssetTransactions)
    .set({ txHash, status: "completed", processedAt: new Date(), errorMessage: null })
    .where(and(
      eq(scoutAssetTransactions.id, id),
      eq(scoutAssetTransactions.type, "withdraw"),
      eq(scoutAssetTransactions.status, "processing"),
    ));
}

export async function refundScoutAssetWithdrawal(id: number, reason: string) {
  await db.transaction(async tx => {
    const [row] = await tx.update(scoutAssetTransactions)
      .set({ status: "failed", errorMessage: reason.slice(0, 500), processedAt: new Date() })
      .where(and(
        eq(scoutAssetTransactions.id, id),
        eq(scoutAssetTransactions.type, "withdraw"),
        sql`${scoutAssetTransactions.status} IN ('pending','processing')`,
      ))
      .returning();
    if (!row) return;
    await tx.update(scoutAssetBalances).set({
      balance: sql`${scoutAssetBalances.balance} + ${row.amount}`,
      totalWithdrawn: sql`GREATEST(${scoutAssetBalances.totalWithdrawn} - ${row.amount}, 0)`,
      updatedAt: new Date(),
    }).where(and(
      eq(scoutAssetBalances.userId, row.userId),
      eq(scoutAssetBalances.assetId, row.assetId),
    ));
  });
}

export async function getScoutAssetWithdrawalById(id: number) {
  const [row] = await db.select().from(scoutAssetTransactions)
    .where(eq(scoutAssetTransactions.id, id))
    .limit(1);
  return row ?? null;
}

export function getScoutAssetEvmSigner(network: "base" | "celo") {
  const account = getEvmSigner(network);
  if (!account) throw new Error(`The ${network} signer does not match its configured treasury.`);
  return account;
}

export async function getScoutAssetSolanaSigner() {
  const keypair = await getSolanaPoolKeypair();
  if (!keypair) throw new Error("The Solana signer does not match its configured treasury.");
  return keypair;
}

export function getScoutAssetTokenAddress(assetId: ScoutAssetId) {
  return ASSETS[assetId].tokenAddress;
}

export function getScoutAssetPoolAddress(network: ScoutAssetNetwork) {
  return getPoolAddress(network);
}

export async function getSolanaParsedTransaction(signature: string) {
  const response = await fetch(getSolanaRpcUrl(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTransaction",
      params: [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }],
    }),
  });
  const payload = await response.json() as { result?: any; error?: { message?: string } };
  if (!response.ok || payload.error) throw new Error(payload.error?.message || "Solana RPC request failed.");
  return payload.result ?? null;
}

export function getScoutAssetRawAmount(assetId: ScoutAssetId, amount: string): bigint {
  return parseUnits(amount, ASSETS[assetId].decimals);
}
