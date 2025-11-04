import { pgTable, text, uuid, numeric, timestamp, boolean, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Clients table - stores registered API clients
export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  walletAddress: text("wallet_address").notNull(),
  walletNetwork: text("wallet_network").notNull().default("base"), // "base" or "solana"
  apiEndpoint: text("api_endpoint").notNull(),
  apiKey: text("api_key").notNull().unique(), // Client's API key for authentication
  webhookUrl: text("webhook_url"),
  description: text("description"),
  serviceType: text("service_type").notNull(), // "llm", "data", "compute", "content"
  pricing: numeric("pricing", { precision: 10, scale: 6 }).notNull(), // Price in USD
  platformFeePercent: integer("platform_fee_percent").notNull().default(20), // Platform fee percentage
  isActive: boolean("is_active").notNull().default(true),
  metadata: jsonb("metadata").$type<Record<string, any>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Settlements table - tracks payment flows and settlements
export const settlements = pgTable("settlements", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull().references(() => clients.id),
  transactionHash: text("transaction_hash").notNull(),
  paymentNetwork: text("payment_network").notNull(), // "base" or "solana"
  payerAddress: text("payer_address").notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 6 }).notNull(), // Total payment received
  platformFee: numeric("platform_fee", { precision: 10, scale: 6 }).notNull(), // Platform fee (20%)
  clientAmount: numeric("client_amount", { precision: 10, scale: 6 }).notNull(), // Amount to client (80%)
  settlementStatus: text("settlement_status").notNull().default("pending"), // "pending", "processing", "completed", "failed"
  settlementTxHash: text("settlement_tx_hash"),
  settlementNetwork: text("settlement_network"), // Network used for settlement
  requestEndpoint: text("request_endpoint").notNull(),
  requestMethod: text("request_method").notNull(),
  requestBody: jsonb("request_body").$type<any>(),
  responseStatus: integer("response_status"),
  responseData: jsonb("response_data").$type<any>(),
  errorMessage: text("error_message"),
  webhookStatus: text("webhook_status"), // "pending", "sent", "failed"
  webhookAttempts: integer("webhook_attempts").default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  settledAt: timestamp("settled_at"),
});

// API Usage table - tracks API usage for analytics
export const apiUsage = pgTable("api_usage", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull().references(() => clients.id),
  settlementId: uuid("settlement_id").references(() => settlements.id),
  endpoint: text("endpoint").notNull(),
  method: text("method").notNull(),
  statusCode: integer("status_code").notNull(),
  responseTime: integer("response_time").notNull(), // in milliseconds
  userAgent: text("user_agent"),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Platform stats table - tracks overall platform metrics
export const platformStats = pgTable("platform_stats", {
  id: uuid("id").primaryKey().defaultRandom(),
  date: timestamp("date").notNull().unique(),
  totalTransactions: integer("total_transactions").notNull().default(0),
  totalVolume: numeric("total_volume", { precision: 15, scale: 6 }).notNull().default("0"),
  totalPlatformFees: numeric("total_platform_fees", { precision: 15, scale: 6 }).notNull().default("0"),
  totalClientPayouts: numeric("total_client_payouts", { precision: 15, scale: 6 }).notNull().default("0"),
  activeClients: integer("active_clients").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Create Zod schemas for validation
export const insertClientSchema = createInsertSchema(clients).omit({
  id: true,
  apiKey: true,
  createdAt: true,
  updatedAt: true,
});

export const updateClientSchema = insertClientSchema.partial();

export const insertSettlementSchema = createInsertSchema(settlements).omit({
  id: true,
  createdAt: true,
});

// Type exports
export type Client = typeof clients.$inferSelect;
export type NewClient = z.infer<typeof insertClientSchema>;
export type UpdateClient = z.infer<typeof updateClientSchema>;

export type Settlement = typeof settlements.$inferSelect;
export type NewSettlement = z.infer<typeof insertSettlementSchema>;

export type ApiUsage = typeof apiUsage.$inferSelect;
export type PlatformStats = typeof platformStats.$inferSelect;