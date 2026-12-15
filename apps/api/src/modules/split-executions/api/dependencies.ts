import { prisma } from "../../../core/prisma.js";
import { HePaidPaymentProvider } from "../../../shared/infrastructure/hepaid-payment-provider.js";
import { SplitExecutionService } from "../application/services.js";
import { PrismaSplitExecutionRepository } from "../infrastructure/prisma_split_execution_repository.js";
import { notificationService } from "../../notifications/api/dependencies.js";

const splitExecutionRepository = new PrismaSplitExecutionRepository(prisma);
const paymentProvider = new HePaidPaymentProvider();

export const splitExecutionService = new SplitExecutionService(
  splitExecutionRepository,
  paymentProvider,
  notificationService,
);
