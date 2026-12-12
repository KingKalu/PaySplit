import assert from "node:assert/strict";
import { test } from "node:test";
import { getNextExpectedSalaryDate } from "./expected-salary-date.js";

test("returns null when the user has not set an expected salary day", () => {
  assert.equal(
    getNextExpectedSalaryDate(null, new Date("2026-01-15T12:00:00.000Z")),
    null,
  );
});

test("uses the current month when the expected day is today or upcoming", () => {
  assert.equal(
    getNextExpectedSalaryDate(15, new Date("2026-01-15T12:00:00.000Z")),
    "2026-01-15",
  );
  assert.equal(
    getNextExpectedSalaryDate(20, new Date("2026-01-15T12:00:00.000Z")),
    "2026-01-20",
  );
});

test("uses the next month when the expected day has passed", () => {
  assert.equal(
    getNextExpectedSalaryDate(10, new Date("2026-01-15T12:00:00.000Z")),
    "2026-02-10",
  );
});

test("clamps days beyond the month end, including leap years", () => {
  assert.equal(
    getNextExpectedSalaryDate(31, new Date("2026-02-01T12:00:00.000Z")),
    "2026-02-28",
  );
  assert.equal(
    getNextExpectedSalaryDate(31, new Date("2024-02-01T12:00:00.000Z")),
    "2024-02-29",
  );
  assert.equal(
    getNextExpectedSalaryDate(30, new Date("2026-01-31T12:00:00.000Z")),
    "2026-02-28",
  );
});

test("rolls over to the next year", () => {
  assert.equal(
    getNextExpectedSalaryDate(1, new Date("2026-12-31T12:00:00.000Z")),
    "2027-01-01",
  );
});

test("rejects invalid expected days and dates", () => {
  assert.throws(() => getNextExpectedSalaryDate(0), RangeError);
  assert.throws(() => getNextExpectedSalaryDate(32), RangeError);
  assert.throws(
    () => getNextExpectedSalaryDate(10, new Date(Number.NaN)),
    RangeError,
  );
});
