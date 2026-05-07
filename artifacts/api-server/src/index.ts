import app from "./app";
import { logger } from "./lib/logger";
import { db, marketsTable } from "@workspace/db";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

/**
 * Seed the markets table on first startup if it is empty.
 * This is idempotent — it checks the count first and only inserts when needed.
 */
async function seedMarketsIfEmpty() {
  const existing = await db.select().from(marketsTable);
  if (existing.length > 0) return;

  const MARKETS = [
    {
      name: "Nairobi Securities Exchange",
      region: "Africa",
      code: "NSE",
      currency: "KES",
      timezone: "Africa/Nairobi",
      isOpen: false,
      status: "active",
    },
    {
      name: "Johannesburg Stock Exchange",
      region: "Africa",
      code: "JSE",
      currency: "ZAR",
      timezone: "Africa/Johannesburg",
      isOpen: false,
      status: "active",
    },
    {
      name: "New York Stock Exchange",
      region: "Americas",
      code: "NYSE",
      currency: "USD",
      timezone: "America/New_York",
      isOpen: false,
      status: "active",
    },
    {
      name: "NASDAQ",
      region: "Americas",
      code: "NASDAQ",
      currency: "USD",
      timezone: "America/New_York",
      isOpen: false,
      status: "active",
    },
    {
      name: "Shanghai Stock Exchange",
      region: "Asia",
      code: "SSE",
      currency: "CNY",
      timezone: "Asia/Shanghai",
      isOpen: false,
      status: "active",
    },
    {
      name: "Hong Kong Stock Exchange",
      region: "Asia",
      code: "HKEX",
      currency: "HKD",
      timezone: "Asia/Hong_Kong",
      isOpen: false,
      status: "active",
    },
    {
      name: "Tokyo Stock Exchange",
      region: "Asia",
      code: "TSE",
      currency: "JPY",
      timezone: "Asia/Tokyo",
      isOpen: false,
      status: "active",
    },
  ];

  await db.insert(marketsTable).values(MARKETS);
  logger.info({ count: MARKETS.length }, "Markets seeded");
}

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  try {
    await seedMarketsIfEmpty();
  } catch (seedErr) {
    logger.warn({ err: seedErr }, "Markets seed failed (non-fatal)");
  }
});
