export interface IAuthProvider {
  signUp(name: string, email: string, password: string): Promise<Response>;

  signIn(
    email: string,
    password: string,
    rememberMe?: boolean,
  ): Promise<Response>;

  signOut(headers: Headers): Promise<Response>;

  getSession(headers: Headers): Promise<Response>;

  requestPasswordReset(email: string, redirectTo: string): Promise<Response>;

  resetPassword(token: string, newPassword: string): Promise<Response>;

  changePassword(
    headers: Headers,
    currentPassword: string,
    newPassword: string,
  ): Promise<Response>;

  sendVerificationEmail(email: string, callbackURL?: string): Promise<Response>;

  verifyEmail(email: string, otp: string): Promise<Response>;
}
