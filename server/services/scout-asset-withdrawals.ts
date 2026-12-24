import bs58 from "bs58";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import { and, eq, lt } from "drizzle-orm";
import {
  createWalletClient,
  encodeFunctionData,
  erc20Abi,
  getAddress,
  http,
  keccak256,
  parseUnits,
  type Hash,
} from "viem";
import { base, celo } from "viem/chains";
import { scoutAssetTransactions } from "@shared/schema";
import { db, withDatabaseRetry } from "../db";
import { log } from "../logger";
import { isShuttingDown, trackJob } from "../lifecycle";
import {
  claimScoutAssetWithdrawal,
  completeScoutAssetWithdrawal,
  getEvmPublicClient,
  getPendingScoutAssetWithdrawals,
  getScoutAssetDefinition,
  getScoutAssetEvmRpcUrl,
  getScoutAssetEvmSigner,
  getScoutAssetPoolAddress,
  getScoutAssetRawAmount,
  getScoutAssetSolanaSigner,
  getSolanaConnection,
  persistScoutAssetBroadcast,
  refundScoutAssetWithdrawal,
  refreshScoutAssetStatuses,
  type ScoutAssetId,
} from "./scout-assets";

const CHECK_INTERVAL_MS = 20_000;
const MAX_PER_TICK = 5;
const RECONCILE_AFTER_MS = 30_000;
const ABANDONED_WITHOUT_HASH_MS = 5 * 60_000;
const ABANDONED_WITH_HASH_MS = 24 * 60 * 60_000;
const MIN_EVM_CONFIRMATIONS = 5;
let timer: NodeJS.Timeout | null = null;
let running = false;

async function sendEvmWithdrawal(row: typeof scoutAssetTransactions.$inferSelect): Promise<string> {
  const network = row.network as "base" | "celo";
  const chain = network === "base" ? base : celo;
  const account = getScoutAssetEvmSigner(network);
  const recipient = getAddress(row.walletAddress);
  const tokenAddress = getAddress(row.tokenAddress);
  const client = getEvmPublicClient(network);
  const walletClient = createWalletClient({
    account,
    chain,
    transport: http(getScoutAssetEvmRpcUrl(network), { timeout: 15_000 }),
  });
  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: "transfer",
    args: [recipient, getScoutAssetRawAmount(row.assetId as ScoutAssetId, row.amount)],
  });
  const request = await client.prepareTransactionRequest({
    account,
    to: tokenAddress,
    data,
    value: 0n,
  });
  const serialized = await walletClient.signTransaction({ ...request, account, chain });
  const expectedHash = keccak256(serialized);

  await withDatabaseRetry(
    () => persistScoutAssetBroadcast(row.id, expectedHash),
    { label: `multi-chain withdrawal broadcast record #${row.id}` },
  );
  const sentHash = await client.sendRawTransaction({ serializedTransaction: serialized });
  if (sentHash.toLowerCase() !== expectedHash.toLowerCase()) {
    throw new Error("The network returned a different transaction hash.");
  }
  const receipt = await client.waitForTransactionReceipt({
    hash: expectedHash as Hash,
    confirmations: MIN_EVM_CONFIRMATIONS,
    timeout: 120_000,
  });
  if (receipt.status !== "success") {
    await refundScoutAssetWithdrawal(row.id, "The network rejected the SCOUT transfer; the reserved balance was restored.");
    return expectedHash;
  }
  await withDatabaseRetry(
    () => completeScoutAssetWithdrawal(row.id, expectedHash),
    { label: `multi-chain withdrawal completion #${row.id}` },
  );
  return expectedHash;
}

async function sendSolanaWithdrawal(row: typeof scoutAssetTransactions.$inferSelect): Promise<string> {
  const keypair = await getScoutAssetSolanaSigner();
  const configuredPool = getScoutAssetPoolAddress("solana");
  if (!configuredPool || !keypair.publicKey.equals(new PublicKey(configuredPool))) {
    throw new Error("The Solana signer does not match the configured treasury.");
  }
  const connection = getSolanaConnection("confirmed");
  const mint = new PublicKey(row.tokenAddress);
  const recipient = new PublicKey(row.walletAddress);
  const sourceTokenAccount = getAssociatedTokenAddressSync(
    mint,
    keypair.publicKey,
    false,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );
  const destinationTokenAccount = getAssociatedTokenAddressSync(
    mint,
    recipient,
    false,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );

  const transaction = new Transaction();
  const destinationInfo = await connection.getAccountInfo(destinationTokenAccount, "confirmed");
  if (!destinationInfo) {
    transaction.add(createAssociatedTokenAccountIdempotentInstruction(
      keypair.publicKey,
      destinationTokenAccount,
      recipient,
      mint,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    ));
  }
  transaction.add(createTransferCheckedInstruction(
    sourceTokenAccount,
    mint,
    destinationTokenAccount,
    keypair.publicKey,
    getScoutAssetRawAmount(row.assetId as ScoutAssetId, row.amount),
    6,
    [],
    TOKEN_PROGRAM_ID,
  ));

  const latestBlockhash = await connection.getLatestBlockhash("confirmed");
  transaction.feePayer = keypair.publicKey;
  transaction.recentBlockhash = latestBlockhash.blockhash;
  transaction.sign(keypair);
  if (!transaction.signature) throw new Error("Could not sign the Solana transfer.");
  const expectedSignature = bs58.encode(transaction.signature);

  // Persist the deterministic signature before broadcast. If the RPC response
  // is lost, the worker can reconcile this exact transaction without resending.
  await withDatabaseRetry(
    () => persistScoutAssetBroadcast(row.id, expectedSignature),
    { label: `Solana withdrawal broadcast record #${row.id}` },
  );
  const serializedTransaction = await transaction.serialize();
  const sentSignature = await connection.sendRawTransaction(serializedTransaction, {
    skipPreflight: false,
    preflightCommitment: "confirmed",
    maxRetries: 3n,
  });
  if (sentSignature !== expectedSignature) throw new Error("Solana returned a different transaction signature.");
  const confirmation = await connection.confirmTransaction({
    signature: expectedSignature,
    blockhash: latestBlockhash.blockhash,
    lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
  }, "finalized");
  if (confirmation.value.err) {
    await refundScoutAssetWithdrawal(row.id, "The Solana network rejected the SCOUT transfer; the reserved balance was restored.");
    return expectedSignature;
  }
  await withDatabaseRetry(
    () => completeScoutAssetWithdrawal(row.id, expectedSignature),
    { label: `Solana withdrawal completion #${row.id}` },
  );
  return expectedSignature;
}

async function reconcileProcessing(): Promise<void> {
  const staleBefore = new Date(Date.now() - RECONCILE_AFTER_MS);
  const rows = await withDatabaseRetry(
    () => db.select().from(scoutAssetTransactions).where(and(
      eq(scoutAssetTransactions.type, "withdraw"),
      eq(scoutAssetTransactions.status, "processing"),
      lt(scoutAssetTransactions.createdAt, staleBefore),
    )).limit(20),
    { label: "multi-chain withdrawal reconciliation lookup" },
  );

  for (const row of rows) {
    const age = Date.now() - row.createdAt.getTime();
    try {
      if (!row.txHash) {
        if (age >= ABANDONED_WITHOUT_HASH_MS) {
          await refundScoutAssetWithdrawal(row.id, "No signed transfer was broadcast; the reserved balance was restored.");
        }
        continue;
      }
      if (row.network === "solana") {
        const connection = getSolanaConnection("finalized");
        const response = await connection.getSignatureStatuses([row.txHash], { searchTransactionHistory: true });
        const status = response.value[0];
        if (status?.err) {
          await refundScoutAssetWithdrawal(row.id, "The Solana transfer failed onchain; the reserved balance was restored.");
        } else if (status?.confirmationStatus === "finalized") {
          await withDatabaseRetry(
            () => completeScoutAssetWithdrawal(row.id, row.txHash!),
            { label: `Solana withdrawal reconciliation #${row.id}` },
          );
        } else if (!status && age >= ABANDONED_WITH_HASH_MS) {
          const parsed = await import("./scout-assets").then(module => module.getSolanaParsedTransaction(row.txHash!));
          if (!parsed) {
            await refundScoutAssetWithdrawal(row.id, "The signed Solana transfer was not found after reconciliation; the reserved balance was restored.");
          }
        }
        continue;
      }

      const network = row.network as "base" | "celo";
      const client = getEvmPublicClient(network);
      const hash = row.txHash as Hash;
      try {
        const receipt = await client.getTransactionReceipt({ hash });
        if (receipt.status !== "success") {
          await refundScoutAssetWithdrawal(row.id, "The EVM transfer failed onchain; the reserved balance was restored.");
          continue;
        }
        const head = await client.getBlockNumber();
        if (head - receipt.blockNumber + 1n >= BigInt(MIN_EVM_CONFIRMATIONS)) {
          await withDatabaseRetry(
            () => completeScoutAssetWithdrawal(row.id, hash),
            { label: `EVM withdrawal reconciliation #${row.id}` },
          );
        }
      } catch {
        if (age >= ABANDONED_WITH_HASH_MS) {
          try {
            const transaction = await client.getTransaction({ hash });
            if (!transaction) {
              await refundScoutAssetWithdrawal(row.id, "The signed EVM transfer was not found after reconciliation; the reserved balance was restored.");
            }
          } catch {
            // An RPC error is not proof that a transfer was absent.
          }
        }
      }
    } catch (error) {
      log(`[scout-asset-withdrawals] Reconciliation deferred for transaction ${row.id}.`, "withdraw");
    }
  }
}

async function processOnce(): Promise<void> {
  if (isShuttingDown()) return;
  await trackJob(processPending);
}

async function processPending(): Promise<void> {
  if (running) return;
  running = true;
  try {
    await reconcileProcessing();
    let processed = 0;
    const candidates = await getPendingScoutAssetWithdrawals(MAX_PER_TICK);
    for (const candidate of candidates) {
      if (processed >= MAX_PER_TICK || isShuttingDown()) break;
      const claimed = await claimScoutAssetWithdrawal(candidate.id);
      if (!claimed) continue;
      try {
        if (claimed.network === "solana") await sendSolanaWithdrawal(claimed);
        else if (claimed.network === "base" || claimed.network === "celo") await sendEvmWithdrawal(claimed);
        else throw new Error("Unsupported withdrawal network.");
      } catch (error) {
        const current = await db.select({ txHash: scoutAssetTransactions.txHash })
          .from(scoutAssetTransactions)
          .where(eq(scoutAssetTransactions.id, claimed.id))
          .limit(1)
          .then(rows => rows[0]);
        if (current?.txHash) {
          // A signed transaction hash was persisted before broadcast. Never
          // refund or resend while its chain outcome is still uncertain.
          log(`[scout-asset-withdrawals] Transaction ${claimed.id} remains processing for reconciliation.`, "withdraw");
        } else {
          await refundScoutAssetWithdrawal(
            claimed.id,
            "The payout could not be prepared; the reserved balance was restored.",
          );
          log(`[scout-asset-withdrawals] Transaction ${claimed.id} failed before broadcast; balance restored.`, "withdraw");
        }
      }
      processed += 1;
    }
  } catch {
    log("[scout-asset-withdrawals] Worker tick failed; pending records remain recoverable.", "withdraw");
  } finally {
    running = false;
  }
}

export function startScoutAssetWithdrawalWorker(): void {
  if (timer) return;
  log(`Starting chain-aware SCOUT withdrawal worker (${CHECK_INTERVAL_MS}ms interval).`, "withdraw");
  void refreshScoutAssetStatuses().catch(() => undefined);
  void processOnce();
  timer = setInterval(() => void processOnce(), CHECK_INTERVAL_MS);
  timer.unref();
}
