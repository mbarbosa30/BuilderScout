import type { Builder, BuilderSnapshot } from "@shared/schema";
import { computeBqi, buildPopulationArrays, computeCohortPercentile, type BqiWeights, type PopulationArrays } from "./scoring";
import { computeTalentRadar, computeTalentRadarBatch, type TalentRadarAssessment } from "./talentRadar";
import { getCalibration, type RadarCalibrationWeights } from "./model-calibration";
import { credentialNumber } from "@shared/source-features";
import {
  getTrajectoryModelState,
  predictTrajectoryForBuilder,
  trajectorySourceFamilyCoverage,
} from "./trajectory-potential";

export type { BqiWeights, PopulationArrays };
export type { TalentRadarAssessment };
export { computeBqi, buildPopulationArrays };

async function loadWeights(): Promise<{ bqiWeights: BqiWeights | undefined; radarWeights: RadarCalibrationWeights | undefined }> {
  // Only an actual absent calibration permits defaults, never a failed lookup.
  const cal = await getCalibration();
  if (cal.populationSize > 0) {
    return { bqiWeights: cal.bqiWeights as BqiWeights, radarWeights: cal.radarWeights };
  }
  return { bqiWeights: undefined, radarWeights: undefined };
}

export async function computeBqiCalibrated(
  builder: Builder,
  pop: PopulationArrays,
  allBuilders?: Builder[],
  weightsOverride?: BqiWeights,
): Promise<ReturnType<typeof computeBqi>> {
  const bqiWeights = weightsOverride ?? (await loadWeights()).bqiWeights;
  if (allBuilders && allBuilders.length > 0) {
    // Two-pass: compute raw BQIs for all builders, then apply cohort blend.
    const rawBqiMap = new Map<number, number>();
    for (const b of allBuilders) {
      rawBqiMap.set(b.id, computeBqi(b, pop, bqiWeights).bqi);
    }
    const cohortInfo = computeCohortPercentile(builder, allBuilders, rawBqiMap);
    return computeBqi(builder, pop, bqiWeights, cohortInfo);
  }
  return computeBqi(builder, pop, bqiWeights);
}

export async function computeRadarCalibrated(
  builder: Builder,
  snapshots: BuilderSnapshot[],
  allBuilders: Builder[],
  config?: { highPotentialThreshold?: number; radarWeights?: RadarCalibrationWeights }
): Promise<TalentRadarAssessment> {
  const radarWeights = config?.radarWeights ?? (await loadWeights()).radarWeights;
  const assessment = await computeTalentRadar(builder, snapshots, allBuilders, { ...config, radarWeights });
  const state = await getTrajectoryModelState();
  const credentials = builder.credentials as Record<string, unknown> | null;
  const sourceValues = {
    "obs.github_contributions": credentialNumber(credentials, "githubTotalContributions"),
    "obs.github_stars": credentialNumber(credentials, "githubStars"),
    "obs.github_repositories": credentialNumber(credentials, "githubRepositories"),
    "obs.farcaster_followers": credentialNumber(credentials, "farcasterFollowers"),
    "obs.onchain_contract_transactions": credentialNumber(credentials, "onchainTotalContractTx"),
    "obs.onchain_contracts_deployed": credentialNumber(credentials, "onchainMainnetContractsDeployed"),
  };
  const sourceFamilyCoverage = trajectorySourceFamilyCoverage(sourceValues);
  const forecast = predictTrajectoryForBuilder(state.activeModel, sourceValues);
  return blendTrajectoryForecast(
    assessment,
    forecast?.score ?? null,
    config?.highPotentialThreshold,
    forecast?.modelVersion ?? null,
    !state.activeModel ? "no_active_model" : forecast ? "available" : "insufficient_signal_coverage",
    sourceFamilyCoverage,
  );
}

export async function computeRadarBatchCalibrated(
  allBuilders: Builder[],
  allSnapshots: BuilderSnapshot[],
  config?: { highPotentialThreshold?: number; universe?: Builder[]; radarWeights?: RadarCalibrationWeights }
): Promise<TalentRadarAssessment[]> {
  const radarWeights = config?.radarWeights ?? (await loadWeights()).radarWeights;
  const assessments = await computeTalentRadarBatch(allBuilders, allSnapshots, { ...config, radarWeights });
  const state = await getTrajectoryModelState();
  const buildersById = new Map(allBuilders.map((builder) => [builder.id, builder]));
  return assessments.map((assessment) => {
    const builder = buildersById.get(assessment.builderId);
    const credentials = builder?.credentials as Record<string, unknown> | null | undefined;
    const sourceValues = {
        "obs.github_contributions": credentialNumber(credentials ?? null, "githubTotalContributions"),
        "obs.github_stars": credentialNumber(credentials ?? null, "githubStars"),
        "obs.github_repositories": credentialNumber(credentials ?? null, "githubRepositories"),
        "obs.farcaster_followers": credentialNumber(credentials ?? null, "farcasterFollowers"),
        "obs.onchain_contract_transactions": credentialNumber(credentials ?? null, "onchainTotalContractTx"),
        "obs.onchain_contracts_deployed": credentialNumber(credentials ?? null, "onchainMainnetContractsDeployed"),
      };
    const sourceFamilyCoverage = trajectorySourceFamilyCoverage(sourceValues);
    const forecast = builder ? predictTrajectoryForBuilder(state.activeModel, sourceValues) : null;
    return blendTrajectoryForecast(
      assessment,
      forecast?.score ?? null,
      config?.highPotentialThreshold,
      forecast?.modelVersion ?? null,
      !state.activeModel ? "no_active_model" : forecast ? "available" : "insufficient_signal_coverage",
      sourceFamilyCoverage,
    );
  });
}

function blendTrajectoryForecast(
  assessment: TalentRadarAssessment,
  trajectoryPotential: number | null,
  threshold = 65,
  modelVersion: string | null = null,
  status: "available" | "no_active_model" | "insufficient_signal_coverage" = "no_active_model",
  sourceFamilyCoverage = 0,
): TalentRadarAssessment {
  if (trajectoryPotential == null) {
    return {
      ...assessment,
      trajectoryPotentialScore: null,
      trajectoryPotentialModelVersion: null,
      trajectoryPotentialStatus: status,
      trajectoryPotentialSourceFamilyCoverage: sourceFamilyCoverage,
    };
  }
  const radarScore = Math.round(assessment.radarScore * 0.8 + trajectoryPotential * 0.2);
  return {
    ...assessment,
    radarScore,
    highPotential: radarScore >= threshold,
    trajectoryPotentialScore: trajectoryPotential,
    trajectoryPotentialModelVersion: modelVersion,
    trajectoryPotentialStatus: "available",
    trajectoryPotentialSourceFamilyCoverage: sourceFamilyCoverage,
    components: assessment.components
      ? { ...assessment.components, trajectoryPotential }
      : null,
  };
}

export async function computeBqiBatch(
  builders: Builder[],
  pop: PopulationArrays,
  cohortUniverse?: Builder[],
  weightsOverride?: BqiWeights,
): Promise<Map<number, ReturnType<typeof computeBqi>>> {
  const bqiWeights = weightsOverride ?? (await loadWeights()).bqiWeights;
  // When computing cohort percentiles for a subset (e.g. null-score builders),
  // callers can pass the full population as cohortUniverse so percentile ranking
  // is always against the whole dataset, not just the target subset.
  const universe = cohortUniverse ?? builders;

  // Pass 1: raw BQI for the full cohort universe.
  const rawBqiMap = new Map<number, number>();
  for (const b of universe) {
    rawBqiMap.set(b.id, computeBqi(b, pop, bqiWeights).bqi);
  }

  // Pass 2: final BQI (70% global + 30% cohort) for target builders only.
  const map = new Map<number, ReturnType<typeof computeBqi>>();
  for (const b of builders) {
    const cohortInfo = computeCohortPercentile(b, universe, rawBqiMap);
    map.set(b.id, computeBqi(b, pop, bqiWeights, cohortInfo));
  }
  return map;
}
