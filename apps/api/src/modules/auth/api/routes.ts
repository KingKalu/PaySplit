import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "./dependencies.js";
import {
  currentUserController,
  changePasswordController,
  requestPasswordResetController,
  resendVerificationController,
  resetPasswordController,
  signInController,
  signOutController,
  signUpController,
  verifyEmailController,
} from "./controllers.js";
import {
  passwordResetRateLimit,
  resendVerificationRateLimit,
} from "./middleware.js";

const router = Router();
const authRouter = Router();

authRouter.post("/sign-in", signInController);
authRouter.post("/sign-up", signUpController);
authRouter.post("/sign-out", signOutController);
authRouter.post(
  "/password-reset/request",
  passwordResetRateLimit,
  requestPasswordResetController,
);
authRouter.post("/password-reset/reset", resetPasswordController);
authRouter.post(
  "/change-password",
  authenticate(authProvider),
  currentUser,
  changePasswordController,
);
authRouter.post(
  "/resend-verification",
  resendVerificationRateLimit,
  resendVerificationController,
);
authRouter.post("/verify-email", verifyEmailController);
authRouter.get(
  "/me",
  authenticate(authProvider),
  currentUser,
  currentUserController,
);
router.use("/auth", authRouter);

export default router;
