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

  async getReceipt(
    userId: string,
    transactionId: string,
  ): Promise<{
    reference: string;
    type: string;
    status: string;
    amount: string | null;
    currency: string;
    description: string | null;
    sources: Array<{ type: string; name: string }>;
    destinations: Array<{ type: string; name: string }>;
    createdAt: Date;
    postedAt: Date | null;
  }> {
    const transaction = await this.get(userId, transactionId);
    if (transaction.status !== "POSTED") {
      throw new HttpError(
        409,
        "A receipt is available only for posted transactions",
      );
    }
    return {
      reference: transaction.reference,
      type: transaction.type,
      status: transaction.status,
      amount: transaction.amount,
      currency: transaction.currency,
      description: transaction.description,
      sources: transaction.sources.map(({ type, name }) => ({ type, name })),
      destinations: transaction.destinations.map(({ type, name }) => ({
        type,
        name,
      })),
      createdAt: transaction.createdAt,
      postedAt: transaction.postedAt,
    };
  }
}
