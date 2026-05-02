const HEX40 = /^0x[a-fA-F0-9]{40}$/;

// FEE_RECIPIENT_A/B are intentionally NOT in this set: missing
// recipients should disable the fee-distribution scheduler (which
// `startFeeDistributionScheduler` already does), not crash unrelated
// services at boot.
const REQUIRED_IN_PROD = new Set<string>([
  "SCOUT_TOKEN_ADDRESS",
  "SCOUT_POOL_WALLET",
  "POSM_ADDRESS",
  "WETH_BASE_ADDRESS",
  "FEE_WALLET",
]);

const missingInProd: string[] = [];

function readAddress(envName: string, fallback: string): string {
  const fromEnv = process.env[envName];
  if (!fromEnv && process.env.NODE_ENV === "production" && REQUIRED_IN_PROD.has(envName)) {
    missingInProd.push(envName);
  }
  return ((fromEnv || fallback).trim()).toLowerCase();
}

function readChecksumAddress(envName: string, fallback: string): string {
  const fromEnv = process.env[envName];
  if (!fromEnv && process.env.NODE_ENV === "production" && REQUIRED_IN_PROD.has(envName)) {
    if (!missingInProd.includes(envName)) missingInProd.push(envName);
  }
  return (fromEnv || fallback).trim();
}

export const SCOUT_TOKEN_ADDRESS = readAddress(
  "SCOUT_TOKEN_ADDRESS",
  "0x8fe435d4f6900bbbe6b48431b91833f69beacba3",
);

export const POOL_WALLET_ADDRESS = readAddress(
  "SCOUT_POOL_WALLET",
  "0x3fe8269bb22ea3901dfe4db18b241a87807f95d2",
);

export const POOL_WALLET_ADDRESS_CHECKSUM = readChecksumAddress(
  "SCOUT_POOL_WALLET",
  "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2",
);

export const POSM_ADDRESS = readChecksumAddress(
  "POSM_ADDRESS",
  "0x7C5f5A4bBd8fD63184577525326123B519429bDc",
);

export const WETH_BASE_ADDRESS = readAddress(
  "WETH_BASE_ADDRESS",
  "0x4200000000000000000000000000000000000006",
);

export const FEE_WALLET = readAddress(
  "FEE_WALLET",
  "0x3fe8269bb22ea3901dfe4db18b241a87807f95d2",
);

// FEE_RECIPIENT_A/B intentionally have NO fallback addresses. If the
// env var is missing, the constant is empty string and the fee
// scheduler's `if (!FEE_RECIPIENT_A || !FEE_RECIPIENT_B)` guard fires
// → `markDisabled("fee-distribution", ...)` runs and the scheduler
// never auto-runs against a wrong recipient. Hardcoded defaults
// would silently route funds to whichever address was checked in.
export const FEE_RECIPIENT_A = (process.env.FEE_RECIPIENT_A || "").trim().toLowerCase();
export const FEE_RECIPIENT_B = (process.env.FEE_RECIPIENT_B || "").trim().toLowerCase();

export const BASE_CHAIN_ID = 8453;

export const ERC20_TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export const DEPOSIT_MIN_CONFIRMATIONS = (() => {
  const raw = parseInt(process.env.DEPOSIT_MIN_CONFIRMATIONS || "5", 10);
  return Number.isFinite(raw) && raw >= 0 ? raw : 5;
})();

export const WITHDRAWAL_WORKER_INTERVAL_MS = (() => {
  const raw = parseInt(process.env.WITHDRAWAL_WORKER_INTERVAL_MS || "30000", 10);
  return Number.isFinite(raw) && raw >= 5000 ? raw : 30000;
})();

export function validateOnchainConfigOrThrow(): void {
  if (process.env.NODE_ENV === "production" && missingInProd.length > 0) {
    throw new Error(
      `[onchain-config] Required env var(s) missing in production: ${missingInProd.join(", ")}`,
    );
  }

  // FEE_RECIPIENT_A/B are excluded from this hard check — the fee
  // scheduler is the only consumer of those addresses and it
  // independently markDisabled()s itself when they are missing.
  const required: Array<[string, string]> = [
    ["SCOUT_TOKEN_ADDRESS", SCOUT_TOKEN_ADDRESS],
    ["POOL_WALLET_ADDRESS", POOL_WALLET_ADDRESS],
    ["POSM_ADDRESS", POSM_ADDRESS],
    ["WETH_BASE_ADDRESS", WETH_BASE_ADDRESS],
    ["FEE_WALLET", FEE_WALLET],
  ];
  for (const [name, value] of required) {
    if (!HEX40.test(value)) {
      throw new Error(`[onchain-config] ${name} is invalid: "${value}"`);
    }
  }

  if (process.env.NODE_ENV === "production") {
    if (!process.env.ALCHEMY_API_KEY) {
      throw new Error("[onchain-config] ALCHEMY_API_KEY is required in production");
    }
  }
}
