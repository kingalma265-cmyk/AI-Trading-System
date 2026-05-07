import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import portfolioRouter from "./portfolio";
import tradesRouter from "./trades";
import marketsRouter from "./markets";
import riskRouter from "./risk";
import analyticsRouter from "./analytics";
import alertsRouter from "./alerts";
import settingsRouter from "./settings";
import simulationRouter from "./simulation";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(portfolioRouter);
router.use(tradesRouter);
router.use(marketsRouter);
router.use(riskRouter);
router.use(analyticsRouter);
router.use(alertsRouter);
router.use(settingsRouter);
router.use(simulationRouter);

export default router;
