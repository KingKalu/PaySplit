import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authorizeRoles } from "../../../core/http/authorization.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  changePasswordController,
  requestPasswordResetController,
  resetPasswordController,
  signInController,
} from "../../auth/api/controllers.js";
import { passwordResetRateLimit } from "../../auth/api/middleware.js";
import { auditAdminRequest } from "./audit.js";
import {
  getAdminProfileController,
  getAdminOverviewController,
  getAdminSplitExecutionController,
  listAdminSalaryPaymentsController,
  getAdminUserDetailsController,
  listAdminUserTransactionsController,
  listAdminUsersController,
  updateAdminProfileController,
} from "./controllers.js";

const router = Router();
const adminAuthRouter = Router();

adminAuthRouter.post("/sign-in", signInController);
adminAuthRouter.post(
  "/password-reset/request",
  passwordResetRateLimit,
  requestPasswordResetController,
);
adminAuthRouter.post("/password-reset/reset", resetPasswordController);
router.use("/auth", adminAuthRouter);

router.use(
  authenticate(authProvider),
  currentUser,
  authorizeRoles("ADMIN"),
  auditAdminRequest,
);
router.post("/change-password", changePasswordController);
router.get("/profile", getAdminProfileController);
router.patch("/profile", updateAdminProfileController);
router.get("/overview", getAdminOverviewController);
router.get("/users", listAdminUsersController);
router.get("/salary-payments", listAdminSalaryPaymentsController);
router.get(
  "/users/:userId/transactions",
  listAdminUserTransactionsController,
);
router.get("/users/:userId", getAdminUserDetailsController);
router.get(
  "/users/:userId/split-executions/:executionId",
  getAdminSplitExecutionController,
);

export default router;
