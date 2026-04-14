import { useState, useEffect, useRef, useCallback } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./use-auth";

interface SiweSignInOptions {
  autoSign?: boolean;
  onSuccess?: (user: Record<string, unknown>) => void;
}

export function useSiweSignIn(options?: SiweSignInOptions) {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [isSigning, setIsSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attemptedRef = useRef(false);
  const onSuccessRef = useRef(options?.onSuccess);
  onSuccessRef.current = options?.onSuccess;

  const signIn = useCallback(async () => {
    if (!address) throw new Error("No wallet address");
    if (isSigning) throw new Error("Sign-in already in progress");
    setError(null);
    setIsSigning(true);
    try {
      const nonceRes = await fetch("/api/auth/nonce", { credentials: "include" });
      if (!nonceRes.ok) throw new Error("Failed to get nonce");
      const { nonce } = await nonceRes.json();
      const message = `BuilderScout wants you to sign in with your Ethereum account:\n${address}\n\nSign in to BuilderScout\n\nURI: ${window.location.origin}\nVersion: 1\nChain ID: 8453\nNonce: ${nonce}`;
      const signature = await signMessageAsync({ message });
      const domain = window.location.host;
      const verifyRes = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ walletAddress: address, signature, domain }),
      });
      if (!verifyRes.ok) {
        const err = await verifyRes.json();
        throw new Error(err.message || "Wallet verification failed");
      }
      const verifiedUser = await verifyRes.json();
      queryClient.setQueryData(["/api/auth/user"], verifiedUser);
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      onSuccessRef.current?.(verifiedUser);
      return verifiedUser;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Signing failed";
      setError(msg);
      throw err;
    } finally {
      setIsSigning(false);
    }
  }, [address, isSigning, signMessageAsync, queryClient]);

  const autoSign = options?.autoSign;
  useEffect(() => {
    if (autoSign && isConnected && !isAuthenticated && address && !isSigning && !attemptedRef.current) {
      attemptedRef.current = true;
      const timer = setTimeout(() => {
        signIn().catch(() => {});
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [autoSign, isConnected, isAuthenticated, address, isSigning, signIn]);

  useEffect(() => {
    if (!isConnected) {
      attemptedRef.current = false;
    }
  }, [isConnected]);

  return { signIn, isSigning, error, clearError: () => setError(null) };
}
