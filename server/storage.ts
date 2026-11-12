import { 
  type Scout, type InsertScout, scouts,
  type Winner, type InsertWinner, winners,
  type Message, type InsertMessage, messages,
  type HistoryLog, type InsertHistoryLog, historyLogs,
  type Config, type InsertConfig, config,
  type Builder, type InsertBuilder, builders,
  type BuilderReview, type InsertBuilderReview, builderReviews,
  type TokenSnapshot, type InsertTokenSnapshot, tokenSnapshots,
  type BuilderSnapshot, type InsertBuilderSnapshot, builderSnapshots,
  corpusBuilderObservations,
  type AdvisorMessage, type InsertAdvisorMessage, advisorMessages,
  type RadarExplanation, type InsertRadarExplanation, radarExplanations,
  type InferenceLog, type InsertInferenceLog, inferenceLogs,
  type RevenueEvent, type InsertRevenueEvent, revenueEvents,
  type ApiKey, type InsertApiKey, apiKeys,
  type SwapLog, type InsertSwapLog, swapLogs,
  type BuilderTraction, type BuilderCredentials, type BuilderSettings, type BuilderSelfclawAgents,
  builderTractionSchema, builderCredentialsSchema, builderSettingsSchema, builderSelfclawAgentsSchema,
  type MarketTransaction, marketTransactions,
  type ScoutTransaction, scoutTransactions,
  builderProjects,
  type ModelCalibration, type InsertModelCalibration, modelCalibration, scorePublicationRuns,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, asc, and, gte, isNotNull, ilike, or, sql, count as drizzleCount } from "drizzle-orm";
import { fuseCredentialPatch } from "./services/source-evidence";
import { duplicatedGithub } from "@shared/source-features";
import { githubSignalsAllowed, githubCredentialsAllowed, withoutGithubCredentials } from "@shared/account-policy";

function snapshotForModels(row: BuilderSnapshot): BuilderSnapshot {
  return duplicatedGithub(row.githubContributions, row.githubStars, row.githubRepos)
    ? { ...row, githubStars: null, githubRepos: null,
      githubContributions: (row.githubContributions ?? 0) >= 2147483647 ? null : row.githubContributions } : row;
}

function parseTractionSafe(value: unknown): BuilderTraction | null {
  if (value == null) return null;
  const parsed = builderTractionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
function parseCredentialsSafe(value: unknown): BuilderCredentials | null {
  if (value == null) return null;
  const parsed = builderCredentialsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
function parseSettingsSafe(value: unknown): BuilderSettings | null {
  if (value == null) return null;
  const parsed = builderSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
function parseSelfclawAgentsSafe(value: unknown): BuilderSelfclawAgents | null {
  if (value == null) return null;
  const parsed = builderSelfclawAgentsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeBuilder<T extends Builder | undefined>(row: T): T {
  if (!row) return row;
  return {
    ...row,
    traction: githubSignalsAllowed(row) ? parseTractionSafe(row.traction) : null,
    credentials: parseCredentialsSafe(githubCredentialsAllowed(row) ? row.credentials : withoutGithubCredentials(row.credentials)),
    settings: parseSettingsSafe(row.settings),
    selfclawAgents: parseSelfclawAgentsSafe(row.selfclawAgents),
  } as T;
}
function normalizeBuilders(rows: Builder[]): Builder[] {
  return rows.map((r) => normalizeBuilder(r));
}

function validateBuilderJsonb<T extends Partial<InsertBuilder>>(data: T): T {
  const out: Record<string, unknown> = { ...data };
  if ("traction" in data && data.traction !== undefined) {
    out.traction = data.traction == null ? null : builderTractionSchema.parse(data.traction);
  }
  if ("credentials" in data && data.credentials !== undefined) {
    out.credentials = data.credentials == null ? null : builderCredentialsSchema.parse(data.credentials);
  }
  if ("settings" in data && data.settings !== undefined) {
    out.settings = data.settings == null ? null : builderSettingsSchema.parse(data.settings);
  }
  if ("selfclawAgents" in data && data.selfclawAgents !== undefined) {
    out.selfclawAgents = data.selfclawAgents == null ? null : builderSelfclawAgentsSchema.parse(data.selfclawAgents);
  }
  return out as T;
}

export { parseTractionSafe, parseCredentialsSafe, parseSettingsSafe, parseSelfclawAgentsSafe };

export type CorpusTrajectoryForecast = { score: number; modelVersion: string };

export async function mirrorBuilderSnapshotsToCorpus(
  tx: any,
  snapshotIds: number[],
  forecastBySnapshotId: Map<number, CorpusTrajectoryForecast> = new Map(),
): Promise<void> {
  if (snapshotIds.length === 0) return;
  const forecastEntries: Record<string, {
    "forecast.potential_progress_score": number;
    "forecast.potential_model_version": string;
  }> = {};
  forecastBySnapshotId.forEach((forecast, id) => {
    forecastEntries[String(id)] = {
      "forecast.potential_progress_score": forecast.score,
      "forecast.potential_model_version": forecast.modelVersion,
    };
  });
  const forecastValues = JSON.stringify(forecastEntries);
  await tx.execute(sql`
    INSERT INTO ${corpusBuilderObservations} (
      builder_id,
      observed_at,
      available_at,
      revision,
      values,
      source_snapshot_id,
      model_version,
      calibration_run_id
    )
    SELECT
      source.builder_id,
      source.snapshot_at AT TIME ZONE 'UTC',
      source.snapshot_at AT TIME ZONE 'UTC',
      COALESCE((
        SELECT MAX(existing.revision) + 1
        FROM ${corpusBuilderObservations} existing
        WHERE existing.builder_id = source.builder_id
          AND existing.observed_at = source.snapshot_at AT TIME ZONE 'UTC'
      ), 1),
      jsonb_build_object(
        'obs.builder_score', source.score,
        'obs.github_contributions', source.github_contributions,
        'obs.github_stars', source.github_stars,
        'obs.github_repositories', source.github_repos,
        'obs.farcaster_followers', source.farcaster_followers,
        'obs.onchain_contract_transactions', source.onchain_contract_tx,
        'obs.onchain_contracts_deployed', source.onchain_contracts_deployed,
        'model.bqi_score', source.bqi_score
      ) || COALESCE(${forecastValues}::jsonb -> source.id::text, '{}'::jsonb),
      source.id,
      source.model_version,
      source.calibration_run_id
    FROM ${builderSnapshots} source
    WHERE source.id IN (${sql.join(snapshotIds.map(id => sql`${id}`), sql`, `)})
    ON CONFLICT (source_snapshot_id) DO NOTHING
  `);
}

export async function mirrorBuilderSnapshotToCorpus(
  tx: any,
  snapshotId: number,
  forecast?: CorpusTrajectoryForecast | null,
): Promise<void> {
  await mirrorBuilderSnapshotsToCorpus(tx, [snapshotId], forecast
    ? new Map([[snapshotId, forecast]])
    : new Map());
}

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

  getBuilders(options?: {
    hasTwitter?: boolean;
    hasGithub?: boolean;
    minScore?: number;
    ranked?: boolean;
    limit?: number;
    offset?: number;
    search?: string;
  }): Promise<Builder[]>;
  getBuilderByTalentId(talentId: string): Promise<Builder | undefined>;
  getBuilderById(id: number): Promise<Builder | undefined>;
  getBuilderByTwitterHandle(handle: string): Promise<Builder | undefined>;
  upsertBuilder(data: InsertBuilder): Promise<Builder>;
  upsertBuilders(data: InsertBuilder[]): Promise<{ created: number; updated: number }>;
  getBuildersStats(): Promise<{ total: number; withTwitter: number; withGithub: number }>;
  getAllBuilderTalentIds(): Promise<string[]>;
  deleteBuilder(id: number): Promise<void>;
  clearAllBuilders(): Promise<number>;

  updateBuilder(id: number, fields: Partial<InsertBuilder>): Promise<Builder | undefined>;
  updateBuilderTraction(id: number, traction: unknown, expectedGithubHandle?: string): Promise<Builder | undefined>;
  updateBuilderCredentials(id: number, credentials: unknown): Promise<Builder | undefined>;
  patchBuilderCredentials(id: number, patch: Partial<BuilderCredentials>, expectedGithubHandle?: string): Promise<Builder | undefined>;
  patchBuilderSettings(id: number, patch: Partial<BuilderSettings>): Promise<Builder | undefined>;
  getBuilderByWallet(wallet: string): Promise<Builder | undefined>;
  updateBuilderCode(id: number, builderCode: string, codeWallet?: string): Promise<Builder | undefined>;
  updateBuilderWalletVerified(id: number, wallet: string, verified: boolean): Promise<Builder | undefined>;
  getBuilderCodeForToken(tokenAddress: string): Promise<{ builderCode: string | null; builderName: string | null; twitterHandle: string | null } | null>;
  getBuilderTransactions(builderId: number, limit: number): Promise<{ transactions: MarketTransaction[]; totalFeeIncome: number; totalTransactions: number }>;
  getFailedWithdrawals(limit: number): Promise<ScoutTransaction[]>;

  getBuilderLastModified(builderId: number): Promise<Date>;
  getMostRecentBuilderModified(): Promise<Date>;
  getBuilderLastModifiedBatch(builderIds: number[]): Promise<Map<number, Date>>;

  getBuilderLinkedTokens(builderId: number): Promise<{ tokenAddress: string; tokenSymbol: string | null; source: string; name: string | null }[]>;
  linkTokenToBuilder(builderId: number, tokenAddress: string, tokenSymbol: string, tokenName: string): Promise<void>;
  unlinkTokenFromBuilder(builderId: number, tokenAddress: string): Promise<void>;

  createBuilderReview(review: InsertBuilderReview): Promise<BuilderReview>;
  getBuilderReview(builderId: number): Promise<BuilderReview | undefined>;
  getBuilderReviews(builderId: number): Promise<BuilderReview[]>;

  createTokenSnapshot(snapshot: InsertTokenSnapshot): Promise<TokenSnapshot>;
  getTokenSnapshots(tokenAddress: string, since: Date): Promise<TokenSnapshot[]>;

  getAdvisorMessages(builderId: number): Promise<AdvisorMessage[]>;
  addAdvisorMessage(msg: InsertAdvisorMessage): Promise<AdvisorMessage>;

  createBuilderSnapshot(snapshot: InsertBuilderSnapshot, trajectoryForecast?: CorpusTrajectoryForecast | null): Promise<BuilderSnapshot>;
  getBuilderSnapshots(builderId: number, since?: Date): Promise<BuilderSnapshot[]>;
  getLatestBuilderSnapshot(builderId: number): Promise<BuilderSnapshot | undefined>;
  getBuilderSnapshotStats(): Promise<{ totalSnapshots: number; buildersTracked: number; earliestSnapshot: string | null; latestSnapshot: string | null }>;
  getAllBuilderSnapshots(since?: Date): Promise<BuilderSnapshot[]>;
  createBuilderSnapshotsBatch(snapshots: InsertBuilderSnapshot[]): Promise<number>;

  getRadarExplanation(builderId: number): Promise<RadarExplanation | undefined>;
  getRadarExplanationByHash(builderId: number, inputHash: string): Promise<RadarExplanation | undefined>;
  upsertRadarExplanation(data: InsertRadarExplanation): Promise<RadarExplanation>;
  deleteRadarExplanation(builderId: number): Promise<void>;

  logInference(data: InsertInferenceLog): Promise<InferenceLog>;
  getInferenceStats(since?: Date): Promise<{ totalCostUsd: number; totalTokens: number; callCount: number }>;
  getInferenceLogs(limit?: number): Promise<InferenceLog[]>;

  createRevenueEvent(data: InsertRevenueEvent): Promise<RevenueEvent>;
  getRevenueStats(since?: Date): Promise<{ totalRevenueUsd: number; eventCount: number }>;
  getRevenueEvents(limit?: number): Promise<RevenueEvent[]>;

  getApiKeyByHash(hash: string): Promise<ApiKey | undefined>;
  createApiKey(data: InsertApiKey): Promise<ApiKey>;
  incrementApiKeyUsage(id: number): Promise<void>;
  getApiKeys(): Promise<ApiKey[]>;
  getTotalApiQueryCount(): Promise<number>;

  createSwapLog(data: InsertSwapLog): Promise<SwapLog>;
  getSwapLogs(limit?: number): Promise<SwapLog[]>;
  getSwapCount(): Promise<number>;

  createCalibrationRun(data: InsertModelCalibration): Promise<ModelCalibration>;
  getLatestCalibration(): Promise<ModelCalibration | undefined>;
  getCalibrationHistory(limit?: number): Promise<ModelCalibration[]>;

  countBuildersWithNullBqiScore(): Promise<number>;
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
    const [result] = await db.insert(config)
      .values({ key, value })
      .onConflictDoUpdate({
        target: config.key,
        set: { value },
      })
      .returning();
    return result;
  }

  async getBuilders(options: {
    hasTwitter?: boolean;
    hasGithub?: boolean;
    minScore?: number;
    ranked?: boolean;
    limit?: number;
    offset?: number;
    search?: string;
  } = {}): Promise<Builder[]> {
    const conditions = [];
    if (options.hasTwitter) conditions.push(isNotNull(builders.twitterHandle));
    if (options.hasGithub) conditions.push(isNotNull(builders.githubHandle));
    if (options.minScore !== undefined) conditions.push(gte(builders.score, options.minScore));
    if (options.ranked) conditions.push(isNotNull(builders.rankPosition));
    if (options.search) {
      conditions.push(
        or(
          ilike(builders.displayName, `%${options.search}%`),
          ilike(builders.name, `%${options.search}%`),
          ilike(builders.twitterHandle, `%${options.search}%`),
          ilike(builders.githubHandle, `%${options.search}%`)
        )
      );
    }

    let query = db.select().from(builders);
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }
    query = query.orderBy(sql`${builders.rankPosition} ASC NULLS LAST`, desc(builders.score)) as any;
    if (options.limit) query = (query as any).limit(options.limit);
    if (options.offset) query = (query as any).offset(options.offset);
    const rows = await query;
    return normalizeBuilders(rows as Builder[]);
  }

  async getBuilderByTalentId(talentId: string): Promise<Builder | undefined> {
    const [found] = await db.select().from(builders).where(eq(builders.talentId, talentId));
    return normalizeBuilder(found);
  }

  async getBuilderById(id: number): Promise<Builder | undefined> {
    const [found] = await db.select().from(builders).where(eq(builders.id, id));
    return normalizeBuilder(found);
  }

  async getBuilderByTwitterHandle(handle: string): Promise<Builder | undefined> {
    const clean = handle.replace(/^@/, "");
    const [found] = await db.select().from(builders).where(eq(builders.twitterHandle, clean));
    return normalizeBuilder(found);
  }

  async upsertBuilder(data: InsertBuilder): Promise<Builder> {
    const validated = validateBuilderJsonb(data);
    const { talentId, credentials, ...updateData } = validated;
    const [result] = await db.insert(builders)
      .values({ talentId, ...updateData })
      .onConflictDoUpdate({
        target: builders.talentId,
        set: { ...updateData, updatedAt: new Date() },
      })
      .returning();
    if (credentials) return await this.patchBuilderCredentials(result.id, credentials) ?? normalizeBuilder(result);
    return normalizeBuilder(result);
  }

  async upsertBuilders(data: InsertBuilder[]): Promise<{ created: number; updated: number }> {
    if (data.length === 0) return { created: 0, updated: 0 };

    const statsBefore = await this.getBuildersStats();

    for (const raw of data) {
      const item = validateBuilderJsonb(raw);
      await db.insert(builders)
        .values(item)
        .onConflictDoUpdate({
          target: builders.talentId,
          set: {
            displayName: item.displayName,
            name: item.name,
            bio: item.bio,
            imageUrl: item.imageUrl,
            // Never overwrite an existing wallet/handles with null — backfill /
            // SIWE auth may have set these from a more authoritative source than
            // the bulk search API. Only write if the incoming value is non-null.
            mainWallet: sql`COALESCE(EXCLUDED.main_wallet, ${builders.mainWallet})`,
            humanCheckmark: item.humanCheckmark,
            tags: item.tags,
            mainRole: item.mainRole,
            rankPosition: item.rankPosition,
            score: item.score,
            twitterHandle: sql`COALESCE(EXCLUDED.twitter_handle, ${builders.twitterHandle})`,
            githubHandle: sql`COALESCE(EXCLUDED.github_handle, ${builders.githubHandle})`,
            updatedAt: new Date(),
          },
        });
    }

    const statsAfter = await this.getBuildersStats();
    const created = statsAfter.total - statsBefore.total;
    return { created, updated: data.length - created };
  }

  async getAllBuilderTalentIds(): Promise<string[]> {
    const rows = await db.select({ talentId: builders.talentId }).from(builders);
    return rows.map(r => r.talentId);
  }

  async getBuildersStats(): Promise<{ total: number; withTwitter: number; withGithub: number }> {
    const [totalResult] = await db.select({ count: drizzleCount() }).from(builders);
    const [twitterResult] = await db.select({ count: drizzleCount() }).from(builders).where(isNotNull(builders.twitterHandle));
    const [githubResult] = await db.select({ count: drizzleCount() }).from(builders).where(isNotNull(builders.githubHandle));
    return {
      total: totalResult?.count || 0,
      withTwitter: twitterResult?.count || 0,
      withGithub: githubResult?.count || 0,
    };
  }

  async deleteBuilder(id: number): Promise<void> {
    await db.delete(builders).where(eq(builders.id, id));
  }

  async clearAllBuilders(): Promise<number> {
    const [{ count }] = await db.select({ count: drizzleCount() }).from(builders);
    await db.delete(builders);
    return count;
  }

  async updateBuilder(id: number, fields: Partial<InsertBuilder>): Promise<Builder | undefined> {
    if (fields.credentials != null) {
      // Credential updates share the same row lock as all source-specific refreshes.
      return db.transaction(async tx => {
        const [current] = await tx.select().from(builders).where(eq(builders.id, id)).for("update");
        if (!current) return undefined;
        const credentials = await fuseCredentialPatch(tx, current, fields.credentials as Record<string, unknown>);
        const validated = validateBuilderJsonb({ ...fields, credentials });
        const [updated] = await tx.update(builders).set({ ...validated, updatedAt: new Date() }).where(eq(builders.id, id)).returning();
        return normalizeBuilder(updated);
      });
    }
    const validated = validateBuilderJsonb(fields);
    const [updated] = await db.update(builders)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(builders.id, id))
      .returning();
    return normalizeBuilder(updated);
  }

  async patchBuilderSettings(id: number, patch: Partial<BuilderSettings>): Promise<Builder | undefined> {
    return db.transaction(async (tx) => {
      const [current] = await tx.select().from(builders).where(eq(builders.id, id));
      if (!current) return undefined;
      const merged = { ...(parseSettingsSafe(current.settings) ?? {}), ...patch } as BuilderSettings;
      const validated = builderSettingsSchema.parse(merged);
      const [updated] = await tx.update(builders)
        .set({ settings: validated, updatedAt: new Date() })
        .where(eq(builders.id, id))
        .returning();
      return normalizeBuilder(updated);
    });
  }

  async updateBuilderTraction(id: number, traction: unknown, expectedGithubHandle?: string): Promise<Builder | undefined> {
    return db.transaction(async tx => {
      const [current] = await tx.select().from(builders).where(eq(builders.id, id)).for("update");
      if (!current) return undefined;
      if (!githubSignalsAllowed(current) || (expectedGithubHandle && current.githubHandle?.toLowerCase() !== expectedGithubHandle.toLowerCase())) return normalizeBuilder(current);
      const previous = current.traction as Record<string, unknown> ?? {};
      const incoming = traction == null ? {} : builderTractionSchema.parse(traction);
      const merged = { ...previous, ...Object.fromEntries(Object.entries(incoming).filter(([, v]) => v != null)) };
      // Legacy display collectors do not distinguish a failed sublookup from absence.
      // Preserve known display evidence; training reads the strict versioned source ledger.
      if (!(incoming.npmDownloads as any)?.packages?.length && previous.npmDownloads) merged.npmDownloads = previous.npmDownloads;
      if (!(incoming.webTraffic as any)?.bestTrancoRank && previous.webTraffic) merged.webTraffic = previous.webTraffic;
      const [updated] = await tx.update(builders).set({ traction: merged, updatedAt: new Date() }).where(eq(builders.id, id)).returning();
      return normalizeBuilder(updated);
    });
  }

  async updateBuilderCredentials(id: number, credentials: unknown): Promise<Builder | undefined> {
    if (credentials == null) return this.getBuilderById(id);
    return this.patchBuilderCredentials(id, credentials as Partial<BuilderCredentials>);
  }

  async patchBuilderCredentials(id: number, patch: Partial<BuilderCredentials>, expectedGithubHandle?: string): Promise<Builder | undefined> {
    return db.transaction(async (tx) => {
      const [current] = await tx.select().from(builders).where(eq(builders.id, id)).for("update");
      if (!current) return undefined;
      if (expectedGithubHandle && (!githubSignalsAllowed(current) || current.githubHandle?.toLowerCase() !== expectedGithubHandle.toLowerCase())) return normalizeBuilder(current);
      const merged = await fuseCredentialPatch(tx, current, patch);
      const validated = builderCredentialsSchema.parse(merged);
      const [updated] = await tx.update(builders)
        .set({ credentials: validated, updatedAt: new Date() })
        .where(eq(builders.id, id))
        .returning();
      return normalizeBuilder(updated);
    });
  }

  async getBuilderByWallet(wallet: string): Promise<Builder | undefined> {
    const [found] = await db.select().from(builders).where(eq(builders.mainWallet, wallet.toLowerCase()));
    if (found) return normalizeBuilder(found);
    const [foundUpper] = await db.select().from(builders).where(eq(builders.mainWallet, wallet));
    return normalizeBuilder(foundUpper);
  }

  async updateBuilderCode(id: number, builderCode: string, codeWallet?: string): Promise<Builder | undefined> {
    const updates: Record<string, any> = { builderCode, updatedAt: new Date() };
    if (codeWallet) updates.codeWallet = codeWallet;
    const [updated] = await db.update(builders)
      .set(updates)
      .where(eq(builders.id, id))
      .returning();
    return normalizeBuilder(updated);
  }

  async updateBuilderWalletVerified(id: number, wallet: string, verified: boolean): Promise<Builder | undefined> {
    const [updated] = await db.update(builders)
      .set({ mainWallet: wallet, walletVerified: verified, updatedAt: new Date() })
      .where(eq(builders.id, id))
      .returning();
    return normalizeBuilder(updated);
  }

  async getBuilderCodeForToken(tokenAddress: string): Promise<{ builderCode: string | null; builderName: string | null; twitterHandle: string | null } | null> {
    const [winner] = await db.select().from(winners)
      .where(ilike(winners.tokenAddress, tokenAddress));
    if (!winner) return null;

    if (winner.builderCode) {
      const builder = await this.getBuilderByTwitterHandle(winner.author);
      return {
        builderCode: winner.builderCode,
        builderName: builder?.displayName || winner.author,
        twitterHandle: builder?.twitterHandle || winner.author,
      };
    }

    const builder = await this.getBuilderByTwitterHandle(winner.author);
    if (builder?.builderCode) {
      return {
        builderCode: builder.builderCode,
        builderName: builder.displayName,
        twitterHandle: builder.twitterHandle || winner.author,
      };
    }

    return {
      builderCode: null,
      builderName: builder?.displayName || winner.author,
      twitterHandle: builder?.twitterHandle || winner.author,
    };
  }

  async getBuilderLinkedTokens(builderId: number): Promise<{ tokenAddress: string; tokenSymbol: string | null; source: string; name: string | null }[]> {
    const projects = await db.select().from(builderProjects)
      .where(and(eq(builderProjects.builderId, builderId), isNotNull(builderProjects.tokenAddress)));

    const builder = await this.getBuilderById(builderId);
    const handle = builder?.twitterHandle?.replace(/^@/, "").toLowerCase();

    let winnerTokens: typeof winners.$inferSelect[] = [];
    if (handle) {
      const allWinners = await db.select().from(winners).where(isNotNull(winners.tokenAddress));
      winnerTokens = allWinners.filter(w => 
        w.author.replace(/^@/, "").toLowerCase() === handle
      );
    }

    const tokenMap = new Map<string, { tokenAddress: string; tokenSymbol: string | null; source: string; name: string | null }>();

    for (const p of projects) {
      if (p.tokenAddress) {
        tokenMap.set(p.tokenAddress.toLowerCase(), {
          tokenAddress: p.tokenAddress,
          tokenSymbol: p.tokenSymbol,
          source: p.source,
          name: p.name,
        });
      }
    }

    for (const w of winnerTokens) {
      if (w.tokenAddress) {
        const key = w.tokenAddress.toLowerCase();
        if (!tokenMap.has(key)) {
          tokenMap.set(key, {
            tokenAddress: w.tokenAddress,
            tokenSymbol: w.ticker,
            source: "winner",
            name: w.name,
          });
        }
      }
    }

    return Array.from(tokenMap.values());
  }

  async linkTokenToBuilder(builderId: number, tokenAddress: string, tokenSymbol: string, tokenName: string): Promise<void> {
    await db.transaction(async (tx) => {
      const existing = await tx.select().from(builderProjects)
        .where(and(
          eq(builderProjects.builderId, builderId),
          ilike(builderProjects.tokenAddress, tokenAddress)
        ));

      if (existing.length === 0) {
        await tx.insert(builderProjects).values({
          builderId,
          name: tokenName,
          tokenAddress: tokenAddress.toLowerCase(),
          tokenSymbol,
          status: "active",
          source: "admin_linked",
        });
      }

      const [builder] = await tx.select().from(builders).where(eq(builders.id, builderId));
      const handle = (builder?.twitterHandle || builder?.displayName || `builder_${builderId}`).replace(/^@/, "");

      const existingWinners = await tx.select().from(winners)
        .where(ilike(winners.tokenAddress, tokenAddress));

      if (existingWinners.length === 0) {
        await tx.insert(winners).values({
          name: tokenName,
          author: handle,
          ticker: tokenSymbol,
          tokenAddress: tokenAddress.toLowerCase(),
          builderCode: builder?.builderCode || null,
          tags: [],
        });
      } else {
        for (const w of existingWinners) {
          await tx.update(winners)
            .set({
              author: handle,
              builderCode: builder?.builderCode || w.builderCode,
            })
            .where(eq(winners.id, w.id));
        }
      }
    });
  }

  async unlinkTokenFromBuilder(builderId: number, tokenAddress: string): Promise<void> {
    const removedProjects = await db.select().from(builderProjects)
      .where(and(
        eq(builderProjects.builderId, builderId),
        ilike(builderProjects.tokenAddress, tokenAddress)
      ));

    await db.delete(builderProjects)
      .where(and(
        eq(builderProjects.builderId, builderId),
        ilike(builderProjects.tokenAddress, tokenAddress)
      ));

    const builder = await this.getBuilderById(builderId);
    const handle = (builder?.twitterHandle || builder?.displayName || `builder_${builderId}`).replace(/^@/, "");

    const isAdminLinked = removedProjects.some(p => p.source === "admin_linked");
    if (isAdminLinked) {
      const matchingWinners = await db.select().from(winners)
        .where(ilike(winners.tokenAddress, tokenAddress));

      for (const w of matchingWinners) {
        const winnerHandle = w.author.replace(/^@/, "").toLowerCase();
        if (winnerHandle === handle.toLowerCase()) {
          await db.update(winners)
            .set({ author: "unlinked", builderCode: null })
            .where(eq(winners.id, w.id));
        }
      }
    }
  }

  async createBuilderReview(review: InsertBuilderReview): Promise<BuilderReview> {
    const [created] = await db.insert(builderReviews).values(review).returning();
    return created;
  }

  async getBuilderReview(builderId: number): Promise<BuilderReview | undefined> {
    const [found] = await db.select().from(builderReviews)
      .where(eq(builderReviews.builderId, builderId))
      .orderBy(desc(builderReviews.reviewedAt))
      .limit(1);
    return found;
  }

  async getBuilderReviews(builderId: number): Promise<BuilderReview[]> {
    return db.select().from(builderReviews)
      .where(eq(builderReviews.builderId, builderId))
      .orderBy(desc(builderReviews.reviewedAt));
  }

  async createTokenSnapshot(snapshot: InsertTokenSnapshot): Promise<TokenSnapshot> {
    const [created] = await db.insert(tokenSnapshots).values(snapshot).returning();
    return created;
  }

  async getTokenSnapshots(tokenAddress: string, since: Date): Promise<TokenSnapshot[]> {
    return db.select().from(tokenSnapshots)
      .where(and(
        eq(tokenSnapshots.tokenAddress, tokenAddress.toLowerCase()),
        gte(tokenSnapshots.snapshotAt, since)
      ))
      .orderBy(asc(tokenSnapshots.snapshotAt));
  }

  async getAdvisorMessages(builderId: number): Promise<AdvisorMessage[]> {
    return db.select().from(advisorMessages)
      .where(eq(advisorMessages.builderId, builderId))
      .orderBy(asc(advisorMessages.createdAt));
  }

  async addAdvisorMessage(msg: InsertAdvisorMessage): Promise<AdvisorMessage> {
    const [created] = await db.insert(advisorMessages).values(msg).returning();
    return created;
  }

  async createBuilderSnapshot(
    snapshot: InsertBuilderSnapshot,
    trajectoryForecast?: CorpusTrajectoryForecast | null,
  ): Promise<BuilderSnapshot> {
    return db.transaction(async (tx) => {
      const [created] = await tx.insert(builderSnapshots).values(snapshot).returning();
      await mirrorBuilderSnapshotToCorpus(tx, created.id, trajectoryForecast);
      return created;
    });
  }

  async getBuilderSnapshots(builderId: number, since?: Date): Promise<BuilderSnapshot[]> {
    const conditions = [eq(builderSnapshots.builderId, builderId)];
    if (since) {
      conditions.push(gte(builderSnapshots.snapshotAt, since));
    }
    return db.select().from(builderSnapshots)
      .where(and(...conditions))
      .orderBy(asc(builderSnapshots.snapshotAt));
  }

  async getLatestBuilderSnapshot(builderId: number): Promise<BuilderSnapshot | undefined> {
    const [found] = await db.select().from(builderSnapshots)
      .where(eq(builderSnapshots.builderId, builderId))
      .orderBy(desc(builderSnapshots.snapshotAt))
      .limit(1);
    return found;
  }

  async getBuilderSnapshotStats(): Promise<{ totalSnapshots: number; buildersTracked: number; earliestSnapshot: string | null; latestSnapshot: string | null }> {
    const [totalResult] = await db.select({ count: drizzleCount() }).from(builderSnapshots);
    const [buildersResult] = await db.select({
      count: sql<number>`count(distinct ${builderSnapshots.builderId})`
    }).from(builderSnapshots);
    const [earliest] = await db.select({ at: sql<string>`min(${builderSnapshots.snapshotAt})` }).from(builderSnapshots);
    const [latest] = await db.select({ at: sql<string>`max(${builderSnapshots.snapshotAt})` }).from(builderSnapshots);
    return {
      totalSnapshots: totalResult?.count || 0,
      buildersTracked: Number(buildersResult?.count) || 0,
      earliestSnapshot: earliest?.at || null,
      latestSnapshot: latest?.at || null,
    };
  }

  async getAllBuilderSnapshots(since?: Date): Promise<BuilderSnapshot[]> {
    if (since) {
      return (await db.select().from(builderSnapshots)
        .where(gte(builderSnapshots.snapshotAt, since))
        .orderBy(asc(builderSnapshots.snapshotAt))).map(snapshotForModels);
    }
    return (await db.select().from(builderSnapshots)
      .orderBy(asc(builderSnapshots.snapshotAt))).map(snapshotForModels);
  }

  async createBuilderSnapshotsBatch(snapshots: InsertBuilderSnapshot[]): Promise<number> {
    if (snapshots.length === 0) return 0;
    await db.transaction(async (tx) => {
      for (const snap of snapshots) {
        const [created] = await tx.insert(builderSnapshots).values(snap).returning({ id: builderSnapshots.id });
        await mirrorBuilderSnapshotToCorpus(tx, created.id);
      }
    });
    return snapshots.length;
  }

  async getRadarExplanation(builderId: number): Promise<RadarExplanation | undefined> {
    const [found] = await db.select().from(radarExplanations)
      .where(eq(radarExplanations.builderId, builderId))
      .orderBy(desc(radarExplanations.generatedAt))
      .limit(1);
    return found;
  }

  async getRadarExplanationByHash(builderId: number, inputHash: string): Promise<RadarExplanation | undefined> {
    const [found] = await db.select().from(radarExplanations)
      .where(and(eq(radarExplanations.builderId, builderId), eq(radarExplanations.inputHash, inputHash)));
    return found;
  }

  async upsertRadarExplanation(data: InsertRadarExplanation): Promise<RadarExplanation> {
    const [result] = await db.insert(radarExplanations)
      .values(data)
      .onConflictDoUpdate({
        target: [radarExplanations.builderId, radarExplanations.inputHash],
        set: {
          summary: data.summary,
          fullExplanation: data.fullExplanation,
          generatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  async deleteRadarExplanation(builderId: number): Promise<void> {
    await db.delete(radarExplanations).where(eq(radarExplanations.builderId, builderId));
  }

  async logInference(data: InsertInferenceLog): Promise<InferenceLog> {
    const [result] = await db.insert(inferenceLogs).values(data).returning();
    return result;
  }

  async getInferenceStats(since?: Date): Promise<{ totalCostUsd: number; totalTokens: number; callCount: number }> {
    const query = db.select({
      totalCostUsd: sql<number>`COALESCE(SUM(${inferenceLogs.estimatedCostUsd}), 0)`,
      totalTokens: sql<number>`COALESCE(SUM(${inferenceLogs.totalTokens}), 0)`,
      callCount: sql<number>`COUNT(*)`,
    }).from(inferenceLogs);
    const [result] = since
      ? await query.where(gte(inferenceLogs.createdAt, since))
      : await query;
    return {
      totalCostUsd: Number(result?.totalCostUsd ?? 0),
      totalTokens: Number(result?.totalTokens ?? 0),
      callCount: Number(result?.callCount ?? 0),
    };
  }

  async getInferenceLogs(limit = 50): Promise<InferenceLog[]> {
    return db.select().from(inferenceLogs).orderBy(desc(inferenceLogs.createdAt)).limit(limit);
  }

  async createRevenueEvent(data: InsertRevenueEvent): Promise<RevenueEvent> {
    const [result] = await db.insert(revenueEvents).values(data).returning();
    return result;
  }

  async getRevenueStats(since?: Date): Promise<{ totalRevenueUsd: number; eventCount: number }> {
    const query = db.select({
      totalRevenueUsd: sql<number>`COALESCE(SUM(${revenueEvents.amountUsd}), 0)`,
      eventCount: sql<number>`COUNT(*)`,
    }).from(revenueEvents);
    const [result] = since
      ? await query.where(gte(revenueEvents.createdAt, since))
      : await query;
    return {
      totalRevenueUsd: Number(result?.totalRevenueUsd ?? 0),
      eventCount: Number(result?.eventCount ?? 0),
    };
  }

  async getRevenueEvents(limit = 50): Promise<RevenueEvent[]> {
    return db.select().from(revenueEvents).orderBy(desc(revenueEvents.createdAt)).limit(limit);
  }

  async getApiKeyByHash(hash: string): Promise<ApiKey | undefined> {
    const [found] = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, hash));
    return found;
  }

  async createApiKey(data: InsertApiKey): Promise<ApiKey> {
    const [result] = await db.insert(apiKeys).values(data).returning();
    return result;
  }

  async incrementApiKeyUsage(id: number): Promise<void> {
    await db.update(apiKeys)
      .set({ requestCount: sql`${apiKeys.requestCount} + 1`, lastUsedAt: new Date() })
      .where(eq(apiKeys.id, id));
  }

  async getApiKeys(): Promise<ApiKey[]> {
    return db.select().from(apiKeys).orderBy(desc(apiKeys.createdAt));
  }

  async getTotalApiQueryCount(): Promise<number> {
    const [row] = await db.select({ total: sql<string>`COALESCE(SUM(${apiKeys.requestCount}), 0)` }).from(apiKeys);
    return Number(row?.total ?? 0);
  }

  async createSwapLog(data: InsertSwapLog): Promise<SwapLog> {
    const [result] = await db.insert(swapLogs).values(data).returning();
    return result;
  }

  async getSwapLogs(limit = 50): Promise<SwapLog[]> {
    return db.select().from(swapLogs).orderBy(desc(swapLogs.createdAt)).limit(limit);
  }

  async getSwapCount(): Promise<number> {
    const [row] = await db.select({ count: drizzleCount() }).from(swapLogs);
    return row?.count ?? 0;
  }

  async createCalibrationRun(data: InsertModelCalibration): Promise<ModelCalibration> {
    return db.transaction(async tx => {
      const [created] = await tx.insert(modelCalibration).values(data).returning();
      await tx.insert(scorePublicationRuns).values({ calibrationId: created.id });
      return created;
    });
  }

  async getLatestCalibration(): Promise<ModelCalibration | undefined> {
    const [found] = await db.select().from(modelCalibration)
      .orderBy(desc(modelCalibration.runAt))
      .limit(1);
    return found;
  }

  async getCalibrationHistory(limit = 10): Promise<ModelCalibration[]> {
    return db.select().from(modelCalibration)
      .orderBy(desc(modelCalibration.runAt))
      .limit(limit);
  }

  async countBuildersWithNullBqiScore(): Promise<number> {
    const [row] = await db.select({ count: drizzleCount() }).from(builders).where(sql`${builders.bqiScore} IS NULL`);
    return row?.count ?? 0;
  }

  async getBuilderTransactions(builderId: number, limit: number): Promise<{ transactions: MarketTransaction[]; totalFeeIncome: number; totalTransactions: number }> {
    const transactions = await db.select().from(marketTransactions)
      .where(eq(marketTransactions.builderId, builderId))
      .orderBy(desc(marketTransactions.createdAt))
      .limit(limit);

    const [feeRow] = await db.select({
      totalFees: sql<number>`COALESCE(SUM(${marketTransactions.builderFee}), 0)`,
    }).from(marketTransactions)
      .where(and(
        eq(marketTransactions.builderId, builderId),
        sql`${marketTransactions.builderFee} > 0`,
      ));

    const [countRow] = await db.select({
      total: sql<number>`COUNT(*)`,
    }).from(marketTransactions)
      .where(eq(marketTransactions.builderId, builderId));

    return {
      transactions,
      totalFeeIncome: Number(feeRow?.totalFees ?? 0),
      totalTransactions: Number(countRow?.total ?? 0),
    };
  }

  async getFailedWithdrawals(limit: number): Promise<ScoutTransaction[]> {
    return db.select().from(scoutTransactions)
      .where(and(eq(scoutTransactions.type, "withdraw"), eq(scoutTransactions.status, "failed")))
      .orderBy(desc(scoutTransactions.createdAt))
      .limit(limit);
  }

  async getBuilderLastModified(builderId: number): Promise<Date> {
    const [builderRow] = await db
      .select({ updatedAt: builders.updatedAt })
      .from(builders)
      .where(eq(builders.id, builderId))
      .limit(1);

    const [txRow] = await db
      .select({ latest: sql<string>`MAX(${marketTransactions.createdAt})` })
      .from(marketTransactions)
      .where(eq(marketTransactions.builderId, builderId));

    const [snapRow] = await db
      .select({ latest: sql<string>`MAX(${builderSnapshots.snapshotAt})` })
      .from(builderSnapshots)
      .where(eq(builderSnapshots.builderId, builderId));

    const candidates: Date[] = [];
    if (builderRow?.updatedAt) candidates.push(new Date(builderRow.updatedAt));
    if (txRow?.latest) candidates.push(new Date(txRow.latest));
    if (snapRow?.latest) candidates.push(new Date(snapRow.latest));

    if (candidates.length === 0) return new Date();
    return candidates.reduce((best, d) => (d > best ? d : best));
  }

  async getMostRecentBuilderModified(): Promise<Date> {
    const result = await db.execute(sql`
      SELECT GREATEST(
        COALESCE((SELECT MAX(updated_at) FROM builders), '1970-01-01'::timestamptz),
        COALESCE((SELECT MAX(created_at) FROM market_transactions), '1970-01-01'::timestamptz),
        COALESCE((SELECT MAX(snapshot_at) FROM builder_snapshots), '1970-01-01'::timestamptz)
      ) AS latest
    `);
    const rows = (result as unknown as { rows?: Array<{ latest: string | Date | null }> }).rows ?? [];
    const latest = rows[0]?.latest;
    if (latest) {
      const date = new Date(latest);
      if (!Number.isNaN(date.getTime())) return date;
    }
    return new Date();
  }

  async getBuilderLastModifiedBatch(builderIds: number[]): Promise<Map<number, Date>> {
    if (builderIds.length === 0) return new Map();
    const map = new Map<number, Date>();
    // Aggregate all sources in one query. The previous N+1 query pattern was
    // slow enough for a sitemap crawl to time out on a large builder set.
    const requestedIds = sql`ARRAY[${sql.join(
      builderIds.map((builderId) => sql`${builderId}::int`),
      sql`, `,
    )}]::int[]`;
    const result = await db.execute(sql`
      WITH requested_builder_ids AS (
        SELECT unnest(${requestedIds}) AS id
      ),
      transaction_updates AS (
        SELECT transaction.builder_id, MAX(transaction.created_at) AS latest
        FROM market_transactions transaction
        JOIN requested_builder_ids requested ON requested.id = transaction.builder_id
        GROUP BY transaction.builder_id
      ),
      snapshot_updates AS (
        SELECT snapshot.builder_id, MAX(snapshot.snapshot_at) AS latest
        FROM builder_snapshots snapshot
        JOIN requested_builder_ids requested ON requested.id = snapshot.builder_id
        GROUP BY snapshot.builder_id
      )
      SELECT
        b.id AS "builderId",
        GREATEST(
          b.updated_at,
          COALESCE(tx.latest, '1970-01-01'::timestamptz),
          COALESCE(snap.latest, '1970-01-01'::timestamptz)
        ) AS latest
      FROM builders b
      JOIN requested_builder_ids requested ON requested.id = b.id
      LEFT JOIN transaction_updates tx ON tx.builder_id = b.id
      LEFT JOIN snapshot_updates snap ON snap.builder_id = b.id
    `);
    const rows = (result as unknown as {
      rows?: Array<{ builderId: number; latest: string | Date | null }>;
    }).rows ?? [];
    for (const row of rows) {
      if (!row.latest) continue;
      const date = new Date(row.latest);
      if (!Number.isNaN(date.getTime())) map.set(Number(row.builderId), date);
    }
    return map;
  }
}

export const storage = new DatabaseStorage();
