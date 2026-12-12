import { Router } from "express";
import { receiveKycWebhookController } from "./controllers.js";

const router = Router();

router.post("/", receiveKycWebhookController);

export default router;
