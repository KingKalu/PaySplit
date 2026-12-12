import { randomUUID } from "node:crypto";

export const generateTransactionReference = (): string =>
  `txn_${randomUUID().replaceAll("-", "")}`;
