import { createHmac, timingSafeEqual } from "node:crypto";

const SIGNATURE_TOLERANCE_SECONDS = 300;

export const verifyHePaidWebhookSignature = (
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
  now = new Date(),
): boolean => {
  if (!signatureHeader || !secret || Number.isNaN(now.getTime())) {
    return false;
  }

  const values = new Map<string, string>();
  for (const part of signatureHeader.split(",")) {
    const separator = part.indexOf("=");
    if (separator <= 0) {
      return false;
    }

    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (!key || !value || values.has(key)) {
      return false;
    }
    values.set(key, value);
  }

  const timestamp = values.get("t");
  const signature = values.get("v1");
  if (
    values.size !== 2 ||
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    !signature ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  const timestampSeconds = Number(timestamp);
  if (
    !Number.isSafeInteger(timestampSeconds) ||
    Math.abs(now.getTime() / 1000 - timestampSeconds) >
      SIGNATURE_TOLERANCE_SECONDS
  ) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();
  const received = Buffer.from(signature, "hex");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
};
