import { prisma } from "../../../core/prisma.js";
import { WalletService } from "../application/services.js";
import { PrismaWalletRepository } from "../infrastructure/prisma_wallet_repository.js";

const walletRepository = new PrismaWalletRepository(prisma);

export const walletService = new WalletService(walletRepository);
