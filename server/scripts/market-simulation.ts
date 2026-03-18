/**
 * BuilderScout Conviction Market Economic Simulation
 *
 * Mirrors production talent-market.ts formulas exactly:
 * - round4() at all computation points
 * - redistributePool takes explicit globalPool target (not ratio scaling)
 * - unlock computes newGlobalPool = oldGlobalPool - grossReturned, then redistributes
 * - lock computes newGlobalPool = oldGlobalPool + amountToPool, then redistributes
 *
 * Invariant check uses BOTH:
 * - Strict 0.01 threshold (logged as info when breached)
 * - Production tolerance max(1, pool*0.001) (scenario fails only on this breach)
 *
 * Seeded LCG PRNG for deterministic, reproducible results.
 */

const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;
const MIN_SCORE_RATIO = 0.01;

let invariantFailures = 0;
let strictBreaches = 0;

let rngState = 42;
function seedRng(seed: number) { rngState = seed; }
function rng(): number {
  rngState = (rngState * 1664525 + 1013904223) & 0x7fffffff;
  return rngState / 0x7fffffff;
}
function rngInt(min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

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
      ? round4(b.totalShares * getScoreRatio(b.normalizedScore) / totalCV * targetGlobalPool)
      : 0;
    b.totalScoutLocked = builderPoolShare;
    b.sharePrice = b.totalShares > 0 ? round4(builderPoolShare / b.totalShares) : getScoreRatio(b.normalizedScore);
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
  if (diff > 0.01) {
    strictBreaches++;
  }
  const prodTol = Math.max(1, globalPool * 0.001);
  if (diff > prodTol) {
    console.log(`  [INVARIANT FAIL] ${label}: pool=${globalPool.toFixed(4)} pos=${totalPositionValue.toFixed(4)} diff=${diff.toFixed(4)} prodTol=${prodTol.toFixed(4)}`);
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
  builder.feesEarned += builderFee;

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

  state.userNetSpent.set(userId, (state.userNetSpent.get(userId) ?? 0) + amount);

  const newGlobalPool = getGlobalPool(state);
  redistributePool(state, newGlobalPool);
  enforceInvariant(state, `lock(${userId},b${builderId},${amount})`);
  return { unitsToMint, builderFee, amountToPool };
}

function unlockScout(state: SimState, userId: string, builderId: number, sharesToSell: number): { grossReturned: number; burnAmount: number; netReturned: number } {
  const pos = state.positions.find(p => p.userId === userId && p.builderId === builderId);
  if (!pos || pos.shares <= 0) throw new Error(`No position for ${userId} on builder ${builderId}`);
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
  redistributePool(state, newGlobalPool);

  const isFullExit = round4(pos.shares - actualUnits) < 0.001;
  if (isFullExit) {
    state.positions.splice(state.positions.indexOf(pos), 1);
  } else {
    const proportionSold = actualUnits / pos.shares;
    pos.shares = round4(pos.shares - actualUnits);
    pos.totalScoutInvested = round4(pos.totalScoutInvested * (1 - proportionSold));
  }

  state.userNetReceived.set(userId, (state.userNetReceived.get(userId) ?? 0) + netReturned);
  enforceInvariant(state, `unlock(${userId},b${builderId})`);
  return { grossReturned, burnAmount, netReturned };
}

function changeScores(state: SimState, newScores: Map<number, number>): void {
  for (const [builderId, score] of newScores) {
    const builder = state.builders.find(b => b.id === builderId);
    if (builder) builder.normalizedScore = round4(score);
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
  return round4(pos.shares * builder.sharePrice);
}

function createState(builderConfigs: Array<{ id: number; name: string; score: number }>): SimState {
  const totalRaw = builderConfigs.reduce((s, c) => s + c.score, 0);
  return {
    builders: builderConfigs.map(c => ({
      id: c.id, name: c.name,
      normalizedScore: totalRaw > 0 ? round4((c.score / totalRaw) * 100) : round4(100 / builderConfigs.length),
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

function printBuilderFees(state: SimState) {
  console.log("  Per-builder fees:");
  for (const b of state.builders) {
    if (b.feesEarned > 0) console.log(`    ${b.name}: ${b.feesEarned.toFixed(4)} SCOUT`);
  }
  const sumFees = state.builders.reduce((s, b) => s + b.feesEarned, 0);
  const match = Math.abs(sumFees - state.totalBuilderFees) < 0.01;
  console.log(`  Sum=${sumFees.toFixed(4)} agg=${state.totalBuilderFees.toFixed(4)} ${match ? "✓" : "✗"}`);
}

function scenario1_earlyBirdAdvantage(): boolean {
  console.log("\n=== SCENARIO 1: Early Bird Advantage ===");
  invariantFailures = 0; strictBreaches = 0;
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
  console.log(`  Profit: ${pnl > 0 ? "PASS" : "FAIL"}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);
  printUserPnL(state, ["earlyBird", "lateBacker"]);
  printBuilderFees(state);

  const result = invariantFailures === 0 && pnl > 0;
  console.log(`  SCENARIO 1: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario2_lateEntryLoss(): boolean {
  console.log("\n=== SCENARIO 2: Late Entry Loss ===");
  invariantFailures = 0; strictBreaches = 0;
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
  console.log(`  Loss: ${pnl < 0 ? "PASS" : "FAIL"}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);
  printUserPnL(state, ["earlyUser", "lateUser"]);
  printBuilderFees(state);

  const result = invariantFailures === 0 && pnl < 0;
  console.log(`  SCENARIO 2: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario3_zeroSumVerification(): boolean {
  console.log("\n=== SCENARIO 3: Zero-Sum Verification ===");
  invariantFailures = 0; strictBreaches = 0;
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
  const conservationTol = Math.max(1, totalInvested * 0.001);
  const conserved = conservationDiff < conservationTol;
  const poolDrained = residualPool < 1;

  console.log(`  Gains=${totalGains.toFixed(4)} Losses=${totalLosses.toFixed(4)} Burned=${state.totalBurned.toFixed(4)} Fees=${state.totalBuilderFees.toFixed(4)}`);
  console.log(`  Conservation: diff=${conservationDiff.toFixed(6)} tol=${conservationTol.toFixed(2)} ${conserved ? "PASS" : "FAIL"}`);
  console.log(`  Pool drained: ${poolDrained ? "PASS" : "FAIL"}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);
  printBuilderFees(state);

  const result = invariantFailures === 0 && conserved && poolDrained;
  console.log(`  SCENARIO 3: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario4_massExitStress(): boolean {
  console.log("\n=== SCENARIO 4: Mass Exit Stress Test ===");
  invariantFailures = 0; strictBreaches = 0;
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
  const conservationTol = Math.max(1, totalInvested * 0.001);
  const poolEmpty = residualPool < 1;
  const noPositions = state.positions.length === 0;
  const conserved = conservationDiff < conservationTol;

  console.log(`  ${M} users, ${N} builders, invested=${totalInvested}`);
  console.log(`  returned=${totalReturned.toFixed(4)} burned=${totalBurnedLocal.toFixed(4)} fees=${state.totalBuilderFees.toFixed(4)} residual=${residualPool.toFixed(4)}`);
  console.log(`  Conservation: diff=${conservationDiff.toFixed(4)} tol=${conservationTol.toFixed(2)} ${conserved ? "PASS" : "FAIL"}`);
  console.log(`  Pool: ${poolEmpty ? "PASS" : "FAIL"}, Positions: ${noPositions ? "PASS" : "FAIL"}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);
  printBuilderFees(state);

  const result = invariantFailures === 0 && poolEmpty && noPositions && conserved;
  console.log(`  SCENARIO 4: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario5_scoreConvergence(): boolean {
  console.log("\n=== SCENARIO 5: Score Convergence ===");
  invariantFailures = 0; strictBreaches = 0;
  const state = createState([
    { id: 1, name: "A", score: 90 },
    { id: 2, name: "B", score: 10 },
    { id: 3, name: "C", score: 50 },
  ]);

  lockScout(state, "x", 1, 100);
  lockScout(state, "y", 2, 100);
  lockScout(state, "z", 3, 100);
  const before = { x: getPositionValue(state, "x", 1), y: getPositionValue(state, "y", 2), z: getPositionValue(state, "z", 3) };

  const eq = round4(100 / 3);
  changeScores(state, new Map([[1, eq], [2, eq], [3, eq]]));
  const p = state.builders.map(b => b.sharePrice);
  console.log(`  Prices: ${p.map(v => v.toFixed(6)).join(", ")}`);

  const converge = Math.abs(p[0] - p[1]) < 0.01 && Math.abs(p[1] - p[2]) < 0.01;
  const yGained = getPositionValue(state, "y", 2) > before.y;
  const xLost = getPositionValue(state, "x", 1) < before.x;
  console.log(`  Converge: ${converge ? "PASS" : "FAIL"}, B+: ${yGained ? "PASS" : "FAIL"}, A-: ${xLost ? "PASS" : "FAIL"}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);

  const result = invariantFailures === 0 && converge && yGained && xLost;
  console.log(`  SCENARIO 5: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario6_singleBuilder(): boolean {
  console.log("\n=== SCENARIO 6: Single Builder Edge Case ===");
  invariantFailures = 0; strictBreaches = 0;
  const state = createState([{ id: 1, name: "Solo", score: 100 }]);

  lockScout(state, "a", 1, 500);
  lockScout(state, "b", 1, 300);
  const vBefore = getPositionValue(state, "a", 1);

  changeScores(state, new Map([[1, 100]]));
  const noChange = Math.abs(getPositionValue(state, "a", 1) - vBefore) < 0.01;
  console.log(`  Unchanged: ${noChange ? "PASS" : "FAIL"}`);

  unlockScout(state, "a", 1, state.positions.find(p => p.userId === "a")!.shares);
  unlockScout(state, "b", 1, state.positions.find(p => p.userId === "b")!.shares);
  const poolEmpty = getGlobalPool(state) < 1;
  console.log(`  Pool empty: ${poolEmpty ? "PASS" : "FAIL"}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);
  printBuilderFees(state);

  const result = invariantFailures === 0 && noChange && poolEmpty;
  console.log(`  SCENARIO 6: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario7_scoreDropsToZero(): boolean {
  console.log("\n=== SCENARIO 7: Score Drops to Near-Zero ===");
  invariantFailures = 0; strictBreaches = 0;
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
  console.log(`  Collapsed: ${collapsed ? "PASS" : "FAIL"}, Loss: ${loserLoss ? "PASS" : "FAIL"}, Gain: ${winnerGain ? "PASS" : "FAIL"}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);
  printUserPnL(state, ["loser", "winner"]);
  printBuilderFees(state);

  const result = invariantFailures === 0 && collapsed && loserLoss && winnerGain;
  console.log(`  SCENARIO 7: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario8_timestepSimulation(): boolean {
  console.log("\n=== SCENARIO 8: Timestep Simulation (N=5, M=10, T=100) ===");
  invariantFailures = 0; strictBreaches = 0;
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
        userBal.set(uid, round4(bal - amount));
        locks++;
      }
    } else if (roll < 0.7) {
      const eligible = state.positions.filter(p => p.shares > 0.01);
      if (eligible.length > 0) {
        const pos = eligible[rngInt(0, eligible.length - 1)];
        const sharesToSell = round4(pos.shares * (0.1 + rng() * 0.9));
        if (sharesToSell > 0.001) {
          const r = unlockScout(state, pos.userId, pos.builderId, sharesToSell);
          userBal.set(pos.userId, round4((userBal.get(pos.userId) ?? 0) + r.netReturned));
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
      for (const [k, v] of scores) scores.set(k, round4((v / total) * 100));
      changeScores(state, scores);
      scoreChanges++;
    }
  }

  const pool = getGlobalPool(state);
  const totalOps = locks + unlockCt + scoreChanges;
  console.log(`  ${T} steps: ${locks} locks, ${unlockCt} unlocks, ${scoreChanges} score changes`);
  console.log(`  Pool=${pool.toFixed(4)}, positions=${state.positions.length}, burned=${state.totalBurned.toFixed(4)}, fees=${state.totalBuilderFees.toFixed(4)}`);
  console.log(`  Strict 0.01 breaches: ${strictBreaches}, Production invariant fails: ${invariantFailures}`);
  printUserPnL(state, Array.from({ length: M }, (_, i) => `u${i}`));
  printBuilderFees(state);

  const result = invariantFailures === 0;
  console.log(`  SCENARIO 8: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function runAll() {
  console.log("╔══════════════════════════════════════════════════════════════╗");
  console.log("║  BuilderScout Conviction Market Economic Simulation         ║");
  console.log("║  Production-faithful round4() — Seeded PRNG — Deterministic ║");
  console.log("╚══════════════════════════════════════════════════════════════╝");
  console.log(`\nConfig: lockFee=${BUILDER_BUY_FEE_RATE} burnFee=${UNLOCK_BURN_FEE_RATE} minScore=${MIN_SCORE_RATIO}`);
  console.log(`Dual invariant check:`);
  console.log(`  - Strict 0.01: counted as informational breaches (round4 causes accumulation)`);
  console.log(`  - Production max(1, pool*0.001): scenario fails on breach (matches checkPoolInvariant)`);
  console.log(`redistributePool takes explicit targetGlobalPool — matches production exactly`);
  console.log(`round4() at all points matching talent-market.ts`);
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

  console.log("\n" + "═".repeat(64));
  const names = [
    "1. Early Bird Advantage", "2. Late Entry Loss",
    "3. Zero-Sum", "4. Mass Exit Stress",
    "5. Score Convergence", "6. Single Builder",
    "7. Near-Zero Score", "8. Timestep (5×10×100)",
  ];
  for (let i = 0; i < results.length; i++) console.log(`  ${names[i]}: ${results[i] ? "✓ PASS" : "✗ FAIL"}`);
  const allPass = results.every(r => r);
  console.log(`\n  OVERALL: ${allPass ? "ALL PASSED ✓" : "SOME FAILED ✗"}`);
  console.log("═".repeat(64));
  process.exit(allPass ? 0 : 1);
}

runAll();
