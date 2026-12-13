import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  resendVerificationEmail,
  signIn,
  signOut,
  signUp,
  verifyEmail,
} from "../api/auth-api";
import { authQueryKeys } from "../queries/auth-query-keys";
import type { SignInInput, SignUpInput } from "../types/auth";

export const useSignInMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SignInInput) => signIn(input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: authQueryKeys.currentUser }),
  });
};

export const useSignUpMutation = () =>
  useMutation({
    mutationFn: (input: SignUpInput) => signUp(input),
  });

export const useSignOutMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      queryClient.setQueryData(authQueryKeys.currentUser, null);
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== authQueryKeys.all[0],
      });
    },
  });
};

export const useResendVerificationEmailMutation = () =>
  useMutation({
    mutationFn: (email: string) => resendVerificationEmail(email),
  });

export const useVerifyEmailMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ email, otp }: { email: string; otp: string }) =>
      verifyEmail(email, otp),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: authQueryKeys.currentUser }),
  });
};
