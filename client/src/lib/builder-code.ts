import { useQuery } from "@tanstack/react-query";
import { Attribution } from "ox/erc8021";

export function useBuilderCode(): string | undefined {
  const { data: configData = {} } = useQuery<Record<string, string>>({
    queryKey: ["/api/config"],
  });
  return configData.builderCode || undefined;
}

export function useBuilderCodeSuffix(): `0x${string}` | undefined {
  const code = useBuilderCode();
  if (!code) return undefined;

  try {
    return Attribution.toDataSuffix({ codes: [code] });
  } catch {
    return undefined;
  }
}
