import type { PrismaClient } from "../../../generated/prisma/client.js";
import { Session } from "../domain/entities.js";
import type { AuthRepository } from "../domain/interfaces.js";

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createSession(session: Session): Promise<Session> {
    const savedSession = await this.prisma.session.create({
      data: {
        id: session.id,
        userId: session.userId,
        token: session.token,
        expiresAt: session.expiresAt,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      },
    });

    return new Session(
      savedSession.id,
      savedSession.userId,
      savedSession.token,
      savedSession.expiresAt,
      savedSession.createdAt,
      savedSession.updatedAt,
      savedSession.ipAddress,
      savedSession.userAgent,
    );
  }
}