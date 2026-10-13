import { parsePageSize } from "./corpus-api";
import {
  getCorpusEvaluationReport,
  getCorpusForecastsPage,
  getCorpusManifest,
  getCorpusModelRegistry,
  getCorpusOutcomesPage,
} from "./corpus-model-behavior";

const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const TOOLS = [
  {
    name: "list_models",
    description: "Read the BuilderScout model registry, versions, calibration lineage, limitations, and research-only candidates.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_forecasts",
    description: "Read immutable BQI point-forecast records and any outcome references observed after the P30D target.",
    inputSchema: {
      type: "object",
      properties: {
        entity: { type: "string", description: "Optional builder entity, for example builder:123." },
        since: { type: "string", format: "date-time", description: "Optional inclusive ISO-8601 lower bound." },
        cursor: { type: "string", description: "Opaque cursor returned by the previous page." },
        limit: { type: "integer", minimum: 1, maximum: 1000 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "list_outcomes",
    description: "Read observed BuilderScout builder-score outcomes, with event time, snapshot availability time, and revision.",
    inputSchema: {
      type: "object",
      properties: {
        entity: { type: "string", description: "Optional builder entity, for example builder:123." },
        since: { type: "string", format: "date-time", description: "Optional inclusive ISO-8601 lower bound." },
        cursor: { type: "string", description: "Opaque cursor returned by the previous page." },
        limit: { type: "integer", minimum: 1, maximum: 1000 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_temporal_evaluation",
    description: "Read a chronological holdout comparison of BQI, a persistence baseline, and a research-only ridge candidate.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_live_manifest",
    description: "Read current corpus counts, access scope, lineage coverage, and whether a frozen content-addressed bundle exists.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
];

type JsonRpcMessage = {
  jsonrpc?: unknown;
  id?: string | number | null;
  method?: unknown;
  params?: Record<string, unknown>;
};

function success(id: string | number | null | undefined, result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function failure(id: string | number | null | undefined, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function argsFrom(params: Record<string, unknown> | undefined): Record<string, unknown> {
  const args = params?.arguments;
  if (args == null) return {};
  if (typeof args !== "object" || Array.isArray(args)) throw new Error("Tool arguments must be a JSON object");
  return args as Record<string, unknown>;
}

async function callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "list_models":
      return getCorpusModelRegistry();
    case "list_forecasts":
      return getCorpusForecastsPage(
        args.entity,
        args.since,
        args.cursor,
        parsePageSize(args.limit == null ? undefined : String(args.limit)),
      );
    case "list_outcomes":
      return getCorpusOutcomesPage(
        args.entity,
        args.since,
        args.cursor,
        parsePageSize(args.limit == null ? undefined : String(args.limit)),
      );
    case "get_temporal_evaluation":
      return getCorpusEvaluationReport();
    case "get_live_manifest":
      return getCorpusManifest();
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function handleCorpusMcpMessage(message: unknown): Promise<Record<string, unknown> | null> {
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    return failure(null, -32600, "Invalid JSON-RPC request");
  }
  const request = message as JsonRpcMessage;
  if (request.jsonrpc !== "2.0" || typeof request.method !== "string") {
    return failure(request.id, -32600, "Invalid JSON-RPC request");
  }
  const method = request.method;
  if (method === "notifications/initialized" || method === "notifications/cancelled") return null;
  if (method === "ping") return success(request.id, {});
  if (method === "initialize") {
    const requestedVersion = request.params?.protocolVersion;
    const version = typeof requestedVersion === "string" && SUPPORTED_PROTOCOLS.includes(requestedVersion)
      ? requestedVersion
      : SUPPORTED_PROTOCOLS[0];
    return success(request.id, {
      protocolVersion: version,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "builderscout-corpus", version: "1.0.0" },
      instructions: "Read-only access to public BuilderScout aggregate data, model lineage, forecast records, outcomes, and evaluation metadata.",
    });
  }
  if (method === "tools/list") {
    return success(request.id, { tools: TOOLS });
  }
  if (method === "tools/call") {
    const name = request.params?.name;
    if (typeof name !== "string") return failure(request.id, -32602, "Tool name is required");
    try {
      const result = await callTool(name, argsFrom(request.params));
      return success(request.id, {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: result,
        isError: false,
      });
    } catch (error) {
      return success(request.id, {
        content: [{ type: "text", text: error instanceof Error ? error.message : "Tool call failed" }],
        isError: true,
      });
    }
  }
  return failure(request.id, -32601, `Method not found: ${method}`);
}
