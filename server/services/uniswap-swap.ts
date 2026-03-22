const UNISWAP_TRADING_API = "https://trading-api.gateway.uniswap.org/v1";
const UNIVERSAL_ROUTER_BASE = "0x2626664c2603336E57B271c5C0b26F421741e481";
const BASE_CHAIN_ID = 8453;

export interface SwapQuoteParams {
  tokenIn: string;
  tokenOut: string;
  amount: string;
  type: "EXACT_INPUT" | "EXACT_OUTPUT";
  slippageTolerance?: number;
  recipient: string;
  builderCode?: string;
}

export interface SwapQuoteResult {
  quote: {
    chainId: number;
    input: { token: { address: string; symbol?: string }; amount: string };
    output: { token: { address: string; symbol?: string }; amount: string };
    slippage: number;
    priceImpact: number;
  };
  calldata: string;
  value: string;
  to: string;
  gasEstimate?: string;
}

interface UniswapApiResponse {
  quote?: {
    methodParameters?: { calldata?: string; value?: string; to?: string };
    route?: { tokenIn?: { address?: string }; tokenOut?: { address?: string; symbol?: string } }[][];
    input?: { amount?: string };
    output?: { amount?: string };
    quoteDecimals?: string;
    priceImpact?: number;
  };
  calldata?: string;
  gasEstimate?: string;
}

function getUniswapApiKey(): string | undefined {
  return process.env.UNISWAP_API_KEY;
}

export async function getSwapQuote(params: SwapQuoteParams): Promise<SwapQuoteResult | null> {
  const apiKey = getUniswapApiKey();

  const tokenInAddress = params.tokenIn === "ETH"
    ? "0x0000000000000000000000000000000000000000"
    : params.tokenIn;

  const requestBody = {
    tokenInChainId: BASE_CHAIN_ID,
    tokenOutChainId: BASE_CHAIN_ID,
    tokenIn: tokenInAddress,
    tokenOut: params.tokenOut,
    amount: params.amount,
    type: params.type,
    recipient: params.recipient,
    slippageTolerance: params.slippageTolerance ?? 0.5,
    routingPreference: "BEST_ROUTE",
  };

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Origin": "https://app.uniswap.org",
    };
    if (apiKey) headers["X-API-KEY"] = apiKey;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const res = await fetch(`${UNISWAP_TRADING_API}/quote`, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[uniswap] Quote failed (${res.status}): ${body}`);
      return null;
    }

    const data = (await res.json()) as UniswapApiResponse;

    let calldata: string = data.quote?.methodParameters?.calldata || data.calldata || "";

    if (params.builderCode && calldata) {
      try {
        const { Attribution } = await import("ox/erc8021");
        const suffix = Attribution.toDataSuffix({ codes: [params.builderCode] });
        if (suffix && suffix !== "0x") {
          calldata = calldata + suffix.slice(2);
        }
      } catch (err) {
        console.warn("[uniswap] Failed to append builder code suffix:", err);
      }
    }

    const routeFirst = data.quote?.route?.[0]?.[0];
    const routeLast = data.quote?.route?.[(data.quote?.route?.length ?? 1) - 1]?.[0];

    return {
      quote: {
        chainId: BASE_CHAIN_ID,
        input: {
          token: { address: routeFirst?.tokenIn?.address || requestBody.tokenIn },
          amount: data.quote?.input?.amount || params.amount,
        },
        output: {
          token: {
            address: routeLast?.tokenOut?.address || params.tokenOut,
            symbol: routeLast?.tokenOut?.symbol,
          },
          amount: data.quote?.output?.amount || data.quote?.quoteDecimals || "0",
        },
        slippage: params.slippageTolerance ?? 0.5,
        priceImpact: data.quote?.priceImpact || 0,
      },
      calldata,
      value: data.quote?.methodParameters?.value || "0x0",
      to: data.quote?.methodParameters?.to || UNIVERSAL_ROUTER_BASE,
      gasEstimate: data.gasEstimate,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const cause = (err as { cause?: { code?: string } })?.cause;
    if (cause?.code === "ENOTFOUND" || cause?.code === "ECONNREFUSED") {
      console.error(`[uniswap] Swap quote network error (${cause.code}): Cannot reach Uniswap Trading API`);
    } else {
      console.error("[uniswap] Swap quote error:", message);
    }
    return null;
  }
}

export function isConfigured(): boolean {
  return true;
}

export { UNIVERSAL_ROUTER_BASE, BASE_CHAIN_ID };
