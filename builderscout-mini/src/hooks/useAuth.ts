"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, useSignMessage } from "wagmi";
import { useCallback, useRef, useState } from "react";
import { getNonce, walletAuth, getAuthUser } from "@/lib/api";
import { API_URL } from "@/lib/constants";

function getApiOrigin(): string {
  try {
    const url = new URL(API_URL);
    return url.origin;
  } catch {
    return API_URL;
  }
}

export function useAuth() {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const queryClient = useQueryClient();
  const [signing, setSigning] = useState(false);
  const signingRef = useRef(false);

  const { data: authData, isLoading } = useQuery({
    queryKey: ["auth-user"],
    queryFn: getAuthUser,
    retry: false,
  });

  const signIn = useCallback(async () => {
    if (!address || signingRef.current) return;
    signingRef.current = true;
    setSigning(true);
    try {
      const { nonce } = await getNonce();
      const origin = getApiOrigin();
      const message = `BuilderScout wants you to sign in with your Ethereum account:\n${address}\n\nSign in to BuilderScout\n\nURI: ${origin}\nVersion: 1\nChain ID: 8453\nNonce: ${nonce}`;

      const signature = await signMessageAsync({ message });
      await walletAuth(address, signature);
      await queryClient.invalidateQueries({ queryKey: ["auth-user"] });
    } finally {
      signingRef.current = false;
      setSigning(false);
    }
  }, [address, signMessageAsync, queryClient]);

  return {
    user: authData?.user ?? null,
    isAuthenticated: !!authData?.user,
    isLoading,
    isSigning: signing,
    isConnected,
    address,
    signIn,
  };
}
