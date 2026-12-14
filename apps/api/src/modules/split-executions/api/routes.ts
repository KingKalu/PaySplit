import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import { requireFinancialEligibility } from "../../kyc/api/dependencies.js";
import {
  getSplitExecutionController,
  listSplitExecutionsController,
  runSplitNowController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.get("/", listSplitExecutionsController);
router.post("/run-now", requireFinancialEligibility, runSplitNowController);
router.get("/:id", getSplitExecutionController);

export default router;
