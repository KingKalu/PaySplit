import { HttpError } from "../../../core/http/error-handler.js";
import type {
  Transaction,
  TransactionFilters,
  TransactionHistory,
  TransactionRepository,
} from "../domain/interfaces.js";

export class TransactionService {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  list(
    userId: string,
    filters: TransactionFilters,
  ): Promise<TransactionHistory> {
    return this.transactionRepository.findHistory(userId, filters);
  }

  async get(userId: string, transactionId: string): Promise<Transaction> {
    const transaction = await this.transactionRepository.findById(
      userId,
      transactionId,
    );
    if (!transaction) {
      throw new HttpError(404, "Transaction not found");
    }

    return transaction;
  }
}
