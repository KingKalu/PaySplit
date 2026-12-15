"use client";

import axios from "axios";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  House,
  Landmark,
  Plane,
  Plus,
  Search,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { assets } from "../../../config/assets";
import { PageTitle } from "../../../components/page-title";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { useSignOutMutation } from "../../auth/mutations/use-auth-mutations";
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
import { useRunSplitNowMutation } from "../../split-executions/mutations/use-run-split-now-mutation";
import { useSalaryAccountsQuery } from "../../salary-accounts/queries/use-salary-accounts-query";
import { getSalaryAccountProvisioningStatus } from "../../salary-accounts/api/salary-accounts-api";
import { useTransactionsQuery } from "../../transactions/queries/use-transactions-query";
import {
  getTransactionStatementCsv,
  type Transaction,
} from "../../transactions/api/transactions-api";
import { ModalCloseButton } from "../../../components/modal-close-button";
import { DashboardBannerCarousel } from "./dashboard-banner-carousel";
import { DestinationsNavigation } from "../../destinations/components/destinations-navigation";
import { useDashboardSummaryQuery } from "../queries/use-dashboard-summary-query";
import styles from "./dashboard-page.module.css";

type SetupStep = "income" | "wallet" | "recipient" | "rules";
type RuleDestination = "WALLET" | "BENEFICIARY";
type AllocationMethod = "FIXED_AMOUNT" | "PERCENTAGE";
type ActivityFilter = "ALL" | "WALLETS" | "BENEFICIARIES";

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

const formatCompactMoney = (value: number): string =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    notation: "compact",
    maximumFractionDigits: 0,
  }).format(value);

const formatDate = (value: string | Date | null | undefined): string => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-NG", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
};

const walletIcons = {
  SAVINGS: WalletCards,
  EMERGENCY: ShieldCheck,
  RENT: House,
  BILLS: CircleDollarSign,
  EDUCATION: GraduationCap,
  TRAVEL: Plane,
  INVESTMENT: CircleDollarSign,
  OTHER: WalletCards,
} satisfies Record<WalletCategory, typeof WalletCards>;

const walletColorIndex = {
  SAVINGS: 0,
  EMERGENCY: 2,
  RENT: 2,
  BILLS: 2,
  EDUCATION: 1,
  TRAVEL: 0,
  INVESTMENT: 1,
  OTHER: 3,
} satisfies Record<WalletCategory, number>;

const getTransactionTitle = (transaction: Transaction): string =>
  transaction.description ??
  {
    SALARY_RECEIPT: "Salary received",
    WALLET_ALLOCATION: "Wallet allocation",
    WALLET_RETURN: "Wallet return",
    BENEFICIARY_TRANSFER: "Beneficiary transfer",
    FEE: "Transaction fee",
    REVERSAL: "Transaction reversal",
    OTHER: "Account activity",
  }[transaction.type] ??
  "Account activity";

const getTransactionDestination = (transaction: Transaction): string =>
  transaction.destinations.map((destination) => destination.name).join(", ") ||
  transaction.sources.map((source) => source.name).join(", ") ||
  transaction.reference;

const ordinal = (day: number) => {
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th");
  return `${day}${suffix}`;
};

const getDashboardPeriod = (months: 3 | 6 | 10) => {
  const today = new Date();
  const endDate = today.toISOString().slice(0, 10);
  const startDate = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - months + 1, 1),
  )
    .toISOString()
    .slice(0, 10);
  return { startDate, endDate };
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
  const salaryAccounts = useSalaryAccountsQuery(isSignedIn);
  const transactions = useTransactionsQuery(isSignedIn);
  const updateProfile = useUpdateProfileMutation();
  const createWallet = useCreateWalletMutation();
  const createBeneficiary = useCreateBeneficiaryMutation();
  const createRule = useCreateSplitRuleMutation();
  const runSplitNow = useRunSplitNowMutation();
  const signOut = useSignOutMutation();
  const [step, setStep] = useState<SetupStep>("income");
  const [showSetup, setShowSetup] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showSignOut, setShowSignOut] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [showSalaryBalance, setShowSalaryBalance] = useState(true);
  const [statementExporting, setStatementExporting] = useState(false);
  const [statementExportError, setStatementExportError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("ALL");
  const [chartRange, setChartRange] = useState<3 | 6 | 10>(10);
  const dashboardSummary = useDashboardSummaryQuery(
    isSignedIn,
    getDashboardPeriod(chartRange),
  );
  const [accountCopyMessage, setAccountCopyMessage] = useState("");
  const [signOutError, setSignOutError] = useState("");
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
  const [splitRunError, setSplitRunError] = useState("");
  const banksQuery = useSupportedBanksQuery(isSignedIn && step === "recipient");

  useEffect(() => {
    if (!profile.data) return;
    setSalaryEmployer(profile.data.salaryEmployer ?? "");
    setMonthlySalaryAmount(profile.data.monthlySalaryAmount ?? "");
    if (profile.data.expectedSalaryDay) {
      setExpectedSalaryDay(String(profile.data.expectedSalaryDay));
    }
  }, [profile.data]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("openAccountDetails") === "1") {
      setShowProfile(true);
      window.history.replaceState(window.history.state, "", "/dashboard");
      return;
    }

    const walletId = params.get("createRuleWalletId");
    const requestedStep = params.get("openSetupStep");
    if (!walletId && requestedStep !== "recipient") return;
    if (!kyc.data) return;

    if (kyc.data.status !== "VERIFIED") {
      setShowOnboarding(true);
      window.history.replaceState(window.history.state, "", "/dashboard");
      return;
    }

    if (walletId) {
      if (!wallets.data?.some((wallet) => wallet.id === walletId)) return;
      setDestinationType("WALLET");
      setDestinationId(walletId);
      setStep("rules");
    } else {
      setStep("recipient");
    }
    setShowSetup(true);
    window.history.replaceState(window.history.state, "", "/dashboard");
  }, [kyc.data, wallets.data]);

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

    const inferredStep: SetupStep =
      wallets.data.length && beneficiaries.data.length
        ? "rules"
        : wallets.data.length
          ? "recipient"
          : beneficiaries.data.length
            ? "rules"
            : profile.data.salaryEmployer && profile.data.monthlySalaryAmount
              ? "wallet"
              : "income";
    const storedStep = window.localStorage.getItem(setupStorageKey(userId));
    const resumableStep =
      storedStep && stepOrder.includes(storedStep as SetupStep)
        ? (storedStep as SetupStep)
        : null;
    setStep(
      resumableStep && getStepIndex(resumableStep) > getStepIndex(inferredStep)
        ? resumableStep
        : inferredStep,
    );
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
      setAccountLookupError(
        "Choose a bank and enter a valid 10-digit account number.",
      );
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

  const handleBeneficiarySubmit = async (event: FormEvent<HTMLFormElement>) => {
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
      setShowSetup(false);
    } catch (error) {
      setFormError(apiErrorMessage(error, "We couldn’t save this split rule."));
    }
  };

  const handleRunSplitNow = async () => {
    setSplitRunError("");
    try {
      await runSplitNow.mutateAsync(globalThis.crypto.randomUUID());
    } catch (error) {
      setSplitRunError(
        apiErrorMessage(
          error,
          "We couldn’t start the split. Please try again.",
        ),
      );
    }
  };

  const handleExportStatement = async () => {
    setStatementExportError("");
    setStatementExporting(true);
    try {
      const statement = await getTransactionStatementCsv();
      const url = URL.createObjectURL(statement);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `paysplit-statement-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setStatementExportError(
        apiErrorMessage(error, "We couldn’t export your statement."),
      );
    } finally {
      setStatementExporting(false);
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

  const dataQueries = [
    profile,
    kyc,
    wallets,
    beneficiaries,
    rules,
    salaryAccounts,
    transactions,
    dashboardSummary,
  ];
  const failedQuery = dataQueries.find((query) => query.isError);
  if (failedQuery) {
    return (
      <DashboardMessage>
        <p>We couldn’t load your dashboard details. Please try again.</p>
        <button
          type="button"
          onClick={() =>
            void Promise.all(dataQueries.map((query) => query.refetch()))
          }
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
  const activeRuleCount =
    rules.data?.filter((rule) => rule.status === "ACTIVE").length ?? 0;
  const hasDraftRules = rules.data?.some((rule) => rule.status === "DRAFT");
  const isKycVerified = kyc.data?.status === "VERIFIED";
  const salaryAccountProvisioningStatus = getSalaryAccountProvisioningStatus(
    salaryAccounts.data,
  );
  const stepIndex = getStepIndex(step);
  const hasActiveSalaryAccount = salaryAccountProvisioningStatus === "ACTIVE";
  const activeSalaryAccount = salaryAccounts.data?.find(
    (account) => account.provisioningStatus === "ACTIVE",
  );
  const hasVerifiedSalaryIdentity =
    isKycVerified &&
    (kyc.data?.method === "BVN" ||
      kyc.data?.method === "NIN" ||
      kyc.data?.salaryAccountIdentityVerification?.status === "VERIFIED");
  const canRetrySalaryAccountProvisioning =
    hasVerifiedSalaryIdentity && currentUser.data.emailVerified;
  const isOnboardingComplete =
    isKycVerified && hasActiveSalaryAccount && setupComplete;
  const walletBalance =
    Number(dashboardSummary.data?.wallet.totalBalance ?? "0");
  const targetWalletCount =
    wallets.data?.filter((wallet) => Number(wallet.targetAmount ?? 0) > 0)
      .length ?? 0;
  const transactionRows = transactions.data?.transactions ?? [];
  const splitTotal = Number(
    dashboardSummary.data?.allocation.successfullyAllocated ?? "0",
  );
  const walletAllocations = Number(
    dashboardSummary.data?.allocation.walletAllocated ?? "0",
  );
  const beneficiaryAllocations = Number(
    dashboardSummary.data?.allocation.beneficiaryTransferred ?? "0",
  );
  const totalAllocated = splitTotal;
  const walletShare =
    totalAllocated > 0 ? (walletAllocations / totalAllocated) * 100 : 0;
  const greetingName = currentUser.data.name.trim().split(/\s+/)[0];
  const onboardingDoneCount =
    1 + Number(isKycVerified) + Number(isOnboardingComplete);
  const onboardingProgress = Math.ceil((onboardingDoneCount / 3) * 100);
  const onboardingNextStep = !isKycVerified
    ? kyc.data?.status === "PENDING"
      ? "Your identity verification is pending. Check its status to continue."
      : "Verify your account to unlock splitting and get a dedicated salary account."
    : !hasActiveSalaryAccount
      ? salaryAccountProvisioningStatus === "PENDING"
        ? "Your salary account is being provisioned."
        : !currentUser.data.emailVerified
          ? "Verify your email before setting up a salary account."
          : canRetrySalaryAccountProvisioning
            ? "Salary account setup needs attention. Retry provisioning to continue."
            : "Verify a BVN or NIN to set up your salary account."
      : !setupComplete
        ? "Add your salary details and create your first split rule."
        : "Your account setup is complete.";
  const greetingPeriod =
    new Date().getHours() < 12
      ? "Morning"
      : new Date().getHours() < 17
        ? "Afternoon"
        : "Evening";
  const todayLabel = new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());
  const chartMonths = Array.from({ length: chartRange }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - chartRange + 1 + index);
    return {
      key: `${date.getFullYear()}-${date.getMonth()}`,
      label: new Intl.DateTimeFormat("en-NG", {
        month: "short",
        year: "2-digit",
      }).format(date),
      wallets: 0,
      beneficiaries: 0,
    };
  });
  const monthsByKey = new Map(chartMonths.map((month) => [month.key, month]));
  for (const transaction of transactionRows) {
    if (transaction.status !== "POSTED") continue;
    const date = new Date(transaction.createdAt);
    const month = monthsByKey.get(`${date.getFullYear()}-${date.getMonth()}`);
    if (!month) continue;
    const amount = Number(transaction.amount ?? 0);
    if (transaction.type === "WALLET_ALLOCATION") month.wallets += amount;
    if (transaction.type === "BENEFICIARY_TRANSFER")
      month.beneficiaries -= amount;
  }
  const hasCashFlowActivity = chartMonths.some(
    (month) => month.wallets > 0 || month.beneficiaries < 0,
  );
  const bannerMessages =
    dashboardSummary.data?.recentSplits.map((split) => {
      const status = split.status.toLowerCase().replaceAll("_", " ");
      const allocated = formatMoney(
        String(
          Number(split.walletAllocated) +
            Number(split.beneficiaryTransferred),
        ),
      );
      return `Your ${formatMoney(split.sourceAmount)} salary split ${status}. ${allocated} was allocated to your destinations.`;
    }) ?? [];
  const filteredTransactions = transactionRows.filter((transaction) => {
    const isWallet =
      transaction.type === "WALLET_ALLOCATION" ||
      transaction.type === "WALLET_RETURN";
    const isBeneficiary = transaction.type === "BENEFICIARY_TRANSFER";
    const matchesType =
      activityFilter === "ALL" ||
      (activityFilter === "WALLETS" && isWallet) ||
      (activityFilter === "BENEFICIARIES" && isBeneficiary);
    const search = searchText.trim().toLowerCase();
    const matchesSearch =
      !search ||
      [
        transaction.description,
        transaction.reference,
        getTransactionDestination(transaction),
      ]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLowerCase().includes(search));
    return matchesType && matchesSearch;
  });
  const getTransactionCategory = (transaction: Transaction): string => {
    const walletDestination = transaction.destinations.find(
      (destination) => destination.type === "WALLET",
    );
    const beneficiaryDestination = transaction.destinations.find(
      (destination) => destination.type === "BENEFICIARY",
    );
    const category = walletDestination
      ? wallets.data?.find((wallet) => wallet.id === walletDestination.id)
          ?.category
      : beneficiaryDestination
        ? beneficiaries.data?.find(
            (beneficiary) => beneficiary.id === beneficiaryDestination.id,
          )?.category
        : transaction.type === "SALARY_RECEIPT"
          ? "SALARY"
          : undefined;
    const fallback = transaction.type.replaceAll("_", " ").toLowerCase();
    const label = (category ?? fallback).replaceAll("_", " ").toLowerCase();
    return label.replace(/\b\w/g, (letter) => letter.toUpperCase());
  };
  const handleSignOut = async () => {
    setSignOutError("");
    try {
      await signOut.mutateAsync();
      setShowSignOut(false);
      router.push("/");
    } catch (error) {
      setSignOutError(
        apiErrorMessage(error, "We couldn’t sign you out. Please try again."),
      );
    }
  };
  const handleCopyAccountNumber = async () => {
    if (!activeSalaryAccount) return;
    if (!navigator.clipboard?.writeText) {
      setAccountCopyMessage(
        "Copy isn’t available here. Select and copy the account number.",
      );
      return;
    }

    try {
      await navigator.clipboard.writeText(activeSalaryAccount.accountNumber);
      setAccountCopyMessage("Account number copied.");
    } catch {
      setAccountCopyMessage(
        "Couldn’t copy the account number. Select and copy it instead.",
      );
    }
  };

  return (
    <main className={styles.page}>
      <DestinationsNavigation
        activeItem="dashboard"
        hasUnreadNotifications={!setupComplete}
        notificationsOpen={showNotifications}
        onNotificationsClick={() => {
          setShowNotifications((shown) => !shown);
          setShowSearch(false);
        }}
        onSearch={() => {
          setShowSearch((shown) => !shown);
          setShowNotifications(false);
        }}
        searchOpen={showSearch}
        userName={currentUser.data.name}
      />

      {showSearch && (
        <form
          className={styles.searchBar}
          onSubmit={(event) => event.preventDefault()}
          role="search"
        >
          <Search aria-hidden="true" size={16} />
          <input
            autoFocus
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search transactions or references"
            value={searchText}
          />
          <button
            aria-label="Close search"
            onClick={() => {
              setShowSearch(false);
              setSearchText("");
            }}
            type="button"
          >
            ×
          </button>
        </form>
      )}

      <section className={styles.hero}>
        <div className={styles.heroGreeting}>
          <PageTitle>
            Good {greetingPeriod}, {greetingName}!
          </PageTitle>
          <p>{todayLabel}</p>
        </div>
        <DashboardBannerCarousel messages={bannerMessages} />
        <div className={styles.heroActions}>
          <button
            className={styles.exportButton}
            disabled={statementExporting}
            onClick={() => void handleExportStatement()}
            type="button"
          >
            {statementExporting ? "Exporting…" : "Export"}{" "}
            <span aria-hidden="true">⇧</span>
          </button>
          <button
            className={styles.createWalletButton}
            onClick={() => router.push("/destinations?createWallet=1")}
            type="button"
          >
            <Plus aria-hidden="true" size={15} /> Create Wallet
          </button>
        </div>
        {statementExportError && (
          <p className={styles.statementExportError} role="alert">
            {statementExportError}
          </p>
        )}
      </section>

      {!isOnboardingComplete ? (
        <section className={styles.onboardingBanner}>
          <span className={styles.onboardingBannerIcon} aria-hidden="true">
            <Image src={assets.kycProfileIcon} alt="" width={18} height={18} />
          </span>
          <span className={styles.onboardingBannerText}>
            <strong>Complete Onboarding</strong>
            <small>{onboardingNextStep}</small>
          </span>
          <button
            className={styles.onboardingBannerButton}
            onClick={() => setShowOnboarding(true)}
            type="button"
          >
            Complete Onboarding <span aria-hidden="true">→</span>
          </button>
        </section>
      ) : null}

      <section className={styles.metrics} aria-label="Financial overview">
        <article className={styles.salaryBalance}>
          <span className={styles.balanceLabel}>
            <Landmark aria-hidden="true" size={13} />
            Salary Account Balance
          </span>
          <strong>
            {activeSalaryAccount
              ? showSalaryBalance
                ? formatMoney(
                    dashboardSummary.data?.salaryAccount.totalBalance ??
                      activeSalaryAccount.balance,
                  )
                : "₦ ••••••"
              : "Not set"}
            {activeSalaryAccount && (
              <button
                aria-label={
                  showSalaryBalance
                    ? "Hide salary balance"
                    : "Show salary balance"
                }
                className={styles.balanceVisibility}
                onClick={() => setShowSalaryBalance((visible) => !visible)}
                type="button"
              >
                {showSalaryBalance ? (
                  <Eye aria-hidden="true" size={16} />
                ) : (
                  <EyeOff aria-hidden="true" size={16} />
                )}
              </button>
            )}
          </strong>
          {activeSalaryAccount ? (
            <span className={styles.accountDetails}>
              •••••••{activeSalaryAccount.accountNumber.slice(-4)}
              <button
                className={styles.inlineLink}
                onClick={() => setShowProfile(true)}
                type="button"
              >
                View Account Details
              </button>
            </span>
          ) : (
            <small>
              {salaryAccountProvisioningStatus === "PENDING"
                ? "Salary account setup is pending"
                : salaryAccountProvisioningStatus === "FAILED"
                  ? "Salary account setup needs attention"
                  : !currentUser.data.emailVerified
                    ? "Verify your email before provisioning"
                    : !hasVerifiedSalaryIdentity && isKycVerified
                      ? "Verified BVN or NIN required"
                      : canRetrySalaryAccountProvisioning
                        ? "Salary account setup needs attention"
                        : "A salary account has not been provisioned"}
            </small>
          )}
        </article>
        <article className={styles.metricCard}>
          <a href="/transactions">
            <span>Split Allocation</span>
            <ChevronRight aria-hidden="true" size={14} />
          </a>
          <strong>{formatMoney(String(splitTotal))}</strong>
          <small>
            {activeRuleCount} active split rule
            {activeRuleCount === 1 ? "" : "s"} · selected period
          </small>
        </article>
        <article className={styles.metricCard}>
          <a href="#wallets">
            <span>Total in Wallets</span>
            <ChevronRight aria-hidden="true" size={14} />
          </a>
          <strong>{formatMoney(String(walletBalance))}</strong>
          <small>
            {wallets.data?.length ?? 0} active Wallet
            {wallets.data?.length === 1 ? "" : "s"} · {targetWalletCount} target
            Wallet{targetWalletCount === 1 ? "" : "s"}
          </small>
        </article>
        <article className={styles.metricCard}>
          <a href="/split-rules">
            <span>Expected Next Split Run</span>
            <ChevronRight aria-hidden="true" size={14} />
          </a>
          <strong>
            {dashboardSummary.data?.nextExpectedSalaryDate
              ? formatDate(dashboardSummary.data.nextExpectedSalaryDate)
              : "Not set"}
          </strong>
          <small>
            Fund Status:{" "}
            <b
              className={
                hasActiveSalaryAccount ? styles.available : styles.unavailable
              }
            >
              {hasActiveSalaryAccount ? "Active" : "Unavailable"}
            </b>
          </small>
        </article>
      </section>

      <section className={styles.dashboardGrid}>
        <article className={`${styles.panel} ${styles.chartPanel}`}>
          <div className={styles.panelHeading}>
            <div>
              <h2>Salary Allocation &amp; Split Cash Flow</h2>
              <div className={styles.chartSummary}>
                <strong>
                  {formatMoney(
                    dashboardSummary.data?.salary.amountReceived ?? "0",
                  )}
                </strong>
                <span>salary received during the selected period</span>
              </div>
            </div>
            <div className={styles.chartHeaderActions}>
              <div className={styles.chartLegend}>
                <span>
                  <i className={styles.walletLegend} /> Wallets
                </span>
                <span>
                  <i className={styles.beneficiaryLegend} /> Beneficiaries
                </span>
              </div>
              <label className={styles.chartRange}>
                <select
                  aria-label="Cash flow chart range"
                  onChange={(event) => {
                    const range = Number(event.target.value);
                    if (range === 3 || range === 6 || range === 10) {
                      setChartRange(range);
                    }
                  }}
                  value={chartRange}
                >
                  <option value={3}>Last 3 months</option>
                  <option value={6}>Last 6 months</option>
                  <option value={10}>Last 10 months</option>
                </select>
                <ChevronDown aria-hidden="true" size={12} />
              </label>
            </div>
          </div>
          <div
            aria-label={`Wallet allocations and Beneficiary transfers across the last ${chartRange} months`}
            className={styles.cashFlowChart}
            role="img"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                accessibilityLayer
                data={chartMonths}
                margin={{ top: 8, right: 4, bottom: 0, left: 4 }}
              >
                <CartesianGrid
                  stroke="#edf0f4"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  axisLine={{ stroke: "#e5e9ef" }}
                  dataKey="label"
                  tick={{ fill: "#8791a0", fontSize: 13 }}
                  tickLine={false}
                />
                <YAxis
                  axisLine={false}
                  tick={{ fill: "#8791a0", fontSize: 13 }}
                  tickFormatter={(value: number) => formatCompactMoney(value)}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  contentStyle={{
                    border: "1px solid #e8ecf1",
                    borderRadius: 8,
                    boxShadow: "0 8px 24px rgb(22 37 58 / 10%)",
                    fontSize: 13,
                  }}
                  formatter={(value, name) => [
                    formatMoney(String(value)),
                    name === "wallets"
                      ? "Wallet allocation"
                      : "Beneficiary transfer",
                  ]}
                  labelFormatter={(label) => String(label)}
                />
                <ReferenceLine y={0} stroke="#8993a0" strokeDasharray="4 4" />
                <Bar dataKey="wallets" fill="#36a9f1" maxBarSize={26} />
                <Bar dataKey="beneficiaries" fill="#172a35" maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
            {!hasCashFlowActivity && (
              <span className={styles.chartEmptyOverlay}>
                Confirmed Wallet and Beneficiary activity will appear here
              </span>
            )}
          </div>
        </article>

        <article className={`${styles.panel} ${styles.partitionPanel}`}>
          <div className={styles.panelHeading}>
            <div>
              <h2>Salary Partition</h2>
              <p>Recent allocation breakdown</p>
            </div>
            <div>
              {isKycVerified &&
                hasActiveSalaryAccount &&
                rules.data?.some((rule) => rule.status === "ACTIVE") && (
                  <button
                    className={styles.inlineLink}
                    disabled={runSplitNow.isPending}
                    onClick={() => void handleRunSplitNow()}
                    type="button"
                  >
                    {runSplitNow.isPending ? "Running…" : "Run now"}
                  </button>
                )}
              <a className={styles.inlineLink} href="/split-rules">
                See rules <ChevronRight aria-hidden="true" size={12} />
              </a>
            </div>
          </div>
          <div className={styles.partitionGraphic}>
            <div className={styles.partitionChart}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    aria-label={
                      totalAllocated > 0
                        ? `${Math.round(walletShare)}% allocated to Wallets`
                        : "No recent salary allocations"
                    }
                    data={
                      totalAllocated > 0
                        ? [
                            { name: "Wallets", value: walletAllocations },
                            {
                              name: "Beneficiaries",
                              value: beneficiaryAllocations,
                            },
                          ]
                        : [{ name: "No allocations", value: 1 }]
                    }
                    dataKey="value"
                    innerRadius="75%"
                    outerRadius="92%"
                    paddingAngle={2}
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                  >
                    {totalAllocated > 0 ? (
                      <>
                        <Cell fill="#36a9f1" />
                        <Cell fill="#172a35" />
                      </>
                    ) : (
                      <Cell fill="#e8ecf1" />
                    )}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div>
                <small>Salary remaining</small>
                <strong>
                  {dashboardSummary.data
                    ? formatMoney(
                        dashboardSummary.data.remainingSalary.remaining,
                      )
                    : "—"}
                </strong>
                <span>available balance</span>
              </div>
            </div>
          </div>
          <div className={styles.partitionStats}>
            <div>
              <b className={styles.walletLegend} />
              <span>
                Wallets
                <strong>{formatMoney(String(walletAllocations))}</strong>
              </span>
              <ChevronRight aria-hidden="true" size={13} />
            </div>
            <div>
              <b className={styles.beneficiaryLegend} />
              <span>
                Beneficiaries
                <strong>{formatMoney(String(beneficiaryAllocations))}</strong>
              </span>
              <ChevronRight aria-hidden="true" size={13} />
            </div>
          </div>
          {splitRunError && <p className={styles.error}>{splitRunError}</p>}
        </article>

        <article
          className={`${styles.panel} ${styles.activityPanel}`}
          id="activity"
        >
          <div className={styles.panelHeading}>
            <div>
              <h2>Recent Activity &amp; Splits</h2>
              <p>
                Showing {Math.min(filteredTransactions.length, 3)} of{" "}
                {filteredTransactions.length} activity entries
              </p>
            </div>
            <div className={styles.activityTools}>
              <label className={styles.activitySearch}>
                <Search aria-hidden="true" size={16} />
                <input
                  aria-label="Search transactions"
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="Search"
                  value={searchText}
                />
              </label>
              <div
                className={styles.activityFilters}
                aria-label="Transaction filters"
              >
                {(
                  [
                    ["ALL", "All Transactions"],
                    ["WALLETS", "Wallets"],
                    ["BENEFICIARIES", "Beneficiaries"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    aria-pressed={activityFilter === value}
                    key={value}
                    onClick={() => setActivityFilter(value)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {filteredTransactions.length ? (
            <div className={styles.activityTable}>
              <div className={styles.activityTableHeader}>
                <span>Destination / Rule</span>
                <span>Category</span>
                <span>Date</span>
                <span>Status</span>
                <span>Amount</span>
              </div>
              {filteredTransactions.slice(0, 3).map((transaction) => (
                <div className={styles.activityRow} key={transaction.id}>
                  <span className={styles.transactionName}>
                    <i aria-hidden="true">
                      {transaction.type === "SALARY_RECEIPT" ? (
                        <ArrowDownLeft size={14} />
                      ) : (
                        <ArrowUpRight size={14} />
                      )}
                    </i>
                    <span>
                      <strong>{getTransactionDestination(transaction)}</strong>
                      <small>{getTransactionTitle(transaction)}</small>
                    </span>
                  </span>
                  <span className={styles.categoryBadge}>
                    {getTransactionCategory(transaction)}
                  </span>
                  <span>{formatDate(transaction.createdAt)}</span>
                  <span>
                    <i
                      className={`${styles.statusBadge} ${
                        transaction.status === "POSTED"
                          ? styles.statusPosted
                          : transaction.status === "PENDING"
                            ? styles.statusPending
                            : styles.statusFailed
                      }`}
                    >
                      {transaction.status === "POSTED"
                        ? "Success"
                        : transaction.status.toLowerCase()}
                    </i>
                  </span>
                  <strong className={styles.transactionAmount}>
                    {transaction.type === "SALARY_RECEIPT" ? "+" : "−"}
                    {formatMoney(transaction.amount)}
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.activityEmpty}>
              <strong>
                {searchText || activityFilter !== "ALL"
                  ? "No matching transactions"
                  : "No activity yet"}
              </strong>
              <span>
                {searchText || activityFilter !== "ALL"
                  ? "Try another search or filter."
                  : "Transactions will be displayed here."}
              </span>
            </div>
          )}
          {transactions.data?.total ? (
            <a className={styles.ledgerLink} href="/transactions">
              View Full Ledger <span aria-hidden="true">›</span>
            </a>
          ) : null}
        </article>

        <article
          className={`${styles.panel} ${styles.walletPanel}`}
          id="wallets"
        >
          <div className={styles.panelHeading}>
            <h2>Wallets</h2>
            <Link
              className={styles.inlineLink}
              href="/destinations"
              aria-label="View all Wallets"
            >
              <ChevronRight aria-hidden="true" size={15} />
            </Link>
          </div>
          {wallets.data?.length ? (
            <ul className={styles.walletList}>
              {wallets.data.slice(0, 3).map((wallet) => {
                const WalletIcon = walletIcons[wallet.category];
                return (
                  <li
                    className={`${styles.walletItem} ${styles[`walletColor${walletColorIndex[wallet.category]}`]}`}
                    key={wallet.id}
                  >
                    <span
                      className={`${styles.walletIcon} ${styles[`walletColor${walletColorIndex[wallet.category]}`]}`}
                    >
                      <WalletIcon aria-hidden="true" size={16} />
                    </span>
                    <span className={styles.walletName}>
                      <strong>{wallet.name}</strong>
                      <small>{wallet.category.toLowerCase()}</small>
                    </span>
                    <b>{formatMoney(wallet.balance)}</b>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className={styles.walletEmpty}>
              <strong>No Wallet yet</strong>
              <span>You have no Wallet to display yet.</span>
              <button
                className={styles.smallPrimaryButton}
                onClick={() => router.push("/destinations?createWallet=1")}
                type="button"
              >
                Create a Wallet
              </button>
            </div>
          )}
        </article>
      </section>

      {showNotifications && (
        <div
          className={styles.notificationPopover}
          role="dialog"
          aria-label="Notifications"
        >
          <div className={styles.popoverHeading}>
            <strong>Notification</strong>
            <ModalCloseButton
              ariaLabel="Close notifications"
              onClose={() => setShowNotifications(false)}
            />
          </div>
          {isOnboardingComplete ? (
            <p>You’re all caught up. New account updates will appear here.</p>
          ) : (
            <>
              <p>Welcome to PaySplit. {onboardingNextStep}</p>
              <button
                className={styles.popoverLink}
                onClick={() => {
                  setShowNotifications(false);
                  setShowOnboarding(true);
                }}
                type="button"
              >
                View onboarding <span aria-hidden="true">›</span>
              </button>
            </>
          )}
        </div>
      )}

      {showProfile && (
        <div
          className={styles.topRightModalBackdrop}
          onClick={() => setShowProfile(false)}
          role="presentation"
        >
          <section
            aria-labelledby="account-details-title"
            aria-modal="true"
            className={styles.profilePopover}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className={styles.profilePopoverHeading}>
              <span
                aria-hidden="true"
                className={`${styles.avatar} ${styles.accountAvatar}`}
              >
                {currentUser.data.image ? (
                  <Image
                    alt=""
                    className={styles.profileAvatarImage}
                    height={42}
                    src={currentUser.data.image}
                    unoptimized
                    width={42}
                  />
                ) : (
                  currentUser.data.name.slice(0, 1).toUpperCase()
                )}
              </span>
              <span>
                <strong id="account-details-title">
                  {currentUser.data.name}
                </strong>
                <small>Customer account</small>
              </span>
              <ModalCloseButton
                ariaLabel="Close account details"
                onClose={() => setShowProfile(false)}
              />
            </div>
            <dl className={styles.accountDetailsList}>
              <div>
                <dt>Account Number</dt>
                <dd className={styles.accountNumber}>
                  <span>
                    {activeSalaryAccount
                      ? showAccountNumber
                        ? activeSalaryAccount.accountNumber
                        : `••••••${activeSalaryAccount.accountNumber.slice(-4)}`
                      : "Not provisioned"}
                  </span>
                  {activeSalaryAccount && (
                    <span className={styles.accountNumberActions}>
                      <button
                        aria-label={
                          accountCopyMessage === "Account number copied."
                            ? "Account number copied"
                            : "Copy account number"
                        }
                        className={styles.accountCopyButton}
                        onClick={() => void handleCopyAccountNumber()}
                        title="Copy account number"
                        type="button"
                      >
                        {accountCopyMessage === "Account number copied." ? (
                          <Check aria-hidden="true" size={18} />
                        ) : (
                          <Copy aria-hidden="true" size={18} />
                        )}
                      </button>
                      <button
                        aria-label={
                          showAccountNumber
                            ? "Hide account number"
                            : "Show account number"
                        }
                        className={styles.revealButton}
                        onClick={() => setShowAccountNumber(!showAccountNumber)}
                        type="button"
                      >
                        {showAccountNumber ? (
                          <EyeOff aria-hidden="true" size={16} />
                        ) : (
                          <Eye aria-hidden="true" size={16} />
                        )}
                      </button>
                    </span>
                  )}
                </dd>
                {accountCopyMessage && (
                  <small className={styles.copyStatus} role="status">
                    {accountCopyMessage}
                  </small>
                )}
              </div>
              <div>
                <dt>Account Name</dt>
                <dd>{currentUser.data.name}</dd>
              </div>
              <div>
                <dt>Bank Name</dt>
                <dd>
                  {activeSalaryAccount
                    ? activeSalaryAccount.bankName
                    : "Salary account not available"}
                </dd>
              </div>
            </dl>
            <div className={styles.profilePopoverActions}>
              <button
                className={styles.secondaryButton}
                onClick={() => {
                  setShowProfile(false);
                  setShowSignOut(true);
                }}
                type="button"
              >
                Log Out
              </button>
              <button
                className={styles.primaryButton}
                onClick={() => {
                  setShowProfile(false);
                  router.push("/settings");
                }}
                type="button"
              >
                View Profile
              </button>
            </div>
          </section>
        </div>
      )}

      {showSignOut && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            if (!signOut.isPending) {
              setShowSignOut(false);
            }
          }}
          role="presentation"
        >
          <section
            aria-labelledby="signout-title"
            aria-modal="true"
            className={styles.signOutDialog}
            onClick={(event) => event.stopPropagation()}
            role="alertdialog"
          >
            <h2 id="signout-title">Sign out of PaySplit?</h2>
            <p>You’ll need to sign in again to access your account.</p>
            {signOutError && <p className={styles.error}>{signOutError}</p>}
            <div>
              <button
                className={styles.secondaryButton}
                disabled={signOut.isPending}
                onClick={() => setShowSignOut(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className={styles.primaryButton}
                disabled={signOut.isPending}
                onClick={() => void handleSignOut()}
                type="button"
              >
                {signOut.isPending ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </section>
        </div>
      )}

      {showOnboarding && (
        <div
          className={styles.topRightModalBackdrop}
          onClick={() => setShowOnboarding(false)}
          role="presentation"
        >
          <aside
            aria-labelledby="onboarding-title"
            aria-modal="true"
            className={styles.onboardingPopover}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className={styles.popoverHeading}>
              <strong id="onboarding-title">Complete Onboarding</strong>
              <ModalCloseButton
                ariaLabel="Close onboarding"
                onClose={() => setShowOnboarding(false)}
              />
            </div>
            <div className={styles.onboardingCard}>
              <div className={styles.onboardingProgressHeading}>
                <div>
                  <strong>Complete your account setup</strong>
                  <p>{onboardingNextStep}</p>
                </div>
                <div
                  aria-label={`${onboardingProgress}% complete`}
                  aria-valuenow={onboardingProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className={styles.progressRing}
                  role="progressbar"
                  style={{
                    background: `conic-gradient(#31a7ef ${onboardingProgress}%, #e8f4fd 0)`,
                  }}
                >
                  <span>{onboardingProgress}%</span>
                </div>
              </div>
              <ol className={styles.onboardingList}>
                <li>
                  <span>
                    <strong>Signup Account</strong>
                    <small>Create your PaySplit account</small>
                  </span>
                  <span className={styles.doneTag}>
                    <Check aria-hidden="true" size={14} />
                    Done
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Complete KYC</strong>
                    <small>Verify using a government-issued ID</small>
                  </span>
                  {isKycVerified ? (
                    <span className={styles.doneTag}>
                      <Check aria-hidden="true" size={14} />
                      Done
                    </span>
                  ) : (
                    <button
                      className={styles.startButton}
                      onClick={() => router.push("/kyc")}
                      type="button"
                    >
                      {kyc.data?.status === "PENDING"
                        ? "Check status"
                        : kyc.data?.status === "FAILED"
                          ? "Retry"
                          : "Start"}
                    </button>
                  )}
                </li>
                <li>
                  <span>
                    <strong>Setup Checklist</strong>
                    <small>
                      Add your salary source and set your first rule.
                    </small>
                  </span>
                  {isOnboardingComplete ? (
                    <span className={styles.doneTag}>
                      <Check aria-hidden="true" size={14} />
                      Done
                    </span>
                  ) : (
                    <button
                      className={styles.startButton}
                      disabled={
                        !isKycVerified ||
                        salaryAccountProvisioningStatus === "PENDING"
                      }
                      onClick={() => {
                        if (!hasActiveSalaryAccount) {
                          router.push("/kyc");
                          return;
                        }
                        const hasWallets = (wallets.data?.length ?? 0) > 0;
                        const hasBeneficiaries =
                          (beneficiaries.data?.length ?? 0) > 0;
                        const nextSetupStep: SetupStep = hasWallets
                          ? hasBeneficiaries
                            ? "rules"
                            : "recipient"
                          : "wallet";
                        setStep(nextSetupStep);
                        setFormError("");
                        setDestinationId("");
                        if (
                          nextSetupStep === "rules" &&
                          !hasWallets &&
                          hasBeneficiaries
                        ) {
                          setDestinationType("BENEFICIARY");
                        } else {
                          setDestinationType("WALLET");
                        }
                        setShowOnboarding(false);
                        setShowSetup(true);
                      }}
                      type="button"
                    >
                      {!isKycVerified
                        ? "After KYC"
                        : salaryAccountProvisioningStatus === "PENDING"
                          ? "Pending"
                          : canRetrySalaryAccountProvisioning &&
                              !hasActiveSalaryAccount
                            ? "Retry"
                            : !hasActiveSalaryAccount
                              ? "Continue"
                              : "Start"}
                    </button>
                  )}
                </li>
              </ol>
            </div>
          </aside>
        </div>
      )}
      {showSetup && isKycVerified && (
        <div
          className={styles.backdrop}
          onClick={() => setShowSetup(false)}
          role="presentation"
        >
          <section
            className={styles.dialog}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="setup-title"
          >
            <ModalCloseButton
              ariaLabel="Close salary partition setup"
              onClose={() => setShowSetup(false)}
            />
            <header className={styles.dialogHeader}>
              <h2 id="setup-title">Configure your Salary Partitions</h2>
              <p>
                Complete 5 steps to activate automated payroll distribution.
              </p>
            </header>

            <ol
              aria-label="Setup progress"
              className={styles.progress}
              style={
                {
                  "--progress": `${(stepIndex / (setupSteps.length - 1)) * 100}%`,
                } as CSSProperties
              }
            >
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
                      onChange={(event) =>
                        setSalaryEmployer(event.target.value)
                      }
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
                        {Array.from(
                          { length: 31 },
                          (_, index) => index + 1,
                        ).map((day) => (
                          <option key={day} value={day}>
                            {ordinal(day)}
                          </option>
                        ))}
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
                      disabled={
                        updateProfile.isPending || !salaryEmployer.trim()
                      }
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
                          setWalletCategory(
                            event.target.value as WalletCategory,
                          )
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
                        step="0.01"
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
                              event.target.value
                                .replace(/\D/g, "")
                                .slice(0, 10),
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
                        placeholder="e.g. Payment for gbese"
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
                        {Array.from(
                          { length: 10 },
                          (_, index) => index + 1,
                        ).map((level) => (
                          <option key={level} value={level}>
                            {level}
                          </option>
                        ))}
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
                      <span className={styles.destinationOptionIcon}>
                        <WalletCards aria-hidden="true" size={18} />
                      </span>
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
                      <span className={styles.destinationOptionIcon}>
                        <Users aria-hidden="true" size={18} />
                      </span>
                      <span>
                        <strong>Send to Beneficiary</strong>
                        <small>External bank payout</small>
                      </span>
                    </label>
                  </fieldset>
                  <label className={styles.field}>
                    <span>
                      {destinationType === "WALLET"
                        ? "Select Wallet *"
                        : "Select Beneficiary *"}
                    </span>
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
                      onChange={(event) =>
                        setAllocationValue(event.target.value)
                      }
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
                    This rule will be saved as a draft. It won’t move money
                    until split execution is available.
                  </p>
                  <footer
                    className={`${styles.formFooter} ${styles.formFooterSingle}`}
                  >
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
{/*
      {setupComplete && (
        <div className={styles.setupBanner} role="status">
          Your setup is saved.
          {hasDraftRules &&
            " Split rules are drafts and will not execute until split processing is enabled."}
        </div>
      )} */}
    </main>
  );
}

function DashboardMessage({ children }: { children: React.ReactNode }) {
  return <main className={styles.message}>{children}</main>;
}
