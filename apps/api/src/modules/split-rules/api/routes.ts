import { Router } from "express";
import {
  authenticate,
  currentUser,
} from "../../../core/http/authentication.js";
import { authProvider } from "../../auth/api/dependencies.js";
import {
  createSplitRuleController,
  listSplitRulesController,
} from "./controllers.js";

const router = Router();

router.use(authenticate(authProvider), currentUser);
router.route("/").get(listSplitRulesController).post(createSplitRuleController);

export default router;
