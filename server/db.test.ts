import { describe, expect, it, vi } from "vitest";
import { isDatabaseTransactionTimeout, isTransientDatabaseError, withDatabaseRetry } from "./db";

describe("database retry helpers", () => {
  it("recognizes terminated connection errors", () => {
    expect(isTransientDatabaseError(new Error("Connection terminated unexpectedly"))).toBe(true);
    expect(isTransientDatabaseError(new Error("invalid input syntax"))).toBe(false);
  });

  it("recognizes database errors wrapped by Drizzle", () => {
    const postgresError = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
    const wrapped = Object.assign(new Error("Failed query: rollback"), { cause: postgresError });

    expect(isTransientDatabaseError(wrapped)).toBe(true);
    expect(isDatabaseTransactionTimeout(wrapped)).toBe(true);
  });

  it("retries PostgreSQL proxy authentication-handshake timeouts but not other protocol errors", () => {
    expect(isTransientDatabaseError(Object.assign(new Error("Authentication timed out"), { code: "08P01" }))).toBe(true);
    expect(isTransientDatabaseError(Object.assign(new Error("invalid protocol message"), { code: "08P01" }))).toBe(false);
  });

  it("retries a transient operation and returns its later result", async () => {
    const operation = vi.fn()
      .mockRejectedValueOnce(new Error("Connection terminated due to connection timeout"))
      .mockResolvedValueOnce("recovered");

    await expect(withDatabaseRetry(operation, { attempts: 2, baseDelayMs: 0 })).resolves.toBe("recovered");
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it("does not retry a non-transient database error", async () => {
    const operation = vi.fn().mockRejectedValue(new Error("invalid input syntax"));

    await expect(withDatabaseRetry(operation, { attempts: 3, baseDelayMs: 0 })).rejects.toThrow("invalid input syntax");
    expect(operation).toHaveBeenCalledTimes(1);
  });
});