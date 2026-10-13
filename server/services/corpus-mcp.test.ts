import { describe, expect, it } from "vitest";
import { handleCorpusMcpMessage } from "./corpus-mcp";

describe("read-only BuilderScout MCP", () => {
  it("negotiates a supported protocol and advertises read-only tools", async () => {
    const initialized = await handleCorpusMcpMessage({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26" },
    });
    expect(initialized?.result).toMatchObject({
      protocolVersion: "2025-03-26",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "builderscout-corpus" },
    });

    const listed = await handleCorpusMcpMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = (listed?.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.map((tool) => tool.name)).toEqual([
      "list_models",
      "list_forecasts",
      "list_outcomes",
      "get_temporal_evaluation",
      "get_live_manifest",
    ]);
  });

  it("acknowledges initialization notifications without a JSON-RPC body", async () => {
    await expect(handleCorpusMcpMessage({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    })).resolves.toBeNull();
  });

  it("does not expose mutating tools", async () => {
    const response = await handleCorpusMcpMessage({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "delete_builder", arguments: { id: 1 } },
    });
    expect(response?.result).toMatchObject({ isError: true });
  });
});
