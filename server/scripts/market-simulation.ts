const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;
const MIN_SCORE_RATIO = 0.01;
const TOLERANCE = 0.01;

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
}

function checkInvariant(state: SimState, label: string): { pass: boolean; diff: number } {
  const globalPool = getGlobalPool(state);
  let totalPositionValue = 0;
  for (const pos of state.positions) {
    const builder = state.builders.find(b => b.id === pos.builderId);
    if (!builder || builder.totalShares <= 0) continue;
    totalPositionValue += pos.shares * builder.sharePrice;
  }
  const diff = Math.abs(globalPool - totalPositionValue);
  const tolerance = Math.max(TOLERANCE, globalPool * 0.001);
  const pass = diff <= tolerance;
  if (!pass) {
    console.log(`  [INVARIANT FAIL] ${label}: pool=${globalPool.toFixed(4)} positions=${totalPositionValue.toFixed(4)} diff=${diff.toFixed(4)}`);
  }
  return { pass, diff };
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

function line(char = "─", len = 80) { console.log(char.repeat(len)); }

function scenario1_earlyBirdAdvantage(): boolean {
  console.log("\n=== SCENARIO 1: Early Bird Advantage ===");
  const state = createState([
    { id: 1, name: "Builder A", score: 30 },
    { id: 2, name: "Builder B", score: 70 },
  ]);

  lockScout(state, "userA", 1, 100);
  lockScout(state, "userA", 2, 100);
  const inv1 = checkInvariant(state, "after initial locks");

  const valA_before = getPositionValue(state, "userA", 1);
  const valB_before = getPositionValue(state, "userA", 2);
  console.log(`  Before score change: Builder A value=${valA_before.toFixed(4)}, Builder B value=${valB_before.toFixed(4)}`);

  changeScores(state, new Map([[1, 70], [2, 30]]));
  const inv2 = checkInvariant(state, "after score swap");

  const valA_after = getPositionValue(state, "userA", 1);
  const valB_after = getPositionValue(state, "userA", 2);
  console.log(`  After score change:  Builder A value=${valA_after.toFixed(4)}, Builder B value=${valB_after.toFixed(4)}`);

  const gainA = valA_after - valA_before;
  const lossB = valB_after - valB_before;
  console.log(`  Gain on A: ${gainA.toFixed(4)} SCOUT, Loss on B: ${lossB.toFixed(4)} SCOUT`);

  const earlyBirdProfit = gainA > 0;
  const zeroSumLocal = Math.abs(gainA + lossB) < TOLERANCE;
  console.log(`  Early bird profited on A: ${earlyBirdProfit ? "PASS" : "FAIL"}`);
  console.log(`  Zero-sum (gain + loss ≈ 0): ${zeroSumLocal ? "PASS" : "FAIL"} (net=${(gainA + lossB).toFixed(6)})`);

  const result = inv1.pass && inv2.pass && earlyBirdProfit && zeroSumLocal;
  console.log(`  SCENARIO 1: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario2_lateEntryLoss(): boolean {
  console.log("\n=== SCENARIO 2: Late Entry Loss ===");
  const state = createState([
    { id: 1, name: "Builder A", score: 80 },
    { id: 2, name: "Builder B", score: 20 },
  ]);

  lockScout(state, "earlyUser", 1, 100);
  lockScout(state, "earlyUser", 2, 100);

  changeScores(state, new Map([[1, 90], [2, 10]]));
  const inv1 = checkInvariant(state, "before late entry");

  lockScout(state, "lateUser", 1, 100);
  const inv2 = checkInvariant(state, "after late lock on A");

  const lateValue_before = getPositionValue(state, "lateUser", 1);
  console.log(`  Late user's position value after locking on A (high score): ${lateValue_before.toFixed(4)}`);

  changeScores(state, new Map([[1, 20], [2, 80]]));
  const inv3 = checkInvariant(state, "after score reversal");

  const lateValue_after = getPositionValue(state, "lateUser", 1);
  const latePnL = lateValue_after - (100 * 0.99);
  console.log(`  Late user's position value after score drop: ${lateValue_after.toFixed(4)}`);
  console.log(`  Late user P&L: ${latePnL.toFixed(4)} (invested 99 net of fee)`);

  const lateUserLost = latePnL < 0;
  console.log(`  Late entrant lost on score drop: ${lateUserLost ? "PASS" : "FAIL"}`);

  const result = inv1.pass && inv2.pass && inv3.pass && lateUserLost;
  console.log(`  SCENARIO 2: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario3_zeroSumVerification(): boolean {
  console.log("\n=== SCENARIO 3: Zero-Sum Verification ===");
  const state = createState([
    { id: 1, name: "Builder A", score: 50 },
    { id: 2, name: "Builder B", score: 30 },
    { id: 3, name: "Builder C", score: 20 },
  ]);

  const users = ["user1", "user2", "user3", "user4", "user5"];
  const userInvested = new Map<string, number>();
  for (const u of users) userInvested.set(u, 0);

  lockScout(state, "user1", 1, 200);
  userInvested.set("user1", 200);
  lockScout(state, "user2", 2, 150);
  userInvested.set("user2", 150);
  lockScout(state, "user3", 3, 100);
  userInvested.set("user3", 100);
  lockScout(state, "user4", 1, 50);
  userInvested.set("user4", 50);
  lockScout(state, "user5", 2, 75);
  userInvested.set("user5", 75);

  const inv1 = checkInvariant(state, "after all locks");
  const totalInvested = Array.from(userInvested.values()).reduce((s, v) => s + v, 0);
  const totalFees = state.totalBuilderFees;
  const netInPool = round4(totalInvested - totalFees);
  console.log(`  Total invested: ${totalInvested}, Fees: ${totalFees.toFixed(4)}, Net in pool: ${netInPool.toFixed(4)}`);

  changeScores(state, new Map([[1, 60], [2, 25], [3, 15]]));
  const inv2 = checkInvariant(state, "after score shift 1");

  changeScores(state, new Map([[1, 40], [2, 40], [3, 20]]));
  const inv3 = checkInvariant(state, "after score shift 2");

  let totalReturned = 0;
  let totalBurnedInUnlocks = 0;
  for (const u of users) {
    const userPositions = state.positions.filter(p => p.userId === u);
    for (const pos of [...userPositions]) {
      const result = unlockScout(state, u, pos.builderId, pos.shares);
      totalReturned += result.netReturned;
      totalBurnedInUnlocks += result.burnAmount;
    }
  }

  const inv4 = checkInvariant(state, "after all unlocks");
  const poolAfter = getGlobalPool(state);

  console.log(`  Total net returned to users: ${totalReturned.toFixed(4)}`);
  console.log(`  Total burned: ${totalBurnedInUnlocks.toFixed(4)}`);
  console.log(`  Builder fees: ${totalFees.toFixed(4)}`);
  console.log(`  Pool remaining: ${poolAfter.toFixed(6)}`);
  console.log(`  Invested - fees = ${netInPool.toFixed(4)}, returned + burned = ${(totalReturned + totalBurnedInUnlocks).toFixed(4)}`);

  const conserved = Math.abs(netInPool - (totalReturned + totalBurnedInUnlocks)) < 1;
  const poolDrained = poolAfter < 1;
  console.log(`  Conservation (invested - fees ≈ returned + burned): ${conserved ? "PASS" : "FAIL"} (diff=${Math.abs(netInPool - (totalReturned + totalBurnedInUnlocks)).toFixed(6)})`);
  console.log(`  Pool drained near zero: ${poolDrained ? "PASS" : "FAIL"} (remaining=${poolAfter.toFixed(6)})`);

  const result = inv1.pass && inv2.pass && inv3.pass && inv4.pass && conserved && poolDrained;
  console.log(`  SCENARIO 3: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario4_massExitStress(): boolean {
  console.log("\n=== SCENARIO 4: Mass Exit Stress Test ===");
  const builderCount = 10;
  const userCount = 20;
  const builderConfigs = Array.from({ length: builderCount }, (_, i) => ({
    id: i + 1,
    name: `Builder ${i + 1}`,
    score: 10 + Math.floor(Math.random() * 90),
  }));
  const state = createState(builderConfigs);

  let totalInvested = 0;
  for (let u = 0; u < userCount; u++) {
    const userId = `user_${u}`;
    const builderIdx = u % builderCount;
    const amount = 50 + Math.floor(Math.random() * 200);
    lockScout(state, userId, builderIdx + 1, amount);
    totalInvested += amount;
  }

  const inv1 = checkInvariant(state, "after all locks");
  console.log(`  ${userCount} users locked across ${builderCount} builders, total invested: ${totalInvested}`);

  for (let round = 0; round < 5; round++) {
    const newScores = new Map<number, number>();
    for (let i = 0; i < builderCount; i++) {
      newScores.set(i + 1, 10 + Math.floor(Math.random() * 90));
    }
    changeScores(state, newScores);
  }
  const inv2 = checkInvariant(state, "after score turbulence");

  let totalReturned = 0;
  let totalBurned = 0;
  const allPositions = [...state.positions];
  for (const pos of allPositions) {
    const result = unlockScout(state, pos.userId, pos.builderId, pos.shares);
    totalReturned += result.netReturned;
    totalBurned += result.burnAmount;
  }

  const poolAfter = getGlobalPool(state);
  const positionsRemaining = state.positions.length;

  console.log(`  After mass exit: pool=${poolAfter.toFixed(6)}, positions remaining=${positionsRemaining}`);
  console.log(`  Total returned: ${totalReturned.toFixed(4)}, Total burned: ${totalBurned.toFixed(4)}`);

  const poolEmpty = poolAfter < 1;
  const noPositions = positionsRemaining === 0;
  const feePlusBurn = state.totalBuilderFees + totalBurned;
  const conserved = Math.abs(totalInvested - state.totalBuilderFees - totalReturned - totalBurned) < 2;

  console.log(`  Pool drained: ${poolEmpty ? "PASS" : "FAIL"}`);
  console.log(`  All positions cleared: ${noPositions ? "PASS" : "FAIL"}`);
  console.log(`  Conservation: ${conserved ? "PASS" : "FAIL"} (invested=${totalInvested}, fees=${state.totalBuilderFees.toFixed(2)}, returned=${totalReturned.toFixed(2)}, burned=${totalBurned.toFixed(2)})`);

  const result = inv1.pass && inv2.pass && poolEmpty && noPositions && conserved;
  console.log(`  SCENARIO 4: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario5_scoreConvergence(): boolean {
  console.log("\n=== SCENARIO 5: Score Convergence ===");
  const state = createState([
    { id: 1, name: "Builder A", score: 90 },
    { id: 2, name: "Builder B", score: 10 },
    { id: 3, name: "Builder C", score: 50 },
  ]);

  lockScout(state, "userX", 1, 100);
  lockScout(state, "userY", 2, 100);
  lockScout(state, "userZ", 3, 100);
  const inv1 = checkInvariant(state, "after initial locks");

  const valBefore = {
    x: getPositionValue(state, "userX", 1),
    y: getPositionValue(state, "userY", 2),
    z: getPositionValue(state, "userZ", 3),
  };
  console.log(`  Before convergence: A=${valBefore.x.toFixed(4)}, B=${valBefore.y.toFixed(4)}, C=${valBefore.z.toFixed(4)}`);

  const equalScore = 100 / 3;
  changeScores(state, new Map([[1, equalScore], [2, equalScore], [3, equalScore]]));
  const inv2 = checkInvariant(state, "after convergence");

  const valAfter = {
    x: getPositionValue(state, "userX", 1),
    y: getPositionValue(state, "userY", 2),
    z: getPositionValue(state, "userZ", 3),
  };
  console.log(`  After convergence:  A=${valAfter.x.toFixed(4)}, B=${valAfter.y.toFixed(4)}, C=${valAfter.z.toFixed(4)}`);

  const posX = state.positions.find(p => p.userId === "userX" && p.builderId === 1);
  const posY = state.positions.find(p => p.userId === "userY" && p.builderId === 2);
  const posZ = state.positions.find(p => p.userId === "userZ" && p.builderId === 3);
  const priceA = state.builders[0].sharePrice;
  const priceB = state.builders[1].sharePrice;
  const priceC = state.builders[2].sharePrice;
  console.log(`  Share prices: A=${priceA.toFixed(6)}, B=${priceB.toFixed(6)}, C=${priceC.toFixed(6)}`);

  const pricesConverge = Math.abs(priceA - priceB) < TOLERANCE && Math.abs(priceB - priceC) < TOLERANCE;
  console.log(`  Prices converge to equal: ${pricesConverge ? "PASS" : "FAIL"}`);

  const yGained = valAfter.y > valBefore.y;
  const xLost = valAfter.x < valBefore.x;
  console.log(`  Builder B backer (was low score) gained: ${yGained ? "PASS" : "FAIL"}`);
  console.log(`  Builder A backer (was high score) lost: ${xLost ? "PASS" : "FAIL"}`);

  const result = inv1.pass && inv2.pass && pricesConverge && yGained && xLost;
  console.log(`  SCENARIO 5: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function runAll() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║  BuilderScout Conviction Market Economic Simulation     ║");
  console.log("║  Global Pool Model — Score-Ratio Pricing                ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log(`\nConstants: LOCK_FEE=${BUILDER_BUY_FEE_RATE}, BURN_FEE=${UNLOCK_BURN_FEE_RATE}, MIN_SCORE_RATIO=${MIN_SCORE_RATIO}`);

  const results: boolean[] = [];
  results.push(scenario1_earlyBirdAdvantage());
  results.push(scenario2_lateEntryLoss());
  results.push(scenario3_zeroSumVerification());
  results.push(scenario4_massExitStress());
  results.push(scenario5_scoreConvergence());

  console.log("\n" + "═".repeat(60));
  console.log("SUMMARY:");
  const names = [
    "1. Early Bird Advantage",
    "2. Late Entry Loss",
    "3. Zero-Sum Verification",
    "4. Mass Exit Stress",
    "5. Score Convergence",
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
