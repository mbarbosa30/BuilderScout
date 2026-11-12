import { http } from "wagmi";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { createAppKit } from "@reown/appkit/react";
import {
  base, celo, mainnet, arbitrum, optimism, polygon,
} from "@reown/appkit/networks";

const projectId = "6d70bc9b30f8b593153e2babae2f2cbf";

const allNetworks = [base, celo, mainnet, arbitrum, optimism, polygon] as const;

const wagmiAdapter = new WagmiAdapter({
  projectId,
  networks: [...allNetworks],
  transports: {
    [base.id]: http(),
    [celo.id]: http(),
    [mainnet.id]: http(),
    [arbitrum.id]: http(),
    [optimism.id]: http(),
    [polygon.id]: http(),
  },
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;

const metadata = {
  name: "BuilderScout",
  description: "Explore builders through public evidence, BQI, and Talent Radar.",
  url: typeof window !== "undefined" ? window.location.origin : "https://builderscout.ai",
  icons: ["https://builderscout.ai/favicon.png"],
};

createAppKit({
  adapters: [wagmiAdapter],
  projectId,
  networks: [...allNetworks],
  defaultNetwork: base,
  metadata,
  allowUnsupportedChain: true,
  features: {
    analytics: false,
  },
  themeMode: "dark",
  themeVariables: {
    "--w3m-accent": "hsl(var(--primary))",
    "--w3m-border-radius-master": "0px",
  },
});
