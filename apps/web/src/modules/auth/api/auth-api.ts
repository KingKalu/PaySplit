import axios from "axios";
import { apiClient } from "../../../lib/api/client";
import type { AuthUser, SignInInput, SignUpInput } from "../types/auth";

type CurrentUserResponse = {
  user: AuthUser;
};

export const getCurrentUser = async (): Promise<AuthUser | null> => {
  try {
    const { data } = await apiClient.get<CurrentUserResponse>("/auth/me");
    return data.user;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      return null;
    }

    throw error;
  }
};

export const signIn = async (input: SignInInput): Promise<void> => {
  await apiClient.post("/auth/sign-in", input);
};

export const signUp = async (input: SignUpInput): Promise<void> => {
  const name = `${input.firstName.trim()} ${input.lastName.trim()}`.trim();

  await apiClient.post("/auth/sign-up", {
    name,
    email: input.email,
    password: input.password,
  });
};

export const signOut = async (): Promise<void> => {
  await apiClient.post("/auth/sign-out");
};

export const resendVerificationEmail = async (email: string): Promise<void> => {
  await apiClient.post("/auth/resend-verification", { email });
};

export const verifyEmail = async (
  email: string,
  otp: string,
): Promise<void> => {
  await apiClient.post("/auth/verify-email", { email, otp });
};

export const requestPasswordReset = async (email: string): Promise<void> => {
  await apiClient.post("/auth/password-reset/request", { email });
};

export const resetPassword = async (
  token: string,
  newPassword: string,
): Promise<void> => {
  await apiClient.post("/auth/password-reset/reset", { token, newPassword });
};

export const changePassword = async (
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  await apiClient.post("/auth/change-password", {
    currentPassword,
    newPassword,
  });
};
