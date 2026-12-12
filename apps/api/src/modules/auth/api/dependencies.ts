import {
  createAuthProvider,
  createAuthService,
  type AuthProviderFactories,
} from "../../../shared/application/auth-factory.js";
import { BetterAuthProvider } from "../../../shared/infrastructure/better-auth.js";
import { prisma } from "../../../core/prisma.js";
import { PrismaAuthRepository } from "../infrastructure/prisma_auth_repository.js";

const providers: AuthProviderFactories = {
  "better-auth": () => new BetterAuthProvider(),
};

export const authProvider = createAuthProvider(providers);
export const authRepository = new PrismaAuthRepository(prisma);

export const authService = createAuthService(authProvider, authRepository);
