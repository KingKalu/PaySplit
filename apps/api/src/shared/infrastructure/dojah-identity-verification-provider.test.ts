import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { IdentityVerificationWebhookError } from "../domain/identity-verification-provider.js";
import { DojahIdentityVerificationProvider } from "./dojah-identity-verification-provider.js";

const webhookSecret = "test-webhook-secret";
const provider = new DojahIdentityVerificationProvider(
  "test-app-id",
  "test-api-secret",
  "https://sandbox.dojah.io",
  webhookSecret,
);

const createSignature = (body: Buffer): string =>
  createHmac("sha256", webhookSecret).update(body).digest("hex");

test("parses an authentic successful Dojah KYC webhook", () => {
  const body = Buffer.from(
    JSON.stringify({
      reference_id: "verification-123",
      id_type: "NIN",
      verification_status: "Completed",
      status: true,
      data: {
        government_data: {
          status: true,
          data: { nin: { entity: { nin: "redacted" } } },
        },
      },
    }),
  );

  assert.deepEqual(provider.parseWebhook(body, createSignature(body)), {
    providerReference: "verification-123",
    method: "NIN",
    status: "VERIFIED",
  });
});

test("does not treat a completed but unsuccessful Dojah check as verified", () => {
  const body = Buffer.from(
    JSON.stringify({
      reference_id: "verification-456",
      id_type: "BVN",
      verification_status: "Completed",
      status: true,
      data: {
        government_data: {
          status: false,
          data: { bvn: { entity: {} } },
        },
      },
    }),
  );

  assert.equal(
    provider.parseWebhook(body, createSignature(body)).status,
    "FAILED",
  );
});

test("rejects a Dojah webhook with an invalid signature", () => {
  const body = Buffer.from("{}");

  assert.throws(
    () => provider.parseWebhook(body, "0".repeat(64)),
    (error: unknown) =>
      error instanceof IdentityVerificationWebhookError && error.status === 401,
  );
});

test("keeps an asynchronous Dojah verification pending for webhook completion", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({
      verification_status: "Pending",
      reference_id: "verification-pending",
    });

  try {
    assert.deepEqual(
      await provider.verifyIdentity({
        method: "NIN",
        identifier: "12345678901",
      }),
      {
        status: "PENDING",
        providerReference: "verification-pending",
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
