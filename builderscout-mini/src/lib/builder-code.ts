import { Attribution } from "ox/erc8021";

const BUILDERSCOUT_CODE = "bc_1ef2e021";

export function getBuilderCodeSuffix(code?: string): `0x${string}` | undefined {
  const effectiveCode = code || BUILDERSCOUT_CODE;
  try {
    return Attribution.toDataSuffix({ codes: [effectiveCode] });
  } catch {
    return undefined;
  }
}
