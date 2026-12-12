import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  createBeneficiaryController,
  deleteBeneficiaryController,
  getBeneficiaryController,
  listBeneficiariesController,
  listSupportedBanksController,
  resolveBankAccountController,
  updateBeneficiaryController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.get("/banks", listSupportedBanksController);
router.post("/account-name", resolveBankAccountController);
router
  .route("/")
  .get(listBeneficiariesController)
  .post(createBeneficiaryController);
router
  .route("/:id")
  .get(getBeneficiaryController)
  .patch(updateBeneficiaryController)
  .delete(deleteBeneficiaryController);

export default router;
