"use client";
import { useAuth } from "@/hooks/useAuth";
import {
  Wallet,
  ConnectWallet,
  WalletDropdown,
  WalletDropdownDisconnect,
} from "@coinbase/onchainkit/wallet";
import { Avatar, Name, Identity } from "@coinbase/onchainkit/identity";
import { base } from "wagmi/chains";

export default function Header() {
  const { isAuthenticated, isSigning, signIn, isConnected, address } = useAuth();

  return (
    <header className="sticky top-0 z-50 bg-zinc-950/90 backdrop-blur border-b border-zinc-800" data-testid="header">
      <div className="flex items-center justify-between px-4 h-14 max-w-md mx-auto">
        <div className="flex items-center gap-2">
          <span className="text-emerald-400 font-bold text-lg">⬡</span>
          <span className="font-semibold text-white text-sm">BuilderScout</span>
        </div>

        <div className="flex items-center gap-2">
          {isConnected && !isAuthenticated && (
            <button
              onClick={signIn}
              disabled={isSigning}
              className="px-3 py-1.5 text-xs font-medium rounded border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
              data-testid="button-signin"
            >
              {isSigning ? "Signing…" : "Sign In"}
            </button>
          )}

          <Wallet>
            <ConnectWallet className="!bg-transparent !border !border-emerald-500/30 !text-emerald-400 !text-xs !rounded !px-3 !py-1.5 hover:!bg-emerald-500/10">
              {address && (
                <Identity address={address} chain={base} className="!bg-transparent !p-0">
                  <Avatar className="w-5 h-5" />
                  <Name className="text-xs" />
                </Identity>
              )}
            </ConnectWallet>
            <WalletDropdown>
              <Identity address={address} chain={base} className="px-4 pt-3 pb-2">
                <Avatar />
                <Name />
              </Identity>
              <WalletDropdownDisconnect />
            </WalletDropdown>
          </Wallet>
        </div>
      </div>
    </header>
  );
}
