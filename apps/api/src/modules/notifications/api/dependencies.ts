import { prisma } from "../../../core/prisma.js";
import { settings } from "../../../core/settings.js";
import { createEmailProvider, type EmailProviderFactories } from "../../../shared/application/email-provider-factory.js";
import { BrevoEmailProvider } from "../../../shared/infrastructure/brevo-email-provider.js";
import { ResendEmailProvider } from "../../../shared/infrastructure/resend-email-provider.js";
import { ZeptoMailSmtpEmailProvider } from "../../../shared/infrastructure/zeptomail-smtp-email-provider.js";
import { NotificationService } from "../application/services.js";

const emailProviders: EmailProviderFactories = {
  resend: () => new ResendEmailProvider({ apiKey: settings.resendApiKey, from: settings.emailFrom }),
  brevo: () => new BrevoEmailProvider({ apiKey: settings.brevoApiKey, from: settings.emailFrom }),
  zeptomail: () => new ZeptoMailSmtpEmailProvider({
    host: settings.smtpHost,
    port: settings.smtpPort,
    user: settings.smtpUser,
    password: settings.smtpPassword,
    from: settings.emailFrom,
  }),
};

export const notificationService = new NotificationService(
  prisma,
  createEmailProvider(emailProviders),
);
