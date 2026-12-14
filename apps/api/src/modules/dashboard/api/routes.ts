import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  getAllocationSummaryController,
  getDashboardController,
  getRecentTransactionsController,
  getRemainingSalaryController,
  getSalaryAccountSummaryController,
  getSalarySummaryController,
  getWalletSummaryController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.get("/", getDashboardController);
router.get("/summary", getDashboardController);
router.get("/salary-account", getSalaryAccountSummaryController);
router.get("/salary-account-summary", getSalaryAccountSummaryController);
router.get("/salary", getSalarySummaryController);
router.get("/salary-summary", getSalarySummaryController);
router.get("/allocation", getAllocationSummaryController);
router.get("/allocation-summary", getAllocationSummaryController);
router.get("/wallets", getWalletSummaryController);
router.get("/wallet-summary", getWalletSummaryController);
router.get("/remaining-salary", getRemainingSalaryController);
router.get("/remaining-salary-summary", getRemainingSalaryController);
router.get("/recent-transactions", getRecentTransactionsController);
router.get("/recent-transaction-summary", getRecentTransactionsController);

export default router;
