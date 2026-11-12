import assert from "node:assert/strict";
import test from "node:test";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { Keypair } from "@solana/web3.js";
import { keccak256, toBytes } from "viem";
import {
  getVerifiedEvmTransferAmount,
  getVerifiedSolanaTransferAmount,
  parseSolanaKeypairSecret,
  verifySolanaWalletMessage,
} from "./scout-assets";

const evmToken = "0x1111111111111111111111111111111111111111";
const evmSender = "0x2222222222222222222222222222222222222222";
const evmTreasury = "0x3333333333333333333333333333333333333333";
const solMint = "2WrhezpS8GYymUgpoRibvGzHURkXEE8PbGnfqjwghray";
const solSender = "SenderWallet1111111111111111111111111111111";
const solTreasuryAta = "TreasuryTokenAccount111111111111111111111111";
const transferTopic = keccak256(toBytes("Transfer(address,address,uint256)"));

function evmTransfer(from: string, to: string, value: bigint, address = evmToken) {
  return {
    address,
    topics: [
      transferTopic,
      `0x${from.slice(2).padStart(64, "0")}` as `0x${string}`,
      `0x${to.slice(2).padStart(64, "0")}` as `0x${string}`,
    ],
    data: `0x${value.toString(16).padStart(64, "0")}` as `0x${string}`,
  };
}

test("EVM deposit verifier credits only the right token, sender, and treasury", () => {
  const logs = [
    evmTransfer(evmSender, evmTreasury, 2_500_000n),
    evmTransfer(evmSender, "0x4444444444444444444444444444444444444444", 7_000_000n),
    evmTransfer(evmSender, evmTreasury, 99_000_000n, "0x5555555555555555555555555555555555555555"),
  ];
  assert.equal(getVerifiedEvmTransferAmount(logs, evmToken, evmSender, evmTreasury), "2.5");
  assert.equal(getVerifiedEvmTransferAmount(logs, evmToken, "0x6666666666666666666666666666666666666666", evmTreasury), null);
});

test("Solana deposit verifier requires a successful, signed, exact mint-to-treasury transfer", () => {
  const transaction = {
    meta: { err: null, innerInstructions: [] },
    transaction: {
      signatures: ["finalized-signature"],
      message: {
        accountKeys: [{ pubkey: solSender, signer: true }],
        instructions: [
          {
            program: "spl-token",
            parsed: {
              type: "transferChecked",
              info: {
                mint: solMint,
                source: "SourceTokenAccount11111111111111111111111",
                destination: solTreasuryAta,
                authority: solSender,
                tokenAmount: { amount: "1250000", decimals: 6 },
              },
            },
          },
        ],
      },
    },
  };
  assert.equal(
    getVerifiedSolanaTransferAmount(transaction, "finalized-signature", solSender, solMint, solTreasuryAta),
    "1.25",
  );
  assert.equal(
    getVerifiedSolanaTransferAmount(transaction, "finalized-signature", solSender, solMint, "OtherTokenAccount111111111111111111111111"),
    null,
  );
  const unsignedCopy = structuredClone(transaction);
  unsignedCopy.transaction.message.accountKeys[0].signer = false;
  assert.equal(
    getVerifiedSolanaTransferAmount(unsignedCopy, "finalized-signature", solSender, solMint, solTreasuryAta),
    null,
  );
});

test("Solana treasury key parser accepts a matching base58 keypair and verifies wallet signatures", async () => {
  const generated = await Keypair.generate();
  const encodedSecret = bs58.encode(generated.secretKey);
  const parsed = await parseSolanaKeypairSecret(encodedSecret);
  assert.equal(parsed.publicKey.toBase58(), generated.publicKey.toBase58());

  const message = "BuilderScout wallet connection test";
  const signature = bs58.encode(nacl.sign.detached(
    Buffer.from(message, "utf8"),
    generated.secretKey,
  ));
  assert.equal(verifySolanaWalletMessage(generated.publicKey.toBase58(), message, signature), true);
  assert.equal(verifySolanaWalletMessage(generated.publicKey.toBase58(), `${message}!`, signature), false);
});
