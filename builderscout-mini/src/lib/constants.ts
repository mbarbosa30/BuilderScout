export const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

export const SCOUT_TOKEN = {
  address: "0x8fe435d4f6900bbbe6b48431b91833f69beacba3" as `0x${string}`,
  symbol: "SCOUT",
  name: "BuilderScout",
  decimals: 18,
  chainId: 8453,
} as const;

export const WETH_BASE = {
  address: "0x4200000000000000000000000000000000000006" as `0x${string}`,
  symbol: "WETH",
  name: "Wrapped Ether",
  decimals: 18,
  chainId: 8453,
} as const;

export const USDC_BASE = {
  address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as `0x${string}`,
  symbol: "USDC",
  name: "USD Coin",
  decimals: 6,
  chainId: 8453,
} as const;

export const LOCK_FEE_PERCENT = 1;
export const UNLOCK_BURN_PERCENT = 1;
