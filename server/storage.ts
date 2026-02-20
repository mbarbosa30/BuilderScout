import { 
  type Scout, type InsertScout, scouts,
  type Winner, type InsertWinner, winners,
  type Message, type InsertMessage, messages,
  type HistoryLog, type InsertHistoryLog, historyLogs,
  type Config, type InsertConfig, config
} from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  getScouts(): Promise<Scout[]>;
  getScout(id: number): Promise<Scout | undefined>;
  createScout(scout: InsertScout): Promise<Scout>;
  updateScout(id: number, data: Partial<InsertScout>): Promise<Scout | undefined>;
  deleteScout(id: number): Promise<void>;

  getWinners(): Promise<Winner[]>;
  createWinner(winner: InsertWinner): Promise<Winner>;
  updateWinner(id: number, data: Partial<InsertWinner>): Promise<Winner | undefined>;
  deleteWinner(id: number): Promise<void>;

  getMessages(): Promise<Message[]>;
  createMessage(message: InsertMessage): Promise<Message>;

  getHistoryLogs(): Promise<HistoryLog[]>;
  createHistoryLog(log: InsertHistoryLog): Promise<HistoryLog>;

  getConfig(): Promise<Config[]>;
  getConfigByKey(key: string): Promise<Config | undefined>;
  upsertConfig(key: string, value: string): Promise<Config>;
}

export class DatabaseStorage implements IStorage {
  async getScouts(): Promise<Scout[]> {
    return db.select().from(scouts).orderBy(desc(scouts.createdAt));
  }

  async getScout(id: number): Promise<Scout | undefined> {
    const [scout] = await db.select().from(scouts).where(eq(scouts.id, id));
    return scout;
  }

  async createScout(scout: InsertScout): Promise<Scout> {
    const [created] = await db.insert(scouts).values(scout).returning();
    return created;
  }

  async updateScout(id: number, data: Partial<InsertScout>): Promise<Scout | undefined> {
    const [updated] = await db.update(scouts).set(data).where(eq(scouts.id, id)).returning();
    return updated;
  }

  async deleteScout(id: number): Promise<void> {
    await db.delete(scouts).where(eq(scouts.id, id));
  }

  async getWinners(): Promise<Winner[]> {
    return db.select().from(winners).orderBy(desc(winners.createdAt));
  }

  async createWinner(winner: InsertWinner): Promise<Winner> {
    const [created] = await db.insert(winners).values(winner).returning();
    return created;
  }

  async updateWinner(id: number, data: Partial<InsertWinner>): Promise<Winner | undefined> {
    const [updated] = await db.update(winners).set(data).where(eq(winners.id, id)).returning();
    return updated;
  }

  async deleteWinner(id: number): Promise<void> {
    await db.delete(winners).where(eq(winners.id, id));
  }

  async getMessages(): Promise<Message[]> {
    return db.select().from(messages).orderBy(messages.createdAt);
  }

  async createMessage(message: InsertMessage): Promise<Message> {
    const [created] = await db.insert(messages).values(message).returning();
    return created;
  }

  async getHistoryLogs(): Promise<HistoryLog[]> {
    return db.select().from(historyLogs).orderBy(desc(historyLogs.createdAt));
  }

  async createHistoryLog(log: InsertHistoryLog): Promise<HistoryLog> {
    const [created] = await db.insert(historyLogs).values(log).returning();
    return created;
  }

  async getConfig(): Promise<Config[]> {
    return db.select().from(config);
  }

  async getConfigByKey(key: string): Promise<Config | undefined> {
    const [found] = await db.select().from(config).where(eq(config.key, key));
    return found;
  }

  async upsertConfig(key: string, value: string): Promise<Config> {
    const existing = await this.getConfigByKey(key);
    if (existing) {
      const [updated] = await db.update(config).set({ value }).where(eq(config.key, key)).returning();
      return updated;
    }
    const [created] = await db.insert(config).values({ key, value }).returning();
    return created;
  }
}

export const storage = new DatabaseStorage();
