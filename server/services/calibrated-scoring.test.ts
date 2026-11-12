import { describe, expect, it, vi } from "vitest";
import type { Builder } from "@shared/schema";

vi.mock("./model-calibration", () => ({ getCalibration: vi.fn() }));
vi.mock("./trajectory-potential", () => ({
  getTrajectoryModelState: vi.fn(async () => ({ activeModel: null })),
  predictTrajectoryForBuilder: vi.fn(() => null),
}));
vi.mock("./talentRadar", () => ({
  computeTalentRadar: vi.fn(() => ({ radarScore: 50 })),
  computeTalentRadarBatch: vi.fn(() => []),
}));
import { getCalibration } from "./model-calibration";
import { computeTalentRadarBatch } from "./talentRadar";
import { computeBqiBatch, computeRadarBatchCalibrated, buildPopulationArrays } from "./calibrated-scoring";

describe("explicit calibration weights", () => {
  it("does not load mutable latest weights for either BQI or Radar when pinned", async () => {
    vi.mocked(getCalibration).mockRejectedValue(new Error("database unavailable"));
    const builder = { id: 1, credentials: null, tags: [], githubHandle: null } as unknown as Builder;
    const bqiWeights = { code: 30, social: 25, onchain: 30, verification: 5, ecosystem: 10 };
    const radarWeights = { currentStrength: 40, trajectoryMomentum: 30, earlySignalScore: 20, consistencyScore: 10 };
    expect((await computeBqiBatch([builder], buildPopulationArrays([builder]), [builder], bqiWeights)).has(1)).toBe(true);
    await computeRadarBatchCalibrated([builder], [], { universe: [builder], radarWeights });
    expect(getCalibration).not.toHaveBeenCalled();
    expect(computeTalentRadarBatch).toHaveBeenCalledWith([builder], [], { universe: [builder], radarWeights });
  });

  it("surfaces calibration lookup failure instead of silently scoring with defaults", async () => {
    vi.mocked(getCalibration).mockRejectedValue(new Error("database unavailable"));
    await expect(computeBqiBatch([], buildPopulationArrays([]))).rejects.toThrow("database unavailable");
    await expect(computeRadarBatchCalibrated([], [])).rejects.toThrow("database unavailable");
  });
});
