import { Router } from "express";
import { receiveHePaidWebhookController } from "./webhook-controller.js";

const router = Router();

router.post("/", receiveHePaidWebhookController);

export default router;
