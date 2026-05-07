import { pgTable, serial, text, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const aiSignalsTable = pgTable("ai_signals", {
  id: serial("id").primaryKey(),
  symbol: text("symbol").notNull(),
  market: text("market").notNull(),
  direction: text("direction").notNull(),
  tradeScore: numeric("trade_score", { precision: 5, scale: 2 }).notNull(),
  confidence: numeric("confidence", { precision: 5, scale: 2 }).notNull(),
  fundamentalScore: numeric("fundamental_score", { precision: 5, scale: 2 }).notNull(),
  technicalScore: numeric("technical_score", { precision: 5, scale: 2 }).notNull(),
  sentimentScore: numeric("sentiment_score", { precision: 5, scale: 2 }).notNull(),
  riskScore: numeric("risk_score", { precision: 5, scale: 2 }).notNull(),
  summary: text("summary").notNull(),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAiSignalSchema = createInsertSchema(aiSignalsTable).omit({ id: true, generatedAt: true });
export type InsertAiSignal = z.infer<typeof insertAiSignalSchema>;
export type AiSignal = typeof aiSignalsTable.$inferSelect;
