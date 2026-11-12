import { randomBytes } from "node:crypto";
import type { Express, Request } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { PublicKey } from "@solana/web3.js";
import { scoutAssetWallets } from "@shared/schema";
import { db } from "../db";
import { isAuthenticated } from "../auth";
import {
  getLinkedScoutWallet,
  getScoutAssetBalances,
  getScoutAssetDefinition,
  getScoutAssetStatuses,
  getScoutAssetTransactions,
  recordScoutAssetDeposit,
  requestScoutAssetWithdrawal,
  verifyScoutAssetDeposit,
  verifySolanaWalletMessage,
  type ScoutAssetId,
  type ScoutAssetNetwork,
} from "./scout-assets";

const assetIdSchema = z.enum(["base-v2-scout", "celo-scout", "solana-scout"]);
const depositSchema = z.object({
  assetId: assetIdSchema,
  txHash: z.string().trim().min(20).max(100),
});
const withdrawalSchema = z.object({
  assetId: assetIdSchema,
  amount: z.string().trim().min(1).max(60).regex(/^\d+(\.\d{1,6})?$/),
  requestKey: z.string().uuid(),
});
const challengeSchema = z.object({
  address: z.string().trim().min(32).max(44),
});
const verifyLinkSchema = z.object({
  address: z.string().trim().min(32).max(44),
  signature: z.string().trim().min(80).max(100),
});

interface SolanaLinkChallenge {
  address: string;
  message: string;
  expiresAt: number;
}

function sessionChallenge(req: Request): SolanaLinkChallenge | undefined {
  return (req.session as any).scoutSolanaLinkChallenge as SolanaLinkChallenge | undefined;
}

function setSessionChallenge(req: Request, value: SolanaLinkChallenge | null) {
  const session = req.session as any;
  if (value) session.scoutSolanaLinkChallenge = value;
  else delete session.scoutSolanaLinkChallenge;
}

function isValidSolanaWallet(address: string): boolean {
  try {
    const key = new PublicKey(address);
    return key.toBase58() === address && PublicKey.isOnCurve(key.toBytes());
  } catch {
    return false;
  }
}

export function registerScoutAssetRoutes(app: Express): void {
  const transferLimiter = rateLimit({
    windowMs: 5 * 60_000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: req => req.session.userId || "authenticated-user",
    message: { error: "Too many transfer requests. Wait a few minutes and try again." },
  });

  app.get("/api/market/assets/config", async (_req, res) => {
    try {
      res.setHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=30");
      res.json(await getScoutAssetStatuses());
    } catch {
      res.status(503).json({ error: "Network asset status is temporarily unavailable." });
    }
  });

  app.get("/api/market/assets/balances", isAuthenticated, async (req, res) => {
    try {
      res.json(await getScoutAssetBalances(req.session.userId!));
    } catch {
      res.status(500).json({ error: "Could not load network SCOUT balances." });
    }
  });

  app.get("/api/market/assets/transactions", isAuthenticated, async (req, res) => {
    try {
      const rows = await getScoutAssetTransactions(req.session.userId!);
      res.json(rows.map(row => ({
        id: row.id,
        assetId: row.assetId,
        network: row.network,
        type: row.type,
        amount: row.amount,
        txHash: row.txHash,
        status: row.status,
        errorMessage: row.errorMessage,
        walletAddress: row.walletAddress,
        createdAt: row.createdAt,
        processedAt: row.processedAt,
      })));
    } catch {
      res.status(500).json({ error: "Could not load network SCOUT transactions." });
    }
  });

  app.get("/api/market/assets/wallet", isAuthenticated, async (req, res) => {
    const walletAddress = await getLinkedScoutWallet(req.session.userId!, "solana");
    res.json({ network: "solana", walletAddress });
  });

  app.post("/api/market/assets/solana/link/challenge", isAuthenticated, transferLimiter, (req, res) => {
    const parsed = challengeSchema.safeParse(req.body);
    if (!parsed.success || !isValidSolanaWallet(parsed.data.address)) {
      return res.status(400).json({ error: "Enter a valid Solana wallet address." });
    }
    const address = parsed.data.address;
    const nonce = randomBytes(24).toString("hex");
    const expiresAt = Date.now() + 5 * 60_000;
    const host = req.get("host") || "BuilderScout";
    const message = [
      "BuilderScout wallet connection",
      `Site: ${host}`,
      "Purpose: link this Solana wallet for SCOUT deposits and withdrawals.",
      `Wallet: ${address}`,
      `Nonce: ${nonce}`,
      `Expires: ${new Date(expiresAt).toISOString()}`,
      "This signature does not authorize a token transfer.",
    ].join("\n");
    setSessionChallenge(req, { address, message, expiresAt });
    res.json({ message, expiresAt });
  });

  app.post("/api/market/assets/solana/link/verify", isAuthenticated, transferLimiter, async (req, res) => {
    const parsed = verifyLinkSchema.safeParse(req.body);
    if (!parsed.success || !isValidSolanaWallet(parsed.data.address)) {
      return res.status(400).json({ error: "The wallet address or signature is invalid." });
    }
    const challenge = sessionChallenge(req);
    if (!challenge || challenge.expiresAt < Date.now() || challenge.address !== parsed.data.address) {
      setSessionChallenge(req, null);
      return res.status(400).json({ error: "The wallet-link challenge expired. Start again." });
    }
    if (!verifySolanaWalletMessage(challenge.address, challenge.message, parsed.data.signature)) {
      return res.status(400).json({ error: "The signature does not prove control of this Solana wallet." });
    }

    try {
      await db.insert(scoutAssetWallets).values({
        userId: req.session.userId!,
        network: "solana",
        walletAddress: challenge.address,
      }).onConflictDoUpdate({
        target: [scoutAssetWallets.userId, scoutAssetWallets.network],
        set: { walletAddress: challenge.address, verifiedAt: new Date() },
      });
      setSessionChallenge(req, null);
      res.json({ network: "solana", walletAddress: challenge.address, verified: true });
    } catch {
      res.status(409).json({ error: "This Solana wallet is already linked to another account." });
    }
  });

  app.post("/api/market/assets/deposit", isAuthenticated, transferLimiter, async (req, res) => {
    const parsed = depositSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a supported asset and its transaction hash." });
    const assetId = parsed.data.assetId as ScoutAssetId;
    const asset = getScoutAssetDefinition(assetId);
    const walletAddress = await getLinkedScoutWallet(req.session.userId!, asset.network as ScoutAssetNetwork);
    if (!walletAddress) {
      return res.status(409).json({
        error: asset.network === "solana"
          ? "Link and verify your Solana wallet before depositing."
          : "Connect and verify the EVM wallet that sent this deposit.",
      });
    }

    try {
      const verification = await verifyScoutAssetDeposit(assetId, parsed.data.txHash, walletAddress);
      if (verification.status === "pending") {
        return res.status(202).json({
          status: "pending",
          assetId,
          txHash: parsed.data.txHash,
          message: "Waiting for the required network confirmation. You can check this transaction again shortly.",
        });
      }
      const result = await recordScoutAssetDeposit(
        req.session.userId!,
        assetId,
        parsed.data.txHash,
        verification.amount,
        walletAddress,
      );
      if (result.duplicate) return res.status(409).json({ error: "This transaction has already been credited." });
      res.status(201).json({
        status: "confirmed",
        assetId,
        amount: verification.amount,
        network: asset.network,
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : "Could not verify this deposit.",
      });
    }
  });

  app.post("/api/market/assets/withdraw", isAuthenticated, transferLimiter, async (req, res) => {
    const parsed = withdrawalSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a valid asset, amount, and request identifier." });
    const assetId = parsed.data.assetId as ScoutAssetId;
    const asset = getScoutAssetDefinition(assetId);
    const walletAddress = await getLinkedScoutWallet(req.session.userId!, asset.network);
    if (!walletAddress) {
      return res.status(409).json({
        error: asset.network === "solana"
          ? "Link and verify your Solana wallet before withdrawing."
          : "Connect and verify an EVM wallet before withdrawing.",
      });
    }
    try {
      const transaction = await requestScoutAssetWithdrawal(
        req.session.userId!,
        assetId,
        parsed.data.amount,
        parsed.data.requestKey,
        walletAddress,
      );
      res.status(202).json({
        id: transaction.id,
        status: transaction.status,
        assetId: transaction.assetId,
        amount: transaction.amount,
        network: transaction.network,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Could not create withdrawal request." });
    }
  });
}
