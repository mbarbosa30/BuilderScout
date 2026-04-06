"use client";
import { useAuth } from "@/hooks/useAuth";
import { useConnect, useDisconnect } from "wagmi";
import { injected } from "wagmi/connectors";

export default function Header() {
  const { isConnected, address, isAuthenticated, isSigning, signIn } = useAuth();
  const { connect } = useConnect();
  const { disconnect } = useDisconnect();

  const shortAddr = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "";

  return (
    <header className="sticky top-0 z-50 bg-zinc-950/90 backdrop-blur border-b border-zinc-800" data-testid="header">
      <div className="flex items-center justify-between px-4 h-14 max-w-md mx-auto">
        <div className="flex items-center gap-2">
          <span className="text-emerald-400 font-bold text-lg">⬡</span>
          <span className="font-semibold text-white text-sm">BuilderScout</span>
        </div>

        <div>
          {!isConnected ? (
            <button
              onClick={() => connect({ connector: injected() })}
              className="px-3 py-1.5 text-xs font-medium rounded border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors"
              data-testid="button-connect"
            >
              Connect
            </button>
          ) : !isAuthenticated ? (
            <button
              onClick={signIn}
              disabled={isSigning}
              className="px-3 py-1.5 text-xs font-medium rounded border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
              data-testid="button-signin"
            >
              {isSigning ? "Signing…" : "Sign In"}
            </button>
          ) : (
            <button
              onClick={() => disconnect()}
              className="px-3 py-1.5 text-xs font-mono text-zinc-400 rounded border border-zinc-700 hover:border-zinc-600 transition-colors"
              data-testid="button-wallet"
            >
              {shortAddr}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
