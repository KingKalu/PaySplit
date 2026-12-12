import { prisma } from "../../../core/prisma.js";
import { UserProfileService } from "../application/services.js";
import { PrismaUserProfileRepository } from "../infrastructure/prisma_user_profile_repository.js";

const userProfileRepository = new PrismaUserProfileRepository(prisma);

export const userProfileService = new UserProfileService(userProfileRepository);
