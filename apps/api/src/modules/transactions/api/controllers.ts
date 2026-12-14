import type { RequestHandler } from "express";
import { HttpError } from "../../../core/http/error-handler.js";
import { transactionService } from "./dependencies.js";
import {
  transactionHistoryQuerySchema,
  transactionIdSchema,
} from "./validation.js";
import {
  generateReceiptPdf,
  generateStatementCsv,
  generateStatementPdf,
} from "../application/document-generators.js";

const getAuthenticatedUserId = (userId?: string): string => {
  if (!userId) {
    throw new HttpError(401, "Authentication required");
  }

  return userId;
};

const getTransactionId = (value: string | string[]): string =>
  transactionIdSchema.parse(value);

export const listTransactionsController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const filters = transactionHistoryQuerySchema.parse(req.query);

  res.json(await transactionService.list(userId, filters));
};

export const getTransactionController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const transactionId = getTransactionId(req.params.id);
  const transaction = await transactionService.get(userId, transactionId);

  res.json({ transaction });
};

export const getReceiptPdfController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const transactionId = getTransactionId(req.params.id);
  const receipt = await transactionService.getReceipt(userId, transactionId);
  const pdf = await generateReceiptPdf(receipt);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="receipt-${receipt.reference}.pdf"`,
  );
  res.send(pdf);
};

const getStatementRows = async (
  userId: string,
  query: Record<string, unknown>,
) => {
  const filters = transactionHistoryQuerySchema.parse({
    ...query,
    page: 1,
    limit: 100,
  });
  const rows = [];
  for (let page = 1; page <= 1_000_000; page += 1) {
    const history = await transactionService.list(userId, { ...filters, page });
    rows.push(...history.transactions);
    if (page >= history.totalPages) break;
  }
  return rows;
};

export const getStatementCsvController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const rows = await getStatementRows(userId, req.query);
  const csv = generateStatementCsv(rows);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="statement.csv"');
  res.send(csv);
};

export const getStatementPdfController: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req.user?.id);
  const rows = await getStatementRows(userId, req.query);
  const pdf = await generateStatementPdf(rows);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", 'attachment; filename="statement.pdf"');
  res.send(pdf);
};
