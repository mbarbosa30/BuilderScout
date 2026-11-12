import { sql } from "drizzle-orm";
import { createHash } from "crypto";
import { db, pool, withDatabaseRetry } from "../db";
import { storage } from "../storage";
import { log } from "../logger";

export const TRAJECTORY_MODEL_ID = "builderscout.trajectory_potential";
const MODEL_CONFIG_KEY = "builderscout.trajectory_potential.active";
const MODEL_VERSION = "builderscout-trajectory-potential-v1";
const PREDICTION_HORIZON_DAYS = 30;
export const TRAJECTORY_FORECAST_HORIZON = "P30D" as const;
const MODEL_UPDATE_LOCK_ID = 1_425_711_906;
const MIN_TRAIN_PAIRS = 500;
const MIN_TEST_PAIRS = 200;
const MIN_TEST_ENTITIES = 100;
const MIN_RELATIVE_IMPROVEMENT = 0.02;

const METRICS = [
  "obs.github_contributions",
  "obs.github_stars",
  "obs.github_repositories",
  "obs.farcaster_followers",
  "obs.onchain_contract_transactions",
  "obs.onchain_contracts_deployed",
] as const;
const FEATURE_NAMES = [...METRICS, "source_family_coverage"];
const SOURCE_FAMILIES = [
  METRICS.slice(0, 3),
  METRICS.slice(3, 4),
  METRICS.slice(4, 6),
];

export type TrajectoryFeatureValues = Record<(typeof METRICS)[number], number | null>;
export type TrajectoryModelArtifact = {
  modelVersion: string;
  trainedAt: string;
  cutoffAt: string;
  featureNames: string[];
  means: number[];
  scales: number[];
  weights: number[];
  trainingPairs: number;
  trainingEntities: number;
  target: "30d_cross_source_activity_growth_index_0_100";
  limitations: string[];
};
export type TrajectoryModelState = {
  stateVersion: 1;
  activeModel: TrajectoryModelArtifact | null;
  lastEvaluatedAt: string | null;
  lastSampleCount: number;
  latestEvaluation: Record<string, unknown> | null;
  pendingCalibrationId: number | null;
  history: Array<Record<string, unknown>>;
};
export type TrajectoryForecast = {
  score: number;
  modelVersion: string;
  horizon: typeof TRAJECTORY_FORECAST_HORIZON;
  sourceFamilyCoverage: number;
} | null;

export type TrajectoryTrainingSample = {
  entityId: string;
  issuedAt: string;
  outcomeAvailableAt: string;
  features: TrajectoryFeatureValues;
  outcome: number;
};

type Fit = Pick<TrajectoryModelArtifact, "featureNames" | "means" | "scales" | "weights">;
type DbRow = {
  builder_id: number | string;
  issued_at: Date | string;
  outcome_available_at: Date | string;
  before_values: unknown;
  after_values: unknown;
};

function rowsFrom(result: unknown): DbRow[] {
  if (Array.isArray(result)) return result as DbRow[];
  return ((result as { rows?: DbRow[] } | null)?.rows ?? []);
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function finiteMetric(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function parseTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function extractTrajectoryFeatures(values: unknown): TrajectoryFeatureValues {
  const source = record(values);
  return Object.fromEntries(METRICS.map((key) => [key, finiteMetric(source[key])])) as TrajectoryFeatureValues;
}

function familyValues(features: TrajectoryFeatureValues): number[][] {
  return SOURCE_FAMILIES.map((family) =>
    family.flatMap((key) => features[key] == null ? [] : [features[key]!])
  );
}

export function crossSourceGrowthScore(
  before: TrajectoryFeatureValues,
  after: TrajectoryFeatureValues,
): number | null {
  const beforeFamilies = familyValues(before);
  const afterFamilies = familyValues(after);
  const familyDeltas: number[] = [];
  for (let familyIndex = 0; familyIndex < SOURCE_FAMILIES.length; familyIndex++) {
    const deltas = SOURCE_FAMILIES[familyIndex].flatMap((key) => {
      const oldValue = before[key];
      const newValue = after[key];
      if (oldValue == null || newValue == null) return [];
      const delta = Math.log1p(newValue) - Math.log1p(oldValue);
      return [Math.max(-2, Math.min(2, delta))];
    });
    if (deltas.length > 0 && beforeFamilies[familyIndex].length > 0 && afterFamilies[familyIndex].length > 0) {
      familyDeltas.push(deltas.reduce((sum, delta) => sum + delta, 0) / deltas.length);
    }
  }
  if (familyDeltas.length < 2) return null;
  const meanGrowth = familyDeltas.reduce((sum, delta) => sum + delta, 0) / familyDeltas.length;
  return Math.max(0, Math.min(100, 50 + 25 * meanGrowth));
}

export function trajectoryFeatureVector(features: TrajectoryFeatureValues): (number | null)[] {
  const coverage = familyValues(features).filter((family) => family.length > 0).length;
  return [...METRICS.map((key) => {
    const value = features[key];
    return value == null ? null : Math.log1p(value);
  }), coverage];
}

export function trajectorySourceFamilyCoverage(values: Record<string, unknown>): number {
  return familyValues(extractTrajectoryFeatures(values)).filter((family) => family.length > 0).length;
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

function fit(samples: TrajectoryTrainingSample[], regularization = 2): Fit | null {
  if (samples.length < FEATURE_NAMES.length + 2) return null;
  const matrix = samples.map((sample) => trajectoryFeatureVector(sample.features));
  const means = FEATURE_NAMES.map((_, index) => {
    const observed = matrix.map((row) => row[index]).filter((value): value is number => value !== null);
    return observed.length ? observed.reduce((sum, value) => sum + value, 0) / observed.length : 0;
  });
  const scales = FEATURE_NAMES.map((_, index) => {
    const observed = matrix.map((row) => row[index]).filter((value): value is number => value !== null);
    const variance = observed.reduce((sum, value) => sum + (value - means[index]) ** 2, 0) / Math.max(1, observed.length);
    return Math.sqrt(variance) || 1;
  });
  const design = matrix.map((row) => [
    1,
    ...row.map((value, index) => ((value ?? means[index]) - means[index]) / scales[index]),
  ]);
  const dimensions = FEATURE_NAMES.length + 1;
  const gram = Array.from({ length: dimensions }, () => Array(dimensions).fill(0));
  const target = Array(dimensions).fill(0);
  for (let i = 0; i < design.length; i++) {
    for (let row = 0; row < dimensions; row++) {
      target[row] += design[i][row] * samples[i].outcome;
      for (let column = 0; column < dimensions; column++) {
        gram[row][column] += design[i][row] * design[i][column];
      }
    }
  }
  for (let dimension = 1; dimension < dimensions; dimension++) gram[dimension][dimension] += regularization;
  const weights = solveLinearSystem(gram, target);
  return weights ? { featureNames: FEATURE_NAMES, means, scales, weights } : null;
}

export function predictTrajectoryScore(model: Fit, features: TrajectoryFeatureValues): number {
  const vector = trajectoryFeatureVector(features);
  const prediction = model.weights[0] + vector.reduce<number>((sum, value, index) =>
    sum + model.weights[index + 1] * (((value ?? model.means[index]) - model.means[index]) / model.scales[index]), 0);
  return Math.max(0, Math.min(100, Math.round(prediction)));
}

function meanAbsoluteError(samples: TrajectoryTrainingSample[], predictions: number[]): number {
  if (!samples.length) return 0;
  return samples.reduce((sum, sample, index) => sum + Math.abs(predictions[index] - sample.outcome), 0) / samples.length;
}

function bootstrapImprovementInterval(
  samples: TrajectoryTrainingSample[],
  baseline: number[],
  candidate: number[],
): { lower: number; upper: number } | null {
  const byEntity = new Map<string, number[]>();
  samples.forEach((sample, index) => {
    const values = byEntity.get(sample.entityId) ?? [];
    values.push(index);
    byEntity.set(sample.entityId, values);
  });
  const clusters: number[][] = [];
  byEntity.forEach(cluster => clusters.push(cluster));
  if (samples.length < 20 || clusters.length < 10) return null;
  let state = (samples.length * 2654435761) >>> 0;
  const draws: number[] = [];
  for (let draw = 0; draw < 400; draw++) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < clusters.length; i++) {
      state = (1664525 * state + 1013904223) >>> 0;
      for (const index of clusters[state % clusters.length]) {
        sum += Math.abs(baseline[index] - samples[index].outcome)
          - Math.abs(candidate[index] - samples[index].outcome);
        count++;
      }
    }
    draws.push(sum / count);
  }
  draws.sort((a, b) => a - b);
  return { lower: draws[Math.floor(draws.length * 0.025)], upper: draws[Math.floor(draws.length * 0.975)] };
}

export function evaluateTrajectoryCandidate(
  input: TrajectoryTrainingSample[],
  evaluatedAt = new Date(),
): { report: Record<string, unknown>; candidate: (Fit & { cutoffAt: string; trainingPairs: number; trainingEntities: number }) | null } {
  const ordered = input
    .filter((sample) => Number.isFinite(sample.outcome))
    .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
  const splitAt = ordered[Math.floor(ordered.length * 0.7)]?.issuedAt ?? null;
  const training = splitAt
    ? ordered.filter((sample) => sample.issuedAt < splitAt && sample.outcomeAvailableAt <= splitAt)
    : [];
  const test = splitAt
    ? ordered.filter((sample) => sample.issuedAt >= splitAt && sample.outcomeAvailableAt <= evaluatedAt.toISOString())
    : [];
  const model = fit(training);
  const baselineMean = training.length
    ? training.reduce((sum, sample) => sum + sample.outcome, 0) / training.length
    : 50;
  const baselinePredictions = test.map(() => baselineMean);
  const candidatePredictions = model ? test.map((sample) => predictTrajectoryScore(model, sample.features)) : [];
  const baselineMae = meanAbsoluteError(test, baselinePredictions);
  const candidateMae = model ? meanAbsoluteError(test, candidatePredictions) : null;
  const interval = model ? bootstrapImprovementInterval(test, baselinePredictions, candidatePredictions) : null;
  const relativeImprovement = candidateMae != null && baselineMae > 0
    ? (baselineMae - candidateMae) / baselineMae
    : null;
  const trainingEntities = new Set(training.map((sample) => sample.entityId)).size;
  const testEntities = new Set(test.map((sample) => sample.entityId)).size;
  const blockers = [
    ...(training.length >= MIN_TRAIN_PAIRS ? [] : [`requires at least ${MIN_TRAIN_PAIRS} mature training pairs`]),
    ...(test.length >= MIN_TEST_PAIRS ? [] : [`requires at least ${MIN_TEST_PAIRS} time-held-out pairs`]),
    ...(testEntities >= MIN_TEST_ENTITIES ? [] : [`requires at least ${MIN_TEST_ENTITIES} held-out builders`]),
    ...(interval && interval.lower > 0 ? [] : ["paired builder-cluster bootstrap must show positive improvement"]),
    ...(relativeImprovement != null && relativeImprovement >= MIN_RELATIVE_IMPROVEMENT
      ? []
      : [`candidate must improve MAE by at least ${MIN_RELATIVE_IMPROVEMENT * 100}% over the training-mean baseline`]),
  ];
  const passed = blockers.length === 0;
  return {
    candidate: passed && model ? {
      ...model,
      cutoffAt: splitAt!,
      trainingPairs: training.length,
      trainingEntities,
    } : null,
    report: {
      reportVersion: "trajectory-growth-eval-v1",
      evaluatedAt: evaluatedAt.toISOString(),
      target: "30-day growth in independently observed public activity across available GitHub, Farcaster, and onchain families; 50 means flat",
      dataset: {
        matchedPairs: ordered.length,
        trainPairs: training.length,
        testPairs: test.length,
        trainEntities: trainingEntities,
        testEntities,
        splitAt,
        outcomeMaturity: "first observation at least 30 days after issue time",
      },
      baseline: { id: "training_mean_no_change", mae: baselineMae },
      candidate: {
        id: MODEL_VERSION,
        mae: candidateMae,
        relativeImprovement,
        pairedBuilderBootstrap95Ci: interval,
        promotionGate: { passed, blockers },
      },
      promotion: passed ? "candidate_ready" : "active_model_retained",
      limitations: [
        "Snapshots record when BuilderScout captured source data, not independently verified provider publication timestamps.",
        "The target measures growth in observed public activity, not human quality, funding success, or long-term impact.",
        "Historical results are time-held-out; prospective validation continues after predictions are logged.",
      ],
    },
  };
}

async function loadMatureSamples(): Promise<TrajectoryTrainingSample[]> {
  const result = await withDatabaseRetry(() => db.execute(sql`
    SELECT
      forecast.builder_id,
      forecast.available_at AS issued_at,
      outcome.available_at AS outcome_available_at,
      forecast.values AS before_values,
      outcome.values AS after_values
    FROM corpus_builder_observations forecast
    JOIN LATERAL (
      SELECT later.available_at, later.values
      FROM corpus_builder_observations later
      WHERE later.builder_id = forecast.builder_id
        AND later.observed_at >= forecast.available_at + (${PREDICTION_HORIZON_DAYS} * INTERVAL '1 day')
        AND later.available_at <= now()
      ORDER BY later.observed_at ASC, later.id ASC
      LIMIT 1
    ) outcome ON TRUE
    WHERE forecast.available_at + (${PREDICTION_HORIZON_DAYS} * INTERVAL '1 day') <= now()
    ORDER BY forecast.available_at ASC
  `), { label: "trajectory model mature outcomes" });
  return rowsFrom(result).flatMap((row) => {
    const before = extractTrajectoryFeatures(row.before_values);
    const after = extractTrajectoryFeatures(row.after_values);
    const outcome = crossSourceGrowthScore(before, after);
    if (outcome == null) return [];
    return [{
      entityId: `builder:${Number(row.builder_id)}`,
      issuedAt: parseTimestamp(row.issued_at),
      outcomeAvailableAt: parseTimestamp(row.outcome_available_at),
      features: before,
      outcome,
    }];
  });
}

function emptyState(): TrajectoryModelState {
  return {
    stateVersion: 1,
    activeModel: null,
    lastEvaluatedAt: null,
    lastSampleCount: 0,
    latestEvaluation: null,
    pendingCalibrationId: null,
    history: [],
  };
}

function modelFingerprint(model: Pick<Fit, "featureNames" | "means" | "scales" | "weights">): string {
  const serialized = JSON.stringify({
    featureNames: model.featureNames,
    means: model.means.map((value) => Number(value.toFixed(8))),
    scales: model.scales.map((value) => Number(value.toFixed(8))),
    weights: model.weights.map((value) => Number(value.toFixed(8))),
  });
  return createHash("sha256").update(serialized).digest("hex").slice(0, 10);
}

function sameModelParameters(left: Fit | null, right: Fit | null): boolean {
  if (!left || !right) return false;
  const close = (a: number[], b: number[]) =>
    a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) < 1e-7);
  return left.featureNames.join("|") === right.featureNames.join("|")
    && close(left.means, right.means)
    && close(left.scales, right.scales)
    && close(left.weights, right.weights);
}

function artifactFit(model: TrajectoryModelArtifact | null): Fit | null {
  if (!model) return null;
  return {
    featureNames: model.featureNames,
    means: model.means,
    scales: model.scales,
    weights: model.weights,
  };
}

export async function getTrajectoryModelState(): Promise<TrajectoryModelState> {
  const row = await storage.getConfigByKey(MODEL_CONFIG_KEY);
  if (!row) return emptyState();
  try {
    const parsed = JSON.parse(row.value) as Partial<TrajectoryModelState>;
    if (parsed.stateVersion !== 1 || !Array.isArray(parsed.history)) return emptyState();
    return {
      ...emptyState(),
      ...parsed,
      activeModel: parsed.activeModel ?? null,
      latestEvaluation: parsed.latestEvaluation ?? null,
      pendingCalibrationId: parsed.pendingCalibrationId ?? null,
      history: parsed.history.slice(-30),
    } as TrajectoryModelState;
  } catch {
    throw new Error("Stored trajectory model state is invalid JSON");
  }
}

export function predictTrajectoryForBuilder(
  model: TrajectoryModelArtifact | null,
  sourceValues: Record<string, unknown>,
): TrajectoryForecast {
  if (!model) return null;
  const features = extractTrajectoryFeatures(sourceValues);
  const sourceFamilyCoverage = familyValues(features).filter((family) => family.length > 0).length;
  // The training outcome itself requires at least two independent source
  // families. Do not publish a confident-looking forecast below that evidence
  // floor; missing sources must not be silently imputed into a profile claim.
  if (sourceFamilyCoverage < 2) return null;
  const fitModel: Fit = {
    featureNames: model.featureNames,
    means: model.means,
    scales: model.scales,
    weights: model.weights,
  };
  return {
    score: predictTrajectoryScore(fitModel, features),
    modelVersion: model.modelVersion,
    horizon: TRAJECTORY_FORECAST_HORIZON,
    sourceFamilyCoverage,
  };
}

export async function runTrajectoryModelUpdate(force = false): Promise<Record<string, unknown>> {
  const lockClient = await pool.connect();
  let lockAcquired = false;
  try {
    const lockResult = await lockClient.query<{ acquired: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS acquired",
      [MODEL_UPDATE_LOCK_ID],
    );
    lockAcquired = lockResult.rows[0]?.acquired === true;
    if (!lockAcquired) return { status: "already_running" };

    const state = await getTrajectoryModelState();
    const previousRun = state.lastEvaluatedAt ? new Date(state.lastEvaluatedAt).getTime() : 0;
    if (!force && state.pendingCalibrationId == null && previousRun > 0
      && Date.now() - previousRun < 24 * 60 * 60 * 1000) {
      log(`Trajectory model evaluation skipped: daily cooldown; last evaluation ${state.lastEvaluatedAt}`, "trajectory-model");
      return { status: "cooldown", lastEvaluatedAt: state.lastEvaluatedAt };
    }

    if (state.pendingCalibrationId != null) {
      const { resumeScorePublication } = await import("./score-publication");
      const publication = await resumeScorePublication(state.pendingCalibrationId);
      if (publication.busy) return { status: "score_publication_busy", calibrationId: state.pendingCalibrationId };
      state.pendingCalibrationId = null;
      await storage.upsertConfig(MODEL_CONFIG_KEY, JSON.stringify(state));
    }

    const samples = await loadMatureSamples();
    const { report, candidate } = evaluateTrajectoryCandidate(samples);
    const candidateReport = report.candidate as Record<string, unknown>;
    const passed = (candidateReport.promotionGate as { passed?: boolean } | undefined)?.passed === true;
    const dataset = report.dataset as Record<string, unknown>;
    const blockers = (candidateReport.promotionGate as { blockers?: string[] } | undefined)?.blockers ?? [];
    log(
      `Trajectory model evaluation: matched=${Number(dataset.matchedPairs) || 0}, train=${Number(dataset.trainPairs) || 0}, test=${Number(dataset.testPairs) || 0}, testBuilders=${Number(dataset.testEntities) || 0}, promotionGate=${passed ? "passed" : "blocked"}, activeModel=${state.activeModel?.modelVersion ?? "none"}, blockers=${blockers.join("; ") || "none"}`,
      "trajectory-model",
    );
    const hasChangedCandidate = candidate != null && passed
      && !sameModelParameters(artifactFit(state.activeModel), candidate);
    const now = new Date().toISOString();
    const nextState: TrajectoryModelState = {
      stateVersion: 1,
      activeModel: hasChangedCandidate && candidate
        ? {
          modelVersion: `${MODEL_VERSION}-${modelFingerprint(candidate)}`,
          trainedAt: now,
          cutoffAt: candidate.cutoffAt,
          featureNames: candidate.featureNames,
          means: candidate.means,
          scales: candidate.scales,
          weights: candidate.weights,
          trainingPairs: candidate.trainingPairs,
          trainingEntities: candidate.trainingEntities,
          target: "30d_cross_source_activity_growth_index_0_100",
          limitations: [
            "The score estimates future observed activity growth, not builder quality or probability of success.",
            "Historical provider data uses BuilderScout capture time; prospective validation is still required.",
          ],
        }
        : state.activeModel,
      lastEvaluatedAt: now,
      lastSampleCount: samples.length,
      latestEvaluation: report,
      pendingCalibrationId: null,
      history: [...state.history, report].slice(-30),
    };
    await storage.upsertConfig(MODEL_CONFIG_KEY, JSON.stringify(nextState));
    if (hasChangedCandidate && candidate) {
      log(`Trajectory potential model promoted: ${samples.length} mature pairs, held-out MAE ${String(candidateReport.mae ?? "n/a")}`, "trajectory-model");
      const latestCalibration = await storage.getLatestCalibration();
      if (latestCalibration) {
        const refreshCalibration = await storage.createCalibrationRun({
          populationSize: latestCalibration.populationSize,
          bqiWeights: JSON.parse(JSON.stringify(latestCalibration.bqiWeights)),
          radarWeights: JSON.parse(JSON.stringify(latestCalibration.radarWeights)),
          correlationMatrix: JSON.parse(JSON.stringify(latestCalibration.correlationMatrix)),
          notes: `Trajectory potential model ${MODEL_VERSION} promoted from ${samples.length} time-held-out cross-source growth pairs. Existing BQI/Radar proxy weights retained.`,
        });
        nextState.pendingCalibrationId = refreshCalibration.id;
        await storage.upsertConfig(MODEL_CONFIG_KEY, JSON.stringify(nextState));
        const { resumeScorePublication } = await import("./score-publication");
        const publication = await resumeScorePublication(refreshCalibration.id);
        if (publication.busy) {
          return { status: "promoted_publication_busy", calibrationId: refreshCalibration.id, evaluation: report };
        }
        nextState.pendingCalibrationId = null;
        await storage.upsertConfig(MODEL_CONFIG_KEY, JSON.stringify(nextState));
      }
    } else {
      log(`Trajectory potential candidate retained in evaluation only: ${samples.length} mature pairs`, "trajectory-model");
    }
    return {
      status: hasChangedCandidate ? "promoted" : samples.length ? "evaluated" : "insufficient_history",
      sampleCount: samples.length,
      activeModelVersion: nextState.activeModel?.modelVersion ?? null,
      evaluation: report,
    };
  } finally {
    if (lockAcquired) {
      await lockClient.query("SELECT pg_advisory_unlock($1)", [MODEL_UPDATE_LOCK_ID]).catch(() => {});
    }
    lockClient.release();
  }
}
