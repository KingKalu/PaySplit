import assert from "node:assert/strict";
import { test } from "node:test";
import { maskBeneficiaryAccountNumber } from "./policy.js";

test("masks all but the last four account-number digits", () => {
  assert.equal(maskBeneficiaryAccountNumber("0123456789"), "******6789");
  assert.equal(maskBeneficiaryAccountNumber("1234"), "****");
  assert.equal(maskBeneficiaryAccountNumber("123"), "***");
});
