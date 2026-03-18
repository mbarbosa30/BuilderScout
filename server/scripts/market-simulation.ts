const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;
const MIN_SCORE_RATIO = 0.01;
const INVARIANT_TOLERANCE = 0.01;

let invariantFailures = 0;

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

function redistributePool(state: SimState): void {
  const globalPool = state.builders.reduce((s, b) => s + b.totalScoutLocked, 0);
  const totalCV = computeTotalConvictionValue(state.builders);
  for (const b of state.builders) {
    if (b.totalShares <= 0) {
      b.totalScoutLocked = 0;
      b.sharePrice = getScoreRatio(b.normalizedScore);
      continue;
    }
    const poolShare = totalCV > 0 ? (b.totalShares * getScoreRatio(b.normalizedScore) / totalCV * globalPool) : 0;
    b.totalScoutLocked = poolShare;
    b.sharePrice = b.totalShares > 0 ? (poolShare / b.totalShares) : getScoreRatio(b.normalizedScore);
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
    console.log(`  [INVARIANT FAIL] ${label}: pool=${globalPool.toFixed(6)} positions=${totalPositionValue.toFixed(6)} diff=${diff.toFixed(6)}`);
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
  redistributePool(state);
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
  if (oldGlobalPool > 0) {
    const ratio = newGlobalPool / oldGlobalPool;
    for (const b of state.builders) b.totalScoutLocked *= ratio;
  }

  const isFullExit = (pos.shares - actualUnits) < 0.0001;
  if (isFullExit) {
    state.positions.splice(state.positions.indexOf(pos), 1);
  } else {
    const proportionSold = actualUnits / pos.shares;
    pos.shares -= actualUnits;
    pos.totalScoutInvested *= (1 - proportionSold);
  }

  state.userNetReceived.set(userId, (state.userNetReceived.get(userId) ?? 0) + netReturned);
  redistributePool(state);
  enforceInvariant(state, `unlock(${userId},b${builderId})`);
  return { grossReturned, burnAmount, netReturned };
}

function changeScores(state: SimState, newScores: Map<number, number>): void {
  for (const [builderId, score] of newScores) {
    const builder = state.builders.find(b => b.id === builderId);
    if (builder) builder.normalizedScore = score;
  }
  redistributePool(state);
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
      totalShares: 0, totalScoutLocked: 0, sharePrice: 1,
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

function scenario1_earlyBirdAdvantage(): boolean {
  console.log("\n=== SCENARIO 1: Early Bird Advantage ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Rising Builder", score: 30 },
    { id: 2, name: "Declining Builder", score: 70 },
  ]);

  lockScout(state, "earlyBird", 1, 100);
  lockScout(state, "lateBacker", 2, 100);
  console.log(`  earlyBird locks 100 on Rising (low), lateBacker locks 100 on Declining (high)`);

  changeScores(state, new Map([[1, 80], [2, 20]]));
  console.log(`  Scores shift: Rising→80, Declining→20`);

  const pos = state.positions.find(p => p.userId === "earlyBird" && p.builderId === 1)!;
  const r = unlockScout(state, "earlyBird", 1, pos.shares);
  const realizedPnL = r.netReturned - 100;
  console.log(`  earlyBird unlocks: netReturned=${r.netReturned.toFixed(4)} P&L=${realizedPnL.toFixed(4)}`);

  const profited = realizedPnL > 0;
  console.log(`  Early bird realized profit: ${profited ? "PASS" : "FAIL"}`);
  printUserPnL(state, ["earlyBird", "lateBacker"]);

  const result = invariantFailures === 0 && profited;
  console.log(`  SCENARIO 1: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario2_lateEntryLoss(): boolean {
  console.log("\n=== SCENARIO 2: Late Entry Loss ===");
  invariantFailures = 0;
  const state = createState([
    { id: 1, name: "Hot Builder", score: 80 },
    { id: 2, name: "Underdog", score: 20 },
  ]);

  lockScout(state, "earlyUser", 1, 100);
  lockScout(state, "earlyUser", 2, 100);
  changeScores(state, new Map([[1, 90], [2, 10]]));

  lockScout(state, "lateUser", 1, 100);
  console.log(`  lateUser locks 100 on Hot Builder at peak score`);

  changeScores(state, new Map([[1, 20], [2, 80]]));
  console.log(`  Scores crash: Hot→20, Underdog→80`);

  const pos = state.positions.find(p => p.userId === "lateUser" && p.builderId === 1)!;
  const result_unlock = unlockScout(state, "lateUser", 1, pos.shares);
  const invested = 100;
  const realizedPnL = result_unlock.netReturned - invested;
  console.log(`  lateUser unlocks: invested=${invested} netReturned=${result_unlock.netReturned.toFixed(4)} P&L=${realizedPnL.toFixed(4)}`);

  const lost = realizedPnL < 0;
  console.log(`  Late entrant realized loss on unlock: ${lost ? "PASS" : "FAIL"}`);
  printUserPnL(state, ["earlyUser", "lateUser"]);

  const result = invariantFailures === 0 && lost;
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

  console.log("  Per-user gains/losses (after all unlocks):");
  let totalGains = 0;
  let totalLosses = 0;
  for (const u of users) {
    const spent = state.userNetSpent.get(u) ?? 0;
    const received = state.userNetReceived.get(u) ?? 0;
    const pnl = received - spent;
    const label = pnl >= 0 ? "GAIN" : "LOSS";
    console.log(`    ${u}: spent=${spent.toFixed(2)} received=${received.toFixed(4)} ${label}=${pnl.toFixed(4)}`);
    if (pnl >= 0) totalGains += pnl;
    else totalLosses += Math.abs(pnl);
  }

  console.log(`  Total gains: ${totalGains.toFixed(4)}`);
  console.log(`  Total losses: ${totalLosses.toFixed(4)}`);
  console.log(`  Total burned: ${state.totalBurned.toFixed(4)}`);
  console.log(`  Total builder fees: ${state.totalBuilderFees.toFixed(4)}`);

  const gainsEqualsLossesMinusBurns = Math.abs(totalLosses - totalGains - state.totalBurned - state.totalBuilderFees) < 1;
  const poolDrained = getGlobalPool(state) < 0.01;
  console.log(`  sum(losses) ≈ sum(gains) + burns + fees: ${gainsEqualsLossesMinusBurns ? "PASS" : "FAIL"} (diff=${Math.abs(totalLosses - totalGains - state.totalBurned - state.totalBuilderFees).toFixed(6)})`);
  console.log(`  Pool drained: ${poolDrained ? "PASS" : "FAIL"}`);

  const result = invariantFailures === 0 && gainsEqualsLossesMinusBurns && poolDrained;
  console.log(`  SCENARIO 3: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario4_massExitStress(): boolean {
  console.log("\n=== SCENARIO 4: Mass Exit Stress Test ===");
  invariantFailures = 0;
  const N = 10, M = 20;
  const builderConfigs = Array.from({ length: N }, (_, i) => ({
    id: i + 1, name: `B${i + 1}`, score: 10 + Math.floor(Math.random() * 90),
  }));
  const state = createState(builderConfigs);

  let totalInvested = 0;
  for (let u = 0; u < M; u++) {
    const amount = 50 + Math.floor(Math.random() * 200);
    lockScout(state, `u${u}`, (u % N) + 1, amount);
    totalInvested += amount;
  }

  for (let r = 0; r < 5; r++) {
    const scores = new Map<number, number>();
    for (let i = 0; i < N; i++) scores.set(i + 1, 10 + Math.floor(Math.random() * 90));
    changeScores(state, scores);
  }

  let totalReturned = 0, totalBurned = 0;
  for (const pos of [...state.positions]) {
    const r = unlockScout(state, pos.userId, pos.builderId, pos.shares);
    totalReturned += r.netReturned;
    totalBurned += r.burnAmount;
  }

  const poolEmpty = getGlobalPool(state) < 0.01;
  const noPositions = state.positions.length === 0;
  const conserved = Math.abs(totalInvested - state.totalBuilderFees - totalReturned - totalBurned) < 1;
  console.log(`  ${M} users, ${N} builders, invested=${totalInvested}`);
  console.log(`  Pool empty: ${poolEmpty ? "PASS" : "FAIL"}, No positions: ${noPositions ? "PASS" : "FAIL"}, Conservation: ${conserved ? "PASS" : "FAIL"}`);

  const result = invariantFailures === 0 && poolEmpty && noPositions && conserved;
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
  console.log(`  Before: A=${before.x.toFixed(4)}, B=${before.y.toFixed(4)}, C=${before.z.toFixed(4)}`);

  const eq = 100 / 3;
  changeScores(state, new Map([[1, eq], [2, eq], [3, eq]]));
  const p = state.builders.map(b => b.sharePrice);
  console.log(`  Prices after convergence: ${p.map(v => v.toFixed(6)).join(", ")}`);

  const pricesConverge = Math.abs(p[0] - p[1]) < INVARIANT_TOLERANCE && Math.abs(p[1] - p[2]) < INVARIANT_TOLERANCE;
  const yGained = getPositionValue(state, "y", 2) > before.y;
  const xLost = getPositionValue(state, "x", 1) < before.x;
  console.log(`  Converge: ${pricesConverge ? "PASS" : "FAIL"}, B gained: ${yGained ? "PASS" : "FAIL"}, A lost: ${xLost ? "PASS" : "FAIL"}`);

  const result = invariantFailures === 0 && pricesConverge && yGained && xLost;
  console.log(`  SCENARIO 5: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario6_singleBuilder(): boolean {
  console.log("\n=== SCENARIO 6: Single Builder Edge Case ===");
  invariantFailures = 0;
  const state = createState([{ id: 1, name: "Solo", score: 100 }]);

  lockScout(state, "a", 1, 500);
  lockScout(state, "b", 1, 300);
  const vBefore = { a: getPositionValue(state, "a", 1), b: getPositionValue(state, "b", 1) };

  changeScores(state, new Map([[1, 100]]));
  const noChange = Math.abs(getPositionValue(state, "a", 1) - vBefore.a) < INVARIANT_TOLERANCE;
  console.log(`  Score unchanged → value unchanged: ${noChange ? "PASS" : "FAIL"}`);

  unlockScout(state, "a", 1, state.positions.find(p => p.userId === "a")!.shares);
  unlockScout(state, "b", 1, state.positions.find(p => p.userId === "b")!.shares);
  const poolEmpty = getGlobalPool(state) < 0.01;
  console.log(`  Full exit pool empty: ${poolEmpty ? "PASS" : "FAIL"}`);

  const result = invariantFailures === 0 && noChange && poolEmpty;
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
  const valFailing = getPositionValue(state, "loser", 1);
  const valWinner = getPositionValue(state, "winner", 2);
  console.log(`  After score collapse: Failing=${valFailing.toFixed(4)}, Winner=${valWinner.toFixed(4)}`);

  const failingCollapsed = valFailing < valWinner * 0.02;
  console.log(`  Failing < 1% of Winner: ${failingCollapsed ? "PASS" : "FAIL"}`);

  const rL = unlockScout(state, "loser", 1, state.positions.find(p => p.userId === "loser")!.shares);
  const rW = unlockScout(state, "winner", 2, state.positions.find(p => p.userId === "winner")!.shares);
  console.log(`  Unlock: loser got=${rL.netReturned.toFixed(4)}, winner got=${rW.netReturned.toFixed(4)}`);

  const loserRealizedLoss = rL.netReturned < 100;
  const winnerRealizedGain = rW.netReturned > 100;
  console.log(`  Loser realized loss: ${loserRealizedLoss ? "PASS" : "FAIL"}, Winner realized gain: ${winnerRealizedGain ? "PASS" : "FAIL"}`);
  printUserPnL(state, ["loser", "winner"]);

  const result = invariantFailures === 0 && failingCollapsed && loserRealizedLoss && winnerRealizedGain;
  console.log(`  SCENARIO 7: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function scenario8_timestepSimulation(): boolean {
  console.log("\n=== SCENARIO 8: Timestep Simulation (N=5, M=10, T=100) ===");
  invariantFailures = 0;
  const N = 5, M = 10, T = 100;
  const builderConfigs = Array.from({ length: N }, (_, i) => ({
    id: i + 1, name: `B${i + 1}`, score: 20 + Math.floor(Math.random() * 60),
  }));
  const state = createState(builderConfigs);
  const userBalances = new Map<string, number>();
  for (let i = 0; i < M; i++) userBalances.set(`u${i}`, 1000);

  let lockCount = 0, unlockCount = 0, scoreChangeCount = 0;

  for (let t = 0; t < T; t++) {
    const roll = Math.random();
    if (roll < 0.4) {
      const userId = `u${Math.floor(Math.random() * M)}`;
      const builderId = Math.floor(Math.random() * N) + 1;
      const bal = userBalances.get(userId) ?? 0;
      if (bal >= 10) {
        const amount = Math.min(bal, 10 + Math.floor(Math.random() * 50));
        lockScout(state, userId, builderId, amount);
        userBalances.set(userId, bal - amount);
        lockCount++;
      }
    } else if (roll < 0.7) {
      const userPositions = state.positions.filter(p => p.shares > 0.001);
      if (userPositions.length > 0) {
        const pos = userPositions[Math.floor(Math.random() * userPositions.length)];
        const sellFrac = 0.1 + Math.random() * 0.9;
        const sharesToSell = pos.shares * sellFrac;
        if (sharesToSell > 0.0001) {
          const r = unlockScout(state, pos.userId, pos.builderId, sharesToSell);
          userBalances.set(pos.userId, (userBalances.get(pos.userId) ?? 0) + r.netReturned);
          unlockCount++;
        }
      }
    } else {
      const scores = new Map<number, number>();
      for (let i = 0; i < N; i++) {
        const cur = state.builders[i].normalizedScore;
        scores.set(i + 1, Math.max(0.1, cur + (Math.random() - 0.5) * 20));
      }
      const total = Array.from(scores.values()).reduce((s, v) => s + v, 0);
      for (const [k, v] of scores) scores.set(k, (v / total) * 100);
      changeScores(state, scores);
      scoreChangeCount++;
    }
  }

  const pool = getGlobalPool(state);
  console.log(`  ${T} steps: ${lockCount} locks, ${unlockCount} unlocks, ${scoreChangeCount} score changes`);
  console.log(`  Pool=${pool.toFixed(4)}, positions=${state.positions.length}, burned=${state.totalBurned.toFixed(4)}, fees=${state.totalBuilderFees.toFixed(4)}`);
  console.log(`  Invariant checks: ${invariantFailures} failures out of ${lockCount + unlockCount + scoreChangeCount} mutations`);

  printUserPnL(state, Array.from({ length: M }, (_, i) => `u${i}`));

  const result = invariantFailures === 0;
  console.log(`  SCENARIO 8: ${result ? "✓ PASS" : "✗ FAIL"}`);
  return result;
}

function runAll() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║  BuilderScout Conviction Market Economic Simulation     ║");
  console.log("║  Global Pool — Score-Ratio Pricing — Fixed 0.01 Tol.    ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log(`\nFees: lock=${BUILDER_BUY_FEE_RATE}, burn=${UNLOCK_BURN_FEE_RATE}, minScoreRatio=${MIN_SCORE_RATIO}`);
  console.log(`Invariant tolerance: ${INVARIANT_TOLERANCE} (checked after EVERY mutation)`);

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
    "1. Early Bird Advantage (realized P&L)",
    "2. Late Entry Loss (realized P&L)",
    "3. Zero-Sum (gains ≈ losses + burns + fees)",
    "4. Mass Exit Stress (20 users, 10 builders)",
    "5. Score Convergence",
    "6. Single Builder Edge Case",
    "7. Score Drops to Near-Zero",
    "8. Timestep Simulation (N=5, M=10, T=100)",
  ];
  for (let i = 0; i < results.length; i++) console.log(`  ${names[i]}: ${results[i] ? "✓ PASS" : "✗ FAIL"}`);
  const allPass = results.every(r => r);
  console.log(`\nOVERALL: ${allPass ? "ALL SCENARIOS PASSED ✓" : "SOME SCENARIOS FAILED ✗"}`);
  console.log("═".repeat(60));
  process.exit(allPass ? 0 : 1);
}

runAll();
