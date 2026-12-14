import assert from "node:assert/strict";
import { test } from "node:test";
import { salaryPaymentHistoryQuerySchema } from "./validation.js";

test("parses salary payment history pagination defaults", () => {
  assert.deepEqual(salaryPaymentHistoryQuerySchema.parse({}), {
    page: 1,
    limit: 50,
  });
  assert.deepEqual(
    salaryPaymentHistoryQuerySchema.parse({ page: "2", limit: "25" }),
    {
      page: 2,
      limit: 25,
    },
  );
});

test("rejects invalid salary payment history pagination", () => {
  assert.throws(() =>
    salaryPaymentHistoryQuerySchema.parse({ page: "0", limit: "101" }),
  );
  assert.throws(() =>
    salaryPaymentHistoryQuerySchema.parse({ unexpected: "value" }),
  );
});
