import {
  Router,
  type RequestHandler,
  type Response as ExpressResponse,
} from "express";
import type { LoginCommand, SignUpCommand } from "../application/commands.js";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider, authService } from "./dependencies.js";

const router = Router();
const authRouter = Router();

const forwardAuthResponse = async (
  response: globalThis.Response,
  res: ExpressResponse,
): Promise<void> => {
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie") {
      res.setHeader(name, value);
    }
  });

  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) {
    res.setHeader("set-cookie", cookies);
  }

  res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
};

const login: RequestHandler<
  Record<string, string>,
  unknown,
  LoginCommand
> = async (req, res) => {
  await forwardAuthResponse(await authService.login(req.body), res);
};

const signUp: RequestHandler<
  Record<string, string>,
  unknown,
  SignUpCommand
> = async (req, res) => {
  await forwardAuthResponse(await authService.signUp(req.body), res);
};

authRouter.post("/sign-in", login);
authRouter.post("/sign-up", signUp);
authRouter.get("/me", authenticate(authProvider), currentUser, (_req, res) => {
  res.json({ user: res.locals.currentUser });
});
router.use("/auth", authRouter);

export default router;
