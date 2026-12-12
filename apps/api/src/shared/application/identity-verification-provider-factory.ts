import { settings } from "../../core/settings.js";
import type { IIdentityVerificationProvider } from "../domain/identity-verification-provider.js";

export type IdentityVerificationProviderFactory =
  () => IIdentityVerificationProvider;
export type IdentityVerificationProviderFactories = Readonly<
  Record<string, IdentityVerificationProviderFactory>
>;

export const createIdentityVerificationProvider = (
  providers: IdentityVerificationProviderFactories,
  providerName = settings.kycProvider,
): IIdentityVerificationProvider => {
  if (!providerName) {
    throw new Error("KYC_PROVIDER must be set");
  }

  const createProvider = providers[providerName];

  if (!createProvider) {
    throw new Error(`Unsupported KYC provider: ${providerName}`);
  }

  return createProvider();
};
