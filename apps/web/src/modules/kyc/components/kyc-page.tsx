"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { assets } from "../../../config/assets";
import { ModalCloseButton } from "../../../components/modal-close-button";
import { PageTitle } from "../../../components/page-title";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { getAuthErrorMessage } from "../../auth/utils/get-auth-error-message";
import { AuthDialog } from "../../auth/components/auth-dialog";
import {
  submitKyc,
  submitSalaryAccountIdentity,
  type KycSubmission,
} from "../api/kyc-api";
import { useKycStatusQuery } from "../queries/use-kyc-status-query";
import { kycQueryKeys } from "../queries/kyc-query-keys";
import { salaryAccountQueryKeys } from "../../salary-accounts/queries/salary-account-query-keys";
import {
  getSalaryAccountProvisioningStatus,
  provisionSalaryAccount,
} from "../../salary-accounts/api/salary-accounts-api";
import { useSalaryAccountsQuery } from "../../salary-accounts/queries/use-salary-accounts-query";
import type {
  IdentityDocumentType,
  KycStatus,
  KycStatusValue,
  KycVerification,
  SubmitSalaryAccountIdentityInput,
  SubmitKycInput,
} from "../types/kyc";
import { SelfieCapture } from "./selfie-capture";
import { useProfileQuery } from "../../users/queries/use-profile-query";
import { useUpdateProfileMutation } from "../../users/mutations/use-update-profile-mutation";
import type { UpdateProfileInput } from "../../users/api/profile-api";
import { IdentityDocumentUpload } from "./identity-document-upload";
import styles from "./kyc-page.module.css";

type KycStep =
  | "profile"
  | "identity"
  | "selfie"
  | "pending"
  | "salary-identity"
  | "salary-pending"
  | "verified";
type IdentityRegion = "NG" | "INTERNATIONAL";

const phoneCodes = [
  { country: "NG", code: "+234", name: "Nigeria" },
  { country: "US", code: "+1", name: "United States" },
  { country: "GB", code: "+44", name: "United Kingdom" },
  { country: "GH", code: "+233", name: "Ghana" },
  { country: "KE", code: "+254", name: "Kenya" },
  { country: "CA", code: "+1", name: "Canada" },
  { country: "ZA", code: "+27", name: "South Africa" },
] as const;

const steps = [
  { id: "profile", title: "Profile Basics", description: "Personal details" },
  {
    id: "identity",
    title: "Identity Verification",
    description: "Government ID",
  },
  {
    id: "selfie",
    title: "Biometrics Liveness",
    description: "Confirm your identity",
  },
  {
    id: "salary-account",
    title: "Salary Account",
    description: "BVN or NIN verification",
  },
] as const;

const isValidPhoneNumber = (value: string): boolean =>
  /^\+[1-9]\d{7,14}$/.test(value.replace(/[\s()-]/g, "")) ||
  /^0\d{9,14}$/.test(value.replace(/[\s()-]/g, ""));

const getLocalPhoneNumber = (
  value: string | null,
  phoneCode: string,
): string => {
  const digits = (value ?? "").replace(/\D/g, "");
  const codeDigits = phoneCode.replace(/\D/g, "");
  if (digits.startsWith(codeDigits)) {
    return digits.slice(codeDigits.length);
  }
  return digits;
};

const statusFromVerification = (
  verification: KycVerification,
): {
  status: KycStatusValue;
  failureReason: string | null;
  method: IdentityDocumentType;
  verifiedAt: string | null;
  updatedAt: string;
} => ({
  status: verification.status,
  failureReason: verification.failureReason,
  method: verification.method,
  verifiedAt: verification.verifiedAt,
  updatedAt: verification.updatedAt,
});

const getVerifiedSalaryIdentityMethod = (
  status: KycStatus | undefined,
): "BVN" | "NIN" | null => {
  if (status?.status !== "VERIFIED") {
    return null;
  }
  if (status.method === "BVN" || status.method === "NIN") {
    return status.method;
  }
  const supplementary = status.salaryAccountIdentityVerification;
  return supplementary?.status === "VERIFIED" ? supplementary.method : null;
};

export function KycPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUserQuery();
  const hasSession = Boolean(currentUser.data);
  const profile = useProfileQuery(hasSession);
  const status = useKycStatusQuery(hasSession);
  const salaryAccounts = useSalaryAccountsQuery(hasSession);
  const updateProfile = useUpdateProfileMutation();

  const [step, setStep] = useState<KycStep>("profile");
  const [country, setCountry] = useState("NG");
  const [phoneCountryCode, setPhoneCountryCode] = useState("+234");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [identityRegion, setIdentityRegion] = useState<IdentityRegion>("NG");
  const [identityMethod, setIdentityMethod] =
    useState<IdentityDocumentType>("BVN");
  const [identifier, setIdentifier] = useState("");
  const [documentImage, setDocumentImage] = useState<string | null>(null);
  const [identityFormError, setIdentityFormError] = useState("");
  const [selfieImage, setSelfieImage] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<unknown>(null);
  const [salaryAccountProvisioningStatus, setSalaryAccountProvisioningStatus] =
    useState<KycSubmission["salaryAccountProvisioningStatus"]>("NOT_STARTED");
  const [salaryIdentityMethod, setSalaryIdentityMethod] = useState<
    "BVN" | "NIN"
  >("BVN");
  const [salaryIdentityNumber, setSalaryIdentityNumber] = useState("");
  const [salaryIdentitySelfie, setSalaryIdentitySelfie] = useState<
    string | null
  >(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProvisioningSalaryAccount, setIsProvisioningSalaryAccount] =
    useState(false);
  const [showAuth, setShowAuth] = useState(true);
  const [showVerifiedResult, setShowVerifiedResult] = useState(false);

  useEffect(() => {
    setStep("profile");
    setIdentifier("");
    setDocumentImage(null);
    setSelfieImage(null);
    setSalaryIdentityNumber("");
    setSalaryIdentitySelfie(null);
    setSalaryAccountProvisioningStatus("NOT_STARTED");
    setSubmissionError(null);
    setShowVerifiedResult(false);
  }, [currentUser.data?.id]);

  useEffect(() => {
    if (profile.data) {
      setCountry(profile.data.country ?? "NG");
      const savedPhone = profile.data.phoneNumber ?? "";
      const savedPhoneCode = phoneCodes.find(({ code }) =>
        savedPhone.startsWith(code),
      )?.code;
      const code = savedPhoneCode ?? "+234";
      setPhoneCountryCode(code);
      setPhoneNumber(getLocalPhoneNumber(savedPhone, code));
    }
  }, [profile.data]);

  useEffect(() => {
    if (!profile.data || !status.data) {
      return;
    }

    if (status.data.status === "VERIFIED") {
      if (!currentUser.data?.emailVerified) {
        setSalaryAccountProvisioningStatus("EMAIL_VERIFICATION_REQUIRED");
        setStep("verified");
        return;
      }
      if (
        status.data.method === "PASSPORT" ||
        status.data.method === "DRIVING_LICENSE"
      ) {
        const accountIdentity = status.data.salaryAccountIdentityVerification;
        if (accountIdentity?.status === "VERIFIED") {
          setStep("verified");
        } else if (accountIdentity?.status === "PENDING") {
          setStep("salary-pending");
        } else {
          setSalaryAccountProvisioningStatus("BVN_NIN_REQUIRED");
          setStep("salary-identity");
        }
      } else {
        setStep("verified");
      }
      return;
    }
    if (status.data.status === "PENDING") {
      setStep("pending");
      return;
    }
    if (status.data.method) {
      const isNigerianIdentity =
        status.data.method === "BVN" || status.data.method === "NIN";
      setIdentityMethod(isNigerianIdentity ? status.data.method : "BVN");
      setIdentityRegion("NG");
    }
    setStep(
      profile.data.country &&
        profile.data.phoneNumber &&
        isValidPhoneNumber(profile.data.phoneNumber)
        ? "identity"
        : "profile",
    );
  }, [currentUser.data, profile.data, status.data]);

  const handleProfileSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const localDigits = phoneNumber.replace(/\D/g, "");
    if (!country || localDigits.length < 7 || localDigits.length > 14) {
      return;
    }

    const update: UpdateProfileInput = {
      country,
      phoneNumber: `${phoneCountryCode}${localDigits.replace(/^0/, "")}`,
    };
    updateProfile.mutate(update);
  };

  const handleIdentityContinue = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (identityRegion === "INTERNATIONAL") {
      setIdentityFormError(
        "International ID verification is temporarily unavailable. Select Nigeria Identity to continue.",
      );
      return;
    }

    setIdentityFormError("");
    setSubmissionError(null);
    setStep("selfie");
  };

  const handleSubmitKyc = async () => {
    if (!selfieImage || isSubmitting) {
      return;
    }

    let input: SubmitKycInput | null = null;
    if (
      identityRegion === "NG" &&
      (identityMethod === "BVN" || identityMethod === "NIN") &&
      /^\d{11}$/.test(identifier)
    ) {
      input = { method: identityMethod, identifier, selfieImage };
    } else if (
      identityRegion === "INTERNATIONAL" &&
      (identityMethod === "PASSPORT" || identityMethod === "DRIVING_LICENSE") &&
      documentImage
    ) {
      input = { method: identityMethod, documentImage, selfieImage };
    }
    if (!input) {
      setSubmissionError(
        "Return to identity verification and provide the required details.",
      );
      setStep("identity");
      return;
    }

    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const submission = await submitKyc(input);
      const { verification } = submission;
      setSalaryAccountProvisioningStatus(
        submission.salaryAccountProvisioningStatus,
      );
      queryClient.setQueryData<KycStatus>(kycQueryKeys.status, (current) => ({
        ...(current ?? {}),
        ...statusFromVerification(verification),
      }));
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: kycQueryKeys.status,
        }),
        queryClient.invalidateQueries({
          queryKey: salaryAccountQueryKeys.list,
        }),
      ]);
      setIdentifier("");
      setDocumentImage(null);
      setSelfieImage(null);
      setStep(
        verification.status === "VERIFIED"
          ? submission.salaryAccountProvisioningStatus === "BVN_NIN_REQUIRED"
            ? "salary-identity"
            : "verified"
          : verification.status === "PENDING"
            ? "pending"
            : "identity",
      );
      if (verification.status === "VERIFIED") {
        setShowVerifiedResult(true);
      }
    } catch (error) {
      setIdentifier("");
      setDocumentImage(null);
      setSelfieImage(null);
      setSubmissionError(error);
      setStep("identity");

      const [refreshedStatus] = await Promise.all([
        status.refetch(),
        salaryAccounts.refetch(),
      ]);
      if (refreshedStatus.data?.status === "VERIFIED") {
        const accountIdentity =
          refreshedStatus.data.salaryAccountIdentityVerification;
        setStep(
          accountIdentity?.status === "VERIFIED"
            ? "verified"
            : accountIdentity?.status === "PENDING"
              ? "salary-pending"
              : refreshedStatus.data.method === "PASSPORT" ||
                  refreshedStatus.data.method === "DRIVING_LICENSE"
                ? "salary-identity"
                : "verified",
        );
      } else if (refreshedStatus.data?.status === "PENDING") {
        setStep("pending");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitSalaryIdentity = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!/^\d{11}$/.test(salaryIdentityNumber) || !salaryIdentitySelfie) {
      setSubmissionError(
        "Enter your 11-digit BVN or NIN and capture or upload a selfie.",
      );
      return;
    }

    const input: SubmitSalaryAccountIdentityInput = {
      method: salaryIdentityMethod,
      identifier: salaryIdentityNumber,
      selfieImage: salaryIdentitySelfie,
    };
    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const submission = await submitSalaryAccountIdentity(input);
      setSalaryAccountProvisioningStatus(
        submission.salaryAccountProvisioningStatus,
      );
      const verification = submission.verification;
      queryClient.setQueryData<KycStatus>(kycQueryKeys.status, (current) =>
        current
          ? {
              ...current,
              salaryAccountIdentityVerification: {
                method: verification.method,
                status: verification.status,
                failureReason: verification.failureReason,
                verifiedAt: verification.verifiedAt,
                updatedAt: verification.updatedAt,
              },
            }
          : current,
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: kycQueryKeys.status,
        }),
        queryClient.invalidateQueries({
          queryKey: salaryAccountQueryKeys.list,
        }),
      ]);
      setSalaryIdentityNumber("");
      setSalaryIdentitySelfie(null);
      setStep(
        verification.status === "VERIFIED"
          ? "verified"
          : verification.status === "PENDING"
            ? "salary-pending"
            : "salary-identity",
      );
      if (verification.status === "VERIFIED") {
        setShowVerifiedResult(true);
      }
    } catch (error) {
      setSalaryIdentityNumber("");
      setSalaryIdentitySelfie(null);
      setSubmissionError(error);
      setStep("salary-identity");
      await Promise.all([status.refetch(), salaryAccounts.refetch()]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetrySalaryAccountProvisioning = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const method = getVerifiedSalaryIdentityMethod(status.data);
    if (!method || !/^\d{11}$/.test(salaryIdentityNumber)) {
      setSubmissionError(
        "Enter the 11-digit BVN or NIN that was verified for your account.",
      );
      return;
    }

    setIsProvisioningSalaryAccount(true);
    setSubmissionError(null);
    try {
      const provisioningStatus = await provisionSalaryAccount({
        method,
        identifier: salaryIdentityNumber,
      });
      setSalaryAccountProvisioningStatus(provisioningStatus);
      setSalaryIdentityNumber("");
      await queryClient.invalidateQueries({
        queryKey: salaryAccountQueryKeys.list,
      });
    } catch (error) {
      setSalaryIdentityNumber("");
      setSubmissionError(error);
      await salaryAccounts.refetch();
    } finally {
      setIsProvisioningSalaryAccount(false);
    }
  };

  const handleRetryQueries = () => {
    void Promise.all([
      profile.refetch(),
      status.refetch(),
      salaryAccounts.refetch(),
    ]);
  };

  if (currentUser.isPending) {
    return (
      <KycShell>
        <LoadingPanel message="Checking your account..." />
      </KycShell>
    );
  }

  if (currentUser.isError) {
    return (
      <KycShell>
        <ErrorPanel
          title="We couldn’t check your account"
          message={getAuthErrorMessage(
            currentUser.error,
            "Please try again in a moment.",
          )}
          onRetry={() => void currentUser.refetch()}
        />
      </KycShell>
    );
  }

  if (!currentUser.data) {
    return (
      <KycShell>
        <section className={styles.signInPrompt}>
          <h1>Sign in to complete verification</h1>
          <p>Your profile and identity checks are private to your account.</p>
          <button
            className={styles.primaryButton}
            type="button"
            onClick={() => setShowAuth(true)}
          >
            Sign in
          </button>
          <Link className={styles.backLink} href="/">
            Back to PaySplit
          </Link>
        </section>
        {showAuth && (
          <AuthDialog
            initialView="sign-in"
            onClose={() => router.push("/")}
            onContinue={() => setShowAuth(false)}
            onGoToDashboard={() => router.push("/dashboard")}
          />
        )}
      </KycShell>
    );
  }

  if (profile.isPending || status.isPending || salaryAccounts.isPending) {
    return (
      <KycShell>
        <LoadingPanel message="Loading your verification status..." />
      </KycShell>
    );
  }

  if (profile.isError || status.isError || !profile.data || !status.data) {
    const error = profile.error ?? status.error;
    return (
      <KycShell>
        <ErrorPanel
          title="We couldn’t load your verification details"
          message={getAuthErrorMessage(
            error,
            "Check your connection and try again.",
          )}
          onRetry={handleRetryQueries}
        />
      </KycShell>
    );
  }

  const effectiveSalaryAccountProvisioningStatus = salaryAccounts.isError
    ? null
    : salaryAccounts.data?.length
      ? getSalaryAccountProvisioningStatus(salaryAccounts.data)
      : salaryAccountProvisioningStatus;
  const verifiedSalaryIdentityMethod = getVerifiedSalaryIdentityMethod(
    status.data,
  );
  const canRetrySalaryAccountProvisioning =
    status.data.status === "VERIFIED" &&
    currentUser.data.emailVerified &&
    verifiedSalaryIdentityMethod !== null &&
    effectiveSalaryAccountProvisioningStatus !== null &&
    effectiveSalaryAccountProvisioningStatus !== "ACTIVE" &&
    effectiveSalaryAccountProvisioningStatus !== "PENDING";
  const activeStepIndex =
    step === "profile"
      ? 0
      : step === "identity"
        ? 1
        : step === "selfie"
          ? 2
          : step === "salary-identity" || step === "salary-pending"
            ? 3
            : step === "verified" &&
                effectiveSalaryAccountProvisioningStatus === "ACTIVE"
              ? 4
              : step === "pending"
                ? 1
                : 3;

  return (
    <KycShell userName={currentUser.data.name}>
      <div className={styles.pageHeading}>
        <div>
          <PageTitle>Complete KYC</PageTitle>
          <p className={styles.breadcrumb}>
            <Link href="/">Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span>Onboarding</span>
          </p>
        </div>
      </div>

      <div className={styles.kycLayout}>
        <aside className={styles.stepsPanel} aria-label="Verification steps">
          <Image
            className={styles.profileStepIcon}
            src={assets.kycProfileIcon}
            alt=""
            width={64}
            height={64}
          />
          <ol className={styles.stepsList}>
            {steps.map((item, index) => {
              const isActive =
                activeStepIndex < steps.length && index === activeStepIndex;
              const isComplete = index < activeStepIndex;

              return (
                <li
                  className={`${styles.stepItem} ${isActive ? styles.activeStep : ""} ${isComplete ? styles.completeStep : ""}`}
                  key={item.id}
                  aria-current={isActive ? "step" : undefined}
                >
                  <span className={styles.stepMarker}>
                    {isComplete || isActive ? "✓" : ""}
                  </span>
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.description}</small>
                  </span>
                </li>
              );
            })}
          </ol>
          <p className={styles.privacyNote}>
            We’ll use this number for verification and messages about your
            account.
          </p>
        </aside>

        <section
          className={styles.formPanel}
          aria-busy={isSubmitting || isProvisioningSalaryAccount}
        >
          {step === "profile" && (
            <ProfileBasics
              country={country}
              phoneCountryCode={phoneCountryCode}
              phoneNumber={phoneNumber}
              isPending={updateProfile.isPending}
              error={updateProfile.error}
              onCountryChange={(value) => {
                setCountry(value);
                const defaultCode = phoneCodes.find(
                  ({ country: countryCode }) => countryCode === value,
                )?.code;
                if (defaultCode) {
                  setPhoneCountryCode(defaultCode);
                }
              }}
              onPhoneCountryCodeChange={setPhoneCountryCode}
              onPhoneChange={setPhoneNumber}
              onSubmit={handleProfileSubmit}
              onSkip={() => router.push("/dashboard")}
            />
          )}

          {step === "identity" && (
            <IdentityDetails
              region={identityRegion}
              method={identityMethod}
              identifier={identifier}
              sandboxTestIdentifiers={status.data.sandboxTestIdentifiers}
              documentImage={documentImage}
              formError={identityFormError}
              failureReason={
                status.data.status === "FAILED" &&
                status.data.method === identityMethod
                  ? status.data.failureReason
                  : null
              }
              submissionError={submissionError}
              onRegionChange={(region) => {
                if (region === "INTERNATIONAL") {
                  return;
                }
                setIdentityRegion(region);
                setIdentityMethod("BVN");
                setIdentifier("");
                setDocumentImage(null);
                setIdentityFormError("");
              }}
              onMethodChange={setIdentityMethod}
              onIdentifierChange={setIdentifier}
              onDocumentChange={setDocumentImage}
              onSubmit={handleIdentityContinue}
              onBack={() => setStep("profile")}
              onSkip={() => router.push("/")}
            />
          )}

          {step === "selfie" && (
            <SelfieStep
              selfieImage={selfieImage}
              isSubmitting={isSubmitting}
              error={submissionError}
              onSelfieChange={setSelfieImage}
              onBack={() => setStep("identity")}
              onSubmit={() => void handleSubmitKyc()}
              onSkip={() => router.push("/")}
            />
          )}

          {step === "pending" && (
            <PendingResult
              isRefreshing={status.isFetching}
              onRefresh={() => void status.refetch()}
            />
          )}

          {step === "salary-identity" && (
            <SupplementaryIdentityDetails
              method={salaryIdentityMethod}
              identifier={salaryIdentityNumber}
              sandboxTestIdentifiers={status.data.sandboxTestIdentifiers}
              selfieImage={salaryIdentitySelfie}
              failureReason={
                status.data.salaryAccountIdentityVerification?.status ===
                "FAILED"
                  ? status.data.salaryAccountIdentityVerification.failureReason
                  : null
              }
              error={submissionError}
              isSubmitting={isSubmitting}
              onMethodChange={setSalaryIdentityMethod}
              onIdentifierChange={setSalaryIdentityNumber}
              onSelfieChange={setSalaryIdentitySelfie}
              onSubmit={(event) => void handleSubmitSalaryIdentity(event)}
            />
          )}

          {step === "salary-pending" && (
            <div className={styles.resultContent}>
              <span
                className={`${styles.resultIcon} ${styles.pendingIcon}`}
                aria-hidden="true"
              >
                …
              </span>
              <h2>Additional verification in progress</h2>
              <p>
                Dojah is reviewing your BVN or NIN. Your approved passport or
                driver’s license verification remains unchanged.
              </p>
              <button
                className={styles.primaryButton}
                type="button"
                onClick={() => setStep("salary-identity")}
              >
                Try verification again
              </button>
            </div>
          )}

          {step === "verified" && (
            <div className={styles.resultContent}>
              <span
                className={`${styles.resultIcon} ${styles.verifiedIcon}`}
                aria-hidden="true"
              >
                ✓
              </span>
              <h2>Identity approved</h2>
              <p>Your identity verification is complete.</p>
              {effectiveSalaryAccountProvisioningStatus === "ACTIVE" && (
                <p>Your dedicated salary account is ready.</p>
              )}
              {effectiveSalaryAccountProvisioningStatus === "PENDING" && (
                <p>Your salary account is still being provisioned.</p>
              )}
              {(effectiveSalaryAccountProvisioningStatus === "FAILED" ||
                effectiveSalaryAccountProvisioningStatus === "NOT_STARTED") && (
                <p>
                  {effectiveSalaryAccountProvisioningStatus === "FAILED"
                    ? "Salary account setup did not complete."
                    : "A salary account has not been created yet."}
                </p>
              )}
              {effectiveSalaryAccountProvisioningStatus === null && (
                <p role="alert">
                  We couldn’t load your salary account status.
                  <button
                    className={styles.inlineLink}
                    onClick={() => void salaryAccounts.refetch()}
                    type="button"
                  >
                    Try again
                  </button>
                </p>
              )}
              {canRetrySalaryAccountProvisioning && (
                <form
                  className={styles.form}
                  onSubmit={(event) =>
                    void handleRetrySalaryAccountProvisioning(event)
                  }
                >
                  <label className={styles.field}>
                    <span>Verified {verifiedSalaryIdentityMethod} number</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={11}
                      pattern="[0-9]{11}"
                      value={salaryIdentityNumber}
                      onChange={(event) =>
                        setSalaryIdentityNumber(
                          event.target.value.replace(/\D/g, "").slice(0, 11),
                        )
                      }
                      required
                    />
                    <small>
                      Re-enter the same number used for your approved
                      verification. We’ll retry account setup without repeating
                      KYC.
                    </small>
                  </label>
                  {Boolean(submissionError) && (
                    <p className={styles.errorMessage} role="alert">
                      {getAuthErrorMessage(
                        submissionError,
                        "We couldn’t set up your salary account. Please try again.",
                      )}
                    </p>
                  )}
                  <button
                    className={styles.primaryButton}
                    type="submit"
                    disabled={isProvisioningSalaryAccount}
                  >
                    {isProvisioningSalaryAccount
                      ? "Setting up account..."
                      : "Retry salary account setup"}
                  </button>
                </form>
              )}
            </div>
          )}

          {isSubmitting && (
            <div className={styles.verificationOverlay} role="status">
              <div className={styles.verificationProgress}>
                <span className={styles.spinner} aria-hidden="true" />
                <strong>Verifying your identity</strong>
                <p>
                  Please keep this page open while we securely check your
                  details.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
      {step === "verified" && showVerifiedResult && (
        <VerifiedResult
          name={currentUser.data.name}
          method={status.data.method}
          salaryAccountProvisioningStatus={
            effectiveSalaryAccountProvisioningStatus
          }
          onCancel={() => setShowVerifiedResult(false)}
          onContinue={() => router.push("/dashboard")}
        />
      )}
    </KycShell>
  );
}

function KycShell({
  children,
  userName,
}: {
  children: React.ReactNode;
  userName?: string;
}) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="PaySplit home">
          <Image src={assets.brandMark} alt="" width={28} height={28} />
          <span>Paysplit</span>
        </Link>
        <nav className={styles.mainNavigation} aria-label="Main navigation">
          <Link href="/dashboard" aria-current="page">
            Dashboard
          </Link>
          <span>Transactions</span>
          <span>My Wallets</span>
          <span>Split Rules</span>
        </nav>
        <div className={styles.headerActions}>
          <span className={styles.headerTool} aria-hidden="true">
            <Image
              src={assets.kycNotificationIcon}
              alt=""
              width={16}
              height={16}
            />
          </span>
          <span className={styles.headerTool} aria-hidden="true">
            <Image src={assets.kycSearchIcon} alt="" width={16} height={16} />
          </span>
          <div className={styles.account}>
            <span className={styles.avatar} aria-hidden="true">
              {userName?.trim().charAt(0).toUpperCase() ?? "P"}
            </span>
            <span>{userName?.trim().split(/\s+/)[0] ?? "PaySplit"}</span>
          </div>
        </div>
      </header>
      <div className={styles.content}>{children}</div>
    </main>
  );
}

function LoadingPanel({ message }: { message: string }) {
  return (
    <section className={styles.messagePanel} aria-live="polite">
      <span className={styles.spinner} aria-hidden="true" />
      <p>{message}</p>
    </section>
  );
}

function ErrorPanel({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <section className={styles.messagePanel}>
      <span className={styles.messageIcon} aria-hidden="true">
        !
      </span>
      <h1>{title}</h1>
      <p role="alert">{message}</p>
      <button className={styles.primaryButton} type="button" onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}

function ProfileBasics({
  country,
  phoneCountryCode,
  phoneNumber,
  isPending,
  error,
  onCountryChange,
  onPhoneCountryCodeChange,
  onPhoneChange,
  onSubmit,
  onSkip,
}: {
  country: string;
  phoneCountryCode: string;
  phoneNumber: string;
  isPending: boolean;
  error: unknown;
  onCountryChange: (country: string) => void;
  onPhoneCountryCodeChange: (code: string) => void;
  onPhoneChange: (phone: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSkip: () => void;
}) {
  return (
    <>
      <div className={styles.stepControls}>
        <button type="button" disabled>
          <span aria-hidden="true">‹</span> Previous
        </button>
        <button type="button" onClick={onSkip}>
          Skip step <span aria-hidden="true">›</span>
        </button>
      </div>
      <div className={styles.panelHeading}>
        <h2>Profile Basics</h2>
        <p>
          Select your operating region and default currency for salary
          processing.
        </p>
      </div>
      <form
        className={`${styles.form} ${styles.profileForm}`}
        onSubmit={onSubmit}
      >
        <label className={styles.field}>
          <span>Country</span>
          <select
            value={country}
            onChange={(event) => onCountryChange(event.target.value)}
            required
          >
            {!phoneCodes.some((item) => item.country === country) && (
              <option value={country}>{country}</option>
            )}
            {phoneCodes.map((item) => (
              <option key={item.country} value={item.country}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Mobile Phone Number</span>
          <div className={styles.phoneInputGroup}>
            <select
              aria-label="Phone country code"
              className={styles.phoneCode}
              value={phoneCountryCode}
              onChange={(event) => onPhoneCountryCodeChange(event.target.value)}
            >
              {[...new Set(phoneCodes.map((item) => item.code))].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <input
              autoComplete="tel-national"
              className={styles.phoneNumberField}
              type="tel"
              inputMode="numeric"
              value={phoneNumber}
              onChange={(event) =>
                onPhoneChange(
                  event.target.value.replace(/\D/g, "").slice(0, 14),
                )
              }
              placeholder="8034567890"
              pattern="[0-9]{7,14}"
              title="Enter a phone number with 7 to 14 digits."
              required
            />
          </div>
          <small>
            Enter your number without the country code. We’ll use it for account
            messages.
          </small>
        </label>
        {Boolean(error) && (
          <p className={styles.errorMessage} role="alert">
            {getAuthErrorMessage(
              error,
              "Your profile could not be saved. Try again.",
            )}
          </p>
        )}
        <div className={styles.formFooter}>
          <button
            className={styles.primaryButton}
            type="submit"
            disabled={isPending}
          >
            {isPending ? "Saving profile..." : "Continue"}
          </button>
        </div>
      </form>
    </>
  );
}

function IdentityDetails({
  region,
  method,
  identifier,
  sandboxTestIdentifiers,
  documentImage,
  formError,
  failureReason,
  submissionError,
  onRegionChange,
  onMethodChange,
  onIdentifierChange,
  onDocumentChange,
  onSubmit,
  onBack,
  onSkip,
}: {
  region: IdentityRegion;
  method: IdentityDocumentType;
  identifier: string;
  sandboxTestIdentifiers: KycStatus["sandboxTestIdentifiers"];
  documentImage: string | null;
  formError: string;
  failureReason: string | null;
  submissionError: unknown;
  onRegionChange: (region: IdentityRegion) => void;
  onMethodChange: (method: IdentityDocumentType) => void;
  onIdentifierChange: (identifier: string) => void;
  onDocumentChange: (image: string | null) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <div className={styles.stepControls}>
        <button type="button" onClick={onBack}>
          <span aria-hidden="true">‹</span> Previous
        </button>
        <button type="button" onClick={onSkip}>
          Skip step <span aria-hidden="true">›</span>
        </button>
      </div>
      <div className={styles.panelHeading}>
        <h2>Select Verification Region</h2>
        <p>
          Provide government identification credentials corresponding to your
          country.
        </p>
      </div>
      <form
        className={`${styles.form} ${styles.identityForm}`}
        onSubmit={onSubmit}
      >
        <fieldset className={styles.regionChoices}>
          <legend className={styles.screenReaderOnly}>
            Verification region
          </legend>
          <label
            className={`${styles.regionChoice} ${region === "NG" ? styles.selectedRegion : ""}`}
          >
            <input
              type="radio"
              name="identityRegion"
              value="NG"
              checked={region === "NG"}
              onChange={() => onRegionChange("NG")}
            />
            <span>
              <strong>Nigeria Identity</strong>
              <small>BVN + NIN</small>
            </span>
            <span className={styles.radioMark} aria-hidden="true" />
          </label>
          <label
            aria-disabled="true"
            className={`${styles.regionChoice} ${styles.disabledRegion}`}
          >
            <input
              type="radio"
              name="identityRegion"
              value="INTERNATIONAL"
              checked={false}
              disabled
              onChange={() => onRegionChange("INTERNATIONAL")}
            />
            <span>
              <strong>International ID</strong>
              <small>Temporarily unavailable</small>
            </span>
            <span className={styles.radioMark} aria-hidden="true" />
          </label>
        </fieldset>

        {region === "NG" ? (
          <>
            <fieldset className={styles.methodTabs}>
              <legend>Select Identity Verification Method *</legend>
              <label className={method === "BVN" ? styles.activeMethod : ""}>
                <input
                  type="radio"
                  name="nigerianDocument"
                  checked={method === "BVN"}
                  onChange={() => onMethodChange("BVN")}
                />
                Bank Verification Number (BVN)
              </label>
              <label className={method === "NIN" ? styles.activeMethod : ""}>
                <input
                  type="radio"
                  name="nigerianDocument"
                  checked={method === "NIN"}
                  onChange={() => onMethodChange("NIN")}
                />
                National ID (NIN)
              </label>
            </fieldset>
            <label className={styles.field}>
              <span>{method} number</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={11}
                pattern="[0-9]{11}"
                value={identifier}
                onChange={(event) =>
                  onIdentifierChange(
                    event.target.value.replace(/\D/g, "").slice(0, 11),
                  )
                }
                placeholder="e.g., 22323491823"
                required
              />
              <small>
                Dial *565*0# on your registered mobile number to check BVN. Your
                identifier is securely transmitted to the verification provider.
              </small>
              {sandboxTestIdentifiers && (
                <small className={styles.privacyHint} role="note">
                  Dojah sandbox test IDs only: BVN {sandboxTestIdentifiers.BVN},
                  NIN {sandboxTestIdentifiers.NIN}. Never use these for real
                  verification.
                </small>
              )}
            </label>
          </>
        ) : (
          <>
            <fieldset className={styles.methodTabs}>
              <legend>Select Identity Verification Method *</legend>
              <label
                className={method === "PASSPORT" ? styles.activeMethod : ""}
              >
                <input
                  type="radio"
                  name="internationalDocument"
                  checked={method === "PASSPORT"}
                  onChange={() => onMethodChange("PASSPORT")}
                />
                Passport
              </label>
              <label
                className={
                  method === "DRIVING_LICENSE" ? styles.activeMethod : ""
                }
              >
                <input
                  type="radio"
                  name="internationalDocument"
                  checked={method === "DRIVING_LICENSE"}
                  onChange={() => onMethodChange("DRIVING_LICENSE")}
                />
                Driver’s License
              </label>
            </fieldset>
            <div className={styles.field}>
              <span>
                Upload {method === "PASSPORT" ? "passport" : "driver’s license"}
              </span>
              <IdentityDocumentUpload
                value={documentImage}
                onChange={onDocumentChange}
              />
            </div>
          </>
        )}

        {Boolean(failureReason || submissionError || formError) && (
          <p className={styles.errorMessage} role="alert">
            {formError ||
              failureReason ||
              getAuthErrorMessage(
                submissionError,
                "We couldn’t complete the verification request.",
              )}
          </p>
        )}

        <div className={styles.formFooter}>
          <span />
          <button className={styles.primaryButton} type="submit">
            Continue
          </button>
        </div>
        <p className={styles.privacyHint}>
          Your identity details are sent securely to Dojah for verification and
          are not stored as plain text.
        </p>
      </form>
    </>
  );
}

function SupplementaryIdentityDetails({
  method,
  identifier,
  sandboxTestIdentifiers,
  selfieImage,
  failureReason,
  error,
  isSubmitting,
  onMethodChange,
  onIdentifierChange,
  onSelfieChange,
  onSubmit,
}: {
  method: "BVN" | "NIN";
  identifier: string;
  sandboxTestIdentifiers: KycStatus["sandboxTestIdentifiers"];
  selfieImage: string | null;
  failureReason: string | null;
  error: unknown;
  isSubmitting: boolean;
  onMethodChange: (method: "BVN" | "NIN") => void;
  onIdentifierChange: (identifier: string) => void;
  onSelfieChange: (image: string | null) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <>
      <div className={styles.panelHeading}>
        <h2>Verify BVN or NIN for your salary account</h2>
        <p>
          Your passport or driver’s license is approved. HePaid requires a
          verified BVN or NIN to provision your dedicated salary account, so
          we’ll verify this separately with Dojah.
        </p>
      </div>
      <form className={styles.form} onSubmit={onSubmit}>
        <fieldset className={styles.methodTabs}>
          <legend>Select identity verification method</legend>
          <label className={method === "BVN" ? styles.activeMethod : ""}>
            <input
              type="radio"
              name="salaryAccountIdentityMethod"
              checked={method === "BVN"}
              onChange={() => onMethodChange("BVN")}
            />
            Bank Verification Number (BVN)
          </label>
          <label className={method === "NIN" ? styles.activeMethod : ""}>
            <input
              type="radio"
              name="salaryAccountIdentityMethod"
              checked={method === "NIN"}
              onChange={() => onMethodChange("NIN")}
            />
            National ID (NIN)
          </label>
        </fieldset>
        <label className={styles.field}>
          <span>{method} number</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={11}
            pattern="[0-9]{11}"
            value={identifier}
            onChange={(event) =>
              onIdentifierChange(
                event.target.value.replace(/\D/g, "").slice(0, 11),
              )
            }
            placeholder="Enter your 11-digit number"
            required
          />
          <small>
            Your identifier is sent securely to Dojah for verification and is
            not stored as plain text.
          </small>
          {sandboxTestIdentifiers && (
            <small className={styles.privacyHint} role="note">
              Dojah sandbox test IDs only: BVN {sandboxTestIdentifiers.BVN}, NIN{" "}
              {sandboxTestIdentifiers.NIN}. Never use these for real
              verification.
            </small>
          )}
        </label>
        <div className={styles.field}>
          <span>Selfie verification</span>
          <SelfieCapture value={selfieImage} onChange={onSelfieChange} />
        </div>
        {Boolean(failureReason || error) && (
          <p className={styles.errorMessage} role="alert">
            {failureReason ??
              getAuthErrorMessage(
                error,
                "We couldn’t complete the verification request.",
              )}
          </p>
        )}
        <div className={styles.formFooter}>
          <button
            className={styles.primaryButton}
            type="submit"
            disabled={isSubmitting || !selfieImage}
          >
            {isSubmitting ? "Verifying..." : "Verify and set up salary account"}
          </button>
        </div>
      </form>
    </>
  );
}

function SelfieStep({
  selfieImage,
  isSubmitting,
  error,
  onSelfieChange,
  onBack,
  onSubmit,
  onSkip,
}: {
  selfieImage: string | null;
  isSubmitting: boolean;
  error: unknown;
  onSelfieChange: (image: string | null) => void;
  onBack: () => void;
  onSubmit: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <div className={styles.stepControls}>
        <button type="button" onClick={onBack} disabled={isSubmitting}>
          <span aria-hidden="true">‹</span> Previous
        </button>
        <button type="button" onClick={onSkip} disabled={isSubmitting}>
          Skip step <span aria-hidden="true">›</span>
        </button>
      </div>
      <div className={styles.panelHeading}>
        <h2>Biometrics Liveness Verification</h2>
        <p>
          Ensure you are in good lighting. Look directly into the camera frame.
        </p>
      </div>
      <SelfieCapture value={selfieImage} onChange={onSelfieChange} />
      {error && (
        <p className={styles.errorMessage} role="alert">
          {getAuthErrorMessage(
            error,
            "We couldn’t complete the verification request.",
          )}
        </p>
      )}
      <div className={styles.formFooter}>
        <button
          className={styles.primaryButton}
          type="button"
          onClick={onSubmit}
          disabled={!selfieImage || isSubmitting}
        >
          {isSubmitting ? "Verifying..." : "Verify identity"}
        </button>
      </div>
      <p className={styles.privacyHint}>
        Dojah checks that your selfie is live and compares it with your identity
        document.
      </p>
    </>
  );
}

function PendingResult({
  isRefreshing,
  onRefresh,
}: {
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className={styles.resultContent}>
      <span
        className={`${styles.resultIcon} ${styles.pendingIcon}`}
        aria-hidden="true"
      >
        …
      </span>
      <h2>Verification in progress</h2>
      <p>
        Your identity check is pending with our verification provider. We’ll
        update the status when a result is available.
      </p>
      <button
        className={styles.primaryButton}
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing}
      >
        {isRefreshing ? "Checking status..." : "Check status"}
      </button>
    </div>
  );
}

function VerifiedResult({
  name,
  method,
  salaryAccountProvisioningStatus,
  onCancel,
  onContinue,
}: {
  name: string;
  method: IdentityDocumentType | null;
  salaryAccountProvisioningStatus:
    KycSubmission["salaryAccountProvisioningStatus"] | null;
  onCancel: () => void;
  onContinue: () => void;
}) {
  const documentName =
    method === "DRIVING_LICENSE"
      ? "driver’s license"
      : method === "PASSPORT"
        ? "passport"
        : (method ?? "identity");
  const accountMessage =
    salaryAccountProvisioningStatus === null
      ? "We couldn’t load your salary account status. Check it again from the dashboard."
      : {
          NOT_STARTED:
            "No salary account is available yet. You can retry setup from this page.",
          ACTIVE: "Your dedicated salary account is ready to receive salary.",
          PENDING:
            "Your salary account is being provisioned. Check your dashboard for updates.",
          FAILED:
            "Your identity is approved, but salary account setup did not complete. You can retry it from this page.",
          BVN_NIN_REQUIRED:
            "An additional BVN or NIN verification is required to set up your salary account.",
          EMAIL_VERIFICATION_REQUIRED:
            "Verify your email address before your salary account can be provisioned.",
        }[salaryAccountProvisioningStatus];

  return (
    <div
      className={styles.successOverlay}
      onClick={onCancel}
      role="presentation"
    >
      <section
        className={styles.successModal}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kyc-success-title"
        aria-describedby="kyc-success-description"
      >
        <ModalCloseButton
          ariaLabel="Close verification confirmation"
          onClose={onCancel}
        />
        <div className={styles.successArtwork}>
          <Image src={assets.kycSuccessIcon} alt="" width={116} height={116} />
        </div>
        <h2 id="kyc-success-title">Identity Approved</h2>
        <p id="kyc-success-description">
          Your {documentName} and liveness check have been authenticated by the
          provider, {name.trim().split(/\s+/)[0] || "there"}.
        </p>
        <p>{accountMessage}</p>
        <div className={styles.successModalFooter}>
          <button className={styles.primaryButton} onClick={onContinue}>
            Continue to Setup Checklist
          </button>
        </div>
      </section>
    </div>
  );
}
