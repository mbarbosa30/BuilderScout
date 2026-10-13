export type EvaluationSample = {
  entityId: string;
  issuedAt: string;
  outcomeAvailableAt: string;
  currentBuilderScore: number | null;
  bqiScore: number;
  githubContributions: number | null;
  githubStars: number | null;
  githubRepositories: number | null;
  farcasterFollowers: number | null;
  outcome: number;
};

type Metrics = {
  n: number;
  mae: number;
  rmse: number;
  meanResidual: number;
};

const FEATURES: (keyof EvaluationSample)[] = [
  "currentBuilderScore",
  "bqiScore",
  "githubContributions",
  "githubStars",
  "githubRepositories",
  "farcasterFollowers",
];

function featureVector(sample: EvaluationSample): (number | null)[] {
  return [
    sample.currentBuilderScore,
    sample.bqiScore,
    sample.githubContributions == null ? null : Math.log1p(Math.max(0, sample.githubContributions)),
    sample.githubStars == null ? null : Math.log1p(Math.max(0, sample.githubStars)),
    sample.githubRepositories == null ? null : Math.log1p(Math.max(0, sample.githubRepositories)),
    sample.farcasterFollowers == null ? null : Math.log1p(Math.max(0, sample.farcasterFollowers)),
  ].map((value) => value == null || !Number.isFinite(value) ? null : value);
}

function solveLinearSystem(matrix: number[][], vector: number[]): number[] | null {
  const n = vector.length;
  const augmented = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    if (Math.abs(augmented[pivot][column]) < 1e-10) return null;
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const divisor = augmented[column][column];
    for (let j = column; j <= n; j++) augmented[column][j] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let j = column; j <= n; j++) augmented[row][j] -= factor * augmented[column][j];
    }
  }
  return augmented.map((row) => row[n]);
}

function fitRidge(training: EvaluationSample[], regularization = 1): {
  means: number[];
  scales: number[];
  weights: number[];
} | null {
  if (training.length < FEATURES.length + 2) return null;
  const matrix = training.map(featureVector);
  const means = FEATURES.map((_, index) => {
    const observed = matrix.map((row) => row[index]).filter((value): value is number => value !== null);
    return observed.length > 0 ? observed.reduce((sum, value) => sum + value, 0) / observed.length : 0;
  });
  const scales = FEATURES.map((_, index) => {
    const observed = matrix.map((row) => row[index]).filter((value): value is number => value !== null);
    const variance = observed.reduce((sum, value) => sum + (value - means[index]) ** 2, 0) / Math.max(observed.length, 1);
    return Math.sqrt(variance) || 1;
  });
  const design = matrix.map((row) => [1, ...row.map((value, index) =>
    ((value ?? means[index]) - means[index]) / scales[index])]);
  const dimensions = FEATURES.length + 1;
  const gram = Array.from({ length: dimensions }, () => Array(dimensions).fill(0));
  const target = Array(dimensions).fill(0);
  for (let i = 0; i < design.length; i++) {
    for (let row = 0; row < dimensions; row++) {
      target[row] += design[i][row] * training[i].outcome;
      for (let column = 0; column < dimensions; column++) {
        gram[row][column] += design[i][row] * design[i][column];
      }
    }
  }
  for (let dimension = 1; dimension < dimensions; dimension++) gram[dimension][dimension] += regularization;
  const weights = solveLinearSystem(gram, target);
  return weights ? { means, scales, weights } : null;
}

function predictRidge(model: NonNullable<ReturnType<typeof fitRidge>>, sample: EvaluationSample): number {
  const features = featureVector(sample);
  const prediction = model.weights[0] + features.reduce<number>((sum, value, index) =>
    sum + model.weights[index + 1] * (((value ?? model.means[index]) - model.means[index]) / model.scales[index]), 0);
  return Math.max(0, Math.min(100, prediction));
}

function metrics(samples: EvaluationSample[], predictions: number[]): Metrics {
  if (samples.length === 0) return { n: 0, mae: 0, rmse: 0, meanResidual: 0 };
  const residuals = samples.map((sample, index) => predictions[index] - sample.outcome);
  return {
    n: samples.length,
    mae: residuals.reduce((sum, residual) => sum + Math.abs(residual), 0) / residuals.length,
    rmse: Math.sqrt(residuals.reduce((sum, residual) => sum + residual ** 2, 0) / residuals.length),
    meanResidual: residuals.reduce((sum, residual) => sum + residual, 0) / residuals.length,
  };
}

function bootstrapImprovementInterval(
  samples: EvaluationSample[],
  baseline: number[],
  candidate: number[],
): { lower: number; upper: number } | null {
  if (samples.length < 20) return null;
  const differences = samples.map((sample, index) =>
    Math.abs(baseline[index] - sample.outcome) - Math.abs(candidate[index] - sample.outcome));
  const entityIndexes = new Map<string, number[]>();
  samples.forEach((sample, index) => {
    const indexes = entityIndexes.get(sample.entityId) ?? [];
    indexes.push(index);
    entityIndexes.set(sample.entityId, indexes);
  });
  const clusters = Array.from(entityIndexes.values());
  if (clusters.length < 10) return null;
  let state = (samples.length * 2654435761) >>> 0;
  const draws: number[] = [];
  for (let draw = 0; draw < 400; draw++) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < clusters.length; i++) {
      state = (1664525 * state + 1013904223) >>> 0;
      const selected = clusters[state % clusters.length];
      for (const index of selected) {
        sum += differences[index];
        count++;
      }
    }
    draws.push(sum / count);
  }
  draws.sort((a, b) => a - b);
  return { lower: draws[Math.floor(draws.length * 0.025)], upper: draws[Math.floor(draws.length * 0.975)] };
}

export function evaluateTemporalCandidates(samples: EvaluationSample[], evaluatedAt = new Date()): Record<string, unknown> {
  const ordered = samples
    .filter((sample) => Number.isFinite(sample.outcome) && Number.isFinite(sample.bqiScore))
    .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
  const splitIndex = Math.floor(ordered.length * 0.7);
  const splitAt = ordered[splitIndex]?.issuedAt ?? null;
  const training = splitAt
    ? ordered.filter((sample) => sample.issuedAt < splitAt && sample.outcomeAvailableAt <= splitAt)
    : [];
  const test = splitAt
    ? ordered.filter((sample) => sample.issuedAt >= splitAt && sample.outcomeAvailableAt <= evaluatedAt.toISOString())
    : [];
  const ridge = fitRidge(training);
  const bqiPredictions = test.map((sample) => sample.bqiScore);
  const persistencePredictions = test.map((sample) =>
    sample.currentBuilderScore == null ? sample.bqiScore : sample.currentBuilderScore);
  const ridgePredictions = ridge ? test.map((sample) => predictRidge(ridge, sample)) : [];
  const bqiMetrics = metrics(test, bqiPredictions);
  const persistenceMetrics = metrics(test, persistencePredictions);
  const ridgeMetrics = ridge ? metrics(test, ridgePredictions) : null;
  const bestBaseline = bqiMetrics.mae <= persistenceMetrics.mae ? bqiMetrics : persistenceMetrics;
  const bestBaselinePredictions = bqiMetrics.mae <= persistenceMetrics.mae
    ? bqiPredictions
    : persistencePredictions;
  const confidence = ridge && ridgeMetrics
    ? bootstrapImprovementInterval(test, bestBaselinePredictions, ridgePredictions)
    : null;
  const relativeImprovement = ridgeMetrics && bestBaseline.mae > 0
    ? (bestBaseline.mae - ridgeMetrics.mae) / bestBaseline.mae
    : null;
  const sampleGate = training.length >= 100 && test.length >= 50;
  const statisticallyPositive = confidence !== null && confidence.lower > 0;

  return {
    report_version: "temporal-eval-v1",
    evaluated_at: evaluatedAt.toISOString(),
    status: test.length >= 10 && training.length >= FEATURES.length + 2
      ? "retrospective_temporal_holdout"
      : "insufficient_history",
    dataset: {
      matched_pairs: ordered.length,
      train_pairs: training.length,
      test_pairs: test.length,
      train_entities: new Set(training.map((sample) => sample.entityId)).size,
      test_entities: new Set(test.map((sample) => sample.entityId)).size,
      split_at: splitAt,
      target: "first obs.builder_score at or after issued_at + P30D",
      availability_rule: "training outcomes must have available_at <= split_at; test outcomes must be available by evaluated_at",
      clock_basis: "snapshot_capture_time_proxy",
      limitations: [
        "Provider publication clocks are not independently verified; available_at is the snapshot capture time.",
        "The ridge candidate is a retrospective walk-forward simulation, not a model emitted prospectively at each historical cutoff.",
        "Repeated observations from one builder are not independent samples.",
      ],
    },
    candidates: [
      { id: "bqi_point_v1", role: "current point forecast", test: bqiMetrics },
      { id: "builder_score_persistence_v1", role: "persistence baseline", test: persistenceMetrics },
      {
        id: "temporal_ridge_research_v1",
        role: "research-only, regularized temporal feature model",
        test: ridgeMetrics,
        improvement_over_best_baseline: relativeImprovement,
        paired_cluster_bootstrap_95ci_points: confidence,
        promotion_gate: {
          passed: false,
          blockers: [
            ...(sampleGate ? [] : ["requires at least 100 mature training and 50 held-out pairs"]),
            ...(statisticallyPositive && relativeImprovement !== null && relativeImprovement >= 0.02
              ? []
              : ["requires positive paired cluster-bootstrap lower bound and at least 2% MAE improvement"]),
            "provider publication timestamps are approximate",
            "candidate outputs have not been logged prospectively",
          ],
        },
      },
    ],
    deployment: {
      active_model_changed: false,
      probabilistic_outputs: "not_emitted",
      promotion_policy: "No candidate is promoted from retrospective results alone.",
    },
  };
}
