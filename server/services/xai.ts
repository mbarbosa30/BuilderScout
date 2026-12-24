import OpenAI from "openai";

/**
 * Shared Grok client. The SDK throws on construction without a key, which would
 * stop the whole server over an optional feature, so an unset key only makes
 * the AI calls themselves fail.
 */
export const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY || "not-configured",
  baseURL: "https://api.x.ai/v1",
});
