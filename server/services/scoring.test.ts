import { describe, it, expect } from "vitest";
import type { Builder } from "@shared/schema";
import {
  percentileRank,
  getCredNumZero,
  computeBqi,
  buildPopulationArrays,
  buildPredictivePopulation,
  computePredictiveScore,
  computeLiftMap,
  normalizeHandle,
  hasCredential,
  type PopulationArrays,
} from "./scoring";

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
    ghStars: [],
    ghRepos: [],
    ghCrypto: [],
    fcFollowers: [],
    contracts: [],
    contractTx: [],
    activeContracts: [],
  };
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
  });

  it("adds 0.3 social for having twitter handle", () => {
    const builder = makeBuilder({ twitterHandle: "test" });
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.dimensions.social).toBeCloseTo(0.3);
    expect(result.bqi).toBe(Math.min(Math.round(0.3 * 25), 100));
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
        farcasterFollowers: 99999,
        onchainMainnetContractsDeployed: 99999,
        onchainTotalContractTx: 99999,
        onchainActiveContracts: 99999,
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
        farcasterFollowers: 5000,
        onchainMainnetContractsDeployed: 50,
        onchainTotalContractTx: 1000,
        onchainActiveContracts: 20,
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
      credentials: { farcasterFollowers: 5000 },
    });
    const low = makeBuilder({ id: 2, credentials: { farcasterFollowers: 1 } });
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.archetype).toBe("Social Builder");
  });

  it("assigns Onchain Native when onchain is dominant", () => {
    const builder = makeBuilder({
      credentials: {
        onchainMainnetContractsDeployed: 100,
        onchainTotalContractTx: 5000,
        onchainActiveContracts: 50,
      },
    });
    const low = makeBuilder({ id: 2, credentials: { onchainMainnetContractsDeployed: 1 } });
    const pop = buildPopulationArrays([builder, low]);
    const result = computeBqi(builder, pop);
    expect(result.archetype).toBe("Onchain Native");
  });

  it("assigns Emerging when all dims < 0.15", () => {
    const builder = makeBuilder();
    const pop = zeroPop();
    const result = computeBqi(builder, pop);
    expect(result.archetype).toBe("Emerging");
  });

  it("threshold boundary: maxDim >= 0.15 triggers non-Emerging", () => {
    const builder = makeBuilder({
      credentials: { farcasterFollowers: 10 },
    });
    const pop: PopulationArrays = {
      ...zeroPop(),
      fcFollowers: [0, 10],
    };
    const result = computeBqi(builder, pop);
    expect(result.dimensions.social).toBeGreaterThanOrEqual(0.15);
    expect(result.archetype).not.toBe("Emerging");
    expect(result.archetype).toBe("Social Builder");
  });

  it("threshold boundary: maxDim < 0.15 stays Emerging", () => {
    const builder = makeBuilder({
      credentials: { farcasterFollowers: 1 },
    });
    const pop: PopulationArrays = {
      ...zeroPop(),
      fcFollowers: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    };
    const result = computeBqi(builder, pop);
    expect(result.dimensions.social).toBeLessThan(0.15);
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
        farcasterFollowers: 100,
        onchainMainnetContractsDeployed: 100,
        onchainTotalContractTx: 100,
        onchainActiveContracts: 100,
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
        farcasterFollowers: 100,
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
