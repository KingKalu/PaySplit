import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { test } from "node:test";
import { HttpError } from "../../../core/http/error-handler.js";
import type { KycRepository, KycVerification } from "../domain/interfaces.js";
import { createFinancialEligibilityMiddleware } from "./financial-eligibility-middleware.js";

const user = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  emailVerified: true,
  role: "CUSTOMER" as const,
};

const verification = (status: KycVerification["status"]): KycVerification => ({
  id: "verification-1",
  userId: user.id,
  method: "BVN",
  status,
  failureReason: null,
  provider: "mock",
  providerReference: null,
  identifierLast4: null,
  identifierFingerprint: null,
  verifiedAt: status === "VERIFIED" ? new Date() : null,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const runMiddleware = async (
  requestUser: typeof user | undefined,
  repository: Pick<KycRepository, "findLatestByUserId">,
) => {
  let nextError: unknown;
  let passed = false;
  const middleware = createFinancialEligibilityMiddleware(repository);
  const request = { user: requestUser } as Request;
  const next: NextFunction = (error) => {
    if (error) {
      nextError = error;
    } else {
      passed = true;
    }
  };

  await middleware(request, {} as Response, next);
  return { nextError, passed };
};

test("allows users with verified email and latest verified KYC", async () => {
  const repository = {
    findLatestByUserId: async () => verification("VERIFIED"),
  };

  assert.deepEqual(await runMiddleware(user, repository), {
    nextError: undefined,
    passed: true,
  });
});

test("requires authentication", async () => {
  const repository = {
    findLatestByUserId: async () => null,
  };

  const result = await runMiddleware(undefined, repository);
  assert.equal(result.passed, false);
  assert.ok(result.nextError instanceof HttpError);
  assert.equal((result.nextError as HttpError).status, 401);
});

test("blocks users whose email is not verified without querying KYC", async () => {
  let lookupCalled = false;
  const repository = {
    findLatestByUserId: async () => {
      lookupCalled = true;
      return verification("VERIFIED");
    },
  };

  const result = await runMiddleware(
    { ...user, emailVerified: false },
    repository,
  );
  assert.equal(lookupCalled, false);
  assert.equal(result.passed, false);
  assert.ok(result.nextError instanceof HttpError);
  assert.equal((result.nextError as HttpError).status, 403);
  assert.match((result.nextError as HttpError).message, /Email verification/);
});

test("blocks users without a latest verified KYC result", async () => {
  for (const latest of [
    null,
    verification("PENDING"),
    verification("FAILED"),
  ]) {
    const repository = {
      findLatestByUserId: async () => latest,
    };

    const result = await runMiddleware(user, repository);
    assert.equal(result.passed, false);
    assert.ok(result.nextError instanceof HttpError);
    assert.equal((result.nextError as HttpError).status, 403);
    assert.match((result.nextError as HttpError).message, /KYC verification/);
  }
});

test("forwards KYC repository errors to the error handler", async () => {
  const repository = {
    findLatestByUserId: async () => {
      throw new Error("database unavailable");
    },
  };

  const result = await runMiddleware(user, repository);
  assert.equal(result.passed, false);
  assert.ok(result.nextError instanceof Error);
  assert.equal((result.nextError as Error).message, "database unavailable");
});
