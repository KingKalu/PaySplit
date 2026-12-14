import assert from "node:assert/strict";
import test from "node:test";
import {
  getAdminVerificationStatus,
  maskAccountNumber,
} from "./policy.js";

test("admin verification uses the latest persisted state or unverified fallback", () => {
  assert.equal(getAdminVerificationStatus(undefined), "UNVERIFIED");
  assert.equal(getAdminVerificationStatus("PENDING"), "PENDING");
  assert.equal(getAdminVerificationStatus("FAILED"), "FAILED");
  assert.equal(getAdminVerificationStatus("VERIFIED"), "VERIFIED");
});

test("admin account details never expose more than the last four digits", () => {
  assert.equal(maskAccountNumber("0123456789"), "****6789");
  assert.equal(maskAccountNumber("1234"), "****");
  assert.equal(maskAccountNumber("12"), "****");
});
