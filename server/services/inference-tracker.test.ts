import { describe, expect, it, vi } from "vitest";

const {
  createRevenueEventMock,
  getBalancesMock,
  getInferenceStatsMock,
  getRevenueStatsMock,
  logInferenceMock,
} = vi.hoisted(() => {
  return {
    createRevenueEventMock: vi.fn(),
    getBalancesMock: vi.fn(),
    getInferenceStatsMock: vi.fn(),
    getRevenueStatsMock: vi.fn(),
    logInferenceMock: vi.fn(),
  };
});

vi.mock("../storage", () => ({
  storage: {
    createRevenueEvent: createRevenueEventMock,
    getInferenceStats: getInferenceStatsMock,
    getRevenueStats: getRevenueStatsMock,
    logInference: logInferenceMock,
  },
}));

vi.mock("./system-health", () => ({
  markDisabled: vi.fn(),
  scheduleDriver: vi.fn(),
}));

vi.mock("./bankr", () => ({
  getBalances: getBalancesMock,
  isConfigured: () => true,
}));

import { getEconomicsSummary, pollBankrBalanceForRevenue, startRevenuePolling } from "./inference-tracker";

describe("Bankr balance monitoring", () => {
  it("does not call Bankr and preserves recorded economics", async () => {
    getRevenueStatsMock.mockResolvedValue({ totalRevenueUsd: 12, eventCount: 2 });
    getInferenceStatsMock.mockResolvedValue({ totalCostUsd: 3, callCount: 4 });

    startRevenuePolling();
    await expect(pollBankrBalanceForRevenue()).resolves.toBeUndefined();
    const summary = await getEconomicsSummary();

    expect(getBalancesMock).not.toHaveBeenCalled();
    expect(summary).toMatchObject({
      totalRevenueUsd: 12,
      totalCostUsd: 3,
      revenueEventCount: 2,
      inferenceCallCount: 4,
      bankrWalletBalanceEth: null,
      bankrWalletBalanceUsd: null,
    });
  });
});
