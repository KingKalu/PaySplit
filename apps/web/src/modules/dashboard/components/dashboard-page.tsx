"use client";

import axios from "axios";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { assets } from "../../../config/assets";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import {
  resolveBankAccount,
  type BeneficiaryCategory,
  type ResolvedAccount,
  type SupportedBank,
} from "../../beneficiaries/api/beneficiaries-api";
import { useCreateBeneficiaryMutation } from "../../beneficiaries/mutations/use-create-beneficiary-mutation";
import { useBeneficiariesQuery } from "../../beneficiaries/queries/use-beneficiaries-query";
import { useSupportedBanksQuery } from "../../beneficiaries/queries/use-supported-banks-query";
import { useKycStatusQuery } from "../../kyc/queries/use-kyc-status-query";
import { useUpdateProfileMutation } from "../../users/mutations/use-update-profile-mutation";
import { useProfileQuery } from "../../users/queries/use-profile-query";
import { useCreateWalletMutation } from "../../wallets/mutations/use-create-wallet-mutation";
import { useWalletsQuery } from "../../wallets/queries/use-wallets-query";
import type { WalletCategory } from "../../wallets/api/wallets-api";
import { useCreateSplitRuleMutation } from "../../split-rules/mutations/use-create-split-rule-mutation";
import { useSplitRulesQuery } from "../../split-rules/queries/use-split-rules-query";
import styles from "./dashboard-page.module.css";

type SetupStep = "income" | "wallet" | "recipient" | "rules";
type RuleDestination = "WALLET" | "BENEFICIARY";
type AllocationMethod = "FIXED_AMOUNT" | "PERCENTAGE";

const setupSteps: Array<{
  id: SetupStep;
  title: string;
  description: string;
  icon: string;
}> = [
  {
    id: "income",
    title: "Income",
    description: "Salary Info",
    icon: assets.setupIncomeIcon,
  },
  {
    id: "wallet",
    title: "Wallets",
    description: "Savings Pocket",
    icon: assets.setupWalletIcon,
  },
  {
    id: "recipient",
    title: "Recipients",
    description: "Beneficiary",
    icon: assets.setupRecipientIcon,
  },
  {
    id: "rules",
    title: "Rules",
    description: "Split Strategy",
    icon: assets.setupRulesIcon,
  },
];

const walletCategories: Array<{ value: WalletCategory; label: string }> = [
  { value: "SAVINGS", label: "Savings" },
  { value: "EMERGENCY", label: "Emergency" },
  { value: "RENT", label: "Rent" },
  { value: "BILLS", label: "Bills" },
  { value: "EDUCATION", label: "Education" },
  { value: "TRAVEL", label: "Travel" },
  { value: "INVESTMENT", label: "Investment" },
  { value: "OTHER", label: "Other" },
];

const beneficiaryCategories: Array<{
  value: BeneficiaryCategory;
  label: string;
}> = [
  { value: "FAMILY", label: "Family" },
  { value: "PERSONAL", label: "Personal" },
  { value: "RENT", label: "Rent" },
  { value: "UTILITIES", label: "Utilities" },
  { value: "EDUCATION", label: "Education" },
  { value: "BILLS", label: "Bills" },
  { value: "OTHER", label: "Other" },
];

const stepOrder: SetupStep[] = ["income", "wallet", "recipient", "rules"];
const getStepIndex = (step: SetupStep) => stepOrder.indexOf(step);
const setupStorageKey = (userId: string) => `paysplit-setup-step:${userId}`;

const apiErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return fallback;
};

const formatMoney = (value: string | null | undefined): string => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 0,
      }).format(amount)
    : "—";
};

const ordinal = (day: number) => {
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th");
  return `${day}${suffix}`;
};

export function DashboardPage() {
  const router = useRouter();
  const currentUser = useCurrentUserQuery();
  const isSignedIn = Boolean(currentUser.data);
  const profile = useProfileQuery(isSignedIn);
  const kyc = useKycStatusQuery(isSignedIn);
  const wallets = useWalletsQuery(isSignedIn);
  const beneficiaries = useBeneficiariesQuery(isSignedIn);
  const rules = useSplitRulesQuery(isSignedIn);
  const updateProfile = useUpdateProfileMutation();
  const createWallet = useCreateWalletMutation();
  const createBeneficiary = useCreateBeneficiaryMutation();
  const createRule = useCreateSplitRuleMutation();
  const [step, setStep] = useState<SetupStep>("income");
  const [salaryEmployer, setSalaryEmployer] = useState("");
  const [monthlySalaryAmount, setMonthlySalaryAmount] = useState("");
  const [expectedSalaryDay, setExpectedSalaryDay] = useState("28");
  const [walletName, setWalletName] = useState("");
  const [walletCategory, setWalletCategory] =
    useState<WalletCategory>("EMERGENCY");
  const [targetAmount, setTargetAmount] = useState("");
  const [hasTargetAmount, setHasTargetAmount] = useState(true);
  const [bankCode, setBankCode] = useState("");
  const [beneficiaryCategory, setBeneficiaryCategory] =
    useState<BeneficiaryCategory>("PERSONAL");
  const [accountNumber, setAccountNumber] = useState("");
  const [paymentNarration, setPaymentNarration] = useState("");
  const [resolvedAccount, setResolvedAccount] =
    useState<ResolvedAccount | null>(null);
  const [accountLookupError, setAccountLookupError] = useState("");
  const [isResolvingAccount, setIsResolvingAccount] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [destinationType, setDestinationType] =
    useState<RuleDestination>("WALLET");
  const [destinationId, setDestinationId] = useState("");
  const [allocationMethod, setAllocationMethod] =
    useState<AllocationMethod>("FIXED_AMOUNT");
  const [allocationValue, setAllocationValue] = useState("");
  const [priority, setPriority] = useState("1");
  const [formError, setFormError] = useState("");
  const banksQuery = useSupportedBanksQuery(
    isSignedIn && step === "recipient",
  );

  useEffect(() => {
    if (!profile.data) return;
    setSalaryEmployer(profile.data.salaryEmployer ?? "");
    setMonthlySalaryAmount(profile.data.monthlySalaryAmount ?? "");
    if (profile.data.expectedSalaryDay) {
      setExpectedSalaryDay(String(profile.data.expectedSalaryDay));
    }
  }, [profile.data]);

  useEffect(() => {
    const userId = currentUser.data?.id;
    if (
      !userId ||
      !profile.data ||
      !wallets.data ||
      !beneficiaries.data ||
      !rules.data
    ) {
      return;
    }

    if (rules.data.length > 0) return;

    const storedStep = window.localStorage.getItem(setupStorageKey(userId));
    if (storedStep && stepOrder.includes(storedStep as SetupStep)) {
      setStep(storedStep as SetupStep);
      return;
    }

    if (wallets.data.length && beneficiaries.data.length) {
      setStep("rules");
    } else if (wallets.data.length) {
      setStep("recipient");
    } else if (profile.data.salaryEmployer && profile.data.monthlySalaryAmount) {
      setStep("wallet");
    }
  }, [
    beneficiaries.data,
    currentUser.data?.id,
    profile.data,
    rules.data,
    wallets.data,
  ]);

  useEffect(() => {
    const userId = currentUser.data?.id;
    if (
      userId &&
      profile.data &&
      wallets.data &&
      beneficiaries.data &&
      rules.data &&
      !rules.data.length
    ) {
      window.localStorage.setItem(setupStorageKey(userId), step);
    }
  }, [
    beneficiaries.data,
    currentUser.data?.id,
    profile.data,
    rules.data,
    step,
    wallets.data,
  ]);

  const goToStep = (nextStep: SetupStep) => {
    setFormError("");
    setStep(nextStep);
  };

  const handleIncomeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    try {
      await updateProfile.mutateAsync({
        salaryEmployer: salaryEmployer.trim(),
        monthlySalaryAmount: monthlySalaryAmount.trim(),
        expectedSalaryDay: Number(expectedSalaryDay),
      });
      goToStep("wallet");
    } catch (error) {
      setFormError(
        apiErrorMessage(error, "We couldn’t save your salary details."),
      );
    }
  };

  const handleIncomeSkip = () => goToStep("wallet");

  const handleWalletSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    try {
      await createWallet.mutateAsync({
        name: walletName.trim(),
        category: walletCategory,
        targetAmount: hasTargetAmount ? targetAmount.trim() : null,
      });
      setWalletName("");
      setTargetAmount("");
      goToStep("recipient");
    } catch (error) {
      setFormError(apiErrorMessage(error, "We couldn’t create this Wallet."));
    }
  };

  const selectedBank = banksQuery.data?.find((bank) => bank.code === bankCode);

  const handleResolveAccount = async () => {
    setAccountLookupError("");
    setResolvedAccount(null);
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
      setAccountLookupError("Choose a bank and enter a valid 10-digit account number.");
      return;
    }

    setIsResolvingAccount(true);
    try {
      const account = await resolveBankAccount(bankCode, accountNumber);
      setResolvedAccount(account);
    } catch (error) {
      setAccountLookupError(
        apiErrorMessage(
          error,
          "We couldn’t verify those account details. Check them and try again.",
        ),
      );
    } finally {
      setIsResolvingAccount(false);
    }
  };

  const handleBeneficiarySubmit = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setFormError("");
    if (!resolvedAccount || !selectedBank) {
      setFormError("Verify the bank account before continuing.");
      return;
    }

    try {
      await createBeneficiary.mutateAsync({
        name: resolvedAccount.accountName,
        category: beneficiaryCategory,
        bankCode: selectedBank.code,
        bankName: selectedBank.name,
        accountNumber,
        accountName: resolvedAccount.accountName,
        paymentNarration: paymentNarration.trim() || undefined,
      });
      setAccountNumber("");
      setPaymentNarration("");
      setResolvedAccount(null);
      goToStep("rules");
    } catch (error) {
      setFormError(
        apiErrorMessage(error, "We couldn’t save this Beneficiary."),
      );
    }
  };

  const handleRuleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (!destinationId) {
      setFormError("Choose a Wallet or Beneficiary for this rule.");
      return;
    }

    const ruleInput =
      destinationType === "WALLET"
        ? {
            name: ruleName.trim(),
            destinationType: "WALLET" as const,
            walletId: destinationId,
            allocationMethod,
            allocationValue: allocationValue.trim(),
            priority: Number(priority),
          }
        : {
            name: ruleName.trim(),
            destinationType: "BENEFICIARY" as const,
            beneficiaryId: destinationId,
            allocationMethod,
            allocationValue: allocationValue.trim(),
            priority: Number(priority),
          };

    try {
      await createRule.mutateAsync(ruleInput);
      const userId = currentUser.data?.id;
      if (userId) window.localStorage.removeItem(setupStorageKey(userId));
    } catch (error) {
      setFormError(apiErrorMessage(error, "We couldn’t save this split rule."));
    }
  };

  if (currentUser.isPending) {
    return <DashboardMessage>Checking your account…</DashboardMessage>;
  }

  if (currentUser.isError) {
    return (
      <DashboardMessage>
        <p>We couldn’t load your account. Please try again.</p>
        <button type="button" onClick={() => void currentUser.refetch()}>
          Try again
        </button>
      </DashboardMessage>
    );
  }

  if (!currentUser.data) {
    return (
      <DashboardMessage>
        <p>Sign in to continue to your dashboard.</p>
        <Link href="/">Go to PaySplit</Link>
      </DashboardMessage>
    );
  }

  const dataQueries = [profile, kyc, wallets, beneficiaries, rules];
  const failedQuery = dataQueries.find((query) => query.isError);
  if (failedQuery) {
    return (
      <DashboardMessage>
        <p>We couldn’t load your setup details. Please try again.</p>
        <button
          type="button"
          onClick={() => void Promise.all(dataQueries.map((query) => query.refetch()))}
        >
          Try again
        </button>
      </DashboardMessage>
    );
  }

  if (dataQueries.some((query) => query.isPending)) {
    return <DashboardMessage>Loading your dashboard…</DashboardMessage>;
  }

  const setupComplete = (rules.data?.length ?? 0) > 0;
  const hasDraftRules = rules.data?.some((rule) => rule.status === "DRAFT");
  const isKycVerified = kyc.data?.status === "VERIFIED";
  const stepIndex = getStepIndex(step);
  const walletBalance = wallets.data?.reduce(
    (total, wallet) => total + Number(wallet.balance),
    0,
  );

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="PaySplit home">
          <Image src={assets.brandMark} alt="" width={28} height={28} />
          <span>Paysplit</span>
        </Link>
        <nav className={styles.navigation} aria-label="Main navigation">
          <a className={styles.navActive} href="/dashboard">Dashboard</a>
          <span>Transactions</span>
          <span>My Wallets</span>
          <span>Split Rules</span>
        </nav>
        <div className={styles.userArea}>
          <span className={styles.avatar} aria-hidden="true">
            {currentUser.data.name.slice(0, 1).toUpperCase()}
          </span>
          <span>{currentUser.data.name}</span>
        </div>
      </header>

      <section className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Your salary, your plan</p>
          <h1>
            Good afternoon, {currentUser.data.name.trim().split(/\s+/)[0]}
          </h1>
          <p>Here’s what’s happening with your salary.</p>
        </div>
        {isKycVerified ? (
          <span className={styles.verifiedBadge}>Identity verified</span>
        ) : (
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => router.push("/kyc")}
          >
            Complete verification
          </button>
        )}
      </section>

      <section className={styles.overview} aria-label="Financial overview">
        <article className={styles.summaryCard}>
          <span>Monthly salary</span>
          <strong>{formatMoney(profile.data?.monthlySalaryAmount)}</strong>
          <small>{profile.data?.salaryEmployer ?? "Salary details not set"}</small>
        </article>
        <article className={styles.summaryCard}>
          <span>Total Wallet balance</span>
          <strong>{formatMoney(String(walletBalance ?? 0))}</strong>
          <small>{wallets.data?.length ?? 0} Wallets</small>
        </article>
        <article className={styles.summaryCard}>
          <span>Next expected payday</span>
          <strong>
            {profile.data?.expectedSalaryDay
              ? ordinal(profile.data.expectedSalaryDay)
              : "Not set"}
          </strong>
          <small>Expected date, not a confirmed payment</small>
        </article>
      </section>

      <section className={styles.lowerGrid}>
        <article className={styles.panel}>
          <div className={styles.panelHeading}>
            <h2>My Wallets</h2>
            <span>{wallets.data?.length ?? 0} total</span>
          </div>
          {wallets.data?.length ? (
            <ul className={styles.destinationList}>
              {wallets.data.map((wallet) => (
                <li key={wallet.id}>
                  <span className={styles.destinationMark}>W</span>
                  <span>
                    <strong>{wallet.name}</strong>
                    <small>{wallet.category.toLowerCase()}</small>
                  </span>
                  <b>{formatMoney(wallet.balance)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.emptyState}>Your Wallets will appear here.</p>
          )}
        </article>
        <article className={styles.panel}>
          <div className={styles.panelHeading}>
            <h2>Recent activity</h2>
            <span>Transactions</span>
          </div>
          <p className={styles.emptyState}>
            Transactions will appear here after salary is received.
          </p>
        </article>
      </section>

      {!isKycVerified && (
        <div className={styles.notice} role="status">
          Complete identity verification to unlock financial features.
        </div>
      )}

      {isKycVerified && !setupComplete && (
        <div className={styles.backdrop}>
          <section
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="setup-title"
          >
            <header className={styles.dialogHeader}>
              <h2 id="setup-title">Configure your Salary Partitions</h2>
              <p>Complete 5 steps to activate automated payroll distribution.</p>
            </header>

            <ol className={styles.progress} aria-label="Setup progress">
              {setupSteps.map((item, index) => {
                const isComplete = index < stepIndex;
                const isActive = index === stepIndex;
                return (
                  <li
                    className={`${styles.progressItem} ${
                      isComplete ? styles.progressComplete : ""
                    } ${isActive ? styles.progressActive : ""}`}
                    key={item.id}
                    aria-current={isActive ? "step" : undefined}
                  >
                    <span className={styles.progressIcon}>
                      <Image src={item.icon} alt="" width={20} height={20} />
                    </span>
                    <span className={styles.progressTitle}>{item.title}</span>
                    <small>{item.description}</small>
                  </li>
                );
              })}
            </ol>

            <div className={styles.formArea}>
              {step === "income" && (
                <form onSubmit={(event) => void handleIncomeSubmit(event)}>
                  <h3>Salary Income Source</h3>
                  <label className={styles.field}>
                    <span>Employer *</span>
                    <input
                      autoComplete="organization"
                      maxLength={100}
                      onChange={(event) => setSalaryEmployer(event.target.value)}
                      placeholder="e.g. Talent Nation"
                      required
                      value={salaryEmployer}
                    />
                  </label>
                  <div className={styles.fieldGrid}>
                    <label className={styles.field}>
                      <span>Monthly Salary Amount (₦)</span>
                      <input
                        inputMode="decimal"
                        min="0.01"
                        onChange={(event) =>
                          setMonthlySalaryAmount(event.target.value)
                        }
                        placeholder="e.g. ₦850,000"
                        required
                        type="number"
                        value={monthlySalaryAmount}
                      />
                    </label>
                    <label className={styles.field}>
                      <span>Expected Payday Day of Month</span>
                      <select
                        onChange={(event) =>
                          setExpectedSalaryDay(event.target.value)
                        }
                        value={expectedSalaryDay}
                      >
                        {Array.from({ length: 31 }, (_, index) => index + 1).map(
                          (day) => (
                            <option key={day} value={day}>
                              {ordinal(day)}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>
                  {formError && <p className={styles.error}>{formError}</p>}
                  <footer className={styles.formFooter}>
                    <button
                      className={styles.secondaryButton}
                      onClick={handleIncomeSkip}
                      type="button"
                    >
                      Skip
                    </button>
                    <button
                      className={styles.primaryButton}
                      disabled={updateProfile.isPending || !salaryEmployer.trim()}
                      type="submit"
                    >
                      {updateProfile.isPending ? "Saving…" : "Next"}
                    </button>
                  </footer>
                </form>
              )}

              {step === "wallet" && (
                <form onSubmit={(event) => void handleWalletSubmit(event)}>
                  <h3>Create First Wallet</h3>
                  <div className={styles.fieldGrid}>
                    <label className={styles.field}>
                      <span>Wallet Name *</span>
                      <input
                        maxLength={100}
                        onChange={(event) => setWalletName(event.target.value)}
                        placeholder="e.g. Children school fees"
                        required
                        value={walletName}
                      />
                    </label>
                    <label className={styles.field}>
                      <span>Select Category</span>
                      <select
                        onChange={(event) =>
                          setWalletCategory(event.target.value as WalletCategory)
                        }
                        value={walletCategory}
                      >
                        {walletCategories.map((category) => (
                          <option key={category.value} value={category.value}>
                            {category.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span>Budget Target Amount (₦)</span>
                      <input
                        disabled={!hasTargetAmount}
                        inputMode="decimal"
                        min="0.01"
                        onChange={(event) =>
                          setTargetAmount(event.target.value)
                        }
                        placeholder="e.g. ₦1,500,000"
                        required={hasTargetAmount}
                        type="number"
                        value={targetAmount}
                      />
                    </label>
                    <span aria-hidden="true" />
                  </div>
                  <label className={styles.checkboxField}>
                    <input
                      checked={!hasTargetAmount}
                      onChange={(event) =>
                        setHasTargetAmount(!event.target.checked)
                      }
                      type="checkbox"
                    />
                    <span>No Targeted Amount</span>
                  </label>
                  {formError && <p className={styles.error}>{formError}</p>}
                  <footer className={styles.formFooter}>
                    <button
                      className={styles.secondaryButton}
                      onClick={() => goToStep("income")}
                      type="button"
                    >
                      Go Back
                    </button>
                    <button
                      className={styles.primaryButton}
                      disabled={createWallet.isPending}
                      type="submit"
                    >
                      {createWallet.isPending ? "Creating…" : "Next"}
                    </button>
                  </footer>
                </form>
              )}

              {step === "recipient" && (
                <form onSubmit={(event) => void handleBeneficiarySubmit(event)}>
                  <h3>Create First Recipient/Beneficiary</h3>
                  <div className={styles.recipientCard}>
                    <label className={styles.field}>
                      <span>Bank Name *</span>
                      <select
                        onChange={(event) => {
                          setBankCode(event.target.value);
                          setResolvedAccount(null);
                          setAccountLookupError("");
                        }}
                        required
                        value={bankCode}
                      >
                        <option value="">
                          {banksQuery.isPending
                            ? "Loading banks…"
                            : "Select a bank"}
                        </option>
                        {banksQuery.data?.map((bank: SupportedBank) => (
                          <option key={bank.code} value={bank.code}>
                            {bank.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {banksQuery.isError && (
                      <p className={styles.error}>
                        Supported banks are unavailable.{" "}
                        <button
                          className={styles.textButton}
                          onClick={() => void banksQuery.refetch()}
                          type="button"
                        >
                          Try again
                        </button>
                      </p>
                    )}
                    <div className={styles.fieldGrid}>
                      <label className={styles.field}>
                        <span>Account Number (10 Digits)</span>
                        <input
                          autoComplete="off"
                          inputMode="numeric"
                          maxLength={10}
                          onChange={(event) => {
                            setAccountNumber(
                              event.target.value.replace(/\D/g, "").slice(0, 10),
                            );
                            setResolvedAccount(null);
                            setAccountLookupError("");
                          }}
                          pattern="\d{10}"
                          placeholder="e.g. 1234567890"
                          required
                          value={accountNumber}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>Select Category</span>
                        <select
                          onChange={(event) =>
                            setBeneficiaryCategory(
                              event.target.value as BeneficiaryCategory,
                            )
                          }
                          value={beneficiaryCategory}
                        >
                          {beneficiaryCategories.map((category) => (
                            <option key={category.value} value={category.value}>
                              {category.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className={styles.lookupRow}>
                      <button
                        className={styles.textButton}
                        disabled={
                          isResolvingAccount ||
                          !bankCode ||
                          !/^\d{10}$/.test(accountNumber)
                        }
                        onClick={() => void handleResolveAccount()}
                        type="button"
                      >
                        {isResolvingAccount ? "Verifying…" : "Verify account"}
                      </button>
                      {resolvedAccount && (
                        <span className={styles.verifiedAccount}>
                          {resolvedAccount.accountName}
                          <b aria-label="Account verified">✓</b>
                        </span>
                      )}
                    </div>
                    {accountLookupError && (
                      <p className={styles.error} role="alert">
                        {accountLookupError}
                      </p>
                    )}
                    <label className={styles.field}>
                      <span>Payment Narration / Reference Note (optional)</span>
                      <input
                        maxLength={200}
                        onChange={(event) =>
                          setPaymentNarration(event.target.value)
                        }
                        placeholder="e.g. payment for rent"
                        value={paymentNarration}
                      />
                    </label>
                  </div>
                  {formError && <p className={styles.error}>{formError}</p>}
                  <footer className={styles.formFooter}>
                    <button
                      className={styles.secondaryButton}
                      onClick={() => goToStep("wallet")}
                      type="button"
                    >
                      Go Back
                    </button>
                    <button
                      className={styles.primaryButton}
                      disabled={
                        createBeneficiary.isPending ||
                        banksQuery.isError ||
                        !resolvedAccount
                      }
                      type="submit"
                    >
                      {createBeneficiary.isPending ? "Saving…" : "Next"}
                    </button>
                  </footer>
                </form>
              )}

              {step === "rules" && (
                <form onSubmit={(event) => void handleRuleSubmit(event)}>
                  <h3>Create First Split Rule</h3>
                  <div className={styles.fieldGrid}>
                    <label className={styles.field}>
                      <span>Rule Name *</span>
                      <input
                        maxLength={100}
                        onChange={(event) => setRuleName(event.target.value)}
                        placeholder="e.g. Payment for rent"
                        required
                        value={ruleName}
                      />
                    </label>
                    <label className={styles.field}>
                      <span>Priority</span>
                      <select
                        onChange={(event) => setPriority(event.target.value)}
                        value={priority}
                      >
                        {Array.from({ length: 10 }, (_, index) => index + 1).map(
                          (level) => (
                            <option key={level} value={level}>
                              {level}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>
                  <fieldset className={styles.destinationOptions}>
                    <legend>Destination Type *</legend>
                    <label>
                      <input
                        checked={destinationType === "WALLET"}
                        name="destinationType"
                        onChange={() => {
                          setDestinationType("WALLET");
                          setDestinationId("");
                        }}
                        type="radio"
                      />
                      <span className={styles.destinationOptionIcon}>▣</span>
                      <span>
                        <strong>Move to Wallet</strong>
                        <small>Internal budget, savings account</small>
                      </span>
                    </label>
                    <label>
                      <input
                        checked={destinationType === "BENEFICIARY"}
                        name="destinationType"
                        onChange={() => {
                          setDestinationType("BENEFICIARY");
                          setDestinationId("");
                        }}
                        type="radio"
                      />
                      <span className={styles.destinationOptionIcon}>◉</span>
                      <span>
                        <strong>Send to Beneficiary</strong>
                        <small>External bank payout</small>
                      </span>
                    </label>
                  </fieldset>
                  <label className={styles.field}>
                    <span>{destinationType === "WALLET" ? "Select Wallet *" : "Select Beneficiary *"}</span>
                    <select
                      onChange={(event) => setDestinationId(event.target.value)}
                      required
                      value={destinationId}
                    >
                      <option value="">Choose a destination</option>
                      {destinationType === "WALLET"
                        ? wallets.data?.map((wallet) => (
                            <option key={wallet.id} value={wallet.id}>
                              {wallet.name}
                            </option>
                          ))
                        : beneficiaries.data?.map((beneficiary) => (
                            <option key={beneficiary.id} value={beneficiary.id}>
                              {beneficiary.name} — {beneficiary.bankName}
                            </option>
                          ))}
                    </select>
                  </label>
                  <div className={styles.field}>
                    <span>Allocation Method &amp; Value *</span>
                    <div className={styles.segmentedControl}>
                      <button
                        aria-pressed={allocationMethod === "FIXED_AMOUNT"}
                        onClick={() => setAllocationMethod("FIXED_AMOUNT")}
                        type="button"
                      >
                        Fixed Amount (₦)
                      </button>
                      <button
                        aria-pressed={allocationMethod === "PERCENTAGE"}
                        onClick={() => setAllocationMethod("PERCENTAGE")}
                        type="button"
                      >
                        Percentage (%)
                      </button>
                    </div>
                    <input
                      inputMode="decimal"
                      max={allocationMethod === "PERCENTAGE" ? 100 : undefined}
                      min="0.01"
                      onChange={(event) => setAllocationValue(event.target.value)}
                      placeholder={
                        allocationMethod === "FIXED_AMOUNT"
                          ? "e.g. ₦30,000"
                          : "e.g. 10"
                      }
                      required
                      step="0.01"
                      type="number"
                      value={allocationValue}
                    />
                  </div>
                  {formError && <p className={styles.error}>{formError}</p>}
                  <p className={styles.draftNotice}>
                    This rule will be saved as a draft. It won’t move money until
                    split execution is available.
                  </p>
                  <footer className={styles.formFooter}>
                    <button
                      className={styles.secondaryButton}
                      onClick={() => goToStep("recipient")}
                      type="button"
                    >
                      Go Back
                    </button>
                    <button
                      className={styles.primaryButton}
                      disabled={createRule.isPending}
                      type="submit"
                    >
                      {createRule.isPending
                        ? "Saving…"
                        : "Complete Setup & Launch Dashboard"}
                    </button>
                  </footer>
                </form>
              )}
            </div>
          </section>
        </div>
      )}

      {setupComplete && (
        <div className={styles.setupBanner} role="status">
          Your setup is saved.
          {hasDraftRules &&
            " Split rules are drafts and will not execute until split processing is enabled."}
        </div>
      )}
    </main>
  );
}

function DashboardMessage({ children }: { children: React.ReactNode }) {
  return <main className={styles.message}>{children}</main>;
}
