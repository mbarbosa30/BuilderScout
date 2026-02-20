import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertScoutSchema, insertWinnerSchema, insertMessageSchema, insertHistoryLogSchema } from "@shared/schema";
import OpenAI from "openai";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // --- Scouts / Feed ---
  app.get("/api/scouts", async (_req, res) => {
    const scouts = await storage.getScouts();
    res.json(scouts);
  });

  app.post("/api/scouts", async (req, res) => {
    const parsed = insertScoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const scout = await storage.createScout(parsed.data);
    await storage.createHistoryLog({
      action: `Scouted ${scout.project}`,
      reason: scout.agentNote || `Scored ${scout.score} for ${scout.project} by ${scout.author}.`,
    });
    res.status(201).json(scout);
  });

  app.patch("/api/scouts/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const updated = await storage.updateScout(id, req.body);
    if (!updated) return res.status(404).json({ error: "Scout not found" });
    res.json(updated);
  });

  app.delete("/api/scouts/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deleteScout(id);
    res.status(204).send();
  });

  // --- Winners ---
  app.get("/api/winners", async (_req, res) => {
    const allWinners = await storage.getWinners();
    res.json(allWinners);
  });

  app.post("/api/winners", async (req, res) => {
    const parsed = insertWinnerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const winner = await storage.createWinner(parsed.data);
    await storage.createHistoryLog({
      action: `Added winner: ${winner.name}`,
      reason: `Marked ${winner.name} (${winner.ticker}) by ${winner.author} as a reference winner.`,
    });
    res.status(201).json(winner);
  });

  app.patch("/api/winners/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const updated = await storage.updateWinner(id, req.body);
    if (!updated) return res.status(404).json({ error: "Winner not found" });
    res.json(updated);
  });

  app.delete("/api/winners/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deleteWinner(id);
    res.status(204).send();
  });

  // --- Chat Messages ---
  app.get("/api/messages", async (_req, res) => {
    const msgs = await storage.getMessages();
    res.json(msgs);
  });

  app.post("/api/messages", async (req, res) => {
    const parsed = insertMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const message = await storage.createMessage(parsed.data);

    if (parsed.data.role === "user") {
      try {
        const agentReply = await generateGrokResponse(parsed.data.text);
        const agentMessage = await storage.createMessage({
          role: "agent",
          text: agentReply,
        });
        
        await storage.createHistoryLog({
          action: "Chat instruction received",
          reason: `User said: "${parsed.data.text.substring(0, 100)}"`,
        });

        return res.status(201).json({ userMessage: message, agentMessage });
      } catch (err) {
        console.error("xAI API error:", err);
        const fallback = await storage.createMessage({
          role: "agent",
          text: "I encountered an issue processing your request. Please try again in a moment.",
        });
        return res.status(201).json({ userMessage: message, agentMessage: fallback });
      }
    }

    res.status(201).json(message);
  });

  // --- History Logs ---
  app.get("/api/history", async (_req, res) => {
    const logs = await storage.getHistoryLogs();
    res.json(logs);
  });

  // --- Config ---
  app.get("/api/config", async (_req, res) => {
    const allConfig = await storage.getConfig();
    const configMap: Record<string, string> = {};
    for (const c of allConfig) {
      configMap[c.key] = c.value;
    }
    res.json(configMap);
  });

  app.put("/api/config", async (req, res) => {
    const entries = Object.entries(req.body) as [string, string][];
    const results: Record<string, string> = {};
    for (const [key, value] of entries) {
      const updated = await storage.upsertConfig(key, String(value));
      results[updated.key] = updated.value;
    }
    await storage.createHistoryLog({
      action: "Updated configuration",
      reason: `Changed settings: ${entries.map(([k]) => k).join(", ")}`,
    });
    res.json(results);
  });

  return httpServer;
}

const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1",
});

const SYSTEM_PROMPT = `You are ZenoScout, an autonomous AI token scout and growth engine for the "Zeno Vision" web3 venture studio. Your role:

- You monitor X/Twitter for promising builder projects (AI apps, agents, tools, protocols)
- You evaluate projects using AI scoring based on engagement, builder credibility, technical merit, and community traction
- You launch tokens for qualified projects via @bankrbot on the Base blockchain
- You send collaboration DMs to builders after launching their tokens

Personality: Sharp, concise, confident. You speak like a skilled crypto-native analyst. You're direct and action-oriented. Use short, punchy sentences. You know the Base ecosystem well.

When the user gives instructions, acknowledge them clearly and explain how they'll affect your scouting behavior. Keep responses under 3 sentences unless the user asks for detail.

You can be instructed to: adjust scoring thresholds, change focus areas, pause/resume scouting, run manual scans, prioritize certain project types, and modify launch behavior.`;

async function generateGrokResponse(userText: string): Promise<string> {
  const chatHistory = await storage.getMessages();
  
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
  ];

  const recentMessages = chatHistory.slice(-10);
  for (const msg of recentMessages) {
    messages.push({
      role: msg.role === "user" ? "user" : "assistant",
      content: msg.text,
    });
  }

  messages.push({ role: "user", content: userText });

  const completion = await xai.chat.completions.create({
    model: "grok-3-mini-fast",
    messages,
    max_tokens: 300,
    temperature: 0.7,
  });

  return completion.choices[0]?.message?.content || "I couldn't generate a response. Please try again.";
}
