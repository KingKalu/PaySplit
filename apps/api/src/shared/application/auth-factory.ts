import { AuthService } from "../../modules/auth/application/services.js";
import type { AuthRepository } from "../../modules/auth/domain/interfaces.js";
import { settings } from "../../core/settings.js";
import type { IAuthProvider } from "../domain/interfaces.js";

export type AuthProviderFactory = () => IAuthProvider;
export type AuthProviderFactories = Readonly<
  Record<string, AuthProviderFactory>
>;

export const createAuthProvider = (
  providers: AuthProviderFactories,
  providerName = settings.authProvider,
): IAuthProvider => {
  if (!providerName) {
    throw new Error("AUTH_PROVIDER must be set");
  }

  const createProvider = providers[providerName];

  if (!createProvider) {
    throw new Error(`Unsupported auth provider: ${providerName}`);
  }

  return createProvider();
};

export const createAuthService = (
  provider: IAuthProvider,
  repository: AuthRepository,
): AuthService => new AuthService(provider, repository);