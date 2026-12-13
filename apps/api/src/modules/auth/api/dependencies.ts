import {
  createAuthProvider,
  createAuthService,
  type AuthProviderFactories,
} from "../../../shared/application/auth-factory.js";
import {
  createEmailProvider,
  type EmailProviderFactories,
} from "../../../shared/application/email-provider-factory.js";
import { BetterAuthProvider } from "../../../shared/infrastructure/better-auth.js";
import { settings } from "../../../core/settings.js";
import { ResendEmailProvider } from "../../../shared/infrastructure/resend-email-provider.js";
import { BrevoEmailProvider } from "../../../shared/infrastructure/brevo-email-provider.js";
import { ZeptoMailSmtpEmailProvider } from "../../../shared/infrastructure/zeptomail-smtp-email-provider.js";
import { prisma } from "../../../core/prisma.js";
import { PrismaAuthRepository } from "../infrastructure/prisma_auth_repository.js";

const emailProviders: EmailProviderFactories = {
  resend: () =>
    new ResendEmailProvider({
      apiKey: settings.resendApiKey,
      from: settings.emailFrom,
    }),
  brevo: () =>
    new BrevoEmailProvider({
      apiKey: settings.brevoApiKey,
      from: settings.emailFrom,
    }),
  zeptomail: () =>
    new ZeptoMailSmtpEmailProvider({
      host: settings.smtpHost,
      port: settings.smtpPort,
      user: settings.smtpUser,
      password: settings.smtpPassword,
      from: settings.emailFrom,
    }),
};

const emailProvider = createEmailProvider(emailProviders);

const providers: AuthProviderFactories = {
  "better-auth": () => new BetterAuthProvider(emailProvider),
};

export const authProvider = createAuthProvider(providers);
export const authRepository = new PrismaAuthRepository(prisma);

export const authService = createAuthService(authProvider, authRepository);
