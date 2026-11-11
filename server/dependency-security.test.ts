import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { insertBuilderProjectSchema } from "@shared/schema";

const require = createRequire(import.meta.url);

describe("security dependency upgrade compatibility", () => {
  it("keeps database insert validation and readable validation errors", () => {
    const invalid = insertBuilderProjectSchema.safeParse({});
    expect(invalid.success).toBe(false);
    if (!invalid.success) expect(invalid.error.issues[0].message).toBeTruthy();
    const input = { builderId: 1, name: "Security regression test" };
    expect(insertBuilderProjectSchema.parse(input)).toMatchObject(input);
  });

  it("keeps the legacy single-argument record API used by Coinbase policies", () => {
    const cdpRequire = createRequire(require.resolve("@coinbase/cdp-sdk"));
    const { SignEvmTypedDataFieldCriterionSchema } = cdpRequire("./policies/evmSchema.js");
    const types = SignEvmTypedDataFieldCriterionSchema.shape.types.shape.types;
    expect(types.parse({ Message: [{ name: "content", type: "string" }] }))
      .toEqual({ Message: [{ name: "content", type: "string" }] });
    expect(types.safeParse({ Message: [{ name: 42 }] }).success).toBe(false);
    expect(cdpRequire("zod/package.json").version).toMatch(/^4\./);
  });

  it("validates wallet frame sign-in and theme messages with patched Zod", async () => {
    const schemaFile = resolve(dirname(require.resolve("@reown/appkit-wallet")), "../src/W3mFrameSchema.js");
    const schemas = await import(/* @vite-ignore */ pathToFileURL(schemaFile).href);
    const message = {
      accountAddress: "0x0000000000000000000000000000000000000001",
      chainId: "eip155:8453",
      domain: "example.com",
      uri: "https://example.com",
      version: "1",
      nonce: "test-nonce",
    };
    expect(schemas.SIWXMessage.parse(message)).toEqual(message);
    expect(schemas.SIWXMessage.safeParse({ ...message, nonce: 123 }).success).toBe(false);
    expect(schemas.AppSyncThemeRequest.parse({
      themeMode: "dark", themeVariables: { "--w3m-accent": "#fff" },
    }).themeMode).toBe("dark");
  });

  it("keeps CommonJS UUID generation working for legacy wallet dependencies", () => {
    const metamaskRequire = createRequire(require.resolve("@metamask/utils"));
    const uuid = metamaskRequire("uuid");
    const id = uuid.v4();
    expect(uuid.validate(id)).toBe(true);
    expect(uuid.version(id)).toBe(4);
    expect(metamaskRequire("uuid/package.json").version).toBe("11.1.1");
  });

  it("loads the JSON-RPC client without its vulnerable streaming parser", () => {
    const { Client } = require("jayson");
    const client = new Client();
    const request = client.request("health", [], undefined, false);
    expect(request).toMatchObject({ jsonrpc: "2.0", method: "health", params: [] });
  });

  it("rejects invalid arrays without losing the validation issue API", () => {
    const result = z.array(z.string()).max(10).safeParse(Array(100).fill(1));
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.length).toBeGreaterThan(0);
  });
});
