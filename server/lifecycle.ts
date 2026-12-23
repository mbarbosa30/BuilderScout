/**
 * Background work gate and graceful shutdown.
 *
 * BACKGROUND_JOBS=off starts the web app without any scheduler. It is used by
 * the Cloudflare preview, so a second copy of the app can never pay out,
 * credit deposits or email people while the original is still live.
 */
let shuttingDown = false;
let active = 0;

export function backgroundJobsEnabled(): boolean {
  return (process.env.BACKGROUND_JOBS || "on").trim().toLowerCase() !== "off";
}

export function isShuttingDown(): boolean {
  return shuttingDown;
}

/** Count a job as in progress so shutdown waits for it. */
export async function trackJob<T>(job: () => Promise<T>): Promise<T> {
  active += 1;
  try {
    return await job();
  } finally {
    active -= 1;
  }
}

/** Refuse new jobs, then wait for running ones. Returns false on timeout. */
export async function drainJobs(timeoutMs: number, pollMs = 100): Promise<boolean> {
  shuttingDown = true;
  const deadline = Date.now() + timeoutMs;
  while (active > 0) {
    if (Date.now() >= deadline) return false;
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
  return true;
}
