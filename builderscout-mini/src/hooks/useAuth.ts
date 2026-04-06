"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, useSignMessage } from "wagmi";
import { useCallback, useRef, useState } from "react";
import { getNonce, walletAuth, getAuthUser } from "@/lib/api";
import { SiweMessage } from "siwe";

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
      const siweMessage = new SiweMessage({
        domain: window.location.host,
        address,
        statement: "Sign in to BuilderScout Mini",
        uri: window.location.origin,
        version: "1",
        chainId: 8453,
        nonce,
      });
      const message = siweMessage.prepareMessage();
      const signature = await signMessageAsync({ message });
      await walletAuth(message, signature);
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
