import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import { submitKycController } from "./controllers.js";

const router = Router();

router.post("/", authenticate(authProvider), currentUser, submitKycController);

export default router;
