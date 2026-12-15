import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  getTransactionController,
  listTransactionsController,
  getReceiptPdfController,
  getStatementCsvController,
  getStatementPdfController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.get("/statement/csv", getStatementCsvController);
router.get("/statement/pdf", getStatementPdfController);
router.get("/:id/receipt/pdf", getReceiptPdfController);
router.get("/", listTransactionsController);
router.get("/:id", getTransactionController);

export default router;
