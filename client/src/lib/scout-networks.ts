export const SCOUT_CHAIN_ADDRESSES = [
  {
    chain: "Solana",
    address: "2WrhezpS8GYymUgpoRibvGzHURkXEE8PbGnfqjwghray",
    explorerUrl: "https://solscan.io/token/2WrhezpS8GYymUgpoRibvGzHURkXEE8PbGnfqjwghray",
    explorerLabel: "View on Solscan",
    standard: "Token mint",
  },
  {
    chain: "Base",
    address: "0xB1A47e3762315fE8A78088d6302c73FE55489cfD",
    explorerUrl: "https://basescan.org/token/0xB1A47e3762315fE8A78088d6302c73FE55489cfD",
    explorerLabel: "View on BaseScan",
    standard: "ERC-20",
  },
  {
    chain: "Celo",
    address: "0x26cBA79b7A4384Ea3a422d737047cE1543c6d86F",
    explorerUrl: "https://celoscan.io/token/0x26cBA79b7A4384Ea3a422d737047cE1543c6d86F",
    explorerLabel: "View on CeloScan",
    standard: "ERC-20",
  },
] as const;

// The live BuilderScout market API currently reports this separate Base contract.
// Keep it distinct from the project's listed Base SCOUT deployment until continuity is verified.
export const BUILDERSCOUT_BASE_MARKET_TOKEN = "0x8fe435d4f6900bbbe6b48431b91833f69beacba3";
export const BUILDERSCOUT_BASE_MARKET_TOKEN_EXPLORER =
  `https://basescan.org/token/${BUILDERSCOUT_BASE_MARKET_TOKEN}`;

export async function copyAddressToClipboard(address: string): Promise<void> {
  if (!globalThis.navigator?.clipboard?.writeText) {
    throw new Error("Clipboard access is unavailable.");
  }
  await globalThis.navigator.clipboard.writeText(address);
}
