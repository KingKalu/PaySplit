import { prisma } from "../../../core/prisma.js";
import { AdminService } from "../application/services.js";
import { PrismaAdminRepository } from "../infrastructure/prisma_admin_repository.js";

const adminRepository = new PrismaAdminRepository(prisma);

export const adminService = new AdminService(adminRepository);
