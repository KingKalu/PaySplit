"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import axios from "axios";
import { ArrowLeft, LockKeyhole, WalletCards } from "lucide-react";
import {
  getCurrentUser,
  requestPasswordReset,
  resetPassword,
} from "../../auth/api/auth-api";
import {
  useSignInMutation,
  useSignOutMutation,
} from "../../auth/mutations/use-auth-mutations";
import type { SignInInput } from "../../auth/types/auth";
import styles from "./admin.module.css";

const getErrorMessage = (error: unknown, fallback: string) => {
  if (!axios.isAxiosError<{ error?: { message?: string }; message?: string }>(error)) {
    return fallback;
  }

  return error.response?.data?.error?.message ??
    error.response?.data?.message ??
    fallback;
};

function AuthFrame({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className={styles.authScreen}>
      <section className={styles.authCard}>
        <Link className={styles.authLogo} href="/admin/login">
          <span className={styles.brandIcon}><WalletCards size={20} /></span>
          <span>Pay<span className={styles.brandAccent}>Split</span> Admin</span>
        </Link>
        <header className={styles.authHeading}>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {children}
      </section>
    </main>
  );
}

export function AdminLoginPage() {
  const router = useRouter();
  const signInMutation = useSignInMutation();
  const signOutMutation = useSignOutMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    const input: SignInInput = { email: email.trim(), password, rememberMe };

    try {
      await signInMutation.mutateAsync(input);
      const user = await getCurrentUser();
      if (!user || user.role !== "ADMIN") {
        if (user) {
          await signOutMutation.mutateAsync();
        }
        setErrorMessage("This account does not have administrator access.");
        return;
      }

      router.replace("/admin");
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Unable to sign in. Please try again."));
    }
  };

  return (
    <AuthFrame
      title="Admin sign in"
      description="Sign in with your administrator account to continue."
    >
      <form className={styles.authForm} onSubmit={(event) => void submit(event)}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Email address</span>
          <input
            className={styles.input}
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="admin@paysplit.com"
            required
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Password</span>
          <input
            className={styles.input}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
          />
        </label>
        <div className={styles.formActions}>
          <label className={styles.rememberRow}>
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />
            Remember me
          </label>
          <Link className={styles.linkText} href="/admin/forgot-password">
            Forgot password?
          </Link>
        </div>
        {errorMessage && (
          <p className={`${styles.alert} ${styles.alertError}`} role="alert">
            {errorMessage}
          </p>
        )}
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={signInMutation.isPending || signOutMutation.isPending}
        >
          <LockKeyhole size={15} />
          {signInMutation.isPending ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <div className={styles.authFooter}>
        <span>Authorized administrators only</span>
        <Link className={styles.linkText} href="/">
          Return to PaySplit
        </Link>
      </div>
    </AuthFrame>
  );
}

export function AdminForgotPasswordPage() {
  const requestMutation = useMutation({
    mutationFn: requestPasswordReset,
  });
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    try {
      await requestMutation.mutateAsync(email.trim());
      setSent(true);
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, "We could not send a reset link. Please try again later."),
      );
    }
  };

  return (
    <AuthFrame
      title="Reset your password"
      description="Enter the email address linked to your administrator account."
    >
      {sent ? (
        <div className={styles.successState}>
          <h2>Check your email</h2>
          <p>If an account exists for that address, a password reset link has been sent.</p>
          <Link className={styles.primaryButton} href="/admin/login">
            Return to sign in
          </Link>
        </div>
      ) : (
        <form className={styles.authForm} onSubmit={(event) => void submit(event)}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Email address</span>
            <input
              className={styles.input}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          {errorMessage && (
            <p className={`${styles.alert} ${styles.alertError}`} role="alert">
              {errorMessage}
            </p>
          )}
          <button type="submit" className={styles.primaryButton} disabled={requestMutation.isPending}>
            {requestMutation.isPending ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}
      <div className={styles.authFooter}>
        <Link className={styles.linkText} href="/admin/login">
          <ArrowLeft size={13} /> Back to sign in
        </Link>
      </div>
    </AuthFrame>
  );
}

export function AdminResetPasswordPage({ token }: { token: string }) {
  const resetMutation = useMutation({
    mutationFn: (newPassword: string) => resetPassword(token, newPassword),
  });
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [complete, setComplete] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    if (!token) {
      setErrorMessage("This reset link is incomplete. Request a new one.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("The new password and confirmation do not match.");
      return;
    }
    if (
      newPassword.length < 12 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      setErrorMessage(
        "Use at least 12 characters with uppercase, lowercase, a number, and a symbol.",
      );
      return;
    }

    try {
      await resetMutation.mutateAsync(newPassword);
      setComplete(true);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "The reset link may have expired. Request a new one."));
    }
  };

  return (
    <AuthFrame
      title="Choose a new password"
      description="Create a strong password for your administrator account."
    >
      {complete ? (
        <div className={styles.successState}>
          <h2>Password updated</h2>
          <p>You can now sign in with your new password.</p>
          <Link className={styles.primaryButton} href="/admin/login">
            Return to sign in
          </Link>
        </div>
      ) : (
        <form className={styles.authForm} onSubmit={(event) => void submit(event)}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>New password</span>
            <input className={styles.input} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={12} required />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Confirm new password</span>
            <input className={styles.input} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} required />
          </label>
          {errorMessage && (
            <p className={`${styles.alert} ${styles.alertError}`} role="alert">
              {errorMessage}
            </p>
          )}
          <button type="submit" className={styles.primaryButton} disabled={resetMutation.isPending}>
            {resetMutation.isPending ? "Updating..." : "Set new password"}
          </button>
          <Link className={styles.linkText} href="/admin/forgot-password">
            Request a new reset link
          </Link>
        </form>
      )}
      <div className={styles.authFooter}>
        <Link className={styles.linkText} href="/admin/login">
          <ArrowLeft size={13} /> Back to sign in
        </Link>
      </div>
    </AuthFrame>
  );
}
