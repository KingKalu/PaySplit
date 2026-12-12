import type { PrismaClient } from "../../../generated/prisma/client.js";
import type {
  UserProfile,
  UserProfileRepository,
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
  bio: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class PrismaUserProfileRepository implements UserProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByUserId(userId: string): Promise<UserProfile | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: profileSelect,
    });
  }

  updateByUserId(
    userId: string,
    update: UserProfileUpdate,
  ): Promise<UserProfile> {
    return this.prisma.user.update({
      where: { id: userId },
      data: update,
      select: profileSelect,
    });
  }
}
