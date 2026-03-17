import { encodeFunctionData } from "viem";
import * as bankr from "./bankr";

const NET_PROTOCOL_CONTRACT = "0x00000000B24D62781dB359b07880a105cD0b64e6";
const FEED_TOPIC = "feed-builderscout";

const SEND_MESSAGE_ABI = [
  {
    type: "function" as const,
    name: "sendMessage",
    inputs: [
      { name: "text", type: "string" as const },
      { name: "topic", type: "string" as const },
      { name: "data", type: "bytes" as const },
    ],
    outputs: [],
    stateMutability: "nonpayable" as const,
  },
] as const;

interface PostFeedParams {
  tokenName: string;
  tokenSymbol: string;
  tokenAddress: string;
  builderHandle: string;
  txHash: string;
}

function formatMessage(params: PostFeedParams): string {
  const lines = [
    `[BuilderScout] Token Launch: ${params.tokenName} ($${params.tokenSymbol})`,
    `Token: ${params.tokenAddress}`,
    `Builder: @${params.builderHandle.replace(/^@/, "")}`,
    `TX: ${params.txHash}`,
    `Chain: Base`,
  ];
  return lines.join("\n");
}

function encodePostCalldata(message: string): string {
  return encodeFunctionData({
    abi: SEND_MESSAGE_ABI,
    functionName: "sendMessage",
    args: [message, FEED_TOPIC, "0x"],
  });
}

export function publishLaunchToFeed(params: PostFeedParams): void {
  if (!bankr.isConfigured()) {
    console.warn("[botchan] Bankr API not configured — skipping on-chain feed post");
    return;
  }

  if (!/^0x[a-fA-F0-9]{40}$/.test(params.tokenAddress)) {
    console.warn(`[botchan] Invalid token address "${params.tokenAddress}" — skipping feed post`);
    return;
  }
  if (!/^0x[a-fA-F0-9]{64}$/.test(params.txHash)) {
    console.warn(`[botchan] Invalid txHash "${params.txHash}" — skipping feed post`);
    return;
  }

  const message = formatMessage(params);
  const calldata = encodePostCalldata(message);

  const prompt = `submit transaction to ${NET_PROTOCOL_CONTRACT} with data ${calldata} on chain 8453`;

  console.log(`[botchan] Publishing launch to on-chain feed: ${params.tokenName} ($${params.tokenSymbol})`);

  bankr.submitPrompt(prompt)
    .then((res) => {
      if (res.success && res.jobId) {
        console.log(`[botchan] Feed post submitted via Bankr (jobId: ${res.jobId})`);
      } else {
        console.warn(`[botchan] Feed post submission returned unexpected result:`, res.status || "no status");
      }
    })
    .catch((err: Error) => {
      console.error(`[botchan] Failed to submit feed post:`, err.message);
    });
}
