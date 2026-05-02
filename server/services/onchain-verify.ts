// Independent onchain verification of Bankr-reported tx hashes.
// Fetches receipts via Alchemy, decodes ERC-20 Transfer logs, and
// asserts recipient/token/amount match expectations.

import { ERC20_TRANSFER_TOPIC } from "../config/onchain";

const TX_RECEIPT_TIMEOUT_MS = 90_000;
const TX_RECEIPT_POLL_MS = 4_000;

interface RpcLog {
  address: string;
  topics: string[];
  data: string;
  transactionHash?: string;
  blockNumber?: string;
}

interface RpcReceipt {
  status?: string;
  to?: string;
  from?: string;
  logs?: RpcLog[];
  blockNumber?: string;
}

function getBaseRpc(): string {
  const k = process.env.ALCHEMY_API_KEY;
  return k ? `https://base-mainnet.g.alchemy.com/v2/${k}` : "https://mainnet.base.org";
}

async function rpcCall<T>(method: string, params: unknown[], timeoutMs = 12_000): Promise<T> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(getBaseRpc(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
    });
    const json = (await res.json()) as { result?: T; error?: { message: string } };
    if (json.error) throw new Error(`RPC ${method}: ${json.error.message}`);
    return json.result as T;
  } finally {
    clearTimeout(t);
  }
}

// Returns null on RPC failure.
export async function getLatestBlockNumber(): Promise<bigint | null> {
  try {
    const hex = await rpcCall<string>("eth_blockNumber", []);
    if (!hex) return null;
    return BigInt(hex);
  } catch {
    return null;
  }
}

async function fetchReceipt(txHash: string, timeoutMs = TX_RECEIPT_TIMEOUT_MS): Promise<RpcReceipt | null> {
  const start = Date.now();
  let attempt = 0;
  while (Date.now() - start < timeoutMs) {
    attempt++;
    try {
      const r = await rpcCall<RpcReceipt | null>("eth_getTransactionReceipt", [txHash]);
      if (r) return r;
    } catch (err) {
      if (attempt > 5) {
        console.warn(`[onchain-verify] rpc poll error for ${txHash}:`, err instanceof Error ? err.message : err);
      }
    }
    await new Promise((r) => setTimeout(r, TX_RECEIPT_POLL_MS));
  }
  return null;
}

function topicToAddress(topic: string): string {
  return ("0x" + topic.slice(-40)).toLowerCase();
}

export interface ParsedTransfer {
  txHash: string;
  token: string; // contract address, lowercase
  from: string; // lowercase
  to: string; // lowercase
  amount: bigint; // raw token units (1e18 for SCOUT/WETH)
}

// Returns null if the tx is unmined, reverted, or unfetchable.
export async function parseTransfers(txHash: string): Promise<ParsedTransfer[] | null> {
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) return null;
  const receipt = await fetchReceipt(txHash);
  if (!receipt) return null;
  if (receipt.status !== "0x1") return null;

  const transferTopic = ERC20_TRANSFER_TOPIC.toLowerCase();
  const out: ParsedTransfer[] = [];
  for (const log of receipt.logs || []) {
    const t0 = (log.topics[0] || "").toLowerCase();
    if (t0 !== transferTopic) continue;
    if (log.topics.length < 3) continue;
    let amount: bigint;
    try {
      amount = log.data && log.data !== "0x" ? BigInt(log.data) : BigInt(0);
    } catch {
      continue;
    }
    out.push({
      txHash,
      token: log.address.toLowerCase(),
      from: topicToAddress(log.topics[1]),
      to: topicToAddress(log.topics[2]),
      amount,
    });
  }
  return out;
}

export interface ExpectedTransfer {
  token: string; // contract addr
  to: string; // recipient
  fromWallet?: string; // optional sender match
  expectedAmount: bigint; // raw units
  toleranceUnits: bigint; // absolute +/- tolerance in raw units
}

export interface VerifyResult {
  ok: boolean;
  reason?: string;
  matched?: ParsedTransfer[];
}

export interface VerifyTransfersOptions {
  forbidExtraOutgoingFrom?: string;
  watchedTokens?: string[];
  minBlockNumber?: bigint;
}

export async function verifyTransfers(
  txHashes: string[],
  expected: ExpectedTransfer[],
  opts: VerifyTransfersOptions = {},
): Promise<VerifyResult> {
  if (txHashes.length === 0) return { ok: false, reason: "no tx hashes returned by Bankr" };
  if (expected.length === 0) return { ok: true, matched: [] };

  const seen = new Set<string>();
  const all: ParsedTransfer[] = [];
  const blocks: bigint[] = [];
  for (const h of txHashes) {
    if (seen.has(h.toLowerCase())) continue;
    seen.add(h.toLowerCase());
    const receipt = await fetchReceipt(h);
    if (!receipt || receipt.status !== "0x1") {
      return { ok: false, reason: `tx ${h} reverted, not mined, or unreachable within timeout` };
    }
    if (receipt.blockNumber) {
      try { blocks.push(BigInt(receipt.blockNumber)); } catch { /* ignore */ }
    }
    const transferTopic = ERC20_TRANSFER_TOPIC.toLowerCase();
    for (const log of receipt.logs || []) {
      const t0 = (log.topics[0] || "").toLowerCase();
      if (t0 !== transferTopic) continue;
      if (log.topics.length < 3) continue;
      let amount: bigint;
      try {
        amount = log.data && log.data !== "0x" ? BigInt(log.data) : BigInt(0);
      } catch {
        continue;
      }
      all.push({
        txHash: h,
        token: log.address.toLowerCase(),
        from: topicToAddress(log.topics[1]),
        to: topicToAddress(log.topics[2]),
        amount,
      });
    }
  }

  if (opts.minBlockNumber !== undefined) {
    for (const b of blocks) {
      if (b < opts.minBlockNumber) {
        return {
          ok: false,
          reason: `tx mined in block ${b.toString()} below minimum ${opts.minBlockNumber.toString()} (stale/replayed hash)`,
        };
      }
    }
  }

  const used = new Set<number>();
  const matched: ParsedTransfer[] = [];
  for (const exp of expected) {
    let foundIdx = -1;
    for (let i = 0; i < all.length; i++) {
      if (used.has(i)) continue;
      const t = all[i];
      if (t.token !== exp.token.toLowerCase()) continue;
      if (t.to !== exp.to.toLowerCase()) continue;
      if (exp.fromWallet && t.from !== exp.fromWallet.toLowerCase()) continue;
      const lo = exp.expectedAmount > exp.toleranceUnits ? exp.expectedAmount - exp.toleranceUnits : BigInt(0);
      const hi = exp.expectedAmount + exp.toleranceUnits;
      if (t.amount < lo || t.amount > hi) continue;
      foundIdx = i;
      break;
    }
    if (foundIdx === -1) {
      return {
        ok: false,
        reason: `no Transfer matched token=${exp.token.slice(0, 10)}... to=${exp.to.slice(0, 10)}... amount≈${exp.expectedAmount.toString()} (±${exp.toleranceUnits.toString()})`,
      };
    }
    used.add(foundIdx);
    matched.push(all[foundIdx]);
  }

  if (opts.forbidExtraOutgoingFrom) {
    const src = opts.forbidExtraOutgoingFrom.toLowerCase();
    const watched = (opts.watchedTokens ?? expected.map(e => e.token)).map(t => t.toLowerCase());
    for (let i = 0; i < all.length; i++) {
      if (used.has(i)) continue;
      const t = all[i];
      if (t.from !== src) continue;
      if (!watched.includes(t.token)) continue;
      return {
        ok: false,
        reason: `unauthorized extra Transfer of ${t.token.slice(0, 10)}... amount=${t.amount.toString()} to ${t.to.slice(0, 10)}... from fee wallet`,
      };
    }
  }

  return { ok: true, matched };
}

export interface VerifyClaimOptions {
  feeWallet: string;
  scoutToken: string;
  wethToken: string;
  /** Reject receipts mined before this block (stale-hash replay guard). */
  minBlockNumber?: bigint;
}

// Claim has no pre-known amount; require at least one inbound
// SCOUT/WETH Transfer to feeWallet, reject stale blocks and any
// outbound watched-token Transfer from feeWallet in the same tx.
export async function verifyClaim(
  txHashes: string[],
  opts: VerifyClaimOptions,
): Promise<VerifyResult> {
  if (txHashes.length === 0) return { ok: false, reason: "no claim tx hashes returned" };
  const feeWallet = opts.feeWallet.toLowerCase();
  const scoutToken = opts.scoutToken.toLowerCase();
  const wethToken = opts.wethToken.toLowerCase();
  const seen = new Set<string>();
  let inboundMatch: ParsedTransfer | null = null;
  for (const h of txHashes) {
    if (seen.has(h.toLowerCase())) continue;
    seen.add(h.toLowerCase());
    const receipt = await fetchReceipt(h);
    if (!receipt || receipt.status !== "0x1") {
      return { ok: false, reason: `claim tx ${h} reverted or not mined` };
    }
    if (opts.minBlockNumber !== undefined && receipt.blockNumber) {
      try {
        const b = BigInt(receipt.blockNumber);
        if (b < opts.minBlockNumber) {
          return {
            ok: false,
            reason: `claim tx mined in block ${b.toString()} below minimum ${opts.minBlockNumber.toString()} (stale/replayed hash)`,
          };
        }
      } catch { /* ignore */ }
    }
    const transferTopic = ERC20_TRANSFER_TOPIC.toLowerCase();
    const txTransfers: ParsedTransfer[] = [];
    for (const log of receipt.logs || []) {
      const t0 = (log.topics[0] || "").toLowerCase();
      if (t0 !== transferTopic || log.topics.length < 3) continue;
      let amount: bigint;
      try {
        amount = log.data && log.data !== "0x" ? BigInt(log.data) : BigInt(0);
      } catch { continue; }
      txTransfers.push({
        txHash: h,
        token: log.address.toLowerCase(),
        from: topicToAddress(log.topics[1]),
        to: topicToAddress(log.topics[2]),
        amount,
      });
    }
    for (const t of txTransfers) {
      if (t.from !== feeWallet) continue;
      if (t.token !== scoutToken && t.token !== wethToken) continue;
      return {
        ok: false,
        reason: `unauthorized outgoing Transfer from fee wallet in claim tx ${h.slice(0, 10)}... (token=${t.token.slice(0, 10)}... amount=${t.amount.toString()})`,
      };
    }
    if (!inboundMatch) {
      for (const t of txTransfers) {
        if (t.to !== feeWallet) continue;
        const isScout = t.token === scoutToken;
        const isWeth = t.token === wethToken;
        if ((isScout || isWeth) && t.amount > BigInt(0)) {
          inboundMatch = t;
          break;
        }
      }
    }
  }
  if (inboundMatch) return { ok: true, matched: [inboundMatch] };
  return {
    ok: false,
    reason: `no SCOUT/WETH Transfer to fee wallet ${opts.feeWallet.slice(0, 10)}... found across ${txHashes.length} tx(s)`,
  };
}

// Scan outgoing Transfers of `token` from `from` over [fromBlock,
// toBlock] in 9_999-block chunks. Returns null on RPC failure.
export async function scanOutgoingTransfers(
  token: string,
  from: string,
  fromBlock: bigint,
  toBlock: bigint,
): Promise<ParsedTransfer[] | null> {
  if (toBlock < fromBlock) return [];
  const fromTopic = "0x" + from.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const out: ParsedTransfer[] = [];
  const STEP = BigInt(9_999);
  let cur = fromBlock;
  try {
    while (cur <= toBlock) {
      const end = (cur + STEP) > toBlock ? toBlock : cur + STEP;
      const logs = await rpcCall<RpcLog[]>(
        "eth_getLogs",
        [{
          fromBlock: "0x" + cur.toString(16),
          toBlock: "0x" + end.toString(16),
          address: token,
          topics: [ERC20_TRANSFER_TOPIC, fromTopic],
        }],
      );
      for (const log of logs || []) {
        if (log.topics.length < 3) continue;
        let amount: bigint;
        try {
          amount = log.data && log.data !== "0x" ? BigInt(log.data) : BigInt(0);
        } catch { continue; }
        out.push({
          txHash: log.transactionHash || "",
          token: log.address.toLowerCase(),
          from: topicToAddress(log.topics[1]),
          to: topicToAddress(log.topics[2]),
          amount,
        });
      }
      if (end === toBlock) break;
      cur = end + BigInt(1);
    }
    return out;
  } catch {
    return null;
  }
}

// Decimal token amount → raw uint256 units (6-decimal precision).
export function toUnits(amount: number, decimals = 18): bigint {
  if (!Number.isFinite(amount) || amount < 0) return BigInt(0);
  const PRECISION = 6;
  const fixed = amount.toFixed(PRECISION);
  const [whole, frac = ""] = fixed.split(".");
  const fracPadded = (frac + "0".repeat(PRECISION)).slice(0, PRECISION);
  const TEN = BigInt(10);
  const pow = (n: number): bigint => {
    let r = BigInt(1);
    for (let i = 0; i < n; i++) r = r * TEN;
    return r;
  };
  const microUnits = BigInt(whole) * pow(PRECISION) + BigInt(fracPadded);
  return microUnits * pow(Math.max(0, decimals - PRECISION));
}
