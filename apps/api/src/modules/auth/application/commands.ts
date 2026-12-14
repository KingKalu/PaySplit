export interface LoginCommand {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface SignUpCommand {
  name: string;
  email: string;
  password: string;
}
