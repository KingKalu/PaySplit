import type { IAuthProvider } from "../../../shared/domain/interfaces.js";
import type { AuthRepository } from "../domain/interfaces.js";
import { Session } from "../domain/entities.js";
import type { LoginCommand, SignUpCommand } from "./commands.js";

export class AuthService {
  constructor(
    readonly provider: IAuthProvider,
    private readonly repository: AuthRepository,
  ) {}

  login(command: LoginCommand): Promise<Response> {
    return this.provider.signIn(
      command.email,
      command.password,
      command.rememberMe,
    );
  }

  signUp(command: SignUpCommand): Promise<Response> {
    return this.provider.signUp(command.name, command.email, command.password);
  }

  logout(headers: Headers): Promise<Response> {
    return this.provider.signOut(headers);
  }

  resendVerificationEmail(
    email: string,
    callbackURL?: string,
  ): Promise<Response> {
    return this.provider.sendVerificationEmail(email, callbackURL);
  }

  verifyEmail(email: string, otp: string): Promise<Response> {
    return this.provider.verifyEmail(email, otp);
  }

  requestPasswordReset(email: string, redirectTo: string): Promise<Response> {
    return this.provider.requestPasswordReset(email, redirectTo);
  }

  resetPassword(token: string, newPassword: string): Promise<Response> {
    return this.provider.resetPassword(token, newPassword);
  }

  changePassword(
    headers: Headers,
    currentPassword: string,
    newPassword: string,
  ): Promise<Response> {
    return this.provider.changePassword(headers, currentPassword, newPassword);
  }

  createSession(session: Session): Promise<Session> {
    return this.repository.createSession(session);
  }
}
