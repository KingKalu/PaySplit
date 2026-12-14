import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../../core/http/error-handler.js";
import { settings } from "../../../core/settings.js";
import { verifyHePaidWebhookSignature } from "../../../shared/infrastructure/hepaid-webhook-signature.js";
import type { SplitExecutionService } from "../../split-executions/application/services.js";
import { splitExecutionService } from "../../split-executions/api/dependencies.js";
import type { SalaryAccountService } from "../application/services.js";
import { salaryAccountService } from "./dependencies.js";

const webhookEnvelopeSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  createdAt: z.string().datetime({ offset: true }),
  mode: z.enum(["Test", "Live"]),
  data: z.unknown(),
});

const virtualAccountCreditSchema = z.object({
  id: z.string().min(1),
  type: z.literal("virtual_account.credited"),
  createdAt: z.string().datetime({ offset: true }),
  mode: z.enum(["Test", "Live"]),
  data: z.object({
    transaction: z.object({
      id: z.string().min(1),
      reference: z.string().min(1),
      status: z.literal("Succeeded"),
      amount: z.number().int().safe().positive(),
      amountPaid: z.number().int().safe().positive(),
      fee: z.number().int().safe().nonnegative(),
      currency: z.string().regex(/^[A-Z]{3}$/),
      paidAt: z.string().datetime({ offset: true }).nullable(),
    }),
    virtualAccount: z.object({
      id: z.string().min(1),
      reference: z.string().min(1),
      status: z.enum(["Pending", "Active", "Deallocated", "Failed"]),
    }),
  }),
});

export const createHePaidWebhookController =
  (
    service: Pick<SalaryAccountService, "confirmIncomingPayment">,
    webhookSecret: string | undefined,
    executionService?: Pick<
      SplitExecutionService,
      "ensureAutomaticForProviderTransaction"
    >,
  ): RequestHandler =>
  async (req, res) => {
    if (!webhookSecret) {
      throw new HttpError(503, "HePaid webhook is not configured");
    }

    if (!Buffer.isBuffer(req.body)) {
      throw new HttpError(400, "Expected a raw JSON webhook body");
    }

    const signature = req.get("HePaid-Signature");
    if (!verifyHePaidWebhookSignature(req.body, signature, webhookSecret)) {
      throw new HttpError(400, "Invalid HePaid webhook signature");
    }

    let payload: unknown;
    try {
      payload = JSON.parse(req.body.toString("utf8"));
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new HttpError(400, "Invalid JSON webhook body");
      }
      throw error;
    }

    const envelope = webhookEnvelopeSchema.parse(payload);
    if (
      req.get("HePaid-Event-Id") !== envelope.id ||
      req.get("HePaid-Event-Type") !== envelope.type
    ) {
      throw new HttpError(400, "HePaid webhook headers do not match the body");
    }

    if (envelope.type !== "virtual_account.credited") {
      res.sendStatus(204);
      return;
    }
    if (settings.nodeEnv === "production" && envelope.mode !== "Live") {
      throw new HttpError(400, "Test-mode salary payments are not accepted");
    }

    const event = virtualAccountCreditSchema.parse(envelope);
    const recorded = await service.confirmIncomingPayment({
      providerEventId: event.id,
      eventType: event.type,
      mode: event.mode,
      providerReference: event.data.virtualAccount.reference,
      providerAccountId: event.data.virtualAccount.id,
      providerTransactionId: event.data.transaction.id,
      transactionReference: event.data.transaction.reference,
      transactionStatus: event.data.transaction.status,
      amount: BigInt(event.data.transaction.amount),
      amountPaid: BigInt(event.data.transaction.amountPaid),
      fee: BigInt(event.data.transaction.fee),
      currency: event.data.transaction.currency,
      eventCreatedAt: new Date(event.createdAt),
      paidAt: event.data.transaction.paidAt
        ? new Date(event.data.transaction.paidAt)
        : null,
    });

    if (!executionService) {
      throw new HttpError(503, "Split execution processing is unavailable");
    }
    await executionService.ensureAutomaticForProviderTransaction(
      event.data.transaction.id,
    );

    res.status(200).json({ received: true, duplicate: !recorded });
  };

export const receiveHePaidWebhookController = createHePaidWebhookController(
  salaryAccountService,
  settings.hepaidWebhookSecret,
  splitExecutionService,
);
