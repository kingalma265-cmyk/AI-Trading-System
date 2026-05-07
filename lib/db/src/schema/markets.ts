import { pgTable, serial, text, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const marketsTable = pgTable("markets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  region: text("region").notNull(),
  code: text("code").notNull().unique(),
  currency: text("currency").notNull(),
  timezone: text("timezone").notNull(),
  isOpen: boolean("is_open").notNull().default(false),
  status: text("status").notNull().default("active"),
});

export const watchlistTable = pgTable("watchlist", {
  id: serial("id").primaryKey(),
  symbol: text("symbol").notNull(),
  market: text("market").notNull(),
  name: text("name").notNull(),
  price: text("price").notNull().default("0"),
  change: text("change").notNull().default("0"),
  changePct: text("change_pct").notNull().default("0"),
  addedAt: text("added_at").notNull(),
});

export const insertMarketSchema = createInsertSchema(marketsTable).omit({ id: true });
export type InsertMarket = z.infer<typeof insertMarketSchema>;
export type Market = typeof marketsTable.$inferSelect;

export const insertWatchlistSchema = createInsertSchema(watchlistTable).omit({ id: true });
export type InsertWatchlist = z.infer<typeof insertWatchlistSchema>;
export type WatchlistItem = typeof watchlistTable.$inferSelect;
