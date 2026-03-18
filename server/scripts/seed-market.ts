import crypto from "crypto";
import pg from "pg";

function powerLaw(rank: number, total: number): number {
  return Math.pow(1 - rank / (total + 1), 2.5);
}

function jitter(base: number, factor: number): number {
  return base * (1 + (Math.random() - 0.5) * factor);
}

function pickRandom<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, arr.length));
}

function generateCode(wallet: string | null, index: number): string {
  if (wallet && wallet.length >= 10) {
    return `bc_${wallet.slice(2, 10).toLowerCase()}`;
  }
  return `bc_${crypto.randomBytes(4).toString("hex")}${index}`;
}

async function main() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  const buildersResult = await pool.query(
    "SELECT id, display_name, score, main_wallet, builder_code FROM builders WHERE score IS NOT NULL AND score > 0 ORDER BY score DESC"
  );
  const allBuilders = buildersResult.rows;

  if (allBuilders.length === 0) {
    console.log("No builders with scores found. Nothing to seed.");
    await pool.end();
    return;
  }

  const usersResult = await pool.query("SELECT id FROM users LIMIT 20");
  const userIds: string[] = usersResult.rows.map((r: { id: string }) => r.id);

  const needCodes = allBuilders.filter((b: { builder_code: string | null }) => !b.builder_code);
  console.log(`Found ${allBuilders.length} builders with scores, ${needCodes.length} need builder codes, ${userIds.length} users.`);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingCodes = new Set<string>();
    const codesResult = await client.query("SELECT builder_code FROM builders WHERE builder_code IS NOT NULL");
    for (const row of codesResult.rows) {
      existingCodes.add(row.builder_code);
    }

    let codesGenerated = 0;
    for (let i = 0; i < needCodes.length; i++) {
      const builder = needCodes[i];
      let code = generateCode(builder.main_wallet, i);
      let suffix = 1;
      while (existingCodes.has(code)) {
        code = `${code.slice(0, 10)}${suffix}`;
        suffix++;
      }
      existingCodes.add(code);
      await client.query("UPDATE builders SET builder_code = $1 WHERE id = $2", [code, builder.id]);
      builder.builder_code = code;
      codesGenerated++;
    }
    console.log(`Generated ${codesGenerated} builder codes.`);

    await client.query("DELETE FROM market_score_history");
    await client.query("DELETE FROM market_positions");
    await client.query("DELETE FROM builder_market_stats");
    console.log("Cleared existing market data.");

    const builders = allBuilders.filter((b: { builder_code: string | null }) => b.builder_code != null);
    console.log(`Seeding market data for ${builders.length} builders with codes...`);

    const totalSystemScout = 500_000;
    const totalBuilders = builders.length;

    const rawWeights = builders.map((_: unknown, i: number) => powerLaw(i, totalBuilders));
    const weightSum = rawWeights.reduce((a: number, b: number) => a + b, 0);
    const normalizedWeights = rawWeights.map((w: number) => w / weightSum);

    let totalLocked = 0;
    const statsEntries: Array<{
      builderId: number;
      displayName: string;
      scoutLocked: number;
      shares: number;
      sharePrice: number;
      backers: number;
    }> = [];

    for (let i = 0; i < builders.length; i++) {
      const builder = builders[i];
      const baseScout = totalSystemScout * normalizedWeights[i];
      const scoutLocked = Math.max(1, Math.round(jitter(baseScout, 0.4)));
      const baseSharePrice = 1 + 0.01 * Math.sqrt(scoutLocked + 1);
      const sharePrice = Math.round(jitter(baseSharePrice, 0.15) * 1000) / 1000;
      const shares = Math.round(scoutLocked / sharePrice);
      const backers = Math.max(1, Math.round(jitter(Math.sqrt(scoutLocked / 10), 0.5)));

      totalLocked += scoutLocked;
      statsEntries.push({
        builderId: builder.id,
        displayName: builder.display_name,
        scoutLocked,
        shares,
        sharePrice,
        backers,
      });
    }

    for (const entry of statsEntries) {
      const normalizedScore = (entry.scoutLocked / totalLocked) * 100;

      await client.query(
        `INSERT INTO builder_market_stats (builder_id, total_scout_locked, total_shares, share_price, normalized_score, backers_count, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (builder_id) DO UPDATE SET
           total_scout_locked = $2, total_shares = $3, share_price = $4,
           normalized_score = $5, backers_count = $6, updated_at = NOW()`,
        [entry.builderId, entry.scoutLocked, entry.shares, entry.sharePrice, normalizedScore, entry.backers]
      );

      const days = 7;
      for (let d = days; d >= 0; d--) {
        const dayFactor = 1 + (Math.random() - 0.5) * 0.3;
        const histLocked = Math.round(entry.scoutLocked * dayFactor * (0.6 + 0.4 * (1 - d / days)));
        const histPrice = Math.round(entry.sharePrice * dayFactor * 1000) / 1000;
        const histScore = (histLocked / (totalLocked * dayFactor)) * 100;
        const histBackers = Math.max(1, Math.round(entry.backers * (0.7 + 0.3 * (1 - d / days))));

        await client.query(
          `INSERT INTO market_score_history (builder_id, normalized_score, share_price, total_scout_locked, backers_count, recorded_at)
           VALUES ($1, $2, $3, $4, $5, NOW() - make_interval(days => $6))`,
          [entry.builderId, histScore, histPrice, histLocked, histBackers, d]
        );
      }
    }

    if (userIds.length > 0) {
      const topBuilders = statsEntries.slice(0, Math.min(30, statsEntries.length));
      let positionsCreated = 0;

      for (const userId of userIds) {
        const backed = pickRandom(topBuilders, Math.floor(Math.random() * 5) + 2);
        for (const builder of backed) {
          const sharesFraction = 0.02 + Math.random() * 0.15;
          const posShares = Math.max(1, Math.round(builder.shares * sharesFraction));
          const scoutAmount = Math.round(posShares * builder.sharePrice);
          const entryPrice = Math.round(builder.sharePrice * (0.85 + Math.random() * 0.2) * 1000) / 1000;
          const daysAgo = Math.floor(Math.random() * 7);

          await client.query(
            `INSERT INTO market_positions (user_id, builder_id, shares, total_scout_locked, avg_entry_price, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, NOW() - make_interval(days => $6), NOW())
             ON CONFLICT (user_id, builder_id) DO UPDATE SET
               shares = market_positions.shares + $3,
               total_scout_locked = market_positions.total_scout_locked + $4,
               updated_at = NOW()`,
            [userId, builder.builderId, posShares, scoutAmount, entryPrice, daysAgo]
          );
          positionsCreated++;
        }
      }
      console.log(`Created ${positionsCreated} market positions across ${userIds.length} users.`);
    }

    await client.query("COMMIT");

    const top10 = statsEntries.slice(0, 10);
    console.log("\nTop 10 builders by SCOUT locked:");
    console.log("─".repeat(70));
    for (let i = 0; i < top10.length; i++) {
      const e = top10[i];
      const score = ((e.scoutLocked / totalLocked) * 100).toFixed(2);
      console.log(
        `  ${(i + 1).toString().padStart(2)}. ${e.displayName.padEnd(30)} ${e.scoutLocked.toString().padStart(8)} SCOUT  ${e.sharePrice.toFixed(3)} price  ${score}% share`
      );
    }
    console.log("─".repeat(70));
    console.log(`Total SCOUT locked: ${totalLocked}`);
    console.log(`Builders seeded: ${statsEntries.length}`);
    console.log(`History entries: ${statsEntries.length * 8}`);
    console.log("\nMarket seed complete.");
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
