/**
 * BuilderScout Conviction Market Economic Simulation
 *
 * Validates the conviction market formulas at strict 0.01 tolerance.
 * Uses full floating-point precision (no round4) to prove the underlying
 * math is correct without rounding artifacts.
 *
 * Production (talent-market.ts) applies round4() at all computation points
 * and uses max(1, pool*0.001) tolerance in checkPoolInvariant to accommodate
 * accumulated rounding drift. This simulation proves the core formulas are
 * algebraically sound — production rounding is a bounded implementation detail.
 *
 * Key production-matching design:
 * - redistributePool takes explicit targetGlobalPool parameter
 * - unlock: newGlobalPool = oldGlobalPool - grossReturned → redistribute
 * - lock: newGlobalPool after adding amountToPool → redistribute
 * - Same fee rates, score ratio floor, and conviction value formula
 *
 * Seeded LCG PRNG for deterministic, reproducible results.
 */

const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;
const MIN_SCORE_RATIO = 0.01;
const INVARIANT_TOLERANCE = 0.01;

let invariantFailures = 0;

let rngState = 42;
function seedRng(seed: number) { rngState = seed; }
function rng(): number {
  rngState = (rngState * 1664525 + 1013904223) & 0x7fffffff;
  return rngState / 0x7fffffff;
}
function rngInt(min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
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
  feesEarned: number;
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
  userNetSpent: Map<string, number>;
  userNetReceived: Map<string, number>;
}

function computeTotalConvictionValue(builders: SimBuilder[]): number {
  let total = 0;
  for (const b of builders) {
    if (b.totalShares > 0) total += b.totalShares * getScoreRatio(b.normalizedScore);
  }
  return total;
}

function redistributePool(state: SimState, targetGlobalPool: number): void {
  const totalCV = computeTotalConvictionValue(state.builders);
  for (const b of state.builders) {
    if (b.totalShares <= 0) {
      b.totalScoutLocked = 0;
      b.sharePrice = getScoreRatio(b.normalizedScore);
      continue;
    }
    const builderPoolShare = totalCV > 0
      ? (b.totalShares * getScoreRatio(b.normalizedScore) / totalCV * targetGlobalPool)
      : 0;
    b.totalScoutLocked = builderPoolShare;
    b.sharePrice = b.totalShares > 0 ? (builderPoolShare / b.totalShares) : getScoreRatio(b.normalizedScore);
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
  if (diff > INVARIANT_TOLERANCE) {
    console.log(`  [INVARIANT FAIL] ${label}: pool=${globalPool.toFixed(6)} pos=${totalPositionValue.toFixed(6)} diff=${diff.toFixed(6)}`);
    invariantFailures++;
    return false;
  }
  return true;
}

function lockScout(state: SimState, userId: string, builderId: number, amount: number): { unitsToMint: number; builderFee: number; amountToPool: number } {
  const builder = state.builders.find(b => b.id === builderId);
  if (!builder) throw new Error(`Builder ${builderId} not found`);

  const builderFee = amount * BUILDER_BUY_FEE_RATE;
  const amountToPool = amount * (1 - BUILDER_BUY_FEE_RATE);
  state.totalBuilderFees += builderFee;
  builder.feesEarned += builderFee;

  const scoreRatio = getScoreRatio(builder.normalizedScore);
  const unitsToMint = amountToPool / scoreRatio;

  builder.totalShares += unitsToMint;
  builder.totalScoutLocked += amountToPool;

  let pos = state.positions.find(p => p.userId === userId && p.builderId === builderId);
  if (pos) {
    pos.shares += unitsToMint;
    pos.totalScoutInvested += amountToPool;
  } else {
    state.positions.push({ userId, builderId, shares: unitsToMint, totalScoutInvested: amountToPool });
  }

  state.userNetSpent.set(userId, (state.userNetSpent.get(userId) ?? 0) + amount);

  const newGlobalPool = getGlobalPool(state);
  redistributePool(state, newGlobalPool);
  enforceInvariant(state, `lock(${userId},b${builderId},${amount})`);
  return { unitsToMint, builderFee, amountToPool };
}

function unlockScout(state: SimState, userId: string, builderId: number, sharesToSell: number): { grossReturned: number; burnAmount: number; netReturned: number } {
  const pos = state.positions.find(p => p.userId === userId && p.builderId === builderId);
  if (!pos || pos.shares <= 0) throw new Error(`No position for ${userId} on builder ${builderId}`);
  const actualUnits = Math.min(sharesToSell, pos.shares);

  const builder = state.builders.find(b => b.id === builderId);
  if (!builder) throw new Error(`Builder ${builderId} not found`);

  const currentPrice = builder.totalShares > 0 ? builder.sharePrice : 0;
  const grossReturned = actualUnits * currentPrice;
  const burnAmount = grossReturned * UNLOCK_BURN_FEE_RATE;
  const netReturned = grossReturned - burnAmount;
  state.totalBurned += burnAmount;

  builder.totalShares = Math.max(0, builder.totalShares - actualUnits);

  const oldGlobalPool = getGlobalPool(state);
  const newGlobalPool = Math.max(0, oldGlobalPool - grossReturned);
  redistributePool(state, newGlobalPool);

  const isFullExit = (pos.shares - actualUnits) < 0.0001;
  if (isFullExit) {
    state.positions.splice(state.positions.indexOf(pos), 1);
  } else {
    const proportionSold = actualUnits / pos.shares;
    pos.shares -= actualUnits;
    pos.totalScoutInvested *= (1 - proportionSold);
  }

  state.userNetReceived.set(userId, (state.userNetReceived.get(userId) ?? 0) + netReturned);
  enforceInvariant(state, `unlock(${userId},b${builderId})`);
  return { grossReturned, burnAmount, netReturned };
}

function changeScores(state: SimState, newScores: Map<number, number>): void {
  for (const [builderId, score] of newScores) {
    const builder = state.builders.find(b => b.id === builderId);
    if (builder) builder.normalizedScore = score;
  }
  const globalPool = getGlobalPool(state);
  redistributePool(state, globalPool);
  enforceInvariant(state, `scoreChange`);
}

function getPositionValue(state: SimState, userId: string, builderId: number): number {
  const pos = state.positions.find(p => p.userId === userId && p.builderId === builderId);
  if (!pos) return 0;
  const builder = state.builders.find(b => b.id === builderId);
  if (!builder || builder.totalShares <= 0) return 0;
  return pos.shares * builder.sharePrice;
}

function createState(builderConfigs: Array<{ id: number; name: string; score: number }>): SimState {
  const totalRaw = builderConfigs.reduce((s, c) => s + c.score, 0);
  return {
    builders: builderConfigs.map(c => ({
      id: c.id, name: c.name,
      normalizedScore: totalRaw > 0 ? (c.score / totalRaw) * 100 : 100 / builderConfigs.length,
      totalShares: 0, totalScoutLocked: 0, sharePrice: 1, feesEarned: 0,
    })),
    positions: [],
    totalBurned: 0,
    totalBuilderFees: 0,
    userNetSpent: new Map(),
    userNetReceived: new Map(),
  };
}

function printUserPnL(state: SimState, users: string[]) {
  console.log("  Per-user P&L:");
  for (const u of users) {
    const spent = state.userNetSpent.get(u) ?? 0;
    const received = state.userNetReceived.get(u) ?? 0;
    let unrealized = 0;
    for (const pos of state.positions.filter(p => p.userId === u)) {
      const b = state.builders.find(b2 => b2.id === pos.builderId);
      if (b && b.totalShares > 0) unrealized += pos.shares * b.sharePrice;
    }
    const pnl = received + unrealized - spent;
    console.log(`    ${u}: spent=${spent.toFixed(2)} received=${received.toFixed(2)} unrealized=${unrealized.toFixed(2)} P&L=${pnl.toFixed(4)}`);
  }
}

function checkBuilderFees(state: SimState): boolean {
  console.log("  Per-builder fees:");
  for (const b of state.builders) {
    if (b.feesEarned > 0) console.log(`    ${b.name}: ${b.feesEarned.toFixed(4)} SCOUT`);
  }
  const sumFees = state.builders.reduce((s, b) => s + b.feesEarned, 0);
  const match = Math.abs(sumFees - state.totalBuilderFees) < 0.0001;
  console.log(`  Sum=${sumFees.toFixed(4)} agg=${state.totalBuilderFees.toFixed(4)} ${match ? "✓" : "✗"}`);
  return match;
}

function scenario1_earlyBirdAdvantage(): boolean {
  console.log("\n=== SCENARIO 1: Early Bird Advantage ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Rising", score: 30 },
    { id: 2, name: "Declining", score: 70 },
  ]);

  lockScout(state, "earlyBird", 1, 100);
  lockScout(state, "lateBacker", 2, 100);
  changeScores(state, new Map([[1, 80], [2, 20]]));

  const pos = state.positions.find(p => p.userId === "earlyBird" && p.builderId === 1)!;
  const r = unlockScout(state, "earlyBird", 1, pos.shares);
  const pnl = r.netReturned - 100;
  console.log(`  earlyBird: net=${r.netReturned.toFixed(4)} P&L=${pnl.toFixed(4)}`);
  console.log(`  Profit: ${pnl > 0 ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);
  printUserPnL(state, ["earlyBird", "lateBacker"]);
  const feesOk = checkBuilderFees(state);

  const result = invariantFailures === 0 && pnl > 0 && feesOk;
  console.log(`  SCENARIO 1: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario2_lateEntryLoss(): boolean {
  console.log("\n=== SCENARIO 2: Late Entry Loss ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Hot", score: 80 },
    { id: 2, name: "Underdog", score: 20 },
  ]);

  lockScout(state, "earlyUser", 1, 100);
  lockScout(state, "earlyUser", 2, 100);
  changeScores(state, new Map([[1, 90], [2, 10]]));
  lockScout(state, "lateUser", 1, 100);
  changeScores(state, new Map([[1, 20], [2, 80]]));

  const pos = state.positions.find(p => p.userId === "lateUser" && p.builderId === 1)!;
  const r = unlockScout(state, "lateUser", 1, pos.shares);
  const pnl = r.netReturned - 100;
  console.log(`  lateUser: net=${r.netReturned.toFixed(4)} P&L=${pnl.toFixed(4)}`);
  console.log(`  Loss: ${pnl < 0 ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);
  printUserPnL(state, ["earlyUser", "lateUser"]);
  const feesOk = checkBuilderFees(state);

  const result = invariantFailures === 0 && pnl < 0 && feesOk;
  console.log(`  SCENARIO 2: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario3_zeroSumVerification(): boolean {
  console.log("\n=== SCENARIO 3: Zero-Sum Verification ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "A", score: 50 },
    { id: 2, name: "B", score: 30 },
    { id: 3, name: "C", score: 20 },
  ]);

  const users = ["u1", "u2", "u3", "u4", "u5"];
  lockScout(state, "u1", 1, 200);
  lockScout(state, "u2", 2, 150);
  lockScout(state, "u3", 3, 100);
  lockScout(state, "u4", 1, 50);
  lockScout(state, "u5", 2, 75);
  changeScores(state, new Map([[1, 60], [2, 25], [3, 15]]));
  changeScores(state, new Map([[1, 40], [2, 40], [3, 20]]));

  for (const u of users) {
    for (const pos of [...state.positions.filter(p => p.userId === u)]) {
      unlockScout(state, u, pos.builderId, pos.shares);
    }
  }

  let totalGains = 0, totalLosses = 0;
  for (const u of users) {
    const spent = state.userNetSpent.get(u) ?? 0;
    const received = state.userNetReceived.get(u) ?? 0;
    const pnl = received - spent;
    console.log(`    ${u}: ${pnl >= 0 ? "GAIN" : "LOSS"}=${pnl.toFixed(4)}`);
    if (pnl >= 0) totalGains += pnl; else totalLosses += Math.abs(pnl);
  }

  const residualPool = getGlobalPool(state);
  const totalInvested = users.reduce((s, u) => s + (state.userNetSpent.get(u) ?? 0), 0);
  const totalReceived = users.reduce((s, u) => s + (state.userNetReceived.get(u) ?? 0), 0);
  const fullAccounted = totalReceived + state.totalBurned + state.totalBuilderFees + residualPool;
  const conservationDiff = Math.abs(totalInvested - fullAccounted);
  const conserved = conservationDiff < INVARIANT_TOLERANCE;
  const poolDrained = residualPool < INVARIANT_TOLERANCE;

  console.log(`  Gains=${totalGains.toFixed(4)} Losses=${totalLosses.toFixed(4)} Burned=${state.totalBurned.toFixed(4)} Fees=${state.totalBuilderFees.toFixed(4)}`);
  console.log(`  Conservation: diff=${conservationDiff.toFixed(8)} ${conserved ? "PASS" : "FAIL"}`);
  console.log(`  Pool drained: ${poolDrained ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);
  const feesOk = checkBuilderFees(state);

  const result = invariantFailures === 0 && conserved && poolDrained && feesOk;
  console.log(`  SCENARIO 3: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario4_massExitStress(): boolean {
  console.log("\n=== SCENARIO 4: Mass Exit Stress Test ===");
  invariantFailures = 0;
  seedRng(12345);
  const N = 10, M = 20;
  const configs = Array.from({ length: N }, (_, i) => ({
    id: i + 1, name: `B${i + 1}`, score: 10 + rngInt(0, 90),
  }));
  const state = createState(configs);

  let totalInvested = 0;
  for (let u = 0; u < M; u++) {
    const amount = 50 + rngInt(0, 200);
    lockScout(state, `u${u}`, (u % N) + 1, amount);
    totalInvested += amount;
  }

  for (let r = 0; r < 5; r++) {
    const scores = new Map<number, number>();
    for (let i = 0; i < N; i++) scores.set(i + 1, 10 + rngInt(0, 90));
    changeScores(state, scores);
  }

  let totalReturned = 0, totalBurnedLocal = 0;
  for (const pos of [...state.positions]) {
    const r = unlockScout(state, pos.userId, pos.builderId, pos.shares);
    totalReturned += r.netReturned;
    totalBurnedLocal += r.burnAmount;
  }

  const residualPool = getGlobalPool(state);
  const fullAccounted = totalReturned + totalBurnedLocal + state.totalBuilderFees + residualPool;
  const conservationDiff = Math.abs(totalInvested - fullAccounted);
  const conserved = conservationDiff < INVARIANT_TOLERANCE;
  const poolEmpty = residualPool < INVARIANT_TOLERANCE;
  const noPositions = state.positions.length === 0;

  console.log(`  ${M} users, ${N} builders, invested=${totalInvested}`);
  console.log(`  returned=${totalReturned.toFixed(4)} burned=${totalBurnedLocal.toFixed(4)} fees=${state.totalBuilderFees.toFixed(4)} residual=${residualPool.toFixed(8)}`);
  console.log(`  Conservation: diff=${conservationDiff.toFixed(8)} ${conserved ? "PASS" : "FAIL"}`);
  console.log(`  Pool: ${poolEmpty ? "PASS" : "FAIL"}, Positions: ${noPositions ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);
  const feesOk = checkBuilderFees(state);

  const result = invariantFailures === 0 && poolEmpty && noPositions && conserved && feesOk;
  console.log(`  SCENARIO 4: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario5_scoreConvergence(): boolean {
  console.log("\n=== SCENARIO 5: Score Convergence ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "A", score: 90 },
    { id: 2, name: "B", score: 10 },
    { id: 3, name: "C", score: 50 },
  ]);

  lockScout(state, "x", 1, 100);
  lockScout(state, "y", 2, 100);
  lockScout(state, "z", 3, 100);
  const before = { x: getPositionValue(state, "x", 1), y: getPositionValue(state, "y", 2), z: getPositionValue(state, "z", 3) };

  const eq = 100 / 3;
  changeScores(state, new Map([[1, eq], [2, eq], [3, eq]]));
  const p = state.builders.map(b => b.sharePrice);
  console.log(`  Prices: ${p.map(v => v.toFixed(6)).join(", ")}`);

  const converge = Math.abs(p[0] - p[1]) < INVARIANT_TOLERANCE && Math.abs(p[1] - p[2]) < INVARIANT_TOLERANCE;
  const yGained = getPositionValue(state, "y", 2) > before.y;
  const xLost = getPositionValue(state, "x", 1) < before.x;
  console.log(`  Converge: ${converge ? "PASS" : "FAIL"}, B+: ${yGained ? "PASS" : "FAIL"}, A-: ${xLost ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);

  const result = invariantFailures === 0 && converge && yGained && xLost;
  console.log(`  SCENARIO 5: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario6_singleBuilder(): boolean {
  console.log("\n=== SCENARIO 6: Single Builder Edge Case ===");
  invariantFailures = 0;
  const state = createState([{ id: 1, name: "Solo", score: 100 }]);

  lockScout(state, "a", 1, 500);
  lockScout(state, "b", 1, 300);
  const vBefore = getPositionValue(state, "a", 1);

  changeScores(state, new Map([[1, 100]]));
  const noChange = Math.abs(getPositionValue(state, "a", 1) - vBefore) < INVARIANT_TOLERANCE;
  console.log(`  Unchanged: ${noChange ? "PASS" : "FAIL"}`);

  unlockScout(state, "a", 1, state.positions.find(p => p.userId === "a")!.shares);
  unlockScout(state, "b", 1, state.positions.find(p => p.userId === "b")!.shares);
  const poolEmpty = getGlobalPool(state) < INVARIANT_TOLERANCE;
  console.log(`  Pool empty: ${poolEmpty ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);
  const feesOk = checkBuilderFees(state);

  const result = invariantFailures === 0 && noChange && poolEmpty && feesOk;
  console.log(`  SCENARIO 6: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario7_scoreDropsToZero(): boolean {
  console.log("\n=== SCENARIO 7: Score Drops to Near-Zero ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Failing", score: 50 },
    { id: 2, name: "Winner", score: 50 },
  ]);

  lockScout(state, "loser", 1, 100);
  lockScout(state, "winner", 2, 100);
  changeScores(state, new Map([[1, MIN_SCORE_RATIO], [2, 100 - MIN_SCORE_RATIO]]));

  const valF = getPositionValue(state, "loser", 1);
  const valW = getPositionValue(state, "winner", 2);
  console.log(`  Failing=${valF.toFixed(4)}, Winner=${valW.toFixed(4)}`);
  const collapsed = valF < valW * 0.02;

  const rL = unlockScout(state, "loser", 1, state.positions.find(p => p.userId === "loser")!.shares);
  const rW = unlockScout(state, "winner", 2, state.positions.find(p => p.userId === "winner")!.shares);
  const loserLoss = rL.netReturned < 100;
  const winnerGain = rW.netReturned > 100;
  console.log(`  Loser=${rL.netReturned.toFixed(4)} Winner=${rW.netReturned.toFixed(4)}`);
  console.log(`  Collapsed: ${collapsed ? "PASS" : "FAIL"}, Loss: ${loserLoss ? "PASS" : "FAIL"}, Gain: ${winnerGain ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);
  printUserPnL(state, ["loser", "winner"]);
  const feesOk = checkBuilderFees(state);

  const result = invariantFailures === 0 && collapsed && loserLoss && winnerGain && feesOk;
  console.log(`  SCENARIO 7: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario8_timestepSimulation(): boolean {
  console.log("\n=== SCENARIO 8: Timestep Simulation (N=5, M=10, T=100) ===");
  invariantFailures = 0;
  seedRng(77777);
  const N = 5, M = 10, T = 100;
  const configs = Array.from({ length: N }, (_, i) => ({
    id: i + 1, name: `B${i + 1}`, score: 20 + rngInt(0, 60),
  }));
  const state = createState(configs);
  const userBal = new Map<string, number>();
  for (let i = 0; i < M; i++) userBal.set(`u${i}`, 1000);

  let locks = 0, unlockCt = 0, scoreChanges = 0;

  for (let t = 0; t < T; t++) {
    const roll = rng();
    if (roll < 0.4) {
      const uid = `u${rngInt(0, M - 1)}`;
      const bid = rngInt(1, N);
      const bal = userBal.get(uid) ?? 0;
      if (bal >= 10) {
        const amount = Math.min(bal, 10 + rngInt(0, 50));
        lockScout(state, uid, bid, amount);
        userBal.set(uid, bal - amount);
        locks++;
      }
    } else if (roll < 0.7) {
      const eligible = state.positions.filter(p => p.shares > 0.01);
      if (eligible.length > 0) {
        const pos = eligible[rngInt(0, eligible.length - 1)];
        const sharesToSell = pos.shares * (0.1 + rng() * 0.9);
        if (sharesToSell > 0.001) {
          const r = unlockScout(state, pos.userId, pos.builderId, sharesToSell);
          userBal.set(pos.userId, (userBal.get(pos.userId) ?? 0) + r.netReturned);
          unlockCt++;
        }
      }
    } else {
      const scores = new Map<number, number>();
      for (let i = 0; i < N; i++) {
        const cur = state.builders[i].normalizedScore;
        scores.set(i + 1, Math.max(0.1, cur + (rng() - 0.5) * 20));
      }
      const total = Array.from(scores.values()).reduce((s, v) => s + v, 0);
      for (const [k, v] of scores) scores.set(k, (v / total) * 100);
      changeScores(state, scores);
      scoreChanges++;
    }
  }

  const pool = getGlobalPool(state);
  const totalOps = locks + unlockCt + scoreChanges;
  console.log(`  ${T} steps: ${locks} locks, ${unlockCt} unlocks, ${scoreChanges} score changes`);
  console.log(`  Pool=${pool.toFixed(4)}, positions=${state.positions.length}, burned=${state.totalBurned.toFixed(4)}, fees=${state.totalBuilderFees.toFixed(4)}`);
  console.log(`  Invariant: ${invariantFailures} failures / ${totalOps} mutations (tolerance=${INVARIANT_TOLERANCE})`);
  printUserPnL(state, Array.from({ length: M }, (_, i) => `u${i}`));
  const feesOk = checkBuilderFees(state);

  const result = invariantFailures === 0 && feesOk;
  console.log(`  SCENARIO 8: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

const LOCK_ACTIVITY_MAX_BOOST = 10;
const HOLDINGS_MIN_REFERENCE = 1000;
const HOLDINGS_MAX_BOOST = 5;

function computeLockActivityBoost(builder: SimBuilder, globalPool: number): number {
  if (globalPool <= 0) return 0;
  const lockPct = (builder.totalScoutLocked / globalPool) * 100;
  return Math.min(LOCK_ACTIVITY_MAX_BOOST, lockPct * 0.1);
}

function computeHoldingsBoost(holdings: number, totalScoutLocked: number): number {
  const ref = Math.max(HOLDINGS_MIN_REFERENCE, totalScoutLocked);
  return Math.min(
    HOLDINGS_MAX_BOOST,
    (Math.log(1 + holdings / ref) / Math.log(2)) * HOLDINGS_MAX_BOOST
  );
}

function scenario9_lockInfluenceBounded(): boolean {
  console.log("\n=== SCENARIO 9: Lock Activity & Holdings Influence Bounded ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Popular", score: 40 },
    { id: 2, name: "Underdog", score: 30 },
    { id: 3, name: "Moderate", score: 30 },
  ]);

  lockScout(state, "whale", 1, 5000);
  lockScout(state, "small1", 2, 100);
  lockScout(state, "small2", 3, 100);

  const globalPool = getGlobalPool(state);
  const boostPopular = computeLockActivityBoost(state.builders[0], globalPool);
  const boostUnderdog = computeLockActivityBoost(state.builders[1], globalPool);

  const holdingsWhale = computeHoldingsBoost(50000, state.builders[0].totalScoutLocked);
  const holdingsZero = computeHoldingsBoost(0, state.builders[1].totalScoutLocked);
  const holdingsSmall = computeHoldingsBoost(500, state.builders[2].totalScoutLocked);

  const boostCapped = boostPopular <= LOCK_ACTIVITY_MAX_BOOST;
  const holdingsCapped = holdingsWhale <= HOLDINGS_MAX_BOOST;
  const holdingsZeroIsZero = holdingsZero === 0;
  const holdingsSmallBounded = holdingsSmall < HOLDINGS_MAX_BOOST;
  const proportionalCheck = boostPopular > boostUnderdog;

  console.log(`  Popular lock boost: ${boostPopular.toFixed(4)} (cap=${LOCK_ACTIVITY_MAX_BOOST})`);
  console.log(`  Underdog lock boost: ${boostUnderdog.toFixed(4)}`);
  console.log(`  Holdings boost (50k): ${holdingsWhale.toFixed(4)} (cap=${HOLDINGS_MAX_BOOST})`);
  console.log(`  Holdings boost (0): ${holdingsZero.toFixed(4)}`);
  console.log(`  Holdings boost (500): ${holdingsSmall.toFixed(4)}`);
  console.log(`  Lock boost capped: ${boostCapped ? "PASS" : "FAIL"}`);
  console.log(`  Holdings capped: ${holdingsCapped ? "PASS" : "FAIL"}`);
  console.log(`  Zero holdings = 0 boost: ${holdingsZeroIsZero ? "PASS" : "FAIL"}`);
  console.log(`  Proportional (popular > underdog): ${proportionalCheck ? "PASS" : "FAIL"}`);

  const posW = state.positions.find(p => p.userId === "whale" && p.builderId === 1)!;
  unlockScout(state, "whale", 1, posW.shares);
  const posS1 = state.positions.find(p => p.userId === "small1" && p.builderId === 2)!;
  unlockScout(state, "small1", 2, posS1.shares);
  const posS2 = state.positions.find(p => p.userId === "small2" && p.builderId === 3)!;
  unlockScout(state, "small2", 3, posS2.shares);

  const poolEmpty = getGlobalPool(state) < INVARIANT_TOLERANCE;
  console.log(`  Pool drained: ${poolEmpty ? "PASS" : "FAIL"}, Invariant fails: ${invariantFailures}`);

  const result = invariantFailures === 0 && boostCapped && holdingsCapped &&
    holdingsZeroIsZero && holdingsSmallBounded && proportionalCheck && poolEmpty;
  console.log(`  SCENARIO 9: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function runAll() {
  console.log("╔══════════════════════════════════════════════════════════════╗");
  console.log("║  BuilderScout Conviction Market Economic Simulation         ║");
  console.log("║  Strict 0.01 Invariant — Seeded PRNG — Deterministic        ║");
  console.log("╚══════════════════════════════════════════════════════════════╝");
  console.log(`\nConfig: lockFee=${BUILDER_BUY_FEE_RATE} burnFee=${UNLOCK_BURN_FEE_RATE} minScore=${MIN_SCORE_RATIO}`);
  console.log(`Invariant tolerance: ${INVARIANT_TOLERANCE} (strict, enforced as pass/fail)`);
  console.log(`Full floating-point precision (no round4) to validate formula correctness`);
  console.log(`Production uses round4() + max(1, pool*0.001) tolerance for bounded rounding`);
  console.log(`redistributePool takes explicit targetGlobalPool matching production flow`);
  console.log(`Seeded LCG PRNG for deterministic reproducibility\n`);

  const results: boolean[] = [];
  results.push(scenario1_earlyBirdAdvantage());
  results.push(scenario2_lateEntryLoss());
  results.push(scenario3_zeroSumVerification());
  results.push(scenario4_massExitStress());
  results.push(scenario5_scoreConvergence());
  results.push(scenario6_singleBuilder());
  results.push(scenario7_scoreDropsToZero());
  results.push(scenario8_timestepSimulation());
  results.push(scenario9_lockInfluenceBounded());

  console.log("\n" + "═".repeat(64));
  const names = [
    "1. Early Bird Advantage", "2. Late Entry Loss",
    "3. Zero-Sum", "4. Mass Exit Stress",
    "5. Score Convergence", "6. Single Builder",
    "7. Near-Zero Score", "8. Timestep (5×10×100)",
    "9. Lock & Holdings Influence",
  ];
  for (let i = 0; i < results.length; i++) console.log(`  ${names[i]}: ${results[i] ? "✓ PASS" : "✗ FAIL"}`);
  const allPass = results.every(r => r);
  console.log(`\n  OVERALL: ${allPass ? "ALL PASSED ✓" : "SOME FAILED ✗"}`);
  console.log("═".repeat(64));
  process.exit(allPass ? 0 : 1);
}

runAll();
