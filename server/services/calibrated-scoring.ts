import type { Builder, BuilderSnapshot } from "@shared/schema";
import { computeBqi, buildPopulationArrays, type BqiWeights, type PopulationArrays } from "./scoring";
import { computeTalentRadar, computeTalentRadarBatch, type TalentRadarAssessment } from "./talentRadar";
import { getCalibration } from "./model-calibration";

export type { BqiWeights, PopulationArrays };
export type { TalentRadarAssessment };
export { computeBqi, buildPopulationArrays };

async function loadWeights(): Promise<{ bqiWeights: BqiWeights | undefined; radarWeights: Record<string, number> | undefined }> {
  try {
    const cal = await getCalibration();
    if (cal.populationSize > 0) {
      return {
        bqiWeights: cal.bqiWeights as BqiWeights,
        radarWeights: cal.radarWeights as Record<string, number>,
      };
    }
  } catch {
    // First run — no calibration record yet; fall back to defaults
  }
  return { bqiWeights: undefined, radarWeights: undefined };
}

export async function computeBqiCalibrated(
  builder: Builder,
  pop: PopulationArrays
): Promise<ReturnType<typeof computeBqi>> {
  const { bqiWeights } = await loadWeights();
  return computeBqi(builder, pop, bqiWeights);
}

export async function computeRadarCalibrated(
  builder: Builder,
  snapshots: BuilderSnapshot[],
  allBuilders: Builder[],
  config?: { highPotentialThreshold?: number }
): Promise<TalentRadarAssessment> {
  const { radarWeights } = await loadWeights();
  return computeTalentRadar(builder, snapshots, allBuilders, { ...config, radarWeights });
}

export async function computeRadarBatchCalibrated(
  allBuilders: Builder[],
  allSnapshots: BuilderSnapshot[],
  config?: { highPotentialThreshold?: number }
): Promise<TalentRadarAssessment[]> {
  const { radarWeights } = await loadWeights();
  return computeTalentRadarBatch(allBuilders, allSnapshots, { ...config, radarWeights });
}

export async function computeBqiBatch(
  allBuilders: Builder[],
  pop: PopulationArrays
): Promise<Map<number, ReturnType<typeof computeBqi>>> {
  const { bqiWeights } = await loadWeights();
  const map = new Map<number, ReturnType<typeof computeBqi>>();
  for (const b of allBuilders) {
    map.set(b.id, computeBqi(b, pop, bqiWeights));
  }
  return map;
}
