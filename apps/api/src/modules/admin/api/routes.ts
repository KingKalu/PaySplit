import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authorizeRoles } from "../../../core/http/authorization.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  getAdminOverviewController,
  getAdminUserDetailsController,
  listAdminUsersController,
} from "./controllers.js";

const router = Router();

router.use(
  authenticate(authProvider),
  currentUser,
  authorizeRoles("ADMIN"),
);
router.get("/overview", getAdminOverviewController);
router.get("/users", listAdminUsersController);
router.get("/users/:userId", getAdminUserDetailsController);

export default router;
