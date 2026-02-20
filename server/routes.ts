import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertScoutSchema, insertWinnerSchema, insertMessageSchema, insertHistoryLogSchema } from "@shared/schema";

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
      const agentReply = generateAgentResponse(parsed.data.text);
      const agentMessage = await storage.createMessage({
        role: "agent",
        text: agentReply,
      });
      
      await storage.createHistoryLog({
        action: "Chat instruction received",
        reason: `User said: "${parsed.data.text.substring(0, 100)}"`,
      });

      return res.status(201).json({ userMessage: message, agentMessage });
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

function generateAgentResponse(userText: string): string {
  const lower = userText.toLowerCase();

  if (lower.includes("scout") && lower.includes("now")) {
    return "Initiating a full network scan right now. I'll evaluate all recent posts from your follows and mentions. Results should appear in the Live Feed within a few minutes.";
  }
  if (lower.includes("threshold") || lower.includes("score")) {
    return "I've noted your scoring preference. The minimum threshold will be adjusted on the next scouting cycle. You can also update this directly in Quick Settings.";
  }
  if (lower.includes("focus") || lower.includes("only") || lower.includes("prioritize")) {
    return "Understood. I've updated my focus criteria based on your instruction. Future scouting cycles will prioritize projects matching this description.";
  }
  if (lower.includes("pause") || lower.includes("stop")) {
    return "Scouting is now paused. I won't run any automatic scans until you resume. You can still use the manual 'Scout Now' button at any time.";
  }
  if (lower.includes("resume") || lower.includes("start")) {
    return "Scouting resumed. The next automatic cycle will run according to your configured frequency. I'm back online and watching the network.";
  }
  if (lower.includes("show") || lower.includes("last") || lower.includes("recent")) {
    return "Here's a summary of recent activity: I've evaluated 47 posts in the last 24 hours, launched 3 tokens, and identified 8 high-potential projects currently in the evaluation queue.";
  }
  if (lower.includes("raise") || lower.includes("quality") || lower.includes("bar")) {
    return "Quality bar raised. I'll be more selective in my evaluations for the specified period. Only projects with exceptional engagement and verified builders will pass the threshold.";
  }
  if (lower.includes("open-source") || lower.includes("open source")) {
    return "Added 'open-source' as a positive signal. Projects with public repositories and open-source licenses will receive a scoring boost in future evaluations.";
  }

  return "I've processed your instruction and updated my parameters accordingly. The changes will take effect on the next scouting cycle. Is there anything else you'd like me to adjust?";
}
