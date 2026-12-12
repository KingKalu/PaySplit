import type { IAuthProvider } from "../../../shared/domain/interfaces.js";
import type { AuthRepository } from "../domain/interfaces.js";
import type { Session } from "../domain/entities.js";
import type { LoginCommand, SignUpCommand } from "./commands.js";

export class AuthService {
  constructor(
    readonly provider: IAuthProvider,
    private readonly repository: AuthRepository,
  ) {}

  login(command: LoginCommand): Promise<Response> {
    return this.provider.signIn(command.email, command.password);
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

  verifyEmail(token: string, callbackURL?: string): Promise<Response> {
    return this.provider.verifyEmail(token, callbackURL);
  }

  createSession(session: Session): Promise<Session> {
    return this.repository.createSession(session);
  }
}
