import { Router, type IRouter } from "express";
import { db, alertsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  ListAlertsQueryParams,
  ListAlertsResponse,
  CreateAlertBody,
  DeleteAlertParams,
  DeleteAlertResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/alerts", async (req, res): Promise<void> => {
  const parsed = ListAlertsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let rows = await db.select().from(alertsTable).orderBy(alertsTable.createdAt);
  if (parsed.data.status) {
    rows = rows.filter((a) => a.status === parsed.data.status);
  }

  const mapped = rows.map((a) => ({
    id: a.id,
    type: a.type as "price" | "pnl" | "drawdown" | "signal" | "system",
    symbol: a.symbol ?? null,
    condition: a.condition,
    threshold: Number(a.threshold),
    channel: a.channel as "email" | "telegram" | "whatsapp" | "in_app",
    status: a.status as "active" | "triggered" | "dismissed",
    createdAt: a.createdAt,
    triggeredAt: a.triggeredAt ?? null,
  }));

  res.json(ListAlertsResponse.parse(mapped));
});

router.post("/alerts", async (req, res): Promise<void> => {
  const parsed = CreateAlertBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [alert] = await db.insert(alertsTable).values({
    type: parsed.data.type,
    symbol: parsed.data.symbol ?? null,
    condition: parsed.data.condition,
    threshold: String(parsed.data.threshold),
    channel: parsed.data.channel,
    status: "active",
  }).returning();

  const mapped = {
    id: alert.id,
    type: alert.type as "price" | "pnl" | "drawdown" | "signal" | "system",
    symbol: alert.symbol ?? null,
    condition: alert.condition,
    threshold: Number(alert.threshold),
    channel: alert.channel as "email" | "telegram" | "whatsapp" | "in_app",
    status: alert.status as "active",
    createdAt: alert.createdAt,
    triggeredAt: null,
  };

  res.status(201).json(mapped);
});

router.delete("/alerts/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const rows = await db.delete(alertsTable).where(eq(alertsTable.id, id)).returning();
  res.json(DeleteAlertResponse.parse({ success: rows.length > 0 }));
});

export default router;
