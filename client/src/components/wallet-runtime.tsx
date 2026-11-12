import { createContext, useContext, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/web3";

const WalletRuntimeContext = createContext(false);

export default function WalletRuntime({ children }: { children: ReactNode }) {
  const alreadyActive = useContext(WalletRuntimeContext);
  if (alreadyActive) return <>{children}</>;

  return (
    <WagmiProvider config={wagmiConfig}>
      <WalletRuntimeContext.Provider value>{children}</WalletRuntimeContext.Provider>
    </WagmiProvider>
  );
}
