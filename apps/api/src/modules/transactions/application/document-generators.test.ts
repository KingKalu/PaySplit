import assert from "node:assert/strict";
import test from "node:test";
import {
  generateReceiptPdf,
  generateStatementCsv,
  generateStatementPdf,
} from "./document-generators.js";

test("statement CSV escapes delimiters and quotes", () => {
  const csv = generateStatementCsv([
    {
      reference: "ref-1",
      type: "SALARY_RECEIPT",
      status: "POSTED",
      description: 'Payroll, "December"',
      currency: "NGN",
      amount: "100.00",
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
    },
  ]);
  assert.match(csv, /"Payroll, ""December"""/);
  assert.match(csv, /NGN,100\.00/);
});

test("receipt and statement PDFs are generated as PDF documents", async () => {
  const receipt = await generateReceiptPdf({
    reference: "receipt-1",
    type: "SALARY_RECEIPT",
    status: "POSTED",
    description: "Salary receipt",
    currency: "NGN",
    amount: "100.00",
    sources: [],
    destinations: [{ type: "SALARY_ACCOUNT", name: "Salary account" }],
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    postedAt: new Date("2026-12-01T10:01:00.000Z"),
  });
  const statement = await generateStatementPdf([]);

  assert.equal(receipt.subarray(0, 4).toString(), "%PDF");
  assert.equal(statement.subarray(0, 4).toString(), "%PDF");
});
