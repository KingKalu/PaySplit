import { prisma } from "../../../core/prisma.js";
import { PrismaLedgerRepository } from "../infrastructure/prisma_ledger_repository.js";
import { LedgerService } from "./services.js";

const ledgerRepository = new PrismaLedgerRepository(prisma);

export const ledgerService = new LedgerService(ledgerRepository);
