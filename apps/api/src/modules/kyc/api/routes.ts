import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  getKycStatusController,
  submitKycController,
  submitSalaryAccountIdentityController,
} from "./controllers.js";

const router = Router();

router.post("/", authenticate(authProvider), currentUser, submitKycController);
router.post(
  "/salary-account-identity",
  authenticate(authProvider),
  currentUser,
  submitSalaryAccountIdentityController,
);
router.get(
  "/status",
  authenticate(authProvider),
  currentUser,
  getKycStatusController,
);

export default router;
