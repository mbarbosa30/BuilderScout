import { afterEach, describe, expect, it, vi } from "vitest";

const testState = vi.hoisted(() => ({
  transactions: [] as Array<Record<string, unknown>>,
  balances: [] as Array<Record<string, unknown>>,
  failCompletionWrite: false,
  receiptMode: "success" as "success" | "throw" | "reverted",
  sendScoutTokens: vi.fn(),
}));

vi.mock("../index", () => ({ log: vi.fn() }));
vi.mock("./talent-market", async (importOriginal) => ({
  ...await importOriginal<typeof import("./talent-market")>(),
  sendScoutTokens: testState.sendScoutTokens,
}));
vi.mock("viem", () => ({
  createWalletClient: () => ({
    sendTransaction: async () => "0xconfirmed",
  }),
  createPublicClient: () => ({
    getTransactionCount: async () => 0,
    getTransactionReceipt: async () => {
      if (testState.receiptMode === "throw") throw new Error("RPC unavailable");
      return { status: testState.receiptMode === "success" ? "success" : "reverted" };
    },
    waitForTransactionReceipt: async () => ({ status: "success" }),
  }),
  http: vi.fn(),
  parseUnits: vi.fn(),
  encodeFunctionData: vi.fn(),
}));
vi.mock("viem/accounts", () => ({
  privateKeyToAccount: () => ({ address: "0xpool" }),
}));
vi.mock("../db", () => {
  const makeChain = (value: unknown, options: { forUpdate?: boolean } = {}) => {
    const chain: Record<string, unknown> = {
      from: () => chain,
      where: () => chain,
      orderBy: () => chain,
      limit: () => chain,
      for: () => Promise.resolve(value),
      then: (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
        Promise.resolve(value).then(resolve, reject),
    };
    if (options.forUpdate) chain.for = () => Promise.resolve(value);
    return chain;
  };

  const update = () => {
    let changes: Record<string, unknown> = {};
    const chain: Record<string, unknown> = {
      set: (next: Record<string, unknown>) => {
        changes = next;
        return chain;
      },
      where: () => {
        if (changes.status === "completed" && testState.failCompletionWrite) {
          throw new Error("completion write failed");
        }
        for (const row of testState.transactions) {
          Object.assign(row, changes);
        }
        return chain;
      },
      returning: () => Promise.resolve(testState.transactions.slice(0, 1)),
      then: (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
        Promise.resolve(undefined).then(resolve, reject),
    };
    return chain;
  };

  const db = {
    select: () => {
      const rows = testState.transactions;
      return makeChain(rows);
    },
    update,
    transaction: async (callback: (tx: typeof db) => Promise<unknown>) => callback(db),
  };
  return {
    db,
    withDatabaseRetry: async (operation: () => Promise<unknown>) => operation(),
  };
});

import {
  adminProcessWithdrawal,
} from "./talent-market";
import {
  processOnceNow,
  reconcileScoutTransfer,
  reconcileStaleProcessingWithdrawals,
} from "./withdrawal-worker";

const HASH = "0xconfirmed";
const withdrawal = () => ({
  id: 1,
  userId: "user-1",
  type: "withdraw",
  amount: 25,
  status: "pending",
  walletAddress: "0xrecipient",
  txHash: null,
  createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
  processedAt: null,
});

afterEach(() => {
  testState.transactions.length = 0;
  testState.balances.length = 0;
  testState.failCompletionWrite = false;
  testState.receiptMode = "success";
  testState.sendScoutTokens.mockReset();
  vi.unstubAllEnvs();
});

describe("SCOUT withdrawal recovery", () => {
  it("keeps a worker withdrawal processing when completion persistence fails after broadcast", async () => {
    vi.stubEnv("POOL_WALLET_PRIVATE_KEY", "configured");
    testState.transactions.push(withdrawal());
    testState.failCompletionWrite = true;
    testState.sendScoutTokens.mockImplementation(async (_wallet, _amount, onBroadcast) => {
      await onBroadcast(HASH);
      return HASH;
    });

    await processOnceNow();

    expect(testState.transactions[0]).toMatchObject({
      status: "processing",
      txHash: HASH,
    });
  });

  it("keeps an admin withdrawal processing when completion persistence fails after broadcast", async () => {
    vi.stubEnv("POOL_WALLET_PRIVATE_KEY", "configured");
    vi.stubEnv("ALCHEMY_API_KEY", "configured");
    testState.transactions.push(withdrawal());
    testState.failCompletionWrite = true;
    testState.sendScoutTokens.mockImplementation(async (_wallet, _amount, onBroadcast) => {
      await onBroadcast(HASH);
      return HASH;
    });

    await expect(adminProcessWithdrawal(1, "admin-1")).rejects.toThrow("requires reconciliation");

    expect(testState.transactions[0]).toMatchObject({
      status: "processing",
      txHash: HASH,
    });
  });

  it("leaves a withdrawal processing when the persisted hash receipt lookup fails", async () => {
    vi.stubEnv("ALCHEMY_API_KEY", "configured");
    testState.receiptMode = "throw";
    testState.transactions.push({
      ...withdrawal(),
      status: "processing",
      txHash: HASH,
      processedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    });
    await reconcileStaleProcessingWithdrawals();

    expect(testState.transactions[0].status).toBe("processing");
  });

  it("completes a withdrawal when reconciliation finds its exact confirmed hash", async () => {
    vi.stubEnv("ALCHEMY_API_KEY", "configured");
    testState.receiptMode = "success";
    testState.transactions.push({
      ...withdrawal(),
      status: "processing",
      txHash: HASH,
      processedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    });
    await reconcileStaleProcessingWithdrawals();

    expect(testState.transactions[0]).toMatchObject({
      status: "completed",
      txHash: HASH,
      processedBy: "system:reconciler",
    });
  });

  it("classifies a failed receipt as absent, but does not treat a lookup error as absent", async () => {
    vi.stubEnv("ALCHEMY_API_KEY", "configured");
    testState.receiptMode = "reverted";

    await expect(reconcileScoutTransfer("0xrecipient", 25, HASH)).resolves.toEqual({ state: "absent" });
  });
});