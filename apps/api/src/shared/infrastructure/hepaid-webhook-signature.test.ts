import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { verifyHePaidWebhookSignature } from "./hepaid-webhook-signature.js";

const secret = "whsec-test-secret";
const timestamp = 1_798_000_000;
const body = Buffer.from('{"id":"event-1","type":"ping"}');

const makeSignature = (
  rawBody = body,
  requestTimestamp = timestamp,
): string => {
  const signature = createHmac("sha256", secret)
    .update(`${requestTimestamp}.`)
    .update(rawBody)
    .digest("hex");
  return `t=${requestTimestamp},v1=${signature}`;
};

test("verifies signatures against the exact raw body", () => {
  assert.equal(
    verifyHePaidWebhookSignature(
      body,
      makeSignature(),
      secret,
      new Date(timestamp * 1000),
    ),
    true,
  );
  assert.equal(
    verifyHePaidWebhookSignature(
      Buffer.from('{"type":"ping","id":"event-1"}'),
      makeSignature(),
      secret,
      new Date(timestamp * 1000),
    ),
    false,
  );
});

test("rejects malformed, duplicated, and stale signatures", () => {
  assert.equal(verifyHePaidWebhookSignature(body, undefined, secret), false);
  assert.equal(
    verifyHePaidWebhookSignature(
      body,
      `${makeSignature()},t=${timestamp}`,
      secret,
      new Date(timestamp * 1000),
    ),
    false,
  );
  assert.equal(
    verifyHePaidWebhookSignature(
      body,
      makeSignature(),
      secret,
      new Date((timestamp + 301) * 1000),
    ),
    false,
  );
});

test("accepts a signature at the timestamp tolerance boundary", () => {
  assert.equal(
    verifyHePaidWebhookSignature(
      body,
      makeSignature(),
      secret,
      new Date((timestamp + 300) * 1000),
    ),
    true,
  );
});
