"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Star } from "lucide-react";
import { assets } from "../../../config/assets";
import { ModalCloseButton } from "../../../components/modal-close-button";
import {
  useResendVerificationEmailMutation,
  useSignInMutation,
  useSignUpMutation,
  useVerifyEmailMutation,
} from "../mutations/use-auth-mutations";
import { useCurrentUserQuery } from "../queries/use-current-user-query";
import { getAuthErrorMessage } from "../utils/get-auth-error-message";
import styles from "./auth-dialog.module.css";

export type AuthDialogView = "sign-in" | "sign-up";

type Props = {
  initialView: AuthDialogView;
  onClose: () => void;
  onContinue?: () => void;
  onGoToDashboard?: () => void;
  onSignInSuccess?: () => void;
};

type InternalView = AuthDialogView | "verification" | "welcome";

const isStrongPassword = (password: string): boolean =>
  password.length >= 12 &&
  password.length <= 128 &&
  /[a-z]/.test(password) &&
  /[A-Z]/.test(password) &&
  /\d/.test(password) &&
  /[^A-Za-z0-9]/.test(password);

const kycPromptKey = (email: string) =>
  `paysplit:signup-kyc-prompt:${email.trim().toLowerCase()}`;

export function AuthDialog({
  initialView,
  onClose,
  onContinue,
  onGoToDashboard,
  onSignInSuccess,
}: Props) {
  const [view, setView] = useState<InternalView>(initialView);
  const [verificationEmail, setVerificationEmail] = useState("");
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, view]);

  return (
    <div className={styles.overlay}>
      <button
        className={styles.backdrop}
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
      />
      <section
        ref={dialogRef}
        className={`${styles.dialog} ${view === "welcome" ? styles.welcomeDialog : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
      >
        {view !== "welcome" && (
          <ModalCloseButton ariaLabel="Close dialog" onClose={onClose} />
        )}

        {view === "sign-in" && (
          <SignInForm
            onCreateAccount={() => setView("sign-up")}
            onSuccess={(email) => {
              const key = kycPromptKey(email);
              if (window.localStorage.getItem(key) === "pending") {
                window.localStorage.removeItem(key);
                setView("welcome");
                return;
              }

              onClose();
              onSignInSuccess?.();
            }}
          />
        )}
        {view === "sign-up" && (
          <SignUpForm
            onSignIn={() => setView("sign-in")}
            onEmailSent={(email) => {
              window.localStorage.setItem(kycPromptKey(email), "pending");
              setVerificationEmail(email);
              setView("verification");
            }}
          />
        )}
        {view === "verification" && (
          <VerificationMessage
            email={verificationEmail}
            onSignIn={() => setView("sign-in")}
          />
        )}
        {view === "welcome" && (
          <WelcomeMessage
            onContinue={onContinue ?? onClose}
            onGoToDashboard={
              onGoToDashboard ?? onSignInSuccess ?? onClose
            }
          />
        )}
      </section>
    </div>
  );
}

function DialogBrand() {
  return (
    <Image
      className={styles.dialogLogo}
      src={assets.brandMark}
      alt=""
      width={42}
      height={42}
    />
  );
}

function SignInForm({
  onCreateAccount,
  onSuccess,
}: {
  onCreateAccount: () => void;
  onSuccess: (email: string) => void;
}) {
  const signIn = useSignInMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showResetNotice, setShowResetNotice] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    signIn.mutate({ email, password }, { onSuccess: () => onSuccess(email) });
  };

  return (
    <>
      <DialogBrand />
      <h2 className={styles.dialogTitle} id="auth-dialog-title">
        Welcome back!
      </h2>
      <p className={styles.dialogSubtitle}>
        Please enter your details, to log in to your account
      </p>

      <form className={styles.form} onSubmit={submit}>
        <label className={styles.field}>
          <span>Email</span>
          <input
            autoComplete="email"
            type="email"
            name="email"
            placeholder="Enter your email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <div className={styles.field}>
          <label htmlFor="sign-in-password">Password</label>
          <span className={styles.passwordInput}>
            <input
              id="sign-in-password"
              autoComplete="current-password"
              type={showPassword ? "text" : "password"}
              name="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              type="button"
              className={styles.passwordToggle}
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </div>

        <div className={styles.formOptions}>
          <span />
          <button
            className={styles.textButton}
            type="button"
            onClick={() => setShowResetNotice((shown) => !shown)}
          >
            Forgot password?
          </button>
        </div>

        {showResetNotice && (
          <p className={styles.infoMessage} role="status">
            Password reset is not available yet. Please contact support.
          </p>
        )}
        {signIn.error && (
          <p className={styles.errorMessage} role="alert">
            {getAuthErrorMessage(signIn.error, "Unable to sign in. Try again.")}
          </p>
        )}

        <button className={styles.primaryButton} disabled={signIn.isPending}>
          {signIn.isPending ? "Signing in..." : "Confirm"}
        </button>
      </form>

      <p className={styles.switchPrompt}>
        Don’t have an account?{" "}
        <button className={styles.textButton} onClick={onCreateAccount}>
          Create One
        </button>
      </p>
    </>
  );
}

function SignUpForm({
  onSignIn,
  onEmailSent,
}: {
  onSignIn: () => void;
  onEmailSent: (email: string) => void;
}) {
  const signUp = useSignUpMutation();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordMismatch, setPasswordMismatch] = useState(false);
  const [passwordTooWeak, setPasswordTooWeak] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setPasswordMismatch(true);
      setPasswordTooWeak(false);
      return;
    }
    if (!isStrongPassword(password)) {
      setPasswordMismatch(false);
      setPasswordTooWeak(true);
      return;
    }

    setPasswordMismatch(false);
    setPasswordTooWeak(false);
    signUp.mutate(
      { firstName, lastName, email, password },
      { onSuccess: () => onEmailSent(email) },
    );
  };

  return (
    <>
      <DialogBrand />
      <h2 className={styles.dialogTitle} id="auth-dialog-title">
        Create an account
      </h2>
      <p className={styles.dialogSubtitle}>Enter your details to get started</p>

      <form className={styles.form} onSubmit={submit}>
        <div className={styles.nameFields}>
          <label className={styles.field}>
            <span>First name</span>
            <input
              autoComplete="given-name"
              name="firstName"
              placeholder="Enter first name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              required
            />
          </label>
          <label className={styles.field}>
            <span>Last name</span>
            <input
              autoComplete="family-name"
              name="lastName"
              placeholder="Enter last name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              required
            />
          </label>
        </div>

        <label className={styles.field}>
          <span>Email</span>
          <input
            autoComplete="email"
            type="email"
            name="email"
            placeholder="Enter your email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <div className={styles.field}>
          <label htmlFor="sign-up-password">Password</label>
          <span className={styles.passwordInput}>
            <input
              id="sign-up-password"
              autoComplete="new-password"
              type={showPassword ? "text" : "password"}
              name="password"
              placeholder="At least 12 characters"
              minLength={12}
              maxLength={128}
              pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,128}"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setPasswordTooWeak(false);
              }}
              required
            />
            <button
              type="button"
              className={styles.passwordToggle}
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
          <span className={styles.fieldHint}>
            Use 12+ characters with uppercase, lowercase, number and special
            character.
          </span>
        </div>

        <label className={styles.field}>
          <span>Confirm password</span>
          <input
            autoComplete="new-password"
            type={showPassword ? "text" : "password"}
            name="confirmPassword"
            placeholder="Re-enter your password"
            minLength={12}
            maxLength={128}
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setPasswordMismatch(false);
            }}
            required
          />
        </label>

        {passwordMismatch && (
          <p className={styles.errorMessage} role="alert">
            Your passwords do not match.
          </p>
        )}
        {passwordTooWeak && (
          <p className={styles.errorMessage} role="alert">
            Use 12+ characters with uppercase, lowercase, number and special
            character.
          </p>
        )}
        {signUp.error && (
          <p className={styles.errorMessage} role="alert">
            {getAuthErrorMessage(
              signUp.error,
              "Unable to create your account. Try again.",
            )}
          </p>
        )}

        <button className={styles.primaryButton} disabled={signUp.isPending}>
          {signUp.isPending ? "Creating account..." : "Confirm"}
        </button>
      </form>

      <p className={styles.switchPrompt}>
        Already have an account?{" "}
        <button className={styles.textButton} onClick={onSignIn}>
          Sign in
        </button>
      </p>
    </>
  );
}

function VerificationMessage({
  email,
  onSignIn,
}: {
  email: string;
  onSignIn: () => void;
}) {
  const resend = useResendVerificationEmailMutation();
  const verify = useVerifyEmailMutation();
  const [otp, setOtp] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    verify.mutate({ email, otp });
  };

  return (
    <div className={styles.verificationContent}>
      <DialogBrand />
      <h2 className={styles.dialogTitle} id="auth-dialog-title">
        Please check your email
      </h2>
      <p className={styles.dialogSubtitle}>
        We sent a code to <strong>{email}</strong>
      </p>

      {verify.isSuccess ? (
        <>
          <p className={styles.successMessage} role="status">
            Your email is verified. You can now sign in.
          </p>
          <button className={styles.primaryButton} onClick={onSignIn}>
            Go to sign in
          </button>
        </>
      ) : (
        <>
          <form className={styles.verificationForm} onSubmit={submit}>
            <label className={styles.otpLabel}>
              <span className={styles.visuallyHidden}>Verification code</span>
              <span className={styles.otpInput}>
                <span className={styles.otpDigits} aria-hidden="true">
                  {Array.from({ length: 6 }, (_, index) => (
                    <span
                      className={`${styles.otpDigit} ${
                        index === otp.length && otp.length < 6
                          ? styles.otpDigitActive
                          : ""
                      }`}
                      key={index}
                    >
                      {otp[index] ?? ""}
                    </span>
                  ))}
                </span>
                <input
                  autoComplete="one-time-code"
                  aria-label="6-digit email verification code"
                  className={styles.otpInputControl}
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={otp}
                  onChange={(event) => {
                    setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                    verify.reset();
                  }}
                  required
                />
              </span>
            </label>

            {verify.error && (
              <p className={styles.errorMessage} role="alert">
                {getAuthErrorMessage(
                  verify.error,
                  "That code is invalid or expired. Please try again.",
                )}
              </p>
            )}
            <button
              className={styles.primaryButton}
              disabled={otp.length !== 6 || verify.isPending}
            >
              {verify.isPending ? "Verifying..." : "Verify email"}
            </button>
          </form>

          {resend.isSuccess && (
            <p className={styles.successMessage} role="status">
              A new verification code has been sent.
            </p>
          )}
          {resend.error && (
            <p className={styles.errorMessage} role="alert">
              {getAuthErrorMessage(
                resend.error,
                "Unable to resend the verification code.",
              )}
            </p>
          )}
          <p className={styles.resendPrompt}>
            Didn’t get a code?{" "}
            <button
              className={styles.textButton}
              type="button"
              disabled={resend.isPending}
              onClick={() => {
                setOtp("");
                verify.reset();
                resend.mutate(email);
              }}
            >
              {resend.isPending ? "Sending..." : "Click to resend"}
            </button>
          </p>
        </>
      )}
    </div>
  );
}

function WelcomeMessage({
  onContinue,
  onGoToDashboard,
}: {
  onContinue: () => void;
  onGoToDashboard: () => void;
}) {
  const { data: user } = useCurrentUserQuery();
  const firstName = user?.name.trim().split(/\s+/)[0] || "there";

  return (
    <div className={styles.welcomeContent}>
      <div className={styles.successArtwork} aria-hidden="true">
        <div className={styles.successIcon}>
          <Check size={60} strokeWidth={4} />
        </div>
      </div>
      <h2 className={styles.dialogTitle} id="auth-dialog-title">
        Welcome to PaySplit, {firstName}
      </h2>
      <p className={styles.dialogSubtitle}>
        Your account and security credentials are confirmed. Let's personalise
        your profile and set up your salary partitions in under 3 minutes.
      </p>
      <div className={styles.welcomeCards}>
        <article className={styles.welcomeCard}>
          <span className={styles.stepLabel}>
            <Star aria-hidden="true" size={11} fill="currentColor" />
            Step 1
          </span>
          <h3>Profile &amp; Identity Verification</h3>
          <p>Biometric liveness</p>
        </article>
        <article className={styles.welcomeCard}>
          <span className={styles.stepLabel}>
            <Star aria-hidden="true" size={11} fill="currentColor" />
            Step 2
          </span>
          <h3>Setup Checklist</h3>
          <p>Income, vaults &amp; rules</p>
        </article>
      </div>
      <div className={styles.welcomeActions}>
        <button
          className={styles.secondaryButton}
          onClick={onGoToDashboard}
          type="button"
        >
          Go to Dashboard
        </button>
        <button
          className={styles.primaryButton}
          onClick={onContinue}
          type="button"
        >
          Continue to KYC
        </button>
      </div>
    </div>
  );
}
