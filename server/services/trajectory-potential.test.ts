import { describe, expect, it } from "vitest";
import {
  crossSourceGrowthScore,
  evaluateTrajectoryCandidate,
  predictTrajectoryForBuilder,
  TRAJECTORY_FORECAST_HORIZON,
  trajectorySourceFamilyCoverage,
  type TrajectoryFeatureValues,
  type TrajectoryTrainingSample,
} from "./trajectory-potential";

const emptyFeatures = (): TrajectoryFeatureValues => ({
  "obs.github_contributions": null,
  "obs.github_stars": null,
  "obs.github_repositories": null,
  "obs.farcaster_followers": null,
  "obs.onchain_contract_transactions": null,
  "obs.onchain_contracts_deployed": null,
});

describe("trajectory potential model", () => {
  it("withholds a forecast unless at least two independent source families are present", () => {
    const model = {
      modelVersion: "trajectory-fixture-v1",
      trainedAt: "2026-01-01T00:00:00.000Z",
      cutoffAt: "2025-12-01T00:00:00.000Z",
      featureNames: [
        "obs.github_contributions",
        "obs.github_stars",
        "obs.github_repositories",
        "obs.farcaster_followers",
        "obs.onchain_contract_transactions",
        "obs.onchain_contracts_deployed",
        "source_family_coverage",
      ],
      means: [0, 0, 0, 0, 0, 0, 0],
      scales: [1, 1, 1, 1, 1, 1, 1],
      weights: [50, 0, 0, 0, 0, 0, 0, 0],
      trainingPairs: 500,
      trainingEntities: 200,
      target: "30d_cross_source_activity_growth_index_0_100" as const,
      limitations: [],
    };
    const githubOnly = { "obs.github_contributions": 10 };
    expect(trajectorySourceFamilyCoverage(githubOnly)).toBe(1);
    expect(predictTrajectoryForBuilder(model, githubOnly)).toBeNull();

    const multipleFamilies = {
      ...githubOnly,
      "obs.farcaster_followers": 20,
    };
    expect(trajectorySourceFamilyCoverage(multipleFamilies)).toBe(2);
    expect(predictTrajectoryForBuilder(model, multipleFamilies)).toMatchObject({
      modelVersion: "trajectory-fixture-v1",
      horizon: TRAJECTORY_FORECAST_HORIZON,
      sourceFamilyCoverage: 2,
      score: 50,
    });
  });

  it("measures growth across observed source families without treating missing data as zero", () => {
    const before = emptyFeatures();
    const after = emptyFeatures();
    before["obs.github_contributions"] = 9;
    after["obs.github_contributions"] = 19;
    before["obs.farcaster_followers"] = 19;
    after["obs.farcaster_followers"] = 39;

    expect(crossSourceGrowthScore(before, after)).toBeGreaterThan(50);
    expect(crossSourceGrowthScore(before, { ...after, "obs.farcaster_followers": null })).toBeNull();
  });

  it("promotes a candidate only when it beats the no-change baseline on a temporal holdout", () => {
    const start = Date.UTC(2025, 0, 1);
    const samples: TrajectoryTrainingSample[] = Array.from({ length: 1_000 }, (_, index) => {
      const issued = new Date(start + index * 86_400_000);
      const features = emptyFeatures();
      features["obs.github_contributions"] = index + 1;
      features["obs.github_stars"] = Math.floor(index / 2) + 1;
      features["obs.farcaster_followers"] = index + 1;
      const outcome = 15 + (index / 1_000) * 70;
      return {
        entityId: `builder:${index % 251}`,
        issuedAt: issued.toISOString(),
        outcomeAvailableAt: new Date(issued.getTime() + 30 * 86_400_000).toISOString(),
        features,
        outcome,
      };
    });

    const { report, candidate } = evaluateTrajectoryCandidate(
      samples,
      new Date(start + 2_000 * 86_400_000),
    );
    const candidateReport = report.candidate as Record<string, unknown>;
    const gate = candidateReport.promotionGate as { passed: boolean };

    expect((report.dataset as Record<string, number>).trainPairs).toBeGreaterThan(500);
    expect((report.dataset as Record<string, number>).testPairs).toBeGreaterThan(200);
    expect(gate.passed).toBe(true);
    expect(candidate).not.toBeNull();
  });

  it("keeps candidates in research when there are too few outcomes", () => {
    const report = evaluateTrajectoryCandidate([], new Date("2026-01-01T00:00:00.000Z")).report;
    const candidateReport = report.candidate as Record<string, unknown>;
    const gate = candidateReport.promotionGate as { passed: boolean; blockers: string[] };

    expect(gate.passed).toBe(false);
    expect(gate.blockers).toContain("requires at least 500 mature training pairs");
  });
});
