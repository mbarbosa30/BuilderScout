import pg from "pg";

const MIN_SCORE_RATIO = 0.01;

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function jitter(base: number, factor: number): number {
  return base * (1 + (Math.random() - 0.5) * factor);
}

function pickRandom<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, arr.length));
}

async function main() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  const buildersResult = await pool.query(
    "SELECT id, display_name, score FROM builders WHERE builder_code IS NOT NULL ORDER BY score DESC NULLS LAST"
  );
  const builders = buildersResult.rows;

  if (builders.length === 0) {
    console.log("No builders with builder codes found. Assign builder codes first, then re-run.");
    await pool.end();
    return;
  }

  const usersResult = await pool.query("SELECT id FROM users LIMIT 20");
  const userIds: string[] = usersResult.rows.map((r: { id: string }) => r.id);

  console.log(`Found ${builders.length} builders with codes and ${userIds.length} users. Seeding global pool market data...`);

  const totalSystemScout = 500_000;

  const rawWeights = builders.map((b: { score: number | null }) =>
    Math.max(1, b.score ?? 0)
  );
  const weightSum = rawWeights.reduce((a: number, b: number) => a + b, 0);
  const normalizedWeights = rawWeights.map((w: number) => w / weightSum);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query("DELETE FROM market_score_history");
    await client.query("DELETE FROM market_positions");
    await client.query("DELETE FROM market_transactions");
    await client.query("DELETE FROM builder_market_stats");
    console.log("Cleared existing market data.");

    const statsEntries: Array<{
      builderId: number;
      displayName: string;
      normalizedScore: number;
      scoutLocked: number;
      convictionUnits: number;
      sharePrice: number;
      backers: number;
    }> = [];

    for (let i = 0; i < builders.length; i++) {
      const builder = builders[i];
      const normalizedScore = normalizedWeights[i] * 100;
      const scoreRatio = Math.max(MIN_SCORE_RATIO, normalizedScore / 100);
      const baseScout = totalSystemScout * normalizedWeights[i];
      const scoutLocked = Math.max(1, Math.round(jitter(baseScout, 0.4)));
      const convictionUnits = round4(scoutLocked / scoreRatio);
      const sharePrice = round4(scoutLocked / convictionUnits);
      const backers = Math.max(1, Math.round(jitter(Math.sqrt(scoutLocked / 10), 0.5)));

      statsEntries.push({
        builderId: builder.id,
        displayName: builder.display_name,
        normalizedScore: round4(normalizedScore),
        scoutLocked,
        convictionUnits,
        sharePrice,
        backers,
      });
    }

    const totalLocked = statsEntries.reduce((s, e) => s + e.scoutLocked, 0);

    for (const entry of statsEntries) {
      await client.query(
        `INSERT INTO builder_market_stats (builder_id, total_scout_locked, total_shares, share_price, normalized_score, backers_count, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (builder_id) DO UPDATE SET
           total_scout_locked = $2, total_shares = $3, share_price = $4,
           normalized_score = $5, backers_count = $6, updated_at = NOW()`,
        [entry.builderId, entry.scoutLocked, entry.convictionUnits, entry.sharePrice, entry.normalizedScore, entry.backers]
      );

      const days = 7;
      for (let d = days; d >= 0; d--) {
        const dayFactor = 1 + (Math.random() - 0.5) * 0.3;
        const histLocked = Math.round(entry.scoutLocked * dayFactor * (0.6 + 0.4 * (1 - d / days)));
        const histPrice = Math.round(entry.sharePrice * dayFactor * 1000) / 1000;
        const histScore = entry.normalizedScore * dayFactor;
        const histBackers = Math.max(1, Math.round(entry.backers * (0.7 + 0.3 * (1 - d / days))));

        await client.query(
          `INSERT INTO market_score_history (builder_id, normalized_score, share_price, total_scout_locked, backers_count, recorded_at)
           VALUES ($1, $2, $3, $4, $5, NOW() - make_interval(days => $6))`,
          [entry.builderId, histScore, histPrice, histLocked, histBackers, d]
        );
      }
    }

    let positionsCreated = 0;
    const builderRemainingUnits = new Map<number, number>();
    for (const entry of statsEntries) {
      builderRemainingUnits.set(entry.builderId, entry.convictionUnits);
    }

    if (userIds.length > 0 && statsEntries.length > 0) {
      for (const userId of userIds) {
        const backed = pickRandom(statsEntries, Math.floor(Math.random() * Math.min(5, statsEntries.length)) + 1);
        for (const builder of backed) {
          const remaining = builderRemainingUnits.get(builder.builderId) ?? 0;
          if (remaining < 1) continue;
          const unitFraction = 0.02 + Math.random() * 0.08;
          const posUnits = Math.max(1, Math.round(Math.min(builder.convictionUnits * unitFraction, remaining)));
          builderRemainingUnits.set(builder.builderId, remaining - posUnits);
          const scoutAmount = Math.round(posUnits * builder.sharePrice);
          const entryPrice = Math.round(builder.sharePrice * (0.85 + Math.random() * 0.2) * 1000) / 1000;
          const daysAgo = Math.floor(Math.random() * 7);

          await client.query(
            `INSERT INTO market_positions (user_id, builder_id, shares, total_scout_locked, avg_entry_price, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, NOW() - make_interval(days => $6), NOW())
             ON CONFLICT (user_id, builder_id) DO UPDATE SET
               shares = market_positions.shares + $3,
               total_scout_locked = market_positions.total_scout_locked + $4,
               updated_at = NOW()`,
            [userId, builder.builderId, posUnits, scoutAmount, entryPrice, daysAgo]
          );
          positionsCreated++;
        }
      }
    }

    const SYSTEM_POOL_USER = "system_pool_reserve";
    for (const entry of statsEntries) {
      const remainder = builderRemainingUnits.get(entry.builderId) ?? 0;
      if (remainder >= 1) {
        const remainUnits = Math.round(remainder);
        const scoutAmount = Math.round(remainUnits * entry.sharePrice);
        await client.query(
          `INSERT INTO market_positions (user_id, builder_id, shares, total_scout_locked, avg_entry_price, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
           ON CONFLICT (user_id, builder_id) DO UPDATE SET
             shares = $3,
             total_scout_locked = $4,
             updated_at = NOW()`,
          [SYSTEM_POOL_USER, entry.builderId, remainUnits, scoutAmount, entry.sharePrice]
        );
        positionsCreated++;
      }
    }
    console.log(`Created ${positionsCreated} market positions (including system reserve).`);

    await client.query("COMMIT");

    console.log("\nSeeded builders (Global Pool Model):");
    console.log("─".repeat(90));
    for (let i = 0; i < statsEntries.length; i++) {
      const e = statsEntries[i];
      console.log(
        `  ${(i + 1).toString().padStart(2)}. ${e.displayName.padEnd(30)} ${e.scoutLocked.toString().padStart(8)} SCOUT  ${e.convictionUnits.toFixed(1).padStart(10)} units  ${e.sharePrice.toFixed(4)} price  ${e.normalizedScore.toFixed(2)}% score`
      );
    }
    console.log("─".repeat(90));
    console.log(`Total SCOUT in global pool: ${totalLocked}`);
    console.log(`Builders seeded: ${statsEntries.length}`);
    console.log(`History entries: ${statsEntries.length * 8}`);
    console.log("\nGlobal pool market seed complete.");
  } catch (err: unknown) {
    await client.query("ROLLBACK");
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Seed failed, rolled back:", msg);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
