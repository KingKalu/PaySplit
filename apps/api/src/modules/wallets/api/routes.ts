import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import { requireFinancialEligibility } from "../../kyc/api/dependencies.js";
import {
  createWalletController,
  deleteWalletController,
  getWalletController,
  listWalletsController,
  moveWalletToSalaryController,
  updateWalletController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.route("/").get(listWalletsController).post(createWalletController);
router.post(
  "/:id/move-to-salary",
  requireFinancialEligibility,
  moveWalletToSalaryController,
);
router
  .route("/:id")
  .get(getWalletController)
  .patch(updateWalletController)
  .delete(deleteWalletController);

export default router;
