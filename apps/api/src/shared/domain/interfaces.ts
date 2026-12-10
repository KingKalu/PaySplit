
export interface IAuthProvider {
  signUp(name: string, email: string, password: string): Promise<Response>;

  signIn(email: string, password: string): Promise<Response>;

  signOut(headers: Headers): Promise<Response>;

  getSession(headers: Headers): Promise<Response>;
}


