import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import type { Request, Response } from "express";
import { test } from "node:test";
import { ZodError } from "zod";
import type { IncomingSalaryAccountPaymentEvent } from "../domain/interfaces.js";
import { createHePaidWebhookController } from "./webhook-controller.js";

const webhookSecret = "hepaid-webhook-test-secret";
const timestamp = Math.floor(Date.now() / 1000);
const payload = {
  id: "event-1",
  type: "virtual_account.credited",
  createdAt: "2026-01-01T00:00:00.000Z",
  mode: "Live",
  data: {
    transaction: {
      id: "provider-transaction-1",
      reference: "salary-payment-reference",
      status: "Succeeded",
      amount: 10_000,
      amountPaid: 9_900,
      fee: 100,
      currency: "NGN",
      paidAt: "2026-01-01T00:00:00.000Z",
    },
    virtualAccount: {
      id: "provider-account-1",
      reference: "salary-account-reference",
      status: "Active",
    },
  },
};
const rawBody = Buffer.from(JSON.stringify(payload));

const signatureFor = (body: Buffer, requestTimestamp: number): string =>
  `t=${requestTimestamp},v1=${createHmac("sha256", webhookSecret)
    .update(`${requestTimestamp}.`)
    .update(body)
    .digest("hex")}`;

const createRequest = (
  body: Buffer,
  headers: Record<string, string>,
): Request =>
  ({
    body,
    get(name: string) {
      return headers[name];
    },
  }) as unknown as Request;

const createResponse = (): {
  response: Response;
  statusCode: number | undefined;
  body: unknown;
} => {
  const result: {
    response: Response;
    statusCode: number | undefined;
    body: unknown;
  } = {
    response: {} as Response,
    statusCode: undefined,
    body: undefined,
  };
  result.response = {
    status(code: number) {
      result.statusCode = code;
      return result.response;
    },
    json(body: unknown) {
      result.body = body;
      return result.response;
    },
    sendStatus(code: number) {
      result.statusCode = code;
      return result.response;
    },
  } as unknown as Response;
  return result;
};

const headersFor = (signature: string): Record<string, string> => ({
  "HePaid-Signature": signature,
  "HePaid-Event-Id": payload.id,
  "HePaid-Event-Type": payload.type,
});

test("rejects salary webhooks with invalid signatures before processing", async () => {
  let processed = false;
  const controller = createHePaidWebhookController(
    {
      async confirmIncomingPayment() {
        processed = true;
        return true;
      },
    },
    webhookSecret,
  );
  const request = createRequest(
    rawBody,
    headersFor(signatureFor(Buffer.from("different body"), timestamp)),
  );
  const { response } = createResponse();

  await assert.rejects(async () => {
    await controller(request, response, () => {});
  }, /Invalid HePaid webhook signature/);
  assert.equal(processed, false);
});

test("confirms only signed successful credits and acknowledges duplicates", async () => {
  let receivedEvent: IncomingSalaryAccountPaymentEvent | undefined;
  const controller = createHePaidWebhookController(
    {
      async confirmIncomingPayment(event) {
        receivedEvent = event;
        return false;
      },
    },
    webhookSecret,
    {
      async ensureAutomaticForProviderTransaction(providerTransactionId) {
        assert.equal(providerTransactionId, "provider-transaction-1");
      },
    },
  );
  const request = createRequest(
    rawBody,
    headersFor(signatureFor(rawBody, timestamp)),
  );
  const result = createResponse();

  await controller(request, result.response, () => {});

  assert.deepEqual(receivedEvent, {
    providerEventId: "event-1",
    eventType: "virtual_account.credited",
    mode: "Live",
    providerReference: "salary-account-reference",
    providerAccountId: "provider-account-1",
    providerTransactionId: "provider-transaction-1",
    transactionReference: "salary-payment-reference",
    transactionStatus: "Succeeded",
    amount: 10_000n,
    amountPaid: 9_900n,
    fee: 100n,
    currency: "NGN",
    eventCreatedAt: new Date("2026-01-01T00:00:00.000Z"),
    paidAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { received: true, duplicate: true });
});

test("does not make pending provider payments available", async () => {
  let processed = false;
  const pendingBody = Buffer.from(
    JSON.stringify({
      ...payload,
      data: {
        ...payload.data,
        transaction: { ...payload.data.transaction, status: "Pending" },
      },
    }),
  );
  const controller = createHePaidWebhookController(
    {
      async confirmIncomingPayment() {
        processed = true;
        return true;
      },
    },
    webhookSecret,
  );

  await assert.rejects(
    async () => {
      await controller(
        createRequest(
          pendingBody,
          headersFor(signatureFor(pendingBody, timestamp)),
        ),
        createResponse().response,
        () => {},
      );
    },
    (error: unknown) => error instanceof ZodError,
  );
  assert.equal(processed, false);
});
