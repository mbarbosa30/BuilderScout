import { db } from "../db";
import { builders, builderEmailLog, notifDigestRuns, builderMarketStats, builderSnapshots, scoutDailyRewardEntries } from "@shared/schema";
import { users } from "@shared/models/auth";
import { eq, and, sql, desc, gte, lt } from "drizzle-orm";
import { sendBuilderAlert, sendBuilderDigest } from "./email";
import crypto from "crypto";

const log = (msg: string) => console.log(`[builder-notifications] ${msg}`);

// --- Env-configurable thresholds ---
const LOCK_THRESHOLD = parseFloat(process.env.NOTIF_LOCK_THRESHOLD ?? "500");
const SCORE_DELTA = parseFloat(process.env.NOTIF_SCORE_DELTA ?? "5");
const FEE_THRESHOLD = parseFloat(process.env.NOTIF_FEE_THRESHOLD ?? "50");
const LOCK_COOLDOWN_HOURS = 48;
const SCORE_COOLDOWN_HOURS = 72;
const FEE_COOLDOWN_HOURS = 48;
const MILESTONE_COOLDOWN_HOURS = 72;
const DIGEST_QUIET_DAYS = 5;

// --- Helpers ---

async function getBuilderEmailInfo(builderId: number): Promise<{
  email: string;
  name: string;
  unsubToken: string;
  userId: string;
} | null> {
  const [row] = await db
    .select({
      email: users.email,
      name: builders.displayName,
      unsubToken: builders.emailUnsubToken,
      enabled: builders.emailNotificationsEnabled,
      userId: users.id,
    })
    .from(users)
    .innerJoin(builders, eq(users.builderId, builders.id))
    .where(and(eq(builders.id, builderId), eq(users.emailVerified, true)));

  if (!row?.email || !row.enabled) return null;

  let token = row.unsubToken;
  if (!token) {
    token = crypto.randomBytes(24).toString("hex");
    await db.update(builders).set({ emailUnsubToken: token }).where(eq(builders.id, builderId));
  }
  return { email: row.email, name: row.name, unsubToken: token, userId: row.userId };
}

async function getLastSentAt(builderId: number, type?: string): Promise<Date | null> {
  const conditions = type
    ? and(eq(builderEmailLog.builderId, builderId), eq(builderEmailLog.type, type))
    : eq(builderEmailLog.builderId, builderId);
  const [row] = await db
    .select({ sentAt: builderEmailLog.sentAt })
    .from(builderEmailLog)
    .where(conditions)
    .orderBy(desc(builderEmailLog.sentAt))
    .limit(1);
  return row?.sentAt ?? null;
}

async function checkCooldown(builderId: number, type: string, cooldownHours: number): Promise<boolean> {
  const last = await getLastSentAt(builderId, type);
  if (!last) return true;
  return (Date.now() - last.getTime()) / (1000 * 60 * 60) >= cooldownHours;
}

async function checkDailyLimit(builderId: number): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(builderEmailLog)
    .where(and(eq(builderEmailLog.builderId, builderId), gte(builderEmailLog.sentAt, since)));
  return (row?.count ?? 0) === 0;
}

async function logEmail(builderId: number, userId: string | null, type: string, subject: string, previewText?: string): Promise<void> {
  await db.insert(builderEmailLog).values({ builderId, userId, type, subject, previewText: previewText ?? null });
}

function unsubUrl(token: string): string {
  const base = process.env.APP_URL ?? "https://builderscout.ai";
  return `${base}/api/builder/notifications/unsubscribe?token=${token}`;
}

// --- Real-time alerts ---

export async function sendLockAlert(builderId: number, amount: number, lockerName?: string): Promise<void> {
  if (amount < LOCK_THRESHOLD) return;
  try {
    const ok = await checkCooldown(builderId, "realtime_lock", LOCK_COOLDOWN_HOURS) && await checkDailyLimit(builderId);
    if (!ok) return;
    const info = await getBuilderEmailInfo(builderId);
    if (!info) return;

    const subject = `${amount.toLocaleString()} SCOUT locked on you`;
    const previewText = `${lockerName ?? "Someone"} just locked ${amount.toLocaleString()} SCOUT on your builder profile.`;
    await sendBuilderAlert(info.email, info.name, "lock", { amount, lockerName: lockerName ?? "A backer" }, unsubUrl(info.unsubToken));
    await logEmail(builderId, info.userId, "realtime_lock", subject, previewText);
    log(`Lock alert sent → builder ${builderId} (${amount} SCOUT)`);
  } catch (err) {
    log(`Lock alert error for builder ${builderId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function sendScoreAlert(builderId: number, oldScore: number, newScore: number): Promise<void> {
  const delta = newScore - oldScore;
  if (delta < SCORE_DELTA) return;
  try {
    const ok = await checkCooldown(builderId, "realtime_score", SCORE_COOLDOWN_HOURS) && await checkDailyLimit(builderId);
    if (!ok) return;
    const info = await getBuilderEmailInfo(builderId);
    if (!info) return;

    const subject = `Your BQI score jumped +${delta} points`;
    const previewText = `Your Builder Quality Index rose from ${oldScore} to ${newScore}.`;
    await sendBuilderAlert(info.email, info.name, "score", { oldScore, newScore, delta }, unsubUrl(info.unsubToken));
    await logEmail(builderId, info.userId, "realtime_score", subject, previewText);
    log(`Score alert sent → builder ${builderId} (${oldScore}→${newScore})`);
  } catch (err) {
    log(`Score alert error for builder ${builderId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function sendFeeAlert(builderId: number, feeAmount: number): Promise<void> {
  if (feeAmount < FEE_THRESHOLD) return;
  try {
    const ok = await checkCooldown(builderId, "realtime_fee", FEE_COOLDOWN_HOURS) && await checkDailyLimit(builderId);
    if (!ok) return;
    const info = await getBuilderEmailInfo(builderId);
    if (!info) return;

    const subject = `You earned ${feeAmount.toLocaleString()} SCOUT in fees`;
    const previewText = `Your builder fee earnings: ${feeAmount.toLocaleString()} SCOUT from trading activity.`;
    await sendBuilderAlert(info.email, info.name, "fee", { feeAmount }, unsubUrl(info.unsubToken));
    await logEmail(builderId, info.userId, "realtime_fee", subject, previewText);
    log(`Fee alert sent → builder ${builderId} (${feeAmount} SCOUT)`);
  } catch (err) {
    log(`Fee alert error for builder ${builderId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function sendMilestoneAlert(builderId: number, milestone: string, value?: number): Promise<void> {
  try {
    const ok = await checkCooldown(builderId, "realtime_milestone", MILESTONE_COOLDOWN_HOURS) && await checkDailyLimit(builderId);
    if (!ok) return;
    const info = await getBuilderEmailInfo(builderId);
    if (!info) return;

    const subject = `Milestone reached: ${milestone}`;
    const previewText = `Congratulations! You've reached a new milestone on BuilderScout.`;
    await sendBuilderAlert(info.email, info.name, "milestone", { milestone, value }, unsubUrl(info.unsubToken));
    await logEmail(builderId, info.userId, "realtime_milestone", subject, previewText);
    log(`Milestone alert sent → builder ${builderId} (${milestone})`);
  } catch (err) {
    log(`Milestone alert error for builder ${builderId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// --- Digest job ---

interface DigestSignal {
  type: "lock" | "score" | "fee" | "rank" | "general";
  subject: string;
  details: Record<string, unknown>;
  previewText: string;
}

async function pickDigestSignal(
  builderId: number,
  score: number,
  bqiScore: number,
  archetype: string,
  totalScoutLocked: number,
): Promise<DigestSignal> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  // --- Candidate signals ---

  // 1. Largest recent lock (from email log entries of type realtime_lock in last 30d)
  const [largestLockLog] = await db
    .select({ subject: builderEmailLog.subject, sentAt: builderEmailLog.sentAt })
    .from(builderEmailLog)
    .where(and(eq(builderEmailLog.builderId, builderId), eq(builderEmailLog.type, "realtime_lock"), gte(builderEmailLog.sentAt, since)))
    .orderBy(desc(builderEmailLog.sentAt))
    .limit(1);

  // 2. Recent fee earned (from realtime_fee log)
  const [recentFeeLog] = await db
    .select({ subject: builderEmailLog.subject, sentAt: builderEmailLog.sentAt })
    .from(builderEmailLog)
    .where(and(eq(builderEmailLog.builderId, builderId), eq(builderEmailLog.type, "realtime_fee"), gte(builderEmailLog.sentAt, since)))
    .orderBy(desc(builderEmailLog.sentAt))
    .limit(1);

  // 3. Score trend — compare two latest snapshots
  const snapshots = await db
    .select({ bqiScore: builderSnapshots.bqiScore, snapshotAt: builderSnapshots.snapshotAt })
    .from(builderSnapshots)
    .where(eq(builderSnapshots.builderId, builderId))
    .orderBy(desc(builderSnapshots.snapshotAt))
    .limit(2);
  const scoreTrend = snapshots.length === 2 && snapshots[0].bqiScore != null && snapshots[1].bqiScore != null
    ? (snapshots[0].bqiScore - snapshots[1].bqiScore)
    : 0;

  // 4. Most recent daily reward
  const [latestReward] = await db
    .select({ scoutAmount: scoutDailyRewardEntries.scoutAmount, processedAt: scoutDailyRewardEntries.processedAt })
    .from(scoutDailyRewardEntries)
    .where(and(eq(scoutDailyRewardEntries.builderId, builderId), eq(scoutDailyRewardEntries.status, "completed")))
    .orderBy(desc(scoutDailyRewardEntries.processedAt))
    .limit(1);

  // 5. Leaderboard rank
  const [rankRow] = await db.execute(sql`
    SELECT count(*)::int AS rank FROM builders WHERE score > ${score} AND score IS NOT NULL
  `).then((r: any) => (r.rows ?? r) as any[]);
  const rank = (rankRow?.rank ?? 0) + 1;

  // --- Priority selection ---

  // Highest priority: recent daily reward (direct value received)
  if (latestReward?.scoutAmount && latestReward.scoutAmount >= 10) {
    const amt = Math.round(latestReward.scoutAmount * 100) / 100;
    return {
      type: "fee",
      subject: `You earned ${amt.toLocaleString()} SCOUT in daily rewards`,
      details: { scoutAmount: amt, score, bqiScore, archetype, totalScoutLocked },
      previewText: `Your daily SCOUT reward: ${amt.toLocaleString()} SCOUT distributed to your wallet.`,
    };
  }

  // Positive score trend (≥3 points)
  if (scoreTrend >= 3) {
    return {
      type: "score",
      subject: `Your BQI score is trending up (+${scoreTrend} pts)`,
      details: { score, bqiScore, archetype, totalScoutLocked, scoreTrend },
      previewText: `Your Builder Quality Index rose +${scoreTrend} points since your last snapshot.`,
    };
  }

  // Significant locked SCOUT (at least 500 and no recent lock alert sent)
  if (totalScoutLocked >= 500 && !largestLockLog) {
    return {
      type: "lock",
      subject: `You have ${totalScoutLocked.toLocaleString()} SCOUT locked on you`,
      details: { totalScoutLocked, score, bqiScore, archetype },
      previewText: `${totalScoutLocked.toLocaleString()} SCOUT is backing your builder profile.`,
    };
  }

  // Top-20 rank
  if (rank <= 20) {
    return {
      type: "rank",
      subject: `You're ranked #${rank} on BuilderScout`,
      details: { rank, score, bqiScore, archetype, totalScoutLocked },
      previewText: `Your builder profile is in the top ${rank} on the leaderboard.`,
    };
  }

  // Good BQI score
  if (bqiScore >= 50) {
    return {
      type: "score",
      subject: `Your BQI score is ${bqiScore} — keep building`,
      details: { score, bqiScore, archetype, totalScoutLocked },
      previewText: `You have a BQI of ${bqiScore} and are classified as ${archetype}.`,
    };
  }

  return {
    type: "general",
    subject: `Your BuilderScout weekly summary`,
    details: { score, bqiScore, archetype, totalScoutLocked },
    previewText: `Score: ${score} · BQI: ${bqiScore} · ${totalScoutLocked.toLocaleString()} SCOUT locked`,
  };
}

export async function runDigestJob(): Promise<{ sent: number; skipped: number }> {
  log("Running daily digest job...");
  const cutoff = new Date(Date.now() - DIGEST_QUIET_DAYS * 24 * 60 * 60 * 1000);
  // Rolling 24h window — consistent with realtime alert checkDailyLimit
  const rolling24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const eligible = await db
    .select({
      builderId: builders.id,
      displayName: builders.displayName,
      score: builders.score,
      bqiScore: builders.bqiScore,
      archetype: builders.archetype,
      userId: users.id,
      email: users.email,
      unsubToken: builders.emailUnsubToken,
    })
    .from(builders)
    .innerJoin(users, eq(users.builderId, builders.id))
    .where(and(eq(users.emailVerified, true), eq(builders.emailNotificationsEnabled, true)));

  let sent = 0;
  let skipped = 0;

  for (const row of eligible) {
    try {
      if (!row.email) { skipped++; continue; }
      // Skip if already received any email in the last 24h (rolling window)
      const [recentRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(builderEmailLog)
        .where(and(eq(builderEmailLog.builderId, row.builderId), gte(builderEmailLog.sentAt, rolling24h)));
      if ((recentRow?.count ?? 0) > 0) { skipped++; continue; }

      // Skip if received any email within quiet period
      const lastSent = await getLastSentAt(row.builderId);
      if (lastSent && lastSent > cutoff) { skipped++; continue; }

      // Get market stats for locked amount
      const [marketRow] = await db
        .select({ totalScoutLocked: builderMarketStats.totalScoutLocked })
        .from(builderMarketStats)
        .where(eq(builderMarketStats.builderId, row.builderId));
      const totalScoutLocked = marketRow?.totalScoutLocked ?? 0;

      // Ensure unsubscribe token exists
      let unsubToken = row.unsubToken;
      if (!unsubToken) {
        unsubToken = crypto.randomBytes(24).toString("hex");
        await db.update(builders).set({ emailUnsubToken: unsubToken }).where(eq(builders.id, row.builderId));
      }

      const signal = await pickDigestSignal(
        row.builderId,
        row.score ?? 0,
        row.bqiScore ?? 0,
        row.archetype ?? "Emerging",
        totalScoutLocked,
      );

      const stats = {
        score: row.score ?? 0,
        bqiScore: row.bqiScore ?? 0,
        archetype: row.archetype ?? "Emerging",
        totalScoutLocked,
        rank: signal.type === "rank" ? (signal.details.rank as number) : undefined,
      };

      await sendBuilderDigest(row.email, row.displayName, stats, unsubUrl(unsubToken), signal);
      await logEmail(row.builderId, row.userId, "digest", signal.subject, signal.previewText);
      sent++;
    } catch (err) {
      log(`Digest error for builder ${row.builderId}: ${err instanceof Error ? err.message : String(err)}`);
      skipped++;
    }
  }

  // Persist run record
  await db.insert(notifDigestRuns).values({ sent, skipped });
  log(`Digest complete — sent: ${sent}, skipped: ${skipped}`);
  return { sent, skipped };
}

// --- Scheduler ---

let schedulerStarted = false;

export function startNotificationsScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  const digestHourUtc = parseInt(process.env.NOTIF_DIGEST_HOUR_UTC ?? "9", 10);

  function scheduleNext(): void {
    const now = new Date();
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), digestHourUtc, 0, 0, 0));
    if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
    const ms = next.getTime() - now.getTime();
    log(`Next digest scheduled in ${Math.round(ms / 60000)} min (UTC ${digestHourUtc}:00)`);
    setTimeout(() => {
      runDigestJob().catch(err => log(`Digest job error: ${err instanceof Error ? err.message : String(err)}`));
      scheduleNext();
    }, ms);
  }

  scheduleNext();
  log("Notifications scheduler started");
}
