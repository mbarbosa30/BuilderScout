import type { Builder } from "@shared/schema";

export interface BqiDimensions {
  code: number;
  social: number;
  onchain: number;
  verification: number;
}

export interface BqiResult {
  bqi: number;
  archetype: string;
  dimensions: BqiDimensions;
}

export interface PopulationArrays {
  ghContribs: number[];
  ghStars: number[];
  ghRepos: number[];
  ghCrypto: number[];
  fcFollowers: number[];
  contracts: number[];
  contractTx: number[];
  activeContracts: number[];
}

export function getCredNumZero(builder: Builder, key: string): number {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return 0;
  const v = creds[key];
  return typeof v === "number" && isFinite(v) ? v : 0;
}

export function percentileRank(values: number[], val: number): number {
  if (values.length === 0 || val <= 0) return 0;
  const below = values.filter(v => v < val).length;
  const equal = values.filter(v => v === val).length;
  return (below + 0.5 * equal) / values.length;
}

export function buildPopulationArrays(allBuilders: Builder[]): PopulationArrays {
  return {
    ghContribs: allBuilders.map(b => getCredNumZero(b, "githubTotalContributions")),
    ghStars: allBuilders.map(b => getCredNumZero(b, "githubStars")),
    ghRepos: allBuilders.map(b => getCredNumZero(b, "githubRepositories")),
    ghCrypto: allBuilders.map(b => getCredNumZero(b, "githubCryptoRepoCommits")),
    fcFollowers: allBuilders.map(b => getCredNumZero(b, "farcasterFollowers")),
    contracts: allBuilders.map(b => getCredNumZero(b, "onchainMainnetContractsDeployed")),
    contractTx: allBuilders.map(b => getCredNumZero(b, "onchainTotalContractTx")),
    activeContracts: allBuilders.map(b => getCredNumZero(b, "onchainActiveContracts")),
  };
}

export function computeBqi(builder: Builder, pop: PopulationArrays): BqiResult {
  const codeScore = (
    percentileRank(pop.ghContribs, getCredNumZero(builder, "githubTotalContributions")) * 0.4 +
    percentileRank(pop.ghStars, getCredNumZero(builder, "githubStars")) * 0.25 +
    percentileRank(pop.ghRepos, getCredNumZero(builder, "githubRepositories")) * 0.2 +
    percentileRank(pop.ghCrypto, getCredNumZero(builder, "githubCryptoRepoCommits")) * 0.15
  );

  const socialScore = (
    percentileRank(pop.fcFollowers, getCredNumZero(builder, "farcasterFollowers")) * 0.7 +
    (builder.twitterHandle ? 0.3 : 0)
  );

  const onchainScore = (
    percentileRank(pop.contracts, getCredNumZero(builder, "onchainMainnetContractsDeployed")) * 0.5 +
    percentileRank(pop.contractTx, getCredNumZero(builder, "onchainTotalContractTx")) * 0.35 +
    percentileRank(pop.activeContracts, getCredNumZero(builder, "onchainActiveContracts")) * 0.15
  );

  const creds = builder.credentials as Record<string, unknown> | null;
  const methods = (creds && Array.isArray(creds.humanVerificationMethods)) ? creds.humanVerificationMethods as string[] : [];
  const verifyScore = (
    (builder.humanCheckmark ? 0.4 : 0) +
    (methods.includes("coinbase_verified_account") ? 0.3 : 0) +
    (methods.includes("world_id_human") ? 0.3 : 0)
  );

  const bqi = Math.min(Math.round(
    codeScore * 35 + socialScore * 25 + onchainScore * 30 + verifyScore * 10
  ), 100);

  const dimensions: BqiDimensions = { code: codeScore, social: socialScore, onchain: onchainScore, verification: verifyScore };

  const maxDim = Math.max(codeScore, socialScore, onchainScore);
  const aboveThreshold = [codeScore, socialScore, onchainScore].filter(d => d >= 0.4).length;

  let archetype = "Emerging";
  if (aboveThreshold >= 3) archetype = "Full Stack";
  else if (maxDim >= 0.15) {
    if (maxDim === codeScore) archetype = "Code-First";
    else if (maxDim === socialScore) archetype = "Social Builder";
    else archetype = "Onchain Native";
  }

  return { bqi, archetype, dimensions };
}

export const PREDICTIVE_CRED_FIELDS = [
  { credField: "githubTotalContributions", credKey: "github" },
  { credField: "githubStars", credKey: "github_stars" },
  { credField: "githubRepositories", credKey: "github_repos" },
  { credField: "farcasterFollowers", credKey: "farcaster" },
  { credField: "onchainMainnetContractsDeployed", credKey: "mainnet_contracts" },
  { credField: "onchainTotalContractTx", credKey: "onchain_transactions" },
  { credField: "githubCryptoRepoCommits", credKey: "github_crypto_commits" },
] as const;

export interface PredictivePopulation {
  fields: Array<{ credField: string; credKey: string; allVals: number[] }>;
}

export function buildPredictivePopulation(pop: PopulationArrays): PredictivePopulation {
  return {
    fields: [
      { credField: "githubTotalContributions", credKey: "github", allVals: pop.ghContribs },
      { credField: "githubStars", credKey: "github_stars", allVals: pop.ghStars },
      { credField: "githubRepositories", credKey: "github_repos", allVals: pop.ghRepos },
      { credField: "farcasterFollowers", credKey: "farcaster", allVals: pop.fcFollowers },
      { credField: "onchainMainnetContractsDeployed", credKey: "mainnet_contracts", allVals: pop.contracts },
      { credField: "onchainTotalContractTx", credKey: "onchain_transactions", allVals: pop.contractTx },
      { credField: "githubCryptoRepoCommits", credKey: "github_crypto_commits", allVals: pop.ghCrypto },
    ],
  };
}

export function computePredictiveScore(
  builder: Builder,
  predPop: PredictivePopulation,
  liftMap: Map<string, number>,
): number {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const pcf of predPop.fields) {
    const lift = liftMap.get(pcf.credKey) ?? 1;
    const val = getCredNumZero(builder, pcf.credField);
    const pctile = percentileRank(pcf.allVals, val);
    weightedSum += pctile * lift;
    totalWeight += lift;
  }
  const hasHuman = builder.humanCheckmark ? 1 : 0;
  const humanLift = liftMap.get("human_verified") ?? 1;
  weightedSum += hasHuman * humanLift;
  totalWeight += humanLift;

  if (totalWeight === 0) return 0;
  return Math.min(Math.round((weightedSum / totalWeight) * 100), 100);
}

export function normalizeHandle(h: string | null | undefined): string {
  return (h || "").replace(/^@/, "").toLowerCase().trim();
}

export const ARCHETYPE_COLORS: Record<string, string> = {
  "Code-First": "#3b82f6",
  "Social Builder": "#f59e0b",
  "Onchain Native": "#8b5cf6",
  "Full Stack": "#10b981",
  "Emerging": "#94a3b8",
};

export const CREDENTIAL_KEYS_FULL = [
  "twitter", "github", "human_verified", "talent_score",
  "coinbase_verified_account", "self_verification", "world_id_human",
  "farcaster", "ens", "linkedin", "onchain_balance", "onchain_transactions",
  "github_crypto_commits", "github_base_eco_commits",
  "base_contract_tx", "base_contracts_deployed", "base_active_contracts",
  "github_stars", "github_followers", "github_repos",
  "mainnet_contracts", "builder_rewards",
];

export function hasCredential(builder: Builder, credKey: string): boolean {
  if (credKey === "twitter") return !!builder.twitterHandle;
  if (credKey === "github") return !!builder.githubHandle;
  if (credKey === "human_verified") return builder.humanCheckmark;

  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return false;

  const hasValue = (key: string) => creds[key] != null;

  switch (credKey) {
    case "talent_score": return hasValue("builderScore");
    case "farcaster": return hasValue("farcasterFollowers") || hasValue("farcasterCasts");
    case "ens": return hasValue("ensOwnership");
    case "linkedin": return hasValue("linkedinVerified");
    case "onchain_balance": return hasValue("onchainWalletBalance");
    case "onchain_transactions": return hasValue("onchainTotalContractTx");
    case "github_crypto_commits": return hasValue("githubCryptoRepoCommits");
    case "github_base_eco_commits": return hasValue("githubBaseEcoCommits");
    case "base_contract_tx": return hasValue("baseTotalContractTx");
    case "base_contracts_deployed": return hasValue("baseMainnetContractsDeployed");
    case "base_active_contracts": return hasValue("baseActiveContracts");
    case "github_stars": return hasValue("githubStars");
    case "github_followers": return hasValue("githubFollowers");
    case "github_repos": return hasValue("githubRepositories");
    case "mainnet_contracts": return hasValue("onchainMainnetContractsDeployed");
    case "builder_rewards": return hasValue("talentBuilderRewardsUsd");
    default: {
      const methods = creds.humanVerificationMethods;
      return Array.isArray(methods) && methods.includes(credKey);
    }
  }
}

export function computeLiftMap(
  allBuilders: Builder[],
  successHandles: Set<string>,
  credentialKeys: readonly string[] = CREDENTIAL_KEYS_FULL,
): Map<string, number> {
  const liftMap = new Map<string, number>();
  const baseRate = allBuilders.length > 0 ? successHandles.size / allBuilders.length : 0;

  for (const ck of credentialKeys) {
    let withCred = 0;
    let successWithCred = 0;
    for (const b of allBuilders) {
      if (hasCredential(b, ck)) {
        withCred++;
        if (successHandles.has(normalizeHandle(b.twitterHandle))) {
          successWithCred++;
        }
      }
    }
    const credRate = withCred > 0 ? successWithCred / withCred : 0;
    liftMap.set(ck, baseRate > 0 ? credRate / baseRate : 1);
  }

  return liftMap;
}
