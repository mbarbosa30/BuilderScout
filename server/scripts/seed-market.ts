import pg from "pg";

function powerLaw(rank: number, total: number): number {
  return Math.pow(1 - rank / (total + 1), 2.5);
}

function jitter(base: number, factor: number): number {
  return base * (1 + (Math.random() - 0.5) * factor);
}

async function main() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  const buildersResult = await pool.query(
    "SELECT id, display_name, score FROM builders WHERE score IS NOT NULL AND score > 0 ORDER BY score DESC"
  );
  const builders = buildersResult.rows;

  if (builders.length === 0) {
    console.log("No builders with scores found. Nothing to seed.");
    await pool.end();
    return;
  }

  console.log(`Found ${builders.length} builders with scores. Seeding market data...`);

  const totalSystemScout = 500_000;
  const totalBuilders = builders.length;

  const rawWeights = builders.map((_: unknown, i: number) => powerLaw(i, totalBuilders));
  const weightSum = rawWeights.reduce((a: number, b: number) => a + b, 0);
  const normalizedWeights = rawWeights.map((w: number) => w / weightSum);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query("DELETE FROM market_score_history");
    await client.query("DELETE FROM market_positions");
    await client.query("DELETE FROM builder_market_stats");
    console.log("Cleared existing market data.");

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
           VALUES ($1, $2, $3, $4, $5, NOW() - interval '${d} days')`,
          [entry.builderId, histScore, histPrice, histLocked, histBackers]
        );
      }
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
