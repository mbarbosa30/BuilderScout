import { describe, expect, it, vi } from "vitest";

const {
  createRevenueEventMock,
  getBalancesMock,
  getInferenceStatsMock,
  getRevenueStatsMock,
  logInferenceMock,
  markDisabledMock,
  MockBankrApiError,
} = vi.hoisted(() => {
  class MockBankrApiError extends Error {
    constructor(public readonly status: number) {
      super(`Bankr API request failed (${status})`);
    }
  }

  return {
    createRevenueEventMock: vi.fn(),
    getBalancesMock: vi.fn(),
    getInferenceStatsMock: vi.fn(),
    getRevenueStatsMock: vi.fn(),
    logInferenceMock: vi.fn(),
    markDisabledMock: vi.fn(),
    MockBankrApiError,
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
  markDisabled: markDisabledMock,
  scheduleDriver: vi.fn(),
}));

vi.mock("./bankr", () => ({
  BankrApiError: MockBankrApiError,
  getBalances: getBalancesMock,
  isConfigured: () => true,
}));

import { getEconomicsSummary, pollBankrBalanceForRevenue } from "./inference-tracker";

describe("Bankr balance polling", () => {
  it("pauses after an unauthorized response and preserves recorded economics", async () => {
    getBalancesMock.mockRejectedValue(new MockBankrApiError(401));
    getRevenueStatsMock.mockResolvedValue({ totalRevenueUsd: 12, eventCount: 2 });
    getInferenceStatsMock.mockResolvedValue({ totalCostUsd: 3, callCount: 4 });

    await expect(pollBankrBalanceForRevenue()).resolves.toBeUndefined();
    const summary = await getEconomicsSummary();

    expect(markDisabledMock).toHaveBeenCalledTimes(1);
    expect(markDisabledMock).toHaveBeenCalledWith(
      "inference-tracker",
      expect.stringContaining("HTTP 401"),
    );
    expect(getBalancesMock).toHaveBeenCalledTimes(1);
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
