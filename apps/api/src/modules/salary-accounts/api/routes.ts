import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import { requireFinancialEligibility } from "../../kyc/api/dependencies.js";
import { provisionSalaryAccountController } from "./controllers.js";

const router = Router();

router.post(
  "/",
  authenticate(authProvider),
  currentUser,
  requireFinancialEligibility,
  provisionSalaryAccountController,
);

export default router;
