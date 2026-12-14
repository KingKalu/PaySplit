export type AuthUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: "CUSTOMER" | "ADMIN";
  image?: string | null;
  phoneNumber?: string | null;
};

export type SignInInput = {
  email: string;
  password: string;
  rememberMe?: boolean;
};

export type SignUpInput = SignInInput & {
  firstName: string;
  lastName: string;
};
