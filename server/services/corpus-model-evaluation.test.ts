import { describe, expect, it } from "vitest";
import { evaluateTemporalCandidates, type EvaluationSample } from "./corpus-model-evaluation";

function makeSamples(count: number): EvaluationSample[] {
  const start = Date.UTC(2020, 0, 1);
  return Array.from({ length: count }, (_, index) => {
    const issued = new Date(start + index * 86_400_000);
    const outcome = 35 + ((index * 17) % 60);
    const available = new Date(issued.getTime() + 30 * 86_400_000);
    return {
      entityId: `builder:${index % 50}`,
      issuedAt: issued.toISOString(),
      outcomeAvailableAt: available.toISOString(),
      currentBuilderScore: Math.max(0, outcome - 3),
      bqiScore: Math.max(0, outcome - ((index % 9) - 4)),
      githubContributions: index * 13,
      githubStars: index * 7,
      githubRepositories: index % 20,
      farcasterFollowers: index * 3,
      outcome,
    };
  });
}

describe("temporal candidate evaluation", () => {
  it("keeps training outcomes on or before the temporal cutoff and never promotes a retrospective candidate", () => {
    const samples = makeSamples(500);
    const report = evaluateTemporalCandidates(samples, new Date(Date.UTC(2025, 0, 1)));
    const dataset = report.dataset as Record<string, unknown>;
    const candidate = (report.candidates as Array<Record<string, any>>)
      .find((item) => item.id === "temporal_ridge_research_v1")!;

    expect(report.status).toBe("retrospective_temporal_holdout");
    expect(dataset.train_pairs).toBeLessThan(350);
    expect(dataset.test_pairs).toBe(150);
    expect(dataset.test_entities).toBe(50);
    expect(candidate.promotion_gate.passed).toBe(false);
    expect(candidate.promotion_gate.blockers).toContain("candidate outputs have not been logged prospectively");
    expect(candidate.paired_cluster_bootstrap_95ci_points).not.toBeNull();
  });

  it("does not claim evaluation metrics when temporal history is too small", () => {
    const report = evaluateTemporalCandidates(makeSamples(8), new Date(Date.UTC(2025, 0, 1)));
    expect(report.status).toBe("insufficient_history");
    expect((report.dataset as Record<string, number>).test_pairs).toBeLessThan(10);
  });
});
