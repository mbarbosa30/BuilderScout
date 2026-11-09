export const NEW_SCOUT_SOLANA_MINT = "2WrhezpS8GYymUgpoRibvGzHURkXEE8PbGnfqjwghray";
export const LEGACY_SCOUT_BASE_TOKEN = "0x8fe435d4f6900bbbe6b48431b91833f69beacba3";
export const LEGACY_SCOUT_BASE_DEPOSIT_WALLET = "0xdd8be3601c690e3547aed59d3b67223925f049c6";

export const SCOUT_EXPLORERS = {
  newSolanaToken: `https://solscan.io/token/${NEW_SCOUT_SOLANA_MINT}`,
  newSolanaMarket: "https://dexscreener.com/solana/fp3uw5qingbak27wytibw54j23wjpyz29f62bavkcnvq",
  legacyBaseToken: `https://basescan.org/token/${LEGACY_SCOUT_BASE_TOKEN}`,
  legacyBaseDepositWallet: `https://basescan.org/address/${LEGACY_SCOUT_BASE_DEPOSIT_WALLET}`,
} as const;

export async function copyAddressToClipboard(address: string): Promise<void> {
  if (!globalThis.navigator?.clipboard?.writeText) {
    throw new Error("Clipboard access is unavailable.");
  }
  await globalThis.navigator.clipboard.writeText(address);
}
