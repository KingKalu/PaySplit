import type {
  CreateLedgerTransaction,
  LedgerRepository,
  LedgerTransactionDraft,
  LedgerTransactionRecord,
} from "../domain/interfaces.js";
import { validateLedgerTransaction } from "../domain/policy.js";
import { generateTransactionReference } from "../../../shared/domain/transaction-reference.js";

export class LedgerService {
  constructor(private readonly ledgerRepository: LedgerRepository) {}

  async record(
    transaction: CreateLedgerTransaction,
  ): Promise<LedgerTransactionRecord> {
    const draft: LedgerTransactionDraft = {
      ...transaction,
      reference: transaction.reference ?? generateTransactionReference(),
    };
    validateLedgerTransaction(draft);
    return this.ledgerRepository.create(draft);
  }

  postPendingTransaction(
    reference: string,
  ): Promise<LedgerTransactionRecord | null> {
    return this.ledgerRepository.postPendingTransaction(reference);
  }
}
