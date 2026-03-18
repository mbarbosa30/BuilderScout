import { http } from "wagmi";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { createAppKit } from "@reown/appkit/react";
import { base } from "@reown/appkit/networks";

const projectId = "6d70bc9b30f8b593153e2babae2f2cbf";

const wagmiAdapter = new WagmiAdapter({
  projectId,
  networks: [base],
  transports: {
    [base.id]: http(),
  },
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;

const metadata = {
  name: "BuilderScout",
  description: "Discover and trade builder tokens on Base",
  url: typeof window !== "undefined" ? window.location.origin : "https://builderscout.replit.app",
  icons: ["https://builderscout.replit.app/favicon.png"],
};

createAppKit({
  adapters: [wagmiAdapter],
  projectId,
  networks: [base],
  defaultNetwork: base,
  metadata,
  features: {
    analytics: false,
  },
  themeMode: "dark",
  themeVariables: {
    "--w3m-accent": "hsl(var(--primary))",
    "--w3m-border-radius-master": "0px",
  },
});
