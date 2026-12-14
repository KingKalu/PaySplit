import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import { requireFinancialEligibility } from "../../kyc/api/dependencies.js";
import {
  createSplitRuleController,
  deleteSplitRuleController,
  activateSplitRuleController,
  getSplitRuleController,
  getSplitRuleForDestinationController,
  listSplitRulesController,
  pauseSplitRuleController,
  resumeSplitRuleController,
  updateSplitRuleController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.get(
  "/destination/:destinationType/:destinationId",
  getSplitRuleForDestinationController,
);
router.route("/").get(listSplitRulesController).post(createSplitRuleController);
router
  .route("/:id")
  .get(getSplitRuleController)
  .patch(updateSplitRuleController)
  .delete(deleteSplitRuleController);
router.post("/:id/pause", pauseSplitRuleController);
router.post(
  "/:id/activate",
  requireFinancialEligibility,
  activateSplitRuleController,
);
router.post(
  "/:id/resume",
  requireFinancialEligibility,
  resumeSplitRuleController,
);

export default router;
