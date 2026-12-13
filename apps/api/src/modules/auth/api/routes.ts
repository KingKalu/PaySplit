import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "./dependencies.js";
import {
  currentUserController,
  resendVerificationController,
  signInController,
  signOutController,
  signUpController,
  verifyEmailController,
} from "./controllers.js";
import { resendVerificationRateLimit } from "./middleware.js";

const router = Router();
const authRouter = Router();

authRouter.post("/sign-in", signInController);
authRouter.post("/sign-up", signUpController);
authRouter.post("/sign-out", signOutController);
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
