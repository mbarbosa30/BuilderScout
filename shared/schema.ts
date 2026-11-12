import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, jsonb, serial, real, numeric, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users } from "./models/auth";

export * from "./models/auth";

// Independent append-only evidence: builder deletion must not destroy training history.
export const builderSourceObservations = pgTable("builder_source_observations", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull(),
  source: text("source").notNull(),
  status: text("status").notNull(),
  identity: jsonb("identity").notNull(),
  raw: jsonb("raw").notNull(),
  features: jsonb("features").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
  version: text("version").notNull(),
  error: text("error"),
}, t => [index("source_observation_history_idx").on(t.builderId, t.source, t.availableAt)]);

export const builderSourceState = pgTable("builder_source_state", {
  builderId: integer("builder_id").notNull(),
  source: text("source").notNull(),
  identityKey: text("identity_key").notNull(),
  status: text("status").notNull().default("pending"),
  lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  observationId: integer("observation_id"),
  successObservationId: integer("success_observation_id"),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  leaseToken: text("lease_token"),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  failures: integer("failures").notNull().default(0),
  error: text("error"),
}, t => [
  uniqueIndex("builder_source_state_key").on(t.builderId, t.source),
  index("source_state_due_idx").on(t.source, t.nextAttemptAt),
]);

export const builderTractionSchema = z.object({
  tractionLevel: z.string().optional(),
}).partial().catchall(z.unknown());
export type BuilderTraction = Record<string, unknown> & {
  tractionLevel?: string;
};

const _credentialsBase = z.object({
  fetchedAt: z.union([z.string(), z.number()]).optional(),
  builderScore: z.number().optional(),
  builderScoreRank: z.number().optional(),
  githubStars: z.number().optional(),
  githubFollowers: z.number().optional(),
  githubRepositories: z.number().optional(),
  githubTotalContributions: z.number().optional(),
  github7dContributions: z.number().optional(),
  github30dContributions: z.number().optional(),
  githubBaseEcoCommits: z.number().optional(),
  githubCryptoRepoCommits: z.number().optional(),
  farcasterFollowers: z.number().optional(),
  farcasterCasts: z.number().optional(),
  twitterFollowers: z.number().optional(),
  ensOwnership: z.boolean().optional(),
  linkedinVerified: z.boolean().optional(),
  onchainWalletBalance: z.number().optional(),
  onchainTotalContractTx: z.number().optional(),
  onchainMonthlyContractTx: z.number().optional(),
  onchainActiveContracts: z.number().optional(),
  onchainTotalTransactions: z.number().optional(),
  onchainMainnetContractsDeployed: z.number().optional(),
  baseTotalContractTx: z.number().optional(),
  baseActiveContracts: z.number().optional(),
  baseMainnetContractsDeployed: z.number().optional(),
  talentBuilderRewardsUsd: z.number().optional(),
  humanVerificationMethods: z.array(z.string()).optional(),
  farcasterHandle: z.string().optional(),
  farcasterEnrichedAt: z.string().optional(),
  farcasterFollowerGrowthRate: z.number().optional(),
  farcasterEngagementRate: z.number().optional(),
  directEthBalance: z.number().optional(),
  directEthBalanceBucket: z.string().optional(),
  directTxCount: z.number().optional(),
  directFirstTxDate: z.string().optional(),
  directEnrichedAt: z.string().optional(),
}).partial().catchall(z.unknown());

export const builderCredentialsSchema = z.preprocess((data) => {
  if (data == null || typeof data !== "object" || Array.isArray(data)) return data;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (v !== null) out[k] = (k === "ensOwnership" || k === "linkedinVerified") && (v === 0 || v === 1) ? Boolean(v) : v;
  }
  return out;
}, _credentialsBase);

export type BuilderCredentials = Record<string, unknown> & {
  fetchedAt?: string | number;
  builderScore?: number;
  builderScoreRank?: number;
  githubStars?: number;
  githubFollowers?: number;
  githubRepositories?: number;
  githubTotalContributions?: number;
  github7dContributions?: number;
  github30dContributions?: number;
  githubBaseEcoCommits?: number;
  githubCryptoRepoCommits?: number;
  farcasterFollowers?: number;
  farcasterCasts?: number;
  farcasterHandle?: string;
  farcasterEnrichedAt?: string;
  farcasterFollowerGrowthRate?: number;
  twitterFollowers?: number;
  ensOwnership?: boolean;
  linkedinVerified?: boolean;
  onchainWalletBalance?: number;
  onchainTotalContractTx?: number;
  onchainMonthlyContractTx?: number;
  onchainActiveContracts?: number;
  onchainTotalTransactions?: number;
  onchainMainnetContractsDeployed?: number;
  baseTotalContractTx?: number;
  baseActiveContracts?: number;
  baseMainnetContractsDeployed?: number;
  talentBuilderRewardsUsd?: number;
  humanVerificationMethods?: string[];
  directEthBalance?: number;
  directEthBalanceBucket?: string;
  directTxCount?: number;
  directFirstTxDate?: string;
  directEnrichedAt?: string;
  farcasterEngagementRate?: number;
};

export const builderSettingsSchema = z.object({
  bankrConfirmed: z.boolean().optional(),
}).partial().catchall(z.unknown());
export type BuilderSettings = Record<string, unknown> & {
  bankrConfirmed?: boolean;
};

export const builderSelfclawAgentsSchema = z.object({
  agentCount: z.number().optional(),
  agents: z.array(z.unknown()).optional(),
}).partial().catchall(z.unknown());
export type BuilderSelfclawAgents = Record<string, unknown> & {
  agentCount?: number;
  agents?: unknown[];
};

export const scouts = pgTable("scouts", {
  id: serial("id").primaryKey(),
  type: text("type").notNull().default("scout"),
  author: text("author").notNull(),
  project: text("project").notNull(),
  ticker: text("ticker"),
  tokenAddress: text("token_address"),
  score: integer("score").notNull().default(0),
  status: text("status").notNull().default("Evaluating"),
  volume: text("volume"),
  description: text("description").notNull(),
  agentNote: text("agent_note"),
  tweetUrl: text("tweet_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_scouts_tweet_url").on(table.tweetUrl),
]);

export const insertScoutSchema = createInsertSchema(scouts)
  .omit({ id: true, createdAt: true })
  .superRefine((data, ctx) => {
    if (data.type === "launch") {
      if (!data.ticker || data.ticker.trim() === "") {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ticker"], message: "ticker is required for launch scouts" });
      }
      if (!data.tokenAddress || data.tokenAddress.trim() === "") {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["tokenAddress"], message: "tokenAddress is required for launch scouts" });
      }
    }
  });
export type InsertScout = z.infer<typeof insertScoutSchema>;
export type Scout = typeof scouts.$inferSelect;

export const winners = pgTable("winners", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  author: text("author").notNull(),
  ticker: text("ticker").notNull(),
  tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
  isReference: boolean("is_reference").notNull().default(false),
  tokenAddress: text("token_address"),
  volumeAtGraduation: text("volume_at_graduation"),
  vestingStatus: text("vesting_status").notNull().default("pending"),
  airdropStatus: text("airdrop_status").notNull().default("none"),
  tokenManagerUrl: text("token_manager_url"),
  builderCode: text("builder_code"),
  graduatedAt: timestamp("graduated_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_winners_token").on(table.tokenAddress),
  index("idx_winners_author").on(table.author),
]);

export const insertWinnerSchema = createInsertSchema(winners).omit({ id: true, createdAt: true });
export type InsertWinner = z.infer<typeof insertWinnerSchema>;
export type Winner = typeof winners.$inferSelect;

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  role: text("role").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

export const historyLogs = pgTable("history_logs", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertHistoryLogSchema = createInsertSchema(historyLogs).omit({ id: true, createdAt: true });
export type InsertHistoryLog = z.infer<typeof insertHistoryLogSchema>;
export type HistoryLog = typeof historyLogs.$inferSelect;

export const config = pgTable("config", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
});

export const insertConfigSchema = createInsertSchema(config).omit({ id: true });
export type InsertConfig = z.infer<typeof insertConfigSchema>;
export type Config = typeof config.$inferSelect;

export const builders = pgTable("builders", {
  id: serial("id").primaryKey(),
  talentId: text("talent_id").notNull().unique(),
  displayName: text("display_name").notNull(),
  name: text("name"),
  bio: text("bio"),
  imageUrl: text("image_url"),
  mainWallet: text("main_wallet"),
  humanCheckmark: boolean("human_checkmark").notNull().default(false),
  walletVerified: boolean("wallet_verified").notNull().default(false),
  builderCode: text("builder_code"),
  codeWallet: text("code_wallet"),
  tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
  mainRole: text("main_role"),
  rankPosition: integer("rank_position"),
  score: integer("score"),
  twitterHandle: text("twitter_handle"),
  githubHandle: text("github_handle"),
  traction: jsonb("traction").$type<BuilderTraction>(),
  credentials: jsonb("credentials").$type<BuilderCredentials>(),
  settings: jsonb("settings").$type<BuilderSettings>(),
  selfclawAgents: jsonb("selfclaw_agents").$type<BuilderSelfclawAgents>(),
  bqiScore: integer("bqi_score"),
  archetype: text("archetype"),
  computedRadarScore: integer("computed_radar_score"),
  scoredAt: timestamp("scored_at"),
  scoreCalibrationId: integer("score_calibration_id"),
  emailNotificationsEnabled: boolean("email_notifications_enabled").notNull().default(true),
  emailUnsubToken: text("email_unsub_token"),
  discoveredAt: timestamp("discovered_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builders_twitter").on(table.twitterHandle),
  index("idx_builders_wallet").on(table.mainWallet),
  index("idx_builders_score").on(table.score),
  index("idx_builders_bqi_score").on(table.bqiScore),
]);

export const insertBuilderSchema = createInsertSchema(builders).omit({ id: true, discoveredAt: true, updatedAt: true });
export type InsertBuilder = z.infer<typeof insertBuilderSchema>;
export type Builder = typeof builders.$inferSelect;

export const builderReviews = pgTable("builder_reviews", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  reviewText: text("review_text").notNull(),
  overallScore: integer("overall_score").notNull(),
  twitterScore: integer("twitter_score"),
  githubScore: integer("github_score"),
  builderProfileScore: integer("builder_profile_score"),
  reviewedAt: timestamp("reviewed_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builder_reviews_builder").on(table.builderId),
]);

export const insertBuilderReviewSchema = createInsertSchema(builderReviews).omit({ id: true, reviewedAt: true });
export type InsertBuilderReview = z.infer<typeof insertBuilderReviewSchema>;
export type BuilderReview = typeof builderReviews.$inferSelect;

export const tokenSnapshots = pgTable("token_snapshots", {
  id: serial("id").primaryKey(),
  tokenAddress: text("token_address").notNull(),
  symbol: text("symbol"),
  priceUsd: text("price_usd"),
  marketCap: real("market_cap"),
  volume24h: real("volume_24h"),
  liquidity: real("liquidity"),
  priceChange24h: real("price_change_24h"),
  snapshotAt: timestamp("snapshot_at").defaultNow().notNull(),
}, (table) => [
  index("idx_token_snapshots_token_at").on(table.tokenAddress, table.snapshotAt),
]);

export const insertTokenSnapshotSchema = createInsertSchema(tokenSnapshots).omit({ id: true, snapshotAt: true });
export type InsertTokenSnapshot = z.infer<typeof insertTokenSnapshotSchema>;
export type TokenSnapshot = typeof tokenSnapshots.$inferSelect;

export const builderSnapshots = pgTable("builder_snapshots", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  talentId: text("talent_id").notNull(),
  displayName: text("display_name").notNull(),
  score: integer("score"),
  rankPosition: integer("rank_position"),
  humanCheckmark: boolean("human_checkmark").notNull().default(false),
  githubContributions: integer("github_contributions"),
  githubStars: integer("github_stars"),
  githubRepos: integer("github_repos"),
  githubCryptoCommits: integer("github_crypto_commits"),
  onchainContractTx: integer("onchain_contract_tx"),
  onchainContractsDeployed: integer("onchain_contracts_deployed"),
  onchainActiveContracts: integer("onchain_active_contracts"),
  farcasterFollowers: integer("farcaster_followers"),
  farcasterCasts: integer("farcaster_casts"),
  twitterFollowers: integer("twitter_followers"),
  bqiScore: integer("bqi_score"),
  modelVersion: text("model_version"),
  calibrationRunId: integer("calibration_run_id"),
  archetype: text("archetype"),
  tractionLevel: text("traction_level"),
  credentialsHash: text("credentials_hash").notNull(),
  snapshotAt: timestamp("snapshot_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builder_snapshots_builder_at").on(table.builderId, table.snapshotAt),
  index("idx_builder_snapshots_talent_at").on(table.talentId, table.snapshotAt),
]);

export const insertBuilderSnapshotSchema = createInsertSchema(builderSnapshots).omit({ id: true, snapshotAt: true });
export type InsertBuilderSnapshot = z.infer<typeof insertBuilderSnapshotSchema>;
export type BuilderSnapshot = typeof builderSnapshots.$inferSelect;
export type ScorePublicationSnapshot = InsertBuilderSnapshot & {
  scoreOutputVersion?: number;
  scoreAsOf?: string;
  bqiDimensions?: { code: number; social: number; onchain: number; verification: number; ecosystem: number } | null;
  bqiDimensionCoverage?: { code: number; social: number; onchain: number; verification: number; ecosystem: number } | null;
  radar?: {
    score: number;
    highPotential: boolean;
    modelVersion: string;
    components: {
      currentStrength: number;
      trajectoryMomentum: number;
      earlySignalScore: number;
      consistencyScore: number;
      trajectoryPotential?: number;
    } | null;
    topFactors: string[];
    daysSinceFirstSeen: number | null;
    snapshotCount: number | null;
  } | null;
  trajectoryForecast?: {
    score: number;
    modelVersion: string;
    horizon: "P30D";
    asOf: string;
    sourceFamilyCoverage: number;
  } | null;
  trajectoryForecastStatus?: "available" | "no_active_model" | "insufficient_signal_coverage";
};

export type CorpusObservationValues = Record<string, number | string | null>;

export const corpusBuilderObservations = pgTable("corpus_builder_observations", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull(),
  revision: integer("revision").notNull(),
  values: jsonb("values").$type<CorpusObservationValues>().notNull(),
  sourceSnapshotId: integer("source_snapshot_id").notNull().unique(),
  modelVersion: text("model_version"),
  calibrationRunId: integer("calibration_run_id"),
}, (table) => [
  uniqueIndex("corpus_builder_observations_entity_time_revision")
    .on(table.builderId, table.observedAt, table.revision),
  index("corpus_builder_observations_entity_time")
    .on(table.builderId, table.observedAt, table.id),
]);

export type CorpusBuilderObservation = typeof corpusBuilderObservations.$inferSelect;

export const builderProjects = pgTable("builder_projects", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  tokenAddress: text("token_address"),
  tokenSymbol: text("token_symbol"),
  status: text("status").notNull().default("draft"),
  source: text("source").notNull().default("manual"),
  websiteUrl: text("website_url"),
  githubUrl: text("github_url"),
  fetchedTitle: text("fetched_title"),
  fetchedDescription: text("fetched_description"),
  fetchedTechStack: text("fetched_tech_stack").array(),
  fetchedStars: integer("fetched_stars"),
  ogImage: text("og_image"),
  lastFetchedAt: timestamp("last_fetched_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builder_projects_builder").on(table.builderId),
  index("idx_builder_projects_token").on(table.tokenAddress),
]);

export const insertBuilderProjectSchema = createInsertSchema(builderProjects).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBuilderProject = z.infer<typeof insertBuilderProjectSchema>;
export type BuilderProject = typeof builderProjects.$inferSelect;

export const builderPosts = pgTable("builder_posts", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builder_posts_builder").on(table.builderId),
]);

export const insertBuilderPostSchema = createInsertSchema(builderPosts).omit({ id: true, createdAt: true });
export type InsertBuilderPost = z.infer<typeof insertBuilderPostSchema>;
export type BuilderPost = typeof builderPosts.$inferSelect;

export const postLikes = pgTable("post_likes", {
  id: serial("id").primaryKey(),
  postId: integer("post_id").notNull().references(() => builderPosts.id, { onDelete: "cascade" }),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("post_likes_unique").on(table.postId, table.builderId),
]);

export const insertPostLikeSchema = createInsertSchema(postLikes).omit({ id: true, createdAt: true });
export type InsertPostLike = z.infer<typeof insertPostLikeSchema>;
export type PostLike = typeof postLikes.$inferSelect;

export const postComments = pgTable("post_comments", {
  id: serial("id").primaryKey(),
  postId: integer("post_id").notNull().references(() => builderPosts.id, { onDelete: "cascade" }),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_post_comments_post").on(table.postId),
]);

export const insertPostCommentSchema = createInsertSchema(postComments).omit({ id: true, createdAt: true });
export type InsertPostComment = z.infer<typeof insertPostCommentSchema>;
export type PostComment = typeof postComments.$inferSelect;

export const builderNotifications = pgTable("builder_notifications", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  message: text("message").notNull(),
  relatedPostId: integer("related_post_id").references(() => builderPosts.id, { onDelete: "set null" }),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builder_notifications_builder_read").on(table.builderId, table.read),
]);

export const insertBuilderNotificationSchema = createInsertSchema(builderNotifications).omit({ id: true, createdAt: true });
export type InsertBuilderNotification = z.infer<typeof insertBuilderNotificationSchema>;
export type BuilderNotification = typeof builderNotifications.$inferSelect;

export const radarExplanations = pgTable("radar_explanations", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  inputHash: text("input_hash").notNull(),
  summary: text("summary").notNull(),
  fullExplanation: text("full_explanation").notNull(),
  generatedAt: timestamp("generated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_radar_explanations_builder").on(table.builderId),
  uniqueIndex("idx_radar_explanations_builder_hash").on(table.builderId, table.inputHash),
]);

export const insertRadarExplanationSchema = createInsertSchema(radarExplanations).omit({ id: true, generatedAt: true });
export type InsertRadarExplanation = z.infer<typeof insertRadarExplanationSchema>;
export type RadarExplanation = typeof radarExplanations.$inferSelect;

export const advisorMessages = pgTable("advisor_messages", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_advisor_messages_builder").on(table.builderId),
]);

export const insertAdvisorMessageSchema = createInsertSchema(advisorMessages).omit({ id: true, createdAt: true });
export type InsertAdvisorMessage = z.infer<typeof insertAdvisorMessageSchema>;
export type AdvisorMessage = typeof advisorMessages.$inferSelect;

export const scoutBalances = pgTable("scout_balances", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  balance: real("balance").notNull().default(0),
  campaignBalance: real("campaign_balance").notNull().default(0),
  totalDeposited: real("total_deposited").notNull().default(0),
  totalWithdrawn: real("total_withdrawn").notNull().default(0),
  lastClaimedAt: timestamp("last_claimed_at"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_scout_balances_user").on(table.userId),
]);

export const insertScoutBalanceSchema = createInsertSchema(scoutBalances).omit({ id: true, updatedAt: true });
export type InsertScoutBalance = z.infer<typeof insertScoutBalanceSchema>;
export type ScoutBalance = typeof scoutBalances.$inferSelect;

export const marketPositions = pgTable("market_positions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  shares: real("shares").notNull().default(0),
  totalScoutLocked: real("total_scout_locked").notNull().default(0),
  avgEntryPrice: real("avg_entry_price").notNull().default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("market_positions_user_builder").on(table.userId, table.builderId),
  index("idx_market_positions_user").on(table.userId),
  index("idx_market_positions_builder").on(table.builderId),
]);

export const insertMarketPositionSchema = createInsertSchema(marketPositions).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertMarketPosition = z.infer<typeof insertMarketPositionSchema>;
export type MarketPosition = typeof marketPositions.$inferSelect;

export const builderMarketStats = pgTable("builder_market_stats", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().unique().references(() => builders.id, { onDelete: "cascade" }),
  totalScoutLocked: real("total_scout_locked").notNull().default(0),
  totalShares: real("total_shares").notNull().default(0),
  sharePrice: real("share_price").notNull().default(1),
  normalizedScore: real("normalized_score").notNull().default(0),
  backersCount: integer("backers_count").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builder_market_stats_builder").on(table.builderId),
  index("idx_builder_market_stats_score").on(table.normalizedScore),
]);

export const insertBuilderMarketStatsSchema = createInsertSchema(builderMarketStats).omit({ id: true, updatedAt: true });
export type InsertBuilderMarketStats = z.infer<typeof insertBuilderMarketStatsSchema>;
export type BuilderMarketStats = typeof builderMarketStats.$inferSelect;

export const marketScoreHistory = pgTable("market_score_history", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  normalizedScore: real("normalized_score").notNull(),
  sharePrice: real("share_price").notNull(),
  totalScoutLocked: real("total_scout_locked").notNull(),
  backersCount: integer("backers_count").notNull().default(0),
  recordedAt: timestamp("recorded_at").defaultNow().notNull(),
}, (table) => [
  index("idx_market_score_history_builder_at").on(table.builderId, table.recordedAt),
]);

export const insertMarketScoreHistorySchema = createInsertSchema(marketScoreHistory).omit({ id: true, recordedAt: true });
export type InsertMarketScoreHistory = z.infer<typeof insertMarketScoreHistorySchema>;
export type MarketScoreHistory = typeof marketScoreHistory.$inferSelect;

export const marketTransactions = pgTable("market_transactions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "restrict" }),
  type: text("type").notNull(),
  scoutAmount: real("scout_amount").notNull(),
  shares: real("shares").notNull(),
  pricePerShare: real("price_per_share").notNull(),
  builderFee: real("builder_fee").notNull().default(0),
  burnAmount: real("burn_amount").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_market_transactions_user").on(table.userId),
  index("idx_market_transactions_builder").on(table.builderId),
]);

export const insertMarketTransactionSchema = createInsertSchema(marketTransactions).omit({ id: true, createdAt: true });
export type InsertMarketTransaction = z.infer<typeof insertMarketTransactionSchema>;
export type MarketTransaction = typeof marketTransactions.$inferSelect;

export const scoutTransactions = pgTable("scout_transactions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  type: text("type").notNull(),
  amount: real("amount").notNull(),
  txHash: varchar("tx_hash"),
  status: text("status").notNull().default("pending"),
  walletAddress: varchar("wallet_address").notNull(),
  errorMessage: text("error_message"),
  processedBy: varchar("processed_by"),
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_scout_transactions_user").on(table.userId),
  index("idx_scout_transactions_status").on(table.status),
  uniqueIndex("idx_scout_transactions_tx_hash_unique")
    .on(table.txHash)
    .where(sql`${table.txHash} IS NOT NULL`),
]);

export const insertScoutTransactionSchema = createInsertSchema(scoutTransactions).omit({ id: true, createdAt: true, processedAt: true });
export type InsertScoutTransaction = z.infer<typeof insertScoutTransactionSchema>;
export type ScoutTransaction = typeof scoutTransactions.$inferSelect;

// Separate, chain-aware custody ledger for the newer 6-decimal SCOUT assets.
// The legacy scout_balances/scout_transactions tables remain Base-market-only.
export const scoutAssetBalances = pgTable("scout_asset_balances", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  assetId: text("asset_id").notNull(),
  network: text("network").notNull(),
  chainId: integer("chain_id"),
  tokenAddress: text("token_address").notNull(),
  balance: numeric("balance", { precision: 38, scale: 6 }).notNull().default("0"),
  totalDeposited: numeric("total_deposited", { precision: 38, scale: 6 }).notNull().default("0"),
  totalWithdrawn: numeric("total_withdrawn", { precision: 38, scale: 6 }).notNull().default("0"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("scout_asset_balances_user_asset_unique").on(table.userId, table.assetId),
  index("scout_asset_balances_user_idx").on(table.userId),
  index("scout_asset_balances_network_idx").on(table.network, table.assetId),
]);

export const scoutAssetWallets = pgTable("scout_asset_wallets", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  network: text("network").notNull(),
  walletAddress: text("wallet_address").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("scout_asset_wallets_user_network_unique").on(table.userId, table.network),
  uniqueIndex("scout_asset_wallets_network_wallet_unique").on(table.network, table.walletAddress),
]);

export const scoutAssetTransactions = pgTable("scout_asset_transactions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  assetId: text("asset_id").notNull(),
  network: text("network").notNull(),
  chainId: integer("chain_id"),
  tokenAddress: text("token_address").notNull(),
  type: text("type").notNull(),
  amount: numeric("amount", { precision: 38, scale: 6 }).notNull(),
  txHash: text("tx_hash"),
  requestKey: text("request_key"),
  status: text("status").notNull().default("pending"),
  walletAddress: text("wallet_address").notNull(),
  errorMessage: text("error_message"),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("scout_asset_transactions_user_idx").on(table.userId, table.createdAt),
  index("scout_asset_transactions_status_idx").on(table.status, table.createdAt),
  uniqueIndex("scout_asset_transactions_asset_tx_unique")
    .on(table.assetId, table.txHash)
    .where(sql`${table.txHash} IS NOT NULL`),
  uniqueIndex("scout_asset_transactions_user_request_unique")
    .on(table.userId, table.requestKey)
    .where(sql`${table.requestKey} IS NOT NULL`),
]);

export const campaignClaims = pgTable("campaign_claims", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  walletAddress: varchar("wallet_address").notNull(),
  amount: real("amount").notNull(),
  talentId: text("talent_id").notNull(),
  talentScore: integer("talent_score"),
  claimedAt: timestamp("claimed_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("campaign_claims_user").on(table.userId),
  uniqueIndex("campaign_claims_wallet").on(table.walletAddress),
  index("idx_campaign_claims_talent").on(table.talentId),
]);

export const insertCampaignClaimSchema = createInsertSchema(campaignClaims).omit({ id: true, claimedAt: true });
export type InsertCampaignClaim = z.infer<typeof insertCampaignClaimSchema>;
export type CampaignClaim = typeof campaignClaims.$inferSelect;

export const inferenceLogs = pgTable("inference_logs", {
  id: serial("id").primaryKey(),
  model: text("model").notNull(),
  promptTokens: integer("prompt_tokens").notNull().default(0),
  completionTokens: integer("completion_tokens").notNull().default(0),
  totalTokens: integer("total_tokens").notNull().default(0),
  estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
  purpose: text("purpose").notNull().default("general"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_inference_logs_created").on(table.createdAt),
]);

export const insertInferenceLogSchema = createInsertSchema(inferenceLogs).omit({ id: true, createdAt: true });
export type InsertInferenceLog = z.infer<typeof insertInferenceLogSchema>;
export type InferenceLog = typeof inferenceLogs.$inferSelect;

export const revenueEvents = pgTable("revenue_events", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  amountUsd: real("amount_usd").notNull().default(0),
  amountEth: real("amount_eth"),
  description: text("description").notNull(),
  txHash: text("tx_hash"),
  tokenAddress: text("token_address"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_revenue_events_created").on(table.createdAt),
]);

export const insertRevenueEventSchema = createInsertSchema(revenueEvents).omit({ id: true, createdAt: true });
export type InsertRevenueEvent = z.infer<typeof insertRevenueEventSchema>;
export type RevenueEvent = typeof revenueEvents.$inferSelect;

export const apiKeys = pgTable("api_keys", {
  id: serial("id").primaryKey(),
  keyHash: text("key_hash").notNull().unique(),
  name: text("name").notNull(),
  tier: text("tier").notNull().default("free"),
  requestCount: integer("request_count").notNull().default(0),
  lastUsedAt: timestamp("last_used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_api_keys_hash").on(table.keyHash),
]);

export const insertApiKeySchema = createInsertSchema(apiKeys).omit({ id: true, createdAt: true });
export type InsertApiKey = z.infer<typeof insertApiKeySchema>;
export type ApiKey = typeof apiKeys.$inferSelect;

export const swapLogs = pgTable("swap_logs", {
  id: serial("id").primaryKey(),
  txHash: text("tx_hash").notNull().unique(),
  tokenIn: text("token_in").notNull(),
  tokenOut: text("token_out").notNull(),
  amountIn: text("amount_in").notNull(),
  amountOut: text("amount_out"),
  walletAddress: text("wallet_address").notNull(),
  builderCode: text("builder_code"),
  chainId: integer("chain_id").notNull().default(8453),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_swap_logs_created").on(table.createdAt),
  uniqueIndex("idx_swap_logs_tx_hash_unique").on(table.txHash),
]);

export const insertSwapLogSchema = createInsertSchema(swapLogs).omit({ id: true, createdAt: true });
export type InsertSwapLog = z.infer<typeof insertSwapLogSchema>;
export type SwapLog = typeof swapLogs.$inferSelect;

export const feeDistributionRuns = pgTable("fee_distribution_runs", {
  id: serial("id").primaryKey(),
  runDate: text("run_date").notNull(),
  status: text("status").notNull().default("pending"),
  claimJobId: text("claim_job_id"),
  claimResponse: text("claim_response"),
  claimTxHash: text("claim_tx_hash"),
  claimTxHashes: text("claim_tx_hashes").array(),
  scoutClaimed: real("scout_claimed"),
  wethClaimed: real("weth_claimed"),
  scoutBalance: real("scout_balance"),
  wethBalance: real("weth_balance"),
  scoutToA: real("scout_to_a"),
  wethToA: real("weth_to_a"),
  scoutToB: real("scout_to_b"),
  wethToB: real("weth_to_b"),
  scoutSkippedDust: boolean("scout_skipped_dust").notNull().default(false),
  wethSkippedDust: boolean("weth_skipped_dust").notNull().default(false),
  transferAJobId: text("transfer_a_job_id"),
  transferATxHash: text("transfer_a_tx_hash"),
  transferATxHashes: text("transfer_a_tx_hashes").array(),
  transferAResponse: text("transfer_a_response"),
  transferBJobId: text("transfer_b_job_id"),
  transferBTxHash: text("transfer_b_tx_hash"),
  transferBTxHashes: text("transfer_b_tx_hashes").array(),
  transferBResponse: text("transfer_b_response"),
  startBlockNumber: text("start_block_number"),
  error: text("error"),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
}, (table) => [
  uniqueIndex("idx_fee_distribution_runs_date").on(table.runDate),
  index("idx_fee_distribution_runs_started").on(table.startedAt),
]);

export const insertFeeDistributionRunSchema = createInsertSchema(feeDistributionRuns).omit({ id: true, startedAt: true, completedAt: true });
export type InsertFeeDistributionRun = z.infer<typeof insertFeeDistributionRunSchema>;
export type FeeDistributionRun = typeof feeDistributionRuns.$inferSelect;

export const modelCalibration = pgTable("model_calibration", {
  id: serial("id").primaryKey(),
  runAt: timestamp("run_at").defaultNow().notNull(),
  populationSize: integer("population_size").notNull(),
  bqiWeights: jsonb("bqi_weights").notNull(),
  radarWeights: jsonb("radar_weights").notNull(),
  correlationMatrix: jsonb("correlation_matrix").notNull(),
  notes: text("notes"),
}, (table) => [
  index("idx_model_calibration_run_at").on(table.runAt),
]);

export const insertModelCalibrationSchema = createInsertSchema(modelCalibration).omit({ id: true, runAt: true });
export type InsertModelCalibration = z.infer<typeof insertModelCalibrationSchema>;
export type ModelCalibration = typeof modelCalibration.$inferSelect;

export const scorePublicationRuns = pgTable("score_publication_runs", {
  calibrationId: integer("calibration_id").primaryKey().references(() => modelCalibration.id),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
  lastError: text("last_error"),
});
export const scoutDailyRewards = pgTable("scout_daily_rewards", {
  id: serial("id").primaryKey(),
  runDate: text("run_date").notNull(),
  status: text("status").notNull().default("pending"),
  totalBuilders: integer("total_builders"),
  totalScoutAllocated: real("total_scout_allocated"),
  totalScoutSent: real("total_scout_sent"),
  cappedAt: real("capped_at"),
  error: text("error"),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
}, (table) => [
  uniqueIndex("idx_scout_daily_rewards_date").on(table.runDate),
  index("idx_scout_daily_rewards_started").on(table.startedAt),
]);

export const insertScoutDailyRewardSchema = createInsertSchema(scoutDailyRewards).omit({ id: true, startedAt: true, completedAt: true });
export type InsertScoutDailyReward = z.infer<typeof insertScoutDailyRewardSchema>;
export type ScoutDailyReward = typeof scoutDailyRewards.$inferSelect;

export const scoutDailyRewardEntries = pgTable("scout_daily_reward_entries", {
  id: serial("id").primaryKey(),
  rewardId: integer("reward_id").notNull().references(() => scoutDailyRewards.id, { onDelete: "cascade" }),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  walletAddress: text("wallet_address").notNull(),
  bqiScore: real("bqi_score").notNull(),
  scoutAmount: real("scout_amount").notNull(),
  txHash: text("tx_hash"),
  status: text("status").notNull().default("pending"),
  error: text("error"),
  processedAt: timestamp("processed_at"),
}, (table) => [
  index("idx_scout_daily_reward_entries_reward").on(table.rewardId),
  index("idx_scout_daily_reward_entries_builder").on(table.builderId),
]);

export const insertScoutDailyRewardEntrySchema = createInsertSchema(scoutDailyRewardEntries).omit({ id: true, processedAt: true });
export type InsertScoutDailyRewardEntry = z.infer<typeof insertScoutDailyRewardEntrySchema>;
export type ScoutDailyRewardEntry = typeof scoutDailyRewardEntries.$inferSelect;

export const builderEmailLog = pgTable("builder_email_log", {
  id: serial("id").primaryKey(),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  type: text("type").notNull(),
  subject: text("subject").notNull(),
  previewText: text("preview_text"),
  sentAt: timestamp("sent_at").defaultNow().notNull(),
}, (table) => [
  index("idx_builder_email_log_builder_sent").on(table.builderId, table.sentAt),
  index("idx_builder_email_log_user_sent").on(table.userId, table.sentAt),
]);

export const insertBuilderEmailLogSchema = createInsertSchema(builderEmailLog).omit({ id: true, sentAt: true });
export type InsertBuilderEmailLog = z.infer<typeof insertBuilderEmailLogSchema>;
export type BuilderEmailLog = typeof builderEmailLog.$inferSelect;

export const notifDigestRuns = pgTable("notif_digest_runs", {
  id: serial("id").primaryKey(),
  ranAt: timestamp("ran_at").defaultNow().notNull(),
  sent: integer("sent").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
});

export type NotifDigestRun = typeof notifDigestRuns.$inferSelect;

export const scorePublicationEntries = pgTable("score_publication_entries", {
  calibrationId: integer("calibration_id").notNull().references(() => scorePublicationRuns.calibrationId),
  builderId: integer("builder_id").notNull().references(() => builders.id, { onDelete: "cascade" }),
  bqiScore: integer("bqi_score").notNull(),
  archetype: text("archetype").notNull(),
  radarScore: integer("radar_score").notNull(),
  snapshot: jsonb("snapshot").$type<ScorePublicationSnapshot>().notNull(),
  completedAt: timestamp("completed_at"),
  attempts: integer("attempts").default(0).notNull(),
  lastError: text("last_error"),
}, table => [
  uniqueIndex("score_publication_entry_key").on(table.calibrationId, table.builderId),
]);
