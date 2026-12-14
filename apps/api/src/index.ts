import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { rateLimit } from "express-rate-limit";
import { settings } from "./core/settings.js";
import { errorHandler, notFoundHandler } from "./core/http/error-handler.js";
import authRouter from "./modules/auth/api/routes.js";
import adminRouter from "./modules/admin/api/routes.js";
import beneficiariesRouter from "./modules/beneficiaries/api/routes.js";
import healthRouter from "./modules/health/api/routes.js";
import kycRouter from "./modules/kyc/api/routes.js";
import salaryAccountsRouter from "./modules/salary-accounts/api/routes.js";
import splitRulesRouter from "./modules/split-rules/api/routes.js";
import splitExecutionsRouter from "./modules/split-executions/api/routes.js";
import { splitExecutionService } from "./modules/split-executions/api/dependencies.js";
import hepaidWebhookRouter from "./modules/salary-accounts/api/webhook-routes.js";
import transactionsRouter from "./modules/transactions/api/routes.js";
import usersRouter from "./modules/users/api/routes.js";
import walletsRouter from "./modules/wallets/api/routes.js";
import dashboardRouter from "./modules/dashboard/api/routes.js";
import notificationsRouter from "./modules/notifications/api/routes.js";
import { notificationService } from "./modules/notifications/api/dependencies.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: settings.corsOrigins, credentials: true }));
app.use(morgan(settings.nodeEnv === "production" ? "combined" : "dev"));
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) => req.originalUrl.startsWith("/api/v1/webhooks/hepaid"),
  }),
);
app.use(
  "/api/v1/webhooks/hepaid",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
  express.raw({ type: "application/json", limit: "1mb" }),
  hepaidWebhookRouter,
);
app.use("/api/v1/kyc", express.json({ limit: "12mb" }));
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    message: "API is running",
  });
});

app.use("/api/v1", healthRouter);
app.use("/api/v1", authRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/kyc", kycRouter);
app.use("/api/v1/beneficiaries", beneficiariesRouter);
app.use("/api/v1/salary-accounts", salaryAccountsRouter);
app.use("/api/v1/split-rules", splitRulesRouter);
app.use("/api/v1/split-executions", splitExecutionsRouter);
app.use("/api/v1/transactions", transactionsRouter);
app.use("/api/v1/users", usersRouter);
app.use("/api/v1/wallets", walletsRouter);
app.use("/api/v1/dashboard", dashboardRouter);
app.use("/api/v1/notifications", notificationsRouter);
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(settings.port, () => {
  console.log(`Server running on port ${settings.port}`);
  const splitExecutionWorker = setInterval(() => {
    void splitExecutionService.processPending().catch((error: unknown) => {
      console.error("Split execution worker failed", error);
    });
  }, 5_000);
  splitExecutionWorker.unref();

  const notificationWorker = setInterval(() => {
    void notificationService.sendMonthlySummaries().catch((error: unknown) => {
      console.error("Monthly notification worker failed", error);
    });
  }, 24 * 60 * 60 * 1000);
  notificationWorker.unref();
});
