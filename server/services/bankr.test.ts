import { afterEach, describe, expect, it, vi } from "vitest";
import { BankrApiError, getBalances } from "./bankr";

describe("Bankr balance client", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses Bankr's plural chains filter", async () => {
    vi.stubEnv("BANKR_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      address: "0xabc",
      balances: { base: { nativeBalance: "1.25" } },
      nfts: [],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getBalances("base");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.bankr.bot/agent/balances?chains=base",
      expect.objectContaining({
        headers: expect.objectContaining({ "X-API-Key": "test-key" }),
      }),
    );
    expect(result.balances.base?.nativeBalance).toBe("1.25");
  });

  it("exposes the provider status for unavailable endpoints", async () => {
    vi.stubEnv("BANKR_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("missing", { status: 404 })));

    await expect(getBalances("base")).rejects.toMatchObject<Partial<BankrApiError>>({
      name: "BankrApiError",
      status: 404,
    });
  });
});