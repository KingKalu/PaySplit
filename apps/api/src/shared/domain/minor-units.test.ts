import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMinorUnits } from "./minor-units.js";

test("formats positive and negative minor-unit values as two-decimal amounts", () => {
  assert.equal(formatMinorUnits(100050n), "1000.50");
  assert.equal(formatMinorUnits(5n), "0.05");
  assert.equal(formatMinorUnits(-250n), "-2.50");
});
