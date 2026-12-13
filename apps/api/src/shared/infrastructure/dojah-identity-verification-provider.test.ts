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
      const path = new URL(input.toString()).pathname;
      if (path === "/api/v1/ml/liveness") {
        return Response.json({ entity: { liveness: { liveness_check: true } } });
      }

      assert.equal(path, "/api/v1/kyc/nin/verify");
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
      const path = new URL(input.toString()).pathname;
      if (path === "/api/v1/ml/liveness") {
        return Response.json({ entity: { liveness: { liveness_check: true } } });
      }

      assert.equal(path, "/api/v1/kyc/bvn/verify");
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
    async (input) => {
      if (new URL(input.toString()).pathname === "/api/v1/ml/liveness") {
        return Response.json({ entity: { liveness: { liveness_check: true } } });
      }

      return Response.json({
        verification_status: "Pending",
        reference_id: "verification-pending",
      });
    },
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
    async (input) => {
      if (new URL(input.toString()).pathname === "/api/v1/ml/liveness") {
        return Response.json({ entity: { liveness: { liveness_check: true } } });
      }

      return new Response(null, { status: 404 });
    },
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
    async (input) => {
      if (new URL(input.toString()).pathname === "/api/v1/ml/liveness") {
        return Response.json({ entity: { liveness: { liveness_check: true } } });
      }

      return Response.json(
        { message: "BVN Not Found" },
        { status: 400, headers: { "x-request-id": "dojah-request-2" } },
      );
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
    async (input) => {
      if (new URL(input.toString()).pathname === "/api/v1/ml/liveness") {
        return Response.json({ entity: { liveness: { liveness_check: true } } });
      }

      return Response.json(
        { message: `Invalid BVN ${identifier}; image ${selfieImage}` },
        { status: 400 },
      );
    },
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

test("verifies an international passport with document, liveness and face checks", async () => {
  const paths: string[] = [];

  await withMockFetch(
    async (input, init) => {
      const path = new URL(input.toString()).pathname;
      paths.push(path);

      if (path === "/api/v1/document/analysis") {
        assert.deepEqual(JSON.parse(String(init?.body)), {
          input_type: "base64",
          imagefrontside: "RE9D",
          document_type: "PASSPORT",
        });
        return Response.json({
          entity: {
            status: { overall_status: 1, document_type: "Yes" },
            document_type: {
              document_name: "United Kingdom Passport",
              document_country_code: "GBR",
            },
            text_data: [
              {
                field_key: "document_number",
                status: 1,
                value: "P1234567",
              },
            ],
          },
        });
      }

      if (path === "/api/v1/ml/liveness") {
        assert.deepEqual(JSON.parse(String(init?.body)), {
          image: "U0VMRklF",
        });
        return Response.json({
          entity: { liveness: { liveness_check: true } },
        });
      }

      if (path === "/api/v1/face/compare/document") {
        assert.deepEqual(JSON.parse(String(init?.body)), {
          face: { image: "U0VMRklF", image_type: "base64" },
          document: { image: "RE9D", image_type: "base64" },
        });
        return Response.json(
          { entity: { selfie: { match: true } } },
          { headers: { "x-request-id": "dojah-face-compare-1" } },
        );
      }

      assert.fail(`Unexpected Dojah endpoint: ${path}`);
    },
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "PASSPORT",
          documentImage: "data:image/jpeg;base64,RE9D",
          selfieImage: "data:image/jpeg;base64,U0VMRklF",
        }),
        {
          status: "VERIFIED",
          failureReason: null,
          providerReference: "dojah-face-compare-1",
          verifiedIdentifier: "P1234567",
        },
      );
      assert.deepEqual(paths, [
        "/api/v1/document/analysis",
        "/api/v1/ml/liveness",
        "/api/v1/face/compare/document",
      ]);
    },
  );
});

test("maps an international driver’s license to Dojah document analysis", async () => {
  await withMockFetch(
    async (input, init) => {
      const path = new URL(input.toString()).pathname;
      if (path === "/api/v1/document/analysis") {
        assert.deepEqual(JSON.parse(String(init?.body)), {
          input_type: "base64",
          imagefrontside: "RE9D",
          document_type: "DRIVING_LICENSE",
        });
        return Response.json({
          entity: {
            status: { overall_status: 1, document_type: "Yes" },
            document_type: { document_name: "Canada Driver’s Licence" },
          },
        });
      }

      if (path === "/api/v1/ml/liveness") {
        return Response.json({
          entity: { liveness: { liveness_check: true } },
        });
      }

      if (path === "/api/v1/face/compare/document") {
        return Response.json({ entity: { selfie: { match: true } } });
      }

      assert.fail(`Unexpected Dojah endpoint: ${path}`);
    },
    async () => {
      const result = await provider.verifyIdentity({
        method: "DRIVING_LICENSE",
        documentImage: "data:image/png;base64,RE9D",
        selfieImage: "data:image/jpeg;base64,U0VMRklF",
      });
      assert.equal(result.status, "VERIFIED");
    },
  );
});

test("rejects an international document when Dojah detects the wrong type", async () => {
  let requestCount = 0;

  await withMockFetch(
    async () => {
      requestCount += 1;
      return Response.json({
        entity: {
          status: { overall_status: 1, document_type: "Yes" },
          document_type: { document_name: "United States Passport" },
        },
      });
    },
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "DRIVING_LICENSE",
          documentImage: "RE9D",
          selfieImage: "U0VMRklF",
        }),
        {
          status: "FAILED",
          failureReason:
            "The uploaded document is invalid or does not match the selected type.",
          providerReference: null,
        },
      );
      assert.equal(requestCount, 1);
    },
  );
});

test("rejects a selfie that does not pass Dojah liveness", async () => {
  const paths: string[] = [];

  await withMockFetch(
    async (input) => {
      const path = new URL(input.toString()).pathname;
      paths.push(path);
      if (path === "/api/v1/document/analysis") {
        return Response.json({
          entity: {
            status: { overall_status: 1, document_type: "Yes" },
            document_type: { document_name: "United Kingdom Passport" },
          },
        });
      }

      return Response.json({
        entity: { liveness: { liveness_check: false } },
      });
    },
    async () => {
      assert.deepEqual(
        await provider.verifyIdentity({
          method: "PASSPORT",
          documentImage: "RE9D",
          selfieImage: "U0VMRklF",
        }),
        {
          status: "FAILED",
          failureReason: "The selfie liveness check did not pass.",
          providerReference: null,
        },
      );
      assert.deepEqual(paths, [
        "/api/v1/document/analysis",
        "/api/v1/ml/liveness",
      ]);
    },
  );
});

test("redacts uploaded identity and selfie images from Dojah errors", async () => {
  const documentImage = "D".repeat(48);
  const selfieImage = "S".repeat(48);

  await withMockFetch(
    async () =>
      Response.json(
        {
          message: `Unable to parse ${documentImage}; selfie ${selfieImage}`,
        },
        { status: 429 },
      ),
    async () => {
      await assert.rejects(
        provider.verifyIdentity({
          method: "PASSPORT",
          documentImage,
          selfieImage,
        }),
        (error: unknown) =>
          error instanceof IdentityVerificationProviderError &&
          !error.message.includes(documentImage) &&
          !error.message.includes(selfieImage) &&
          error.message.includes("[redacted]"),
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
