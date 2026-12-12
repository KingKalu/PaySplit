import { settings } from "../../core/settings.js";
import type { IEmailProvider } from "../domain/email-provider.js";

export type EmailProviderFactory = () => IEmailProvider;
export type EmailProviderFactories = Readonly<
  Record<string, EmailProviderFactory>
>;

export const createEmailProvider = (
  providers: EmailProviderFactories,
  providerName = settings.emailProvider,
): IEmailProvider => {
  if (!providerName) {
    throw new Error("EMAIL_PROVIDER must be set");
  }

  const createProvider = providers[providerName];
  if (!createProvider) {
    throw new Error(`Unsupported email provider: ${providerName}`);
  }

  return createProvider();
};
