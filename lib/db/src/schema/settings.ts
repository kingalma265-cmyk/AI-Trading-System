import { pgTable, serial, text, boolean, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const systemSettingsTable = pgTable("system_settings", {
  id: serial("id").primaryKey(),
  executionMode: text("execution_mode").notNull().default("paper"),
  tradingEnabled: boolean("trading_enabled").notNull().default(false),
  brokerPrimary: text("broker_primary").notNull().default("alpaca"),
  brokerFallback: text("broker_fallback"),
  enabledMarkets: text("enabled_markets").array().notNull().default(["NSE", "JSE", "NYSE", "NASDAQ"]),
  retrainingEnabled: boolean("retraining_enabled").notNull().default(true),
  timezone: text("timezone").notNull().default("UTC"),
  currency: text("currency").notNull().default("USD"),
  baseCapital: integer("base_capital").notNull().default(50000),
});

export const insertSystemSettingsSchema = createInsertSchema(systemSettingsTable).omit({ id: true });
export type InsertSystemSettings = z.infer<typeof insertSystemSettingsSchema>;
export type SystemSettings = typeof systemSettingsTable.$inferSelect;
