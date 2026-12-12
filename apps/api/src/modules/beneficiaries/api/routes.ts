import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  listSupportedBanksController,
  resolveBankAccountController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.get("/banks", listSupportedBanksController);
router.post("/account-name", resolveBankAccountController);

export default router;
