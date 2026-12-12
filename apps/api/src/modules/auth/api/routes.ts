import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "./dependencies.js";
import {
  currentUserController,
  signInController,
  signUpController,
} from "./controllers.js";

const router = Router();
const authRouter = Router();

authRouter.post("/sign-in", signInController);
authRouter.post("/sign-up", signUpController);
authRouter.get(
  "/me",
  authenticate(authProvider),
  currentUser,
  currentUserController,
);
router.use("/auth", authRouter);

export default router;
