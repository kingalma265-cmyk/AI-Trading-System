import { Router, type IRouter, type Request, type Response } from "express";
import { simulationEngine } from "../lib/simulation";
import { GetSimulationStatusResponse, StartSimulationBody } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/simulation/status", (req, res): void => {
  const status = simulationEngine.getStatus();
  res.json(GetSimulationStatusResponse.parse(status));
});

router.post("/simulation/start", (req, res): void => {
  const parsed = StartSimulationBody.safeParse(req.body ?? {});
  const speed = (parsed.success && parsed.data.speed) ? parsed.data.speed : "normal";
  simulationEngine.start(speed);
  const status = simulationEngine.getStatus();
  res.json(GetSimulationStatusResponse.parse(status));
});

router.post("/simulation/stop", (req, res): void => {
  simulationEngine.stop();
  const status = simulationEngine.getStatus();
  res.json(GetSimulationStatusResponse.parse(status));
});

router.get("/simulation/stream", (req: Request, res: Response): void => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const sendEvent = (data: object) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const interval = setInterval(() => {
    const status = simulationEngine.getStatus();
    sendEvent({
      type: "status",
      running: status.running,
      tickCount: status.tickCount,
      prices: simulationEngine.getCurrentPrices(),
      latestEvent: status.events[0] ?? null,
      paperBalance: status.paperBalance,
    });
  }, 3000);

  req.on("close", () => {
    clearInterval(interval);
  });
});

export default router;
