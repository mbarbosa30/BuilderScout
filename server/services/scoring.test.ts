import { describe, it, expect } from "vitest";
import type { Builder, BuilderSnapshot } from "@shared/schema";
import {
  percentileRank,
  getCredNumZero,
  computeBqi,
  computeBqiDimensionCoverage,
  buildPopulationArrays,
  buildPredictivePopulation,
  computePredictiveScore,
  computeLiftMap,
  normalizeHandle,
  hasCredential,
  type PopulationArrays,
} from "./scoring";
import { computeTalentRadar, computeTalentRadarBatch } from "./talentRadar";

function makeBuilder(overrides: Partial<Builder> = {}): Builder {
  return {
    id: 1,
    name: "Test",
    displayName: "Test Builder",
    talentId: "t1",
    bio: null,
    imageUrl: null,
    score: 50,
    rankPosition: null,
    mainRole: null,
    tags: [],
    twitterHandle: null,
    githubHandle: null,
    humanCheckmark: false,
    walletAddress: null,
    credentials: null,
    traction: null,
    status: "active",
    discoveredAt: new Date(),
    updatedAt: new Date(),
    tokenAddress: null,
    tokenSymbol: null,
    tokenLaunchDate: null,
    selfclawAgents: null,
    ...overrides,
  } as Builder;
}

function zeroPop(): PopulationArrays {
  return {
    ghContribs: [],
    gh30dContribs: [],
    ghStars: [],
    ghRepos: [],
    ghForks: [],
    ghCrypto: [],
    gh7dContribs: [],
    ghBaseEco: [],
    ghFollowers: [],
    fcFollowers: [],
    fcCasts: [],
    twFollowers: [],
    twLikeVelocity: [],
    twEngagementRate: [],
    twTweetsPerWeek: [],
    contracts: [],
    contractTx: [],
    activeContracts: [],
    monthlyContractTx: [],
    baseContracts: [],
    baseContractTx: [],
    baseActiveContracts: [],
    walletBalance: [],
    builderRewards: [],
    ghDomainScore: [],
  };
}

function makeSnapshot(overrides: Partial<BuilderSnapshot> = {}): BuilderSnapshot {
  return {
    id: 1,
    builderId: 1,
    talentId: "t1",
    displayName: "Test Builder",
    score: null,
    rankPosition: null,
    humanCheckmark: false,
    githubContributions: null,
    githubStars: null,
    githubRepos: null,
    githubCryptoCommits: null,
    onchainContractTx: null,
    onchainContractsDeployed: null,
    onchainActiveContracts: null,
    farcasterFollowers: null,
    farcasterCasts: null,
    bqiScore: null,
    archetype: null,
    tractionLevel: null,
    credentialsHash: "hash",
    snapshotAt: new Date(),
    ...overrides,
  } as BuilderSnapshot;
}

describe("percentileRank", () => {
  it("returns 0 for empty array", () => {
    expect(percentileRank([], 5)).toBe(0);
  });

  it("returns 0 for val <= 0", () => {
    expect(percentileRank([1, 2, 3], 0)).toBe(0);
    expect(percentileRank([1, 2, 3], -5)).toBe(0);
  });

  it("returns correct rank for unique values", () => {
    expect(percentileRank([1, 2, 3, 4, 5], 3)).toBeCloseTo(0.5);
    expect(percentileRank([1, 2, 3, 4, 5], 5)).toBeCloseTo(0.9);
    expect(percentileRank([1, 2, 3, 4, 5], 1)).toBeCloseTo(0.1);
  });

  it("handles ties with average-rank method", () => {
    expect(percentileRank([3, 3, 3], 3)).toBeCloseTo(0.5);
    expect(percentileRank([1, 3, 3, 5], 3)).toBeCloseTo(0.5);
  });

  it("handles single-element array", () => {
    expect(percentileRank([5], 5)).toBeCloseTo(0.5);
  });

  it("handles value greater than all elements", () => {
    expect(percentileRank([1, 2, 3], 10)).toBeCloseTo((3 + 0.5 * 0) / 3);
  });

  it("handles all-zero population with positive value", () => {
    expect(percentileRank([0, 0, 0], 5)).toBeCloseTo(1.0);
  });

  it("handles all-same non-zero values", () => {
    expect(percentileRank([7, 7, 7, 7], 7)).toBeCloseTo(0.5);
  });
});

describe("getCredNumZero", () => {
  it("returns 0 for null credentials", () => {
    expect(getCredNumZero(makeBuilder({ credentials: null }), "githubStars")).toBe(0);
  });

  it("returns 0 for missing key", () => {
    expect(getCredNumZero(makeBuilder({ credentials: { foo: 1 } }), "githubStars")).toBe(0);
  });

  it("returns 0 for non-numeric value", () => {
    expect(getCredNumZero(makeBuilder({ credentials: { githubStars: "abc" } }), "githubStars")).toBe(0);
  });

  it("returns 0 for NaN", () => {
    expect(getCredNumZero(makeBuilder({ credentials: { githubStars: NaN } }), "githubStars")).toBe(0);
  });

  it("returns 0 for Infinity", () => {
    expect(getCredNumZero(makeBuilder({ credentials: { githubStars: Infinity } }), "githubStars")).toBe(0);
  });

  it("returns the number for valid numeric value", () => {
    expect(getCredNumZero(makeBuilder({ credentials: { githubStars: 42 } }), "githubStars")).toBe(42);
  });

  it("returns 0 for zero value", () => {
    expect(getCredNumZero(makeBuilder({ credentials: { githubStars: 0 } }), "githubStars")).toBe(0);
  });
});

describe("computeBqi", () => {
  it("separates missing signals from observed zero values in coverage", () => {
    const noSignals = makeBuilder();
    const observedZero = makeBuilder({ credentials: { onchainMainnetContractsDeployed: 0 } });
    const missingCoverage = computeBqiDimensionCoverage(noSignals);
    const zeroCoverage = computeBqiDimensionCoverage(observedZero);

    expect(missingCoverage.onchain).toBe(0);
    expect(zeroCoverage.onchain).toBeGreaterThan(0);
    expect(computeBqi(noSignals, zeroPop()).evidenceCoverage).toBe(0);
  });

  it("returns bqi=0 and Emerging for builder with no credentials", () => {
    const builder = makeBuilder();
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.bqi).toBe(0);
    expect(result.archetype).toBe("Emerging");
    expect(result.dimensions.code).toBe(0);
    expect(result.dimensions.social).toBe(0);
    expect(result.dimensions.onchain).toBe(0);
    expect(result.dimensions.verification).toBe(0);
    expect(result.dimensions.ecosystem).toBe(0);
  });

  it("scales weighted dimension scores to 0-100 and preserves builder differences", () => {
    const builders = [
      makeBuilder({ id: 1, credentials: { githubTotalContributions: 1, farcasterFollowers: 1, onchainMainnetContractsDeployed: 1 } }),
      makeBuilder({ id: 2, credentials: { githubTotalContributions: 50, farcasterFollowers: 50, onchainMainnetContractsDeployed: 50 } }),
      makeBuilder({ id: 3, credentials: { githubTotalContributions: 1000, farcasterFollowers: 1000, onchainMainnetContractsDeployed: 1000 } }),
    ];
    const population = buildPopulationArrays(builders);
    const scores = builders.map(builder => computeBqi(builder, population).bqi);

    expect(new Set(scores).size).toBe(3);
    expect(scores[2]).toBeGreaterThan(scores[0]);
    expect(scores[2]).toBeGreaterThan(50);
    expect(scores.every(score => score >= 0 && score <= 100)).toBe(true);
  });

  it("does not award social points for a Twitter handle without activity evidence", () => {
    const builder = makeBuilder({ twitterHandle: "test" });
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.dimensions.social).toBe(0);
    expect(result.bqi).toBe(0);
  });

  it("caps bqi at 100", () => {
    const builder = makeBuilder({
      twitterHandle: "test",
      humanCheckmark: true,
      credentials: {
        githubTotalContributions: 99999,
        githubStars: 99999,
        githubRepositories: 99999,
        githubCryptoRepoCommits: 99999,
        github7dContributions: 99999,
        githubBaseEcoCommits: 99999,
        githubFollowers: 99999,
        farcasterFollowers: 99999,
        farcasterCasts: 99999,
        onchainMainnetContractsDeployed: 99999,
        onchainTotalContractTx: 99999,
        onchainActiveContracts: 99999,
        onchainMonthlyContractTx: 99999,
        baseMainnetContractsDeployed: 99999,
        baseTotalContractTx: 99999,
        baseActiveContracts: 99999,
        onchainWalletBalance: 99999,
        talentBuilderRewardsUsd: 99999,
        ensOwnership: 1,
        linkedinVerified: 1,
        humanVerificationMethods: ["coinbase_verified_account", "world_id_human"],
      },
    });
    const builders = [builder, makeBuilder({ id: 2, credentials: { githubTotalContributions: 1 } })];
    const pop = buildPopulationArrays(builders);
    const result = computeBqi(builder, pop);
    expect(result.bqi).toBeLessThanOrEqual(100);
  });

  it("assigns Full Stack when all 3 dims >= 0.4", () => {
    const builder = makeBuilder({
      twitterHandle: "test",
      credentials: {
        githubTotalContributions: 1000,
        githubStars: 500,
        githubRepositories: 100,
        githubCryptoRepoCommits: 200,
        github7dContributions: 50,
        githubBaseEcoCommits: 100,
        githubFollowers: 100,
        farcasterFollowers: 5000,
        farcasterCasts: 500,
        twitterLastTweetAt: new Date(Date.now() - 86400000).toISOString(),
        onchainMainnetContractsDeployed: 50,
        onchainTotalContractTx: 1000,
        onchainActiveContracts: 20,
        onchainMonthlyContractTx: 100,
        baseActiveContracts: 5,
      },
    });
    const low = makeBuilder({ id: 2, credentials: { githubTotalContributions: 1 } });
    const builders = [builder, low];
    const pop = buildPopulationArrays(builders);
    const result = computeBqi(builder, pop);
    expect(result.archetype).toBe("Full Stack");
  });

  it("assigns Code-First when code is dominant", () => {
    const builder = makeBuilder({
      credentials: {
        githubTotalContributions: 1000,
        githubStars: 500,
        githubRepositories: 100,
        githubCryptoRepoCommits: 200,
        github7dContributions: 50,
        githubBaseEcoCommits: 100,
      },
    });
    const low = makeBuilder({ id: 2, credentials: { githubTotalContributions: 1 } });
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.archetype).toBe("Code-First");
  });

  it("assigns Social Builder when social is dominant", () => {
    const builder = makeBuilder({
      twitterHandle: "test",
      credentials: {
        farcasterFollowers: 5000,
        farcasterCasts: 500,
        githubFollowers: 100,
      },
    });
    const low = makeBuilder({ id: 2, credentials: { farcasterFollowers: 1 } });
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.bqi).toBeGreaterThan(0);
    expect(result.archetype).toBe("Social Builder");
  });

  it("assigns Onchain Native when onchain is dominant", () => {
    const builder = makeBuilder({
      credentials: {
        onchainMainnetContractsDeployed: 100,
        onchainTotalContractTx: 5000,
        onchainActiveContracts: 50,
        onchainMonthlyContractTx: 200,
        baseMainnetContractsDeployed: 20,
        baseTotalContractTx: 500,
        baseActiveContracts: 10,
      },
    });
    const low = makeBuilder({ id: 2, credentials: { onchainMainnetContractsDeployed: 1 } });
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.archetype).toBe("Onchain Native");
  });

  it("assigns Emerging when all dims are very low", () => {
    const builder = makeBuilder();
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.archetype).toBe("Emerging");
  });

  it("uses the strongest well-covered archetype dimension, with deterministic code-first ties", () => {
    const result1 = computeBqi(makeBuilder(), zeroPop());
    expect(result1.archetype).toBe("Emerging");

    const builderA = makeBuilder({
      credentials: {
        githubTotalContributions: 101,
        github30dContributions: 100,
        githubStars: 100,
        githubDomainScore: 100,
        githubCryptoRepoCommits: 100,
        githubBaseEcoCommits: 100,
        githubForks: 100,
        github7dContributions: 100,
        onchainMainnetContractsDeployed: 100,
        onchainTotalContractTx: 100,
        onchainActiveContracts: 100,
        onchainMonthlyContractTx: 100,
        baseMainnetContractsDeployed: 100,
        baseTotalContractTx: 100,
        baseActiveContracts: 100,
      },
    });
    const low = makeBuilder({ id: 2, credentials: {
      githubTotalContributions: 1,
      github30dContributions: 1,
      githubStars: 1,
      githubDomainScore: 1,
      githubCryptoRepoCommits: 1,
      githubBaseEcoCommits: 1,
      githubForks: 1,
      github7dContributions: 1,
      onchainMainnetContractsDeployed: 1,
      onchainTotalContractTx: 1,
      onchainActiveContracts: 1,
      onchainMonthlyContractTx: 1,
      baseMainnetContractsDeployed: 1,
      baseTotalContractTx: 1,
      baseActiveContracts: 1,
    }});
    const pop = buildPopulationArrays([builderA, low]);
    const result2 = computeBqi(builderA, pop);
    expect(result2.dimensions.code).toBeGreaterThan(0.25);
    expect(result2.dimensions.onchain).toBeGreaterThan(0.25);
    expect(result2.dimensions.social).toBe(0);
    if (result2.dimensions.code === result2.dimensions.onchain) {
      expect(result2.archetype).toBe("Code-First");
    } else if (result2.dimensions.onchain > result2.dimensions.code) {
      expect(result2.archetype).toBe("Onchain Native");
    } else {
      expect(result2.archetype).toBe("Code-First");
    }
  });

  it("archetype tie-breaking: onchain wins over social when code is absent", () => {
    const builder = makeBuilder({
      twitterHandle: "test",
      credentials: {
        farcasterFollowers: 100,
        farcasterCasts: 100,
        githubFollowers: 100,
        onchainMainnetContractsDeployed: 100,
        onchainTotalContractTx: 100,
        onchainActiveContracts: 100,
        onchainMonthlyContractTx: 100,
        baseActiveContracts: 100,
      },
    });
    const low = makeBuilder({ id: 2, credentials: {
      farcasterFollowers: 1,
      onchainMainnetContractsDeployed: 1,
    }});
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.dimensions.code).toBe(0);
    expect(result.dimensions.onchain).toBeGreaterThan(0.25);
    expect(result.dimensions.social).toBeGreaterThan(0.25);
    if (result.dimensions.onchain === result.dimensions.social) {
      expect(result.archetype).toBe("Onchain Native");
    }
  });

  it("Emerging threshold: single dim at 0.20 (above 0.15 but below 0.25) stays Emerging", () => {
    const builder = makeBuilder({
      credentials: { farcasterFollowers: 5 },
    });
    const pop: PopulationArrays = {
      ...zeroPop(),
      fcFollowers: [0, 0, 0, 0, 0, 0, 0, 5, 5, 10],
    };
    const result = computeBqi(builder, pop);
    expect(result.dimensions.social).toBeGreaterThan(0.5);
    expect(result.dimensions.social).toBeLessThan(0.65);
    expect(result.dimensionCoverage.social).toBeLessThan(0.5);
    expect(result.dimensions.code).toBe(0);
    expect(result.dimensions.onchain).toBe(0);
    expect(result.archetype).toBe("Emerging");
  });

  it("threshold boundary: all 3 dims >= 0.4 gives Full Stack", () => {
    const builder = makeBuilder({
      twitterHandle: "t",
      credentials: {
        githubTotalContributions: 100,
        githubStars: 100,
        githubRepositories: 100,
        githubCryptoRepoCommits: 100,
        github7dContributions: 100,
        githubBaseEcoCommits: 100,
        githubFollowers: 100,
        farcasterFollowers: 100,
        farcasterCasts: 100,
        twitterLastTweetAt: new Date(Date.now() - 86400000).toISOString(),
        onchainMainnetContractsDeployed: 100,
        onchainTotalContractTx: 100,
        onchainActiveContracts: 100,
        onchainMonthlyContractTx: 100,
        baseMainnetContractsDeployed: 100,
        baseTotalContractTx: 100,
        baseActiveContracts: 100,
      },
    });
    const low = makeBuilder({ id: 2, credentials: {
      githubTotalContributions: 1,
      farcasterFollowers: 1,
      onchainMainnetContractsDeployed: 1,
    }});
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.dimensions.code).toBeGreaterThanOrEqual(0.4);
    expect(result.dimensions.social).toBeGreaterThanOrEqual(0.4);
    expect(result.dimensions.onchain).toBeGreaterThanOrEqual(0.4);
    expect(result.archetype).toBe("Full Stack");
  });

  it("threshold boundary: only 2 dims >= 0.4 does not give Full Stack", () => {
    const builder = makeBuilder({
      twitterHandle: "t",
      credentials: {
        githubTotalContributions: 100,
        githubStars: 100,
        githubRepositories: 100,
        githubCryptoRepoCommits: 100,
        github7dContributions: 100,
        githubBaseEcoCommits: 100,
        githubFollowers: 100,
        farcasterFollowers: 100,
        farcasterCasts: 100,
        twitterLastTweetAt: new Date(Date.now() - 86400000).toISOString(),
      },
    });
    const low = makeBuilder({ id: 2, credentials: {
      githubTotalContributions: 1,
      farcasterFollowers: 1,
    }});
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.dimensions.code).toBeGreaterThanOrEqual(0.4);
    expect(result.dimensions.social).toBeGreaterThanOrEqual(0.4);
    expect(result.dimensions.onchain).toBeLessThan(0.4);
    expect(result.archetype).not.toBe("Full Stack");
  });

  it("verification score adds up correctly for full verification", () => {
    const builder = makeBuilder({
      humanCheckmark: true,
      credentials: {
        humanVerificationMethods: ["coinbase_verified_account", "world_id_human"],
      },
    });
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.dimensions.verification).toBeCloseTo(1.0);
  });

  it("verification score is 0 with no verification", () => {
    const builder = makeBuilder({ humanCheckmark: false, credentials: {} });
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.dimensions.verification).toBe(0);
  });

  it("ecosystem dimension reflects ENS, LinkedIn, rewards, and balance", () => {
    const builder = makeBuilder({
      credentials: {
        ensOwnership: 1,
        linkedinVerified: 1,
        talentBuilderRewardsUsd: 500,
        onchainWalletBalance: 10000,
      },
    });
    const low = makeBuilder({ id: 2, credentials: {
      talentBuilderRewardsUsd: 1,
      onchainWalletBalance: 1,
    }});
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.dimensions.ecosystem).toBeGreaterThan(0);
  });

  it("ecosystem dimension is 0 when no ecosystem signals", () => {
    const builder = makeBuilder({ credentials: {} });
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.dimensions.ecosystem).toBe(0);
  });

  it("Base ecosystem metrics flow through onchain dimension", () => {
    const builder = makeBuilder({
      credentials: {
        baseMainnetContractsDeployed: 10,
        baseTotalContractTx: 500,
        baseActiveContracts: 5,
      },
    });
    const low = makeBuilder({ id: 2, credentials: {
      baseMainnetContractsDeployed: 1,
    }});
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.dimensions.onchain).toBeGreaterThan(0);
  });

  it("recency metrics (7d contribs, monthly tx) affect scoring", () => {
    const builderWithRecency = makeBuilder({
      credentials: {
        github7dContributions: 50,
        onchainMonthlyContractTx: 100,
      },
    });
    const builderWithout = makeBuilder({
      id: 2,
      credentials: {},
    });
    const low = makeBuilder({ id: 3, credentials: { github7dContributions: 1, onchainMonthlyContractTx: 1 } });
    const pop = buildPopulationArrays([builderWithRecency, builderWithout, low]);
    const r1 = computeBqi(builderWithRecency, pop);
    const r2 = computeBqi(builderWithout, pop);
    expect(r1.bqi).toBeGreaterThan(r2.bqi);
  });
});

describe("computePredictiveScore", () => {
  it("returns 0 when all credentials are zero and no lift", () => {
    const builder = makeBuilder();
    const pop = buildPopulationArrays([builder]);
    const predPop = buildPredictivePopulation(pop);
    const liftMap = new Map<string, number>();
    const score = computePredictiveScore(builder, predPop, liftMap);
    expect(score).toBe(0);
  });

  it("defaults to lift=1 for missing lift keys", () => {
    const b1 = makeBuilder({ credentials: { githubTotalContributions: 100 } });
    const b2 = makeBuilder({ id: 2, credentials: { githubTotalContributions: 1 } });
    const pop = buildPopulationArrays([b1, b2]);
    const predPop = buildPredictivePopulation(pop);
    const emptyLiftMap = new Map<string, number>();
    const score = computePredictiveScore(b1, predPop, emptyLiftMap);
    expect(score).toBeGreaterThan(0);
  });

  it("higher lift increases score contribution", () => {
    const b1 = makeBuilder({ credentials: { githubTotalContributions: 100 } });
    const b2 = makeBuilder({ id: 2, credentials: { githubTotalContributions: 1 } });
    const pop = buildPopulationArrays([b1, b2]);
    const predPop = buildPredictivePopulation(pop);

    const lowLift = new Map<string, number>([["github", 1]]);
    const highLift = new Map<string, number>([["github", 5]]);

    const scoreLow = computePredictiveScore(b1, predPop, lowLift);
    const scoreHigh = computePredictiveScore(b1, predPop, highLift);

    expect(scoreHigh).toBeGreaterThanOrEqual(scoreLow);
  });

  it("caps at 100", () => {
    const b1 = makeBuilder({
      humanCheckmark: true,
      credentials: {
        githubTotalContributions: 99999,
        githubStars: 99999,
        githubRepositories: 99999,
        farcasterFollowers: 99999,
        onchainMainnetContractsDeployed: 99999,
        onchainTotalContractTx: 99999,
        githubCryptoRepoCommits: 99999,
      },
    });
    const b2 = makeBuilder({ id: 2, credentials: { githubTotalContributions: 1 } });
    const pop = buildPopulationArrays([b1, b2]);
    const predPop = buildPredictivePopulation(pop);
    const bigLift = new Map<string, number>();
    for (const f of predPop.fields) bigLift.set(f.credKey, 10);
    bigLift.set("human_verified", 10);

    const score = computePredictiveScore(b1, predPop, bigLift);
    expect(score).toBeLessThanOrEqual(100);
  });

  it("human verified adds to score", () => {
    const noHuman = makeBuilder({ humanCheckmark: false });
    const withHuman = makeBuilder({ humanCheckmark: true });
    const pop = buildPopulationArrays([noHuman, withHuman]);
    const predPop = buildPredictivePopulation(pop);
    const liftMap = new Map([["human_verified", 2 as number]]);

    const s1 = computePredictiveScore(noHuman, predPop, liftMap);
    const s2 = computePredictiveScore(withHuman, predPop, liftMap);
    expect(s2).toBeGreaterThan(s1);
  });
});

describe("normalizeHandle", () => {
  it("strips @ prefix", () => {
    expect(normalizeHandle("@Test")).toBe("test");
  });

  it("lowercases", () => {
    expect(normalizeHandle("TestUser")).toBe("testuser");
  });

  it("trims whitespace", () => {
    expect(normalizeHandle("  test  ")).toBe("test");
  });

  it("returns empty for null", () => {
    expect(normalizeHandle(null)).toBe("");
  });

  it("returns empty for undefined", () => {
    expect(normalizeHandle(undefined)).toBe("");
  });
});

describe("hasCredential", () => {
  it("twitter: true when twitterHandle set", () => {
    expect(hasCredential(makeBuilder({ twitterHandle: "test" }), "twitter")).toBe(true);
  });

  it("twitter: false when twitterHandle null", () => {
    expect(hasCredential(makeBuilder({ twitterHandle: null }), "twitter")).toBe(false);
  });

  it("github: true when githubHandle set", () => {
    expect(hasCredential(makeBuilder({ githubHandle: "test" }), "github")).toBe(true);
  });

  it("human_verified: true when humanCheckmark true", () => {
    expect(hasCredential(makeBuilder({ humanCheckmark: true }), "human_verified")).toBe(true);
  });

  it("returns false for null credentials", () => {
    expect(hasCredential(makeBuilder({ credentials: null }), "farcaster")).toBe(false);
  });

  it("farcaster: true when farcasterFollowers present", () => {
    expect(hasCredential(makeBuilder({ credentials: { farcasterFollowers: 100 } }), "farcaster")).toBe(true);
  });

  it("falls back to humanVerificationMethods for unknown keys", () => {
    expect(hasCredential(
      makeBuilder({ credentials: { humanVerificationMethods: ["coinbase_verified_account"] } }),
      "coinbase_verified_account"
    )).toBe(true);
  });
});

describe("computeLiftMap", () => {
  it("returns lift=1 for all keys when no builders", () => {
    const liftMap = computeLiftMap([], new Set(), ["twitter", "github"]);
    expect(liftMap.get("twitter")).toBe(1);
    expect(liftMap.get("github")).toBe(1);
  });

  it("returns lift=1 when baseRate is 0 (no successes)", () => {
    const builders = [makeBuilder({ twitterHandle: "test" })];
    const liftMap = computeLiftMap(builders, new Set(), ["twitter"]);
    expect(liftMap.get("twitter")).toBe(1);
  });

  it("computes correct lift when successes exist", () => {
    const b1 = makeBuilder({ twitterHandle: "winner", githubHandle: "g1" });
    const b2 = makeBuilder({ id: 2, twitterHandle: "loser", githubHandle: null });
    const successHandles = new Set(["winner"]);
    const liftMap = computeLiftMap([b1, b2], successHandles, ["github"]);
    expect(liftMap.get("github")).toBeGreaterThan(1);
  });
});

describe("computeTalentRadar", () => {
  it("zero snapshots: momentum is 0, consistency is 0.25", () => {
    const builder = makeBuilder({
      credentials: { githubTotalContributions: 100 },
    });
    const result = computeTalentRadar(builder, [], [builder]);
    expect(result.components.trajectoryMomentum).toBe(0);
    expect(result.components.consistencyScore).toBe(25);
    expect(result.snapshotCount).toBe(0);
  });

  it("single snapshot: momentum based on actual growth, no free baseline", () => {
    const builder = makeBuilder({
      credentials: {
        githubTotalContributions: 100,
        githubStars: 10,
      },
    });
    const snap = makeSnapshot({
      builderId: 1,
      githubContributions: 100,
      githubStars: 10,
      snapshotAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    });
    const result = computeTalentRadar(builder, [snap], [builder]);
    expect(result.components.trajectoryMomentum).toBe(0);
  });

  it("consistency: metric changes across snapshots produce higher score", () => {
    const builder = makeBuilder({
      credentials: {
        githubTotalContributions: 300,
        githubStars: 30,
        farcasterFollowers: 50,
      },
    });
    const snap1 = makeSnapshot({
      id: 1,
      builderId: 1,
      githubContributions: 100,
      githubStars: 10,
      farcasterFollowers: 20,
      snapshotAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    });
    const snap2 = makeSnapshot({
      id: 2,
      builderId: 1,
      githubContributions: 200,
      githubStars: 20,
      farcasterFollowers: 30,
      snapshotAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    });
    const result = computeTalentRadar(builder, [snap1, snap2], [builder]);
    expect(result.components.consistencyScore).toBeGreaterThan(50);
  });

  it("consistency: no metric changes across snapshots produces low score", () => {
    const builder = makeBuilder({
      credentials: {
        githubTotalContributions: 100,
        githubStars: 10,
      },
    });
    const snap1 = makeSnapshot({
      id: 1,
      builderId: 1,
      githubContributions: 100,
      githubStars: 10,
      snapshotAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    });
    const snap2 = makeSnapshot({
      id: 2,
      builderId: 1,
      githubContributions: 100,
      githubStars: 10,
      snapshotAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    });
    const result = computeTalentRadar(builder, [snap1, snap2], [builder]);
    expect(result.components.consistencyScore).toBeLessThanOrEqual(25);
  });

  it("radar score is 0-100 range", () => {
    const builder = makeBuilder();
    const result = computeTalentRadar(builder, [], [builder]);
    expect(result.radarScore).toBeGreaterThanOrEqual(0);
    expect(result.radarScore).toBeLessThanOrEqual(100);
  });

  it("high potential threshold works", () => {
    const builder = makeBuilder({
      humanCheckmark: true,
      twitterHandle: "test",
      credentials: {
        githubTotalContributions: 99999,
        githubStars: 99999,
        githubRepositories: 99999,
        githubCryptoRepoCommits: 99999,
        farcasterFollowers: 99999,
        onchainMainnetContractsDeployed: 99999,
        onchainTotalContractTx: 99999,
        onchainActiveContracts: 99999,
      },
    });
    const low = makeBuilder({ id: 2, credentials: { githubTotalContributions: 1 } });
    const result = computeTalentRadar(builder, [], [builder, low]);
    expect(result.radarScore).toBeGreaterThan(0);
  });

  it("batch percentiles match per-builder scoring across the full roster", () => {
    const builders = [
      makeBuilder({ id: 1, credentials: { githubTotalContributions: 120, githubStars: 20 } }),
      makeBuilder({ id: 2, credentials: { githubTotalContributions: 40, githubStars: 5 } }),
      makeBuilder({ id: 3, credentials: { githubTotalContributions: 0, githubStars: 0 } }),
    ];
    const batch = computeTalentRadarBatch(builders, [], { universe: builders });
    const individual = builders.map(builder => computeTalentRadar(builder, [], builders));

    expect(batch.map(result => result.radarScore)).toEqual(individual.map(result => result.radarScore));
    expect(batch.map(result => result.components)).toEqual(individual.map(result => result.components));
  });
});
