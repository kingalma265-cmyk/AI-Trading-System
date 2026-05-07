import { pgTable, serial, text, numeric, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const riskSettingsTable = pgTable("risk_settings", {
  id: serial("id").primaryKey(),
  mode: text("mode").notNull().default("balanced"),
  maxPositionSizePct: numeric("max_position_size_pct", { precision: 5, scale: 2 }).notNull().default("10"),
  dailyDrawdownLimit: numeric("daily_drawdown_limit", { precision: 5, scale: 2 }).notNull().default("5"),
  maxOpenPositions: integer("max_open_positions").notNull().default(10),
  trailingStopEnabled: boolean("trailing_stop_enabled").notNull().default(true),
  autoHedgingEnabled: boolean("auto_hedging_enabled").notNull().default(false),
  killSwitchActive: boolean("kill_switch_active").notNull().default(false),
  sandboxMode: boolean("sandbox_mode").notNull().default(true),
  confidenceThreshold: numeric("confidence_threshold", { precision: 5, scale: 2 }).notNull().default("70"),
});

export const insertRiskSettingsSchema = createInsertSchema(riskSettingsTable).omit({ id: true });
export type InsertRiskSettings = z.infer<typeof insertRiskSettingsSchema>;
export type RiskSettings = typeof riskSettingsTable.$inferSelect;
