import type { PrismaClient } from "../../../generated/prisma/client.js";
import type {
  UserProfileRepository,
  UserProfileRecord,
  UserProfileUpdate,
} from "../domain/interfaces.js";

const profileSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  phoneNumber: true,
  image: true,
  country: true,
  expectedSalaryDay: true,
  salaryEmployer: true,
  monthlySalaryAmount: true,
  bio: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class PrismaUserProfileRepository implements UserProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByUserId(userId: string): Promise<UserProfileRecord | null> {
    const profile = await this.prisma.user.findUnique({
      where: { id: userId },
      select: profileSelect,
    });

    return profile
      ? {
          ...profile,
          monthlySalaryAmount: profile.monthlySalaryAmount?.toString() ?? null,
        }
      : null;
  }

  async updateByUserId(
    userId: string,
    update: UserProfileUpdate,
  ): Promise<UserProfileRecord> {
    const profile = await this.prisma.user.update({
      where: { id: userId },
      data: update,
      select: profileSelect,
    });

    return {
      ...profile,
      monthlySalaryAmount: profile.monthlySalaryAmount?.toString() ?? null,
    };
  }
}
