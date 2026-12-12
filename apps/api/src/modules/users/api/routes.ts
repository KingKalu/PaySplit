import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  getProfileController,
  updateProfileController,
} from "./controllers.js";

const router = Router();

router.get(
  "/me",
  authenticate(authProvider),
  currentUser,
  getProfileController,
);
router.patch(
  "/me",
  authenticate(authProvider),
  currentUser,
  updateProfileController,
);

export default router;
