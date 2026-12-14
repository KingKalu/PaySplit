import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { test } from "node:test";
import { HttpError } from "./error-handler.js";
import { authorizeRoles } from "./authorization.js";

const user = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  emailVerified: true,
};

const runAuthorization = async (role: "CUSTOMER" | "ADMIN" | undefined) => {
  let passed = false;
  let nextError: unknown;
  const middleware = authorizeRoles("ADMIN");
  const request = {
    user: role ? { ...user, role } : undefined,
  } as Request;
  const next: NextFunction = (error) => {
    if (error) nextError = error;
    else passed = true;
  };

  await middleware(request, {} as Response, next);
  return { passed, nextError };
};

test("admin authorization rejects unauthenticated requests", async () => {
  const result = await runAuthorization(undefined);
  assert.equal(result.passed, false);
  assert.ok(result.nextError instanceof HttpError);
  assert.equal(result.nextError.status, 401);
});

test("admin authorization rejects customer roles", async () => {
  const result = await runAuthorization("CUSTOMER");
  assert.equal(result.passed, false);
  assert.ok(result.nextError instanceof HttpError);
  assert.equal(result.nextError.status, 403);
});

test("admin authorization permits administrator roles", async () => {
  assert.deepEqual(await runAuthorization("ADMIN"), {
    passed: true,
    nextError: undefined,
  });
});
