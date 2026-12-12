import { prisma } from "../../../core/prisma.js";
import { TransactionService } from "../application/services.js";
import { PrismaTransactionRepository } from "../infrastructure/prisma_transaction_repository.js";

const transactionRepository = new PrismaTransactionRepository(prisma);

export const transactionService = new TransactionService(transactionRepository);
