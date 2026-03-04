import { useQuery } from "@tanstack/react-query";
import { Attribution } from "ox/erc8021";

export function useBuilderCode(): string | undefined {
  const { data: configData = {} } = useQuery<Record<string, string>>({
    queryKey: ["/api/config"],
  });
  return configData.builderCode || undefined;
}

export function useBuilderCodeSuffix(codeOverride?: string): `0x${string}` | undefined {
  const globalCode = useBuilderCode();
  const code = codeOverride || globalCode;
  if (!code) return undefined;

  try {
    return Attribution.toDataSuffix({ codes: [code] });
  } catch {
    return undefined;
  }
}

export interface TokenBuilderCode {
  builderCode: string | null;
  builderName: string | null;
  twitterHandle: string | null;
  source: "builder" | "global";
}

export function useTokenBuilderCode(tokenAddress?: string) {
  return useQuery<TokenBuilderCode>({
    queryKey: ["/api/token", tokenAddress, "builder-code"],
    queryFn: async () => {
      if (!tokenAddress) throw new Error("No token address");
      const res = await fetch(`/api/token/${tokenAddress}/builder-code`);
      if (!res.ok) throw new Error("Failed to fetch builder code");
      return res.json();
    },
    enabled: !!tokenAddress,
  });
}
