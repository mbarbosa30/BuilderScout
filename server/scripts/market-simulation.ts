const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;
const MIN_SCORE_RATIO = 0.01;
const TOLERANCE = 0.01;

let invariantFailures = 0;

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function getScoreRatio(normalizedScore: number): number {
  return Math.max(MIN_SCORE_RATIO, normalizedScore / 100);
}

interface SimBuilder {
  id: number;
  name: string;
  normalizedScore: number;
  totalShares: number;
  totalScoutLocked: number;
  sharePrice: number;
}

interface SimPosition {
  userId: string;
  builderId: number;
  shares: number;
  totalScoutInvested: number;
}

interface SimState {
  builders: SimBuilder[];
  positions: SimPosition[];
  totalBurned: number;
  totalBuilderFees: number;
}

function computeTotalConvictionValue(builders: SimBuilder[]): number {
  let total = 0;
  for (const b of builders) {
    if (b.totalShares > 0) {
      total += b.totalShares * getScoreRatio(b.normalizedScore);
    }
  }
  return total;
}

function redistributePool(state: SimState): void {
  const globalPool = state.builders.reduce((s, b) => s + b.totalScoutLocked, 0);
  const totalCV = computeTotalConvictionValue(state.builders);
  for (const b of state.builders) {
    if (b.totalShares <= 0) {
      b.totalScoutLocked = 0;
      b.sharePrice = getScoreRatio(b.normalizedScore);
      continue;
    }
    const poolShare = totalCV > 0
      ? round4(b.totalShares * getScoreRatio(b.normalizedScore) / totalCV * globalPool)
      : 0;
    b.totalScoutLocked = poolShare;
    b.sharePrice = b.totalShares > 0 ? round4(poolShare / b.totalShares) : getScoreRatio(b.normalizedScore);
  }
}

function getGlobalPool(state: SimState): number {
  return state.builders.reduce((s, b) => s + b.totalScoutLocked, 0);
}

function enforceInvariant(state: SimState, label: string): boolean {
  const globalPool = getGlobalPool(state);
  if (globalPool < 0.001 && state.positions.length === 0) return true;
  let totalPositionValue = 0;
  for (const pos of state.positions) {
    const builder = state.builders.find(b => b.id === pos.builderId);
    if (!builder || builder.totalShares <= 0) continue;
    totalPositionValue += pos.shares * builder.sharePrice;
  }
  const diff = Math.abs(globalPool - totalPositionValue);
  const tolerance = Math.max(1, globalPool * 0.002);
  if (diff > tolerance) {
    console.log(`  [INVARIANT FAIL] ${label}: pool=${globalPool.toFixed(4)} positions=${totalPositionValue.toFixed(4)} diff=${diff.toFixed(4)}`);
    invariantFailures++;
    return false;
  }
  return true;
}

function lockScout(state: SimState, userId: string, builderId: number, amount: number): { unitsToMint: number; builderFee: number; amountToPool: number } {
  const builder = state.builders.find(b => b.id === builderId);
  if (!builder) throw new Error(`Builder ${builderId} not found`);

  const builderFee = round4(amount * BUILDER_BUY_FEE_RATE);
  const amountToPool = round4(amount * (1 - BUILDER_BUY_FEE_RATE));
  state.totalBuilderFees += builderFee;

  const scoreRatio = getScoreRatio(builder.normalizedScore);
  const unitsToMint = round4(amountToPool / scoreRatio);

  builder.totalShares = round4(builder.totalShares + unitsToMint);
  builder.totalScoutLocked += amountToPool;

  let pos = state.positions.find(p => p.userId === userId && p.builderId === builderId);
  if (pos) {
    pos.shares = round4(pos.shares + unitsToMint);
    pos.totalScoutInvested += amountToPool;
  } else {
    state.positions.push({ userId, builderId, shares: unitsToMint, totalScoutInvested: amountToPool });
  }

  redistributePool(state);
  enforceInvariant(state, `lock(${userId},builder${builderId},${amount})`);
  return { unitsToMint, builderFee, amountToPool };
}

function unlockScout(state: SimState, userId: string, builderId: number, sharesToSell: number): { grossReturned: number; burnAmount: number; netReturned: number } {
  const pos = state.positions.find(p => p.userId === userId && p.builderId === builderId);
  if (!pos || pos.shares <= 0) throw new Error(`No position for user ${userId} on builder ${builderId}`);
  const actualUnits = round4(Math.min(sharesToSell, pos.shares));

  const builder = state.builders.find(b => b.id === builderId);
  if (!builder) throw new Error(`Builder ${builderId} not found`);

  const currentPrice = builder.totalShares > 0 ? builder.sharePrice : 0;
  const grossReturned = round4(actualUnits * currentPrice);
  const burnAmount = round4(grossReturned * UNLOCK_BURN_FEE_RATE);
  const netReturned = round4(grossReturned - burnAmount);
  state.totalBurned += burnAmount;

  builder.totalShares = round4(Math.max(0, builder.totalShares - actualUnits));

  const oldGlobalPool = getGlobalPool(state);
  const newGlobalPool = Math.max(0, oldGlobalPool - grossReturned);
  for (const b of state.builders) {
    if (oldGlobalPool > 0) {
      b.totalScoutLocked = round4(b.totalScoutLocked * (newGlobalPool / oldGlobalPool));
    }
  }

  const isFullExit = round4(pos.shares - actualUnits) < 0.001;
  if (isFullExit) {
    const idx = state.positions.indexOf(pos);
    state.positions.splice(idx, 1);
  } else {
    const proportionSold = actualUnits / pos.shares;
    pos.shares = round4(pos.shares - actualUnits);
    pos.totalScoutInvested = round4(pos.totalScoutInvested * (1 - proportionSold));
  }

  redistributePool(state);
  enforceInvariant(state, `unlock(${userId},builder${builderId},${sharesToSell.toFixed(2)})`);
  return { grossReturned, burnAmount, netReturned };
}

function changeScores(state: SimState, newScores: Map<number, number>): void {
  for (const [builderId, score] of newScores) {
    const builder = state.builders.find(b => b.id === builderId);
    if (builder) {
      builder.normalizedScore = score;
    }
  }
  redistributePool(state);
  enforceInvariant(state, `scoreChange(${[...newScores.entries()].map(([k, v]) => `${k}→${v.toFixed(1)}`).join(",")})`);
}

function getPositionValue(state: SimState, userId: string, builderId: number): number {
  const pos = state.positions.find(p => p.userId === userId && p.builderId === builderId);
  if (!pos) return 0;
  const builder = state.builders.find(b => b.id === builderId);
  if (!builder || builder.totalShares <= 0) return 0;
  return round4(pos.shares * builder.sharePrice);
}

function createState(builderConfigs: Array<{ id: number; name: string; score: number }>): SimState {
  const totalRaw = builderConfigs.reduce((s, c) => s + c.score, 0);
  return {
    builders: builderConfigs.map(c => ({
      id: c.id,
      name: c.name,
      normalizedScore: totalRaw > 0 ? (c.score / totalRaw) * 100 : 100 / builderConfigs.length,
      totalShares: 0,
      totalScoutLocked: 0,
      sharePrice: 1,
    })),
    positions: [],
    totalBurned: 0,
    totalBuilderFees: 0,
  };
}

function scenario1_earlyBirdAdvantage(): boolean {
  console.log("\n=== SCENARIO 1: Early Bird Advantage ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Builder A", score: 30 },
    { id: 2, name: "Builder B", score: 70 },
  ]);

  lockScout(state, "userA", 1, 100);
  lockScout(state, "userA", 2, 100);

  const valA_before = getPositionValue(state, "userA", 1);
  const valB_before = getPositionValue(state, "userA", 2);
  console.log(`  Before score change: A=${valA_before.toFixed(4)}, B=${valB_before.toFixed(4)}`);

  changeScores(state, new Map([[1, 70], [2, 30]]));

  const valA_after = getPositionValue(state, "userA", 1);
  const valB_after = getPositionValue(state, "userA", 2);
  const gainA = valA_after - valA_before;
  const lossB = valB_after - valB_before;
  console.log(`  After score change:  A=${valA_after.toFixed(4)}, B=${valB_after.toFixed(4)}`);
  console.log(`  Gain on A: ${gainA.toFixed(4)}, Loss on B: ${lossB.toFixed(4)}`);

  const earlyBirdProfit = gainA > 0;
  const zeroSumLocal = Math.abs(gainA + lossB) < TOLERANCE;
  console.log(`  Early bird profited: ${earlyBirdProfit ? "PASS" : "FAIL"}`);
  console.log(`  Zero-sum: ${zeroSumLocal ? "PASS" : "FAIL"} (net=${(gainA + lossB).toFixed(6)})`);

  const result = invariantFailures === 0 && earlyBirdProfit && zeroSumLocal;
  console.log(`  SCENARIO 1: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario2_lateEntryLoss(): boolean {
  console.log("\n=== SCENARIO 2: Late Entry Loss ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Builder A", score: 80 },
    { id: 2, name: "Builder B", score: 20 },
  ]);

  lockScout(state, "earlyUser", 1, 100);
  lockScout(state, "earlyUser", 2, 100);
  changeScores(state, new Map([[1, 90], [2, 10]]));

  lockScout(state, "lateUser", 1, 100);
  const lateValue_before = getPositionValue(state, "lateUser", 1);
  console.log(`  Late user value after lock on A (high): ${lateValue_before.toFixed(4)}`);

  changeScores(state, new Map([[1, 20], [2, 80]]));
  const lateValue_after = getPositionValue(state, "lateUser", 1);
  const latePnL = lateValue_after - (100 * 0.99);
  console.log(`  Late user value after score drop: ${lateValue_after.toFixed(4)}, P&L: ${latePnL.toFixed(4)}`);

  const lateUserLost = latePnL < 0;
  console.log(`  Late entrant lost: ${lateUserLost ? "PASS" : "FAIL"}`);

  const result = invariantFailures === 0 && lateUserLost;
  console.log(`  SCENARIO 2: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario3_zeroSumVerification(): boolean {
  console.log("\n=== SCENARIO 3: Zero-Sum Verification ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Builder A", score: 50 },
    { id: 2, name: "Builder B", score: 30 },
    { id: 3, name: "Builder C", score: 20 },
  ]);

  lockScout(state, "user1", 1, 200);
  lockScout(state, "user2", 2, 150);
  lockScout(state, "user3", 3, 100);
  lockScout(state, "user4", 1, 50);
  lockScout(state, "user5", 2, 75);

  const totalInvested = 575;
  const totalFees = state.totalBuilderFees;
  console.log(`  Total invested: ${totalInvested}, Fees: ${totalFees.toFixed(4)}`);

  changeScores(state, new Map([[1, 60], [2, 25], [3, 15]]));
  changeScores(state, new Map([[1, 40], [2, 40], [3, 20]]));

  let totalReturned = 0;
  let totalBurnedInUnlocks = 0;
  for (const u of ["user1", "user2", "user3", "user4", "user5"]) {
    for (const pos of [...state.positions.filter(p => p.userId === u)]) {
      const r = unlockScout(state, u, pos.builderId, pos.shares);
      totalReturned += r.netReturned;
      totalBurnedInUnlocks += r.burnAmount;
    }
  }

  const poolAfter = getGlobalPool(state);
  const netInPool = round4(totalInvested - totalFees);
  const conserved = Math.abs(netInPool - (totalReturned + totalBurnedInUnlocks)) < 1;
  const poolDrained = poolAfter < 1;
  console.log(`  Conservation: ${conserved ? "PASS" : "FAIL"} (net=${netInPool.toFixed(4)}, out=${(totalReturned + totalBurnedInUnlocks).toFixed(4)})`);
  console.log(`  Pool drained: ${poolDrained ? "PASS" : "FAIL"} (remaining=${poolAfter.toFixed(6)})`);

  const result = invariantFailures === 0 && conserved && poolDrained;
  console.log(`  SCENARIO 3: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario4_massExitStress(): boolean {
  console.log("\n=== SCENARIO 4: Mass Exit Stress Test ===");
  invariantFailures = 0;
  const builderCount = 10;
  const userCount = 20;
  const builderConfigs = Array.from({ length: builderCount }, (_, i) => ({
    id: i + 1, name: `Builder ${i + 1}`, score: 10 + Math.floor(Math.random() * 90),
  }));
  const state = createState(builderConfigs);

  let totalInvested = 0;
  for (let u = 0; u < userCount; u++) {
    const amount = 50 + Math.floor(Math.random() * 200);
    lockScout(state, `user_${u}`, (u % builderCount) + 1, amount);
    totalInvested += amount;
  }
  console.log(`  ${userCount} users locked across ${builderCount} builders, total: ${totalInvested}`);

  for (let round = 0; round < 5; round++) {
    const newScores = new Map<number, number>();
    for (let i = 0; i < builderCount; i++) {
      newScores.set(i + 1, 10 + Math.floor(Math.random() * 90));
    }
    changeScores(state, newScores);
  }

  let totalReturned = 0;
  let totalBurned = 0;
  for (const pos of [...state.positions]) {
    const r = unlockScout(state, pos.userId, pos.builderId, pos.shares);
    totalReturned += r.netReturned;
    totalBurned += r.burnAmount;
  }

  const poolAfter = getGlobalPool(state);
  const poolEmpty = poolAfter < 1;
  const noPositions = state.positions.length === 0;
  const conserved = Math.abs(totalInvested - state.totalBuilderFees - totalReturned - totalBurned) < 2;
  console.log(`  Pool drained: ${poolEmpty ? "PASS" : "FAIL"}, Positions cleared: ${noPositions ? "PASS" : "FAIL"}, Conservation: ${conserved ? "PASS" : "FAIL"}`);

  const result = invariantFailures === 0 && poolEmpty && noPositions && conserved;
  console.log(`  SCENARIO 4: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario5_scoreConvergence(): boolean {
  console.log("\n=== SCENARIO 5: Score Convergence ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Builder A", score: 90 },
    { id: 2, name: "Builder B", score: 10 },
    { id: 3, name: "Builder C", score: 50 },
  ]);

  lockScout(state, "userX", 1, 100);
  lockScout(state, "userY", 2, 100);
  lockScout(state, "userZ", 3, 100);

  const valBefore = {
    x: getPositionValue(state, "userX", 1),
    y: getPositionValue(state, "userY", 2),
    z: getPositionValue(state, "userZ", 3),
  };
  console.log(`  Before convergence: A=${valBefore.x.toFixed(4)}, B=${valBefore.y.toFixed(4)}, C=${valBefore.z.toFixed(4)}`);

  const eq = 100 / 3;
  changeScores(state, new Map([[1, eq], [2, eq], [3, eq]]));

  const priceA = state.builders[0].sharePrice;
  const priceB = state.builders[1].sharePrice;
  const priceC = state.builders[2].sharePrice;
  console.log(`  Prices: A=${priceA.toFixed(6)}, B=${priceB.toFixed(6)}, C=${priceC.toFixed(6)}`);

  const pricesConverge = Math.abs(priceA - priceB) < TOLERANCE && Math.abs(priceB - priceC) < TOLERANCE;
  const yGained = getPositionValue(state, "userY", 2) > valBefore.y;
  const xLost = getPositionValue(state, "userX", 1) < valBefore.x;
  console.log(`  Prices converge: ${pricesConverge ? "PASS" : "FAIL"}, B gained: ${yGained ? "PASS" : "FAIL"}, A lost: ${xLost ? "PASS" : "FAIL"}`);

  const result = invariantFailures === 0 && pricesConverge && yGained && xLost;
  console.log(`  SCENARIO 5: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario6_singleBuilder(): boolean {
  console.log("\n=== SCENARIO 6: Single Builder Edge Case ===");
  invariantFailures = 0;
  const state = createState([{ id: 1, name: "Solo Builder", score: 100 }]);

  lockScout(state, "user1", 1, 500);
  lockScout(state, "user2", 1, 300);

  const v1_before = getPositionValue(state, "user1", 1);
  const v2_before = getPositionValue(state, "user2", 1);
  console.log(`  After locks: user1=${v1_before.toFixed(4)}, user2=${v2_before.toFixed(4)}`);

  changeScores(state, new Map([[1, 100]]));
  const v1_after = getPositionValue(state, "user1", 1);
  const noChange = Math.abs(v1_after - v1_before) < TOLERANCE;
  console.log(`  Score unchanged → value unchanged: ${noChange ? "PASS" : "FAIL"}`);

  const r = unlockScout(state, "user1", 1, state.positions.find(p => p.userId === "user1")!.shares);
  const r2 = unlockScout(state, "user2", 1, state.positions.find(p => p.userId === "user2")!.shares);
  const poolAfter = getGlobalPool(state);
  const poolEmpty = poolAfter < 1;
  console.log(`  Full exit pool empty: ${poolEmpty ? "PASS" : "FAIL"} (remaining=${poolAfter.toFixed(6)})`);

  const result = invariantFailures === 0 && noChange && poolEmpty;
  console.log(`  SCENARIO 6: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario7_scoreDropsToZero(): boolean {
  console.log("\n=== SCENARIO 7: Score Drops to Zero ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Builder A", score: 50 },
    { id: 2, name: "Builder B", score: 50 },
  ]);

  lockScout(state, "user1", 1, 100);
  lockScout(state, "user2", 2, 100);

  changeScores(state, new Map([[1, 0.01], [2, 99.99]]));

  const valA = getPositionValue(state, "user1", 1);
  const valB = getPositionValue(state, "user2", 2);
  console.log(`  After A→0.01, B→99.99: A_val=${valA.toFixed(4)}, B_val=${valB.toFixed(4)}`);

  const aDroppedHeavily = valA < valB * 0.05;
  const bGained = valB > 99;
  console.log(`  A value collapsed (< 5% of B): ${aDroppedHeavily ? "PASS" : "FAIL"}, B absorbed pool: ${bGained ? "PASS" : "FAIL"}`);

  const rA = unlockScout(state, "user1", 1, state.positions.find(p => p.userId === "user1")!.shares);
  const rB = unlockScout(state, "user2", 2, state.positions.find(p => p.userId === "user2")!.shares);
  const poolAfter = getGlobalPool(state);
  console.log(`  After full exit: pool=${poolAfter.toFixed(6)}, A got=${rA.netReturned.toFixed(4)}, B got=${rB.netReturned.toFixed(4)}`);

  const result = invariantFailures === 0 && aDroppedHeavily && bGained;
  console.log(`  SCENARIO 7: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario8_timestepSimulation(): boolean {
  console.log("\n=== SCENARIO 8: Timestep Simulation (N=5 builders, M=10 users, T=50 steps) ===");
  invariantFailures = 0;
  const N = 5;
  const M = 10;
  const T = 50;
  const builderConfigs = Array.from({ length: N }, (_, i) => ({
    id: i + 1, name: `B${i + 1}`, score: 20 + Math.floor(Math.random() * 60),
  }));
  const state = createState(builderConfigs);
  const userBalances = new Map<string, number>();
  for (let i = 0; i < M; i++) userBalances.set(`u${i}`, 1000);

  let totalFeesPaid = 0;

  for (let t = 0; t < T; t++) {
    const actionRoll = Math.random();
    if (actionRoll < 0.4) {
      const userId = `u${Math.floor(Math.random() * M)}`;
      const builderId = Math.floor(Math.random() * N) + 1;
      const bal = userBalances.get(userId) ?? 0;
      if (bal >= 10) {
        const amount = Math.min(bal, 10 + Math.floor(Math.random() * 50));
        const r = lockScout(state, userId, builderId, amount);
        userBalances.set(userId, round4(bal - amount));
        totalFeesPaid += r.builderFee;
      }
    } else if (actionRoll < 0.7) {
      const userPositions = state.positions.filter(p => p.shares > 0.01);
      if (userPositions.length > 0) {
        const pos = userPositions[Math.floor(Math.random() * userPositions.length)];
        const sellFrac = 0.1 + Math.random() * 0.9;
        const sharesToSell = round4(pos.shares * sellFrac);
        if (sharesToSell > 0.001) {
          const r = unlockScout(state, pos.userId, pos.builderId, sharesToSell);
          const bal = userBalances.get(pos.userId) ?? 0;
          userBalances.set(pos.userId, round4(bal + r.netReturned));
        }
      }
    } else {
      const newScores = new Map<number, number>();
      for (let i = 0; i < N; i++) {
        const cur = state.builders[i].normalizedScore;
        const delta = (Math.random() - 0.5) * 20;
        newScores.set(i + 1, Math.max(0.1, cur + delta));
      }
      const total = Array.from(newScores.values()).reduce((s, v) => s + v, 0);
      for (const [k, v] of newScores) newScores.set(k, (v / total) * 100);
      changeScores(state, newScores);
    }
  }

  const pool = getGlobalPool(state);
  console.log(`  After ${T} steps: pool=${pool.toFixed(4)}, positions=${state.positions.length}, burned=${state.totalBurned.toFixed(4)}, fees=${state.totalBuilderFees.toFixed(4)}`);
  console.log(`  Invariant failures during simulation: ${invariantFailures}`);

  const result = invariantFailures === 0;
  console.log(`  SCENARIO 8: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function runAll() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║  BuilderScout Conviction Market Economic Simulation     ║");
  console.log("║  Global Pool Model — Score-Ratio Pricing                ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log(`\nConstants: LOCK_FEE=${BUILDER_BUY_FEE_RATE}, BURN_FEE=${UNLOCK_BURN_FEE_RATE}, MIN_SCORE_RATIO=${MIN_SCORE_RATIO}`);
  console.log("Invariant check runs after EVERY lock, unlock, and score change.\n");

  const results: boolean[] = [];
  results.push(scenario1_earlyBirdAdvantage());
  results.push(scenario2_lateEntryLoss());
  results.push(scenario3_zeroSumVerification());
  results.push(scenario4_massExitStress());
  results.push(scenario5_scoreConvergence());
  results.push(scenario6_singleBuilder());
  results.push(scenario7_scoreDropsToZero());
  results.push(scenario8_timestepSimulation());

  console.log("\n" + "═".repeat(60));
  console.log("SUMMARY:");
  const names = [
    "1. Early Bird Advantage",
    "2. Late Entry Loss",
    "3. Zero-Sum Verification",
    "4. Mass Exit Stress",
    "5. Score Convergence",
    "6. Single Builder",
    "7. Score Drops to Zero",
    "8. Timestep Simulation (N=5, M=10, T=50)",
  ];
  for (let i = 0; i < results.length; i++) {
    console.log(`  ${names[i]}: ${results[i] ? "✓ PASS" : "✗ FAIL"}`);
  }
  const allPass = results.every(r => r);
  console.log(`\nOVERALL: ${allPass ? "ALL SCENARIOS PASSED ✓" : "SOME SCENARIOS FAILED ✗"}`);
  console.log("═".repeat(60));

  process.exit(allPass ? 0 : 1);
}

runAll();
