import { db } from "../db";
import { builders, builderEmailLog } from "@shared/schema";
import { users } from "@shared/models/auth";
import { eq, and, sql, desc, gte } from "drizzle-orm";
import { sendBuilderAlert, sendBuilderDigest } from "./email";
import crypto from "crypto";

const log = (msg: string) => console.log(`[builder-notifications] ${msg}`);

const LOCK_THRESHOLD = 500;
const SCORE_JUMP_THRESHOLD = 5;
const LOCK_COOLDOWN_HOURS = 48;
const SCORE_COOLDOWN_HOURS = 72;
const DIGEST_QUIET_DAYS = 5;

async function getBuilderEmail(builderId: number): Promise<{ email: string; name: string; unsubToken: string } | null> {
  const [row] = await db
    .select({ email: users.email, name: builders.displayName, unsubToken: builders.emailUnsubToken, enabled: builders.emailNotificationsEnabled })
    .from(users)
    .innerJoin(builders, eq(users.builderId, builders.id))
    .where(and(eq(builders.id, builderId), eq(users.emailVerified, true)));

  if (!row?.email || !row.enabled) return null;

  if (!row.unsubToken) {
    const token = crypto.randomBytes(24).toString("hex");
    await db.update(builders).set({ emailUnsubToken: token }).where(eq(builders.id, builderId));
    return { email: row.email, name: row.name, unsubToken: token };
  }
  return { email: row.email, name: row.name, unsubToken: row.unsubToken };
}

async function getLastSentAt(builderId: number, type?: string): Promise<Date | null> {
  const conditions = type
    ? and(eq(builderEmailLog.builderId, builderId), eq(builderEmailLog.type, type))
    : eq(builderEmailLog.builderId, builderId);
  const [row] = await db.select({ sentAt: builderEmailLog.sentAt }).from(builderEmailLog).where(conditions).orderBy(desc(builderEmailLog.sentAt)).limit(1);
  return row?.sentAt ?? null;
}

async function checkCooldown(builderId: number, type: string, cooldownHours: number): Promise<boolean> {
  const last = await getLastSentAt(builderId, type);
  if (!last) return true;
  const elapsed = (Date.now() - last.getTime()) / (1000 * 60 * 60);
  return elapsed >= cooldownHours;
}

async function checkDailyLimit(builderId: number): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(builderEmailLog)
    .where(and(eq(builderEmailLog.builderId, builderId), gte(builderEmailLog.sentAt, since)));
  return (row?.count ?? 0) === 0;
}

async function logEmail(builderId: number, type: string, subject: string, previewText?: string): Promise<void> {
  await db.insert(builderEmailLog).values({ builderId, type, subject, previewText: previewText ?? null });
}

function unsubUrl(token: string): string {
  const base = process.env.APP_URL ?? "https://builderscout.ai";
  return `${base}/api/builder/notifications/unsubscribe?token=${token}`;
}

export async function sendLockAlert(builderId: number, amount: number, lockerName?: string): Promise<void> {
  if (amount < LOCK_THRESHOLD) return;
  try {
    const allowed = await checkCooldown(builderId, "realtime_lock", LOCK_COOLDOWN_HOURS) && await checkDailyLimit(builderId);
    if (!allowed) return;
    const info = await getBuilderEmail(builderId);
    if (!info) return;

    const subject = `${amount.toLocaleString()} SCOUT locked on you`;
    const previewText = `${lockerName ?? "Someone"} just locked ${amount.toLocaleString()} SCOUT on your builder profile.`;
    await sendBuilderAlert(info.email, info.name, "lock", { amount, lockerName: lockerName ?? "A backer" }, unsubUrl(info.unsubToken));
    await logEmail(builderId, "realtime_lock", subject, previewText);
    log(`Lock alert sent → builder ${builderId} (${amount} SCOUT)`);
  } catch (err) {
    log(`Lock alert error for builder ${builderId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function sendScoreAlert(builderId: number, oldScore: number, newScore: number): Promise<void> {
  const delta = newScore - oldScore;
  if (delta < SCORE_JUMP_THRESHOLD) return;
  try {
    const allowed = await checkCooldown(builderId, "realtime_score", SCORE_COOLDOWN_HOURS) && await checkDailyLimit(builderId);
    if (!allowed) return;
    const info = await getBuilderEmail(builderId);
    if (!info) return;

    const subject = `Your BQI score jumped +${delta} points`;
    const previewText = `Your Builder Quality Index rose from ${oldScore} to ${newScore}.`;
    await sendBuilderAlert(info.email, info.name, "score", { oldScore, newScore, delta }, unsubUrl(info.unsubToken));
    await logEmail(builderId, "realtime_score", subject, previewText);
    log(`Score alert sent → builder ${builderId} (${oldScore}→${newScore})`);
  } catch (err) {
    log(`Score alert error for builder ${builderId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function runDigestJob(): Promise<{ sent: number; skipped: number }> {
  log("Running daily digest job...");
  const cutoff = new Date(Date.now() - DIGEST_QUIET_DAYS * 24 * 60 * 60 * 1000);

  const eligible = await db
    .select({
      builderId: builders.id,
      displayName: builders.displayName,
      score: builders.score,
      bqiScore: builders.bqiScore,
      archetype: builders.archetype,
      totalScoutLocked: sql<number>`coalesce((select total_scout_locked from builder_market_stats where builder_id = ${builders.id} limit 1), 0)::int`,
    })
    .from(builders)
    .innerJoin(users, eq(users.builderId, builders.id))
    .where(and(eq(users.emailVerified, true), eq(builders.emailNotificationsEnabled, true)))
    .orderBy(desc(builders.score));

  let sent = 0;
  let skipped = 0;

  for (const row of eligible) {
    try {
      const lastSent = await getLastSentAt(row.builderId);
      if (lastSent && lastSent > cutoff) { skipped++; continue; }
      const allowed = await checkDailyLimit(row.builderId);
      if (!allowed) { skipped++; continue; }

      const [userRow] = await db.select({ email: users.email, unsubToken: builders.emailUnsubToken })
        .from(users)
        .innerJoin(builders, eq(users.builderId, builders.id))
        .where(eq(builders.id, row.builderId));
      if (!userRow?.email) { skipped++; continue; }

      let unsubToken = userRow.unsubToken;
      if (!unsubToken) {
        unsubToken = crypto.randomBytes(24).toString("hex");
        await db.update(builders).set({ emailUnsubToken: unsubToken }).where(eq(builders.id, row.builderId));
      }

      const subject = `Your BuilderScout weekly summary`;
      const stats = {
        score: row.score ?? 0,
        bqiScore: row.bqiScore ?? 0,
        archetype: row.archetype ?? "Emerging",
        totalScoutLocked: row.totalScoutLocked ?? 0,
      };
      await sendBuilderDigest(userRow.email, row.displayName, stats, unsubUrl(unsubToken));
      await logEmail(row.builderId, "digest", subject, `Score: ${stats.score} · BQI: ${stats.bqiScore} · ${stats.totalScoutLocked} SCOUT locked`);
      sent++;
    } catch (err) {
      log(`Digest error for builder ${row.builderId}: ${err instanceof Error ? err.message : String(err)}`);
      skipped++;
    }
  }

  log(`Digest complete — sent: ${sent}, skipped: ${skipped}`);
  return { sent, skipped };
}

let schedulerStarted = false;

export function startNotificationsScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  const digestHourUtc = parseInt(process.env.NOTIF_DIGEST_HOUR_UTC ?? "9");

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
