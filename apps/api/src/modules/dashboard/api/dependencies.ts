import { prisma } from "../../../core/prisma.js";
import { DashboardService } from "../application/services.js";
import { PrismaDashboardRepository } from "../infrastructure/prisma_dashboard_repository.js";

export const dashboardService = new DashboardService(
  new PrismaDashboardRepository(prisma),
);
