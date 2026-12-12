import assert from "node:assert/strict";
import { test } from "node:test";
import { IdentityVerificationProviderError } from "../domain/identity-verification-provider.js";
import { DojahIdentityVerificationProvider } from "./dojah-identity-verification-provider.js";

const provider = new DojahIdentityVerificationProvider(
  "test-app-id",
  "test-api-secret",
  "https://sandbox.dojah.io",
);

const withMockFetch = async (
  mockedFetch: typeof fetch,
  run: () => Promise<void>,
): Promise<void> => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockedFetch;

  try {
    await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
};

test("sends a selfie to the Dojah NIN endpoint and accepts a face match", async () => {
  await withMockFetch(
    async (input, init) => {
      assert.equal(
        new URL(input.toString()).pathname,
        "/api/v1/kyc/nin/verify",
      );
      assert.equal(init?.method, "POST");
      assert.deepEqual(JSON.parse(String(init?.body)), {
        nin: "12345678901",
        selfie_image: "Zm9v",
      });

      return Response.json(
        {
          entity: {
            selfie_verification: { match: true, confidence_value: 98.4 },
          },
        },
        { headers: { "x-request-id": "dojah-request-1" } },
      );
    },
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "NIN",
          identifier: "12345678901",
          selfieImage: "data:image/jpeg;base64,Zm9v",
        }),
        {
          status: "VERIFIED",
          failureReason: null,
          providerReference: "dojah-request-1",
        },
      );
    },
  );
});

test("fails identity verification when the selfie does not match", async () => {
  await withMockFetch(
    async (input, init) => {
      assert.equal(
        new URL(input.toString()).pathname,
        "/api/v1/kyc/bvn/verify",
      );
      assert.deepEqual(JSON.parse(String(init?.body)), {
        bvn: "12345678901",
        selfie_image: "Zm9v",
      });

      return Response.json({
        entity: {
          selfie_verification: { match: false, confidence_value: 22.1 },
        },
      });
    },
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "BVN",
          identifier: "12345678901",
          selfieImage: "Zm9v",
        }),
        {
          status: "FAILED",
          failureReason: "The selfie did not match the BVN identity photo.",
          providerReference: null,
        },
      );
    },
  );
});

test("keeps an asynchronous Dojah verification pending for webhook completion", async () => {
  await withMockFetch(
    async () =>
      Response.json({
        verification_status: "Pending",
        reference_id: "verification-pending",
      }),
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "NIN",
          identifier: "12345678901",
          selfieImage: "Zm9v",
        }),
        {
          status: "PENDING",
          failureReason: null,
          providerReference: "verification-pending",
        },
      );
    },
  );
});

test("provides a reason when Dojah cannot find the requested identity", async () => {
  await withMockFetch(
    async () => new Response(null, { status: 404 }),
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "NIN",
          identifier: "12345678901",
          selfieImage: "Zm9v",
        }),
        {
          status: "FAILED",
          failureReason: "No matching NIN record was found.",
          providerReference: null,
        },
      );
    },
  );
});

test("treats a Dojah 400 not-found response as a failed verification", async () => {
  await withMockFetch(
    async () =>
      Response.json(
        { message: "BVN Not Found" },
        { status: 400, headers: { "x-request-id": "dojah-request-2" } },
      ),
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "BVN",
          identifier: "12345678901",
          selfieImage: "Zm9v",
        }),
        {
          status: "FAILED",
          failureReason: "No matching BVN record was found.",
          providerReference: "dojah-request-2",
        },
      );
    },
  );
});

test("includes a sanitized provider message for rejected requests", async () => {
  const identifier = "12345678901";
  const selfieImage = "A".repeat(48);

  await withMockFetch(
    async () =>
      Response.json(
        { message: `Invalid BVN ${identifier}; image ${selfieImage}` },
        { status: 400 },
      ),
    async () => {
      await assert.rejects(
        provider.verifyIdentity({
          method: "BVN",
          identifier,
          selfieImage,
        }),
        (error: unknown) =>
          error instanceof IdentityVerificationProviderError &&
          error.message.includes("HTTP 400") &&
          error.message.includes("Invalid BVN [redacted]") &&
          !error.message.includes(identifier) &&
          !error.message.includes(selfieImage),
      );
    },
  );
});

test("logs a safe network error code when the Dojah request cannot connect", async () => {
  await withMockFetch(
    async () => {
      const cause = Object.assign(new Error("network detail"), {
        code: "ECONNRESET",
      });
      throw new TypeError("fetch failed", { cause });
    },
    async () => {
      await assert.rejects(
        provider.verifyIdentity({
          method: "NIN",
          identifier: "12345678901",
          selfieImage: "Zm9v",
        }),
        (error: unknown) =>
          error instanceof IdentityVerificationProviderError &&
          error.message.includes("ECONNRESET") &&
          !error.message.includes("network detail"),
      );
    },
  );
});
