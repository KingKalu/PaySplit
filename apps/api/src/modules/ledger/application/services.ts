import type {
  LedgerRepository,
  LedgerTransactionRecord,
} from "../domain/interfaces.js";
import { validateLedgerTransaction } from "../domain/policy.js";
import type { CreateLedgerTransaction } from "../domain/interfaces.js";

export class LedgerService {
  constructor(private readonly ledgerRepository: LedgerRepository) {}

  async record(
    transaction: CreateLedgerTransaction,
  ): Promise<LedgerTransactionRecord> {
    validateLedgerTransaction(transaction);
    return this.ledgerRepository.create(transaction);
  }

  postPendingTransaction(
    reference: string,
  ): Promise<LedgerTransactionRecord | null> {
    return this.ledgerRepository.postPendingTransaction(reference);
  }
}
