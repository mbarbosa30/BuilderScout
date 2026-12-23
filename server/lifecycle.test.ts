import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("lifecycle", () => {
  let lifecycle: typeof import("./lifecycle");
  beforeEach(async () => {
    vi.resetModules();
    lifecycle = await import("./lifecycle");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("runs background jobs unless they are explicitly off", () => {
    vi.stubEnv("BACKGROUND_JOBS", "");
    expect(lifecycle.backgroundJobsEnabled()).toBe(true);
    vi.stubEnv("BACKGROUND_JOBS", " OFF ");
    expect(lifecycle.backgroundJobsEnabled()).toBe(false);
  });

  it("waits for a running job, including one that fails", async () => {
    let fail!: (error: Error) => void;
    const job = lifecycle.trackJob(() => new Promise<void>((_, reject) => { fail = reject; })).catch(() => "failed");
    const drained = lifecycle.drainJobs(1000, 5);
    expect(lifecycle.isShuttingDown()).toBe(true);
    fail(new Error("boom"));
    expect(await job).toBe("failed");
    expect(await drained).toBe(true);
  });

  it("gives up at the deadline", async () => {
    void lifecycle.trackJob(() => new Promise<void>(() => {}));
    expect(await lifecycle.drainJobs(20, 5)).toBe(false);
  });
});
