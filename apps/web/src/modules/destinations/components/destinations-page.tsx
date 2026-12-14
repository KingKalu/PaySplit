"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageTitle } from "../../../components/page-title";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  GraduationCap,
  House,
  Plane,
  Plus,
  Search,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import type { Beneficiary } from "../../beneficiaries/api/beneficiaries-api";
import { useDeleteBeneficiaryMutation } from "../../beneficiaries/mutations/use-delete-beneficiary-mutation";
import { useBeneficiariesQuery } from "../../beneficiaries/queries/use-beneficiaries-query";
import { useSplitRulesQuery } from "../../split-rules/queries/use-split-rules-query";
import { useCreateWalletMutation } from "../../wallets/mutations/use-create-wallet-mutation";
import { useWalletsQuery } from "../../wallets/queries/use-wallets-query";
import type {
  CreateWalletInput,
  Wallet,
  WalletCategory,
} from "../../wallets/api/wallets-api";
import { useKycStatusQuery } from "../../kyc/queries/use-kyc-status-query";
import { useTransactionsQuery } from "../../transactions/queries/use-transactions-query";
import type {
  Transaction,
  TransactionHistoryOptions,
} from "../../transactions/api/transactions-api";
import { WalletFormDialog } from "./wallet-form-dialog";
import { BeneficiaryFormDialog } from "./beneficiary-form-dialog";
import { BeneficiaryTable } from "./beneficiary-table";
import { DestinationsNavigation } from "./destinations-navigation";
import {
  walletAccents,
  useWalletAccentPreferences,
  type WalletAccent,
} from "../hooks/use-wallet-accent-preferences";
import styles from "./destinations-page.module.css";

type DestinationTab = "wallets" | "beneficiaries";
type ActivityType = "" | Transaction["type"];

const walletCategoryLabels: Record<WalletCategory, string> = {
  SAVINGS: "Savings",
  EMERGENCY: "Emergency",
  RENT: "Rent",
  BILLS: "Bills",
  EDUCATION: "Education",
  TRAVEL: "Travel",
  INVESTMENT: "Investment",
  OTHER: "Other",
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

const formatMoney = (value: string | number | null | undefined) => {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 2,
      }).format(amount)
    : "—";
};

const formatDate = (value: string | Date | null | undefined) => {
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

const getTransactionTitle = (transaction: Transaction) =>
  transaction.description ??
  {
    SALARY_RECEIPT: "Salary received",
    WALLET_ALLOCATION: "Wallet allocation",
    WALLET_RETURN: "Wallet return",
    BENEFICIARY_TRANSFER: "Beneficiary transfer",
    FEE: "Transaction fee",
    REVERSAL: "Transaction reversal",
    OTHER: "Account activity",
  }[transaction.type];

const getTransactionDestination = (transaction: Transaction) =>
  transaction.destinations.map((destination) => destination.name).join(", ") ||
  transaction.sources.map((source) => source.name).join(", ") ||
  transaction.reference;

const getErrorMessage = (
  queryError: unknown,
  fallback = "Please try again in a moment.",
) => (queryError instanceof Error ? queryError.message : fallback);

export function DestinationsPage() {
  const router = useRouter();
  const currentUser = useCurrentUserQuery();
  const signedIn = Boolean(currentUser.data);
  const wallets = useWalletsQuery(signedIn);
  const beneficiaries = useBeneficiariesQuery(signedIn);
  const rules = useSplitRulesQuery(signedIn);
  const kyc = useKycStatusQuery(signedIn);
  const createWallet = useCreateWalletMutation();
  const [activeTab, setActiveTab] = useState<DestinationTab>("wallets");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [beneficiaryDialogOpen, setBeneficiaryDialogOpen] = useState(false);
  const [editingBeneficiary, setEditingBeneficiary] =
    useState<Beneficiary | null>(null);
  const [deletingBeneficiary, setDeletingBeneficiary] =
    useState<Beneficiary | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [activitySearch, setActivitySearch] = useState("");
  const [activityType, setActivityType] = useState<ActivityType>("");
  const [activityPage, setActivityPage] = useState(1);
  const [shouldFocusSearch, setShouldFocusSearch] = useState(false);
  const activitySearchRef = useRef<HTMLInputElement>(null);
  const beneficiarySearchRef = useRef<HTMLInputElement>(null);
  const accents = useWalletAccentPreferences(currentUser.data?.id);
  const deleteBeneficiary = useDeleteBeneficiaryMutation();

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get("createWallet") === "1") {
      setActiveTab("wallets");
      setDialogOpen(true);
      window.history.replaceState(window.history.state, "", "/destinations");
      return;
    }

    if (searchParams.get("tab") === "beneficiaries") {
      setActiveTab("beneficiaries");
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "wallets" || !shouldFocusSearch) return;
    activitySearchRef.current?.focus();
    setShouldFocusSearch(false);
  }, [activeTab, shouldFocusSearch]);

  const transactionFilters: TransactionHistoryOptions = {
    page: activityPage,
    limit: 8,
    search: activitySearch.trim() || undefined,
    type: activityType || undefined,
  };
  const transactions = useTransactionsQuery(signedIn, transactionFilters);

  if (currentUser.isPending) {
    return <main className={styles.message}>Checking your account…</main>;
  }
  if (currentUser.isError) {
    return (
      <main className={styles.message}>
        <p>
          We couldn’t load your account. {getErrorMessage(currentUser.error)}
        </p>
        <button type="button" onClick={() => void currentUser.refetch()}>
          Try again
        </button>
      </main>
    );
  }
  if (!currentUser.data) {
    return (
      <main className={styles.message}>
        <p>Sign in to view your destinations.</p>
        <Link href="/">Go to PaySplit</Link>
      </main>
    );
  }

  const requests = [wallets, beneficiaries, rules, kyc, transactions];
  const failedRequest = requests.find((request) => request.isError);
  if (failedRequest) {
    return (
      <main className={styles.message}>
        <p>We couldn’t load your destinations. Please try again.</p>
        <button
          type="button"
          onClick={() =>
            void Promise.all(requests.map((request) => request.refetch()))
          }
        >
          Try again
        </button>
      </main>
    );
  }

  const canCreateRule = kyc.data?.status === "VERIFIED";
  const onSaveWallet = async (input: CreateWalletInput) =>
    createWallet.mutateAsync(input);
  const onWalletSaved = (
    wallet: Wallet,
    accent: WalletAccent,
    createRule: boolean,
  ) => {
    accents.saveAccent(wallet.id, accent);
    setDialogOpen(false);
    if (createRule) {
      router.push(
        `/dashboard?createRuleWalletId=${encodeURIComponent(wallet.id)}`,
      );
    }
  };
  const onBeneficiarySaved = (
    beneficiary: Beneficiary,
    createRule: boolean,
  ) => {
    setBeneficiaryDialogOpen(false);
    setEditingBeneficiary(null);
    if (createRule) {
      router.push(`/destinations/beneficiaries/${beneficiary.id}?createRule=1`);
    }
  };
  const onDeleteBeneficiary = async () => {
    if (!deletingBeneficiary) return;
    setDeleteError("");
    try {
      await deleteBeneficiary.mutateAsync(deletingBeneficiary.id);
      setDeletingBeneficiary(null);
    } catch (error) {
      setDeleteError(
        getErrorMessage(error, "We couldn’t delete this beneficiary."),
      );
    }
  };

  return (
    <main className={styles.page}>
      <DestinationsNavigation
        onSearch={() => {
          if (activeTab === "wallets") {
            setShouldFocusSearch(true);
          } else {
            beneficiarySearchRef.current?.focus();
          }
        }}
        userName={currentUser.data.name}
      />
      <div className={styles.content}>
        <div className={styles.breadcrumbs}>
          <Link href="/dashboard">Dashboard</Link>
          <ChevronRight aria-hidden="true" size={14} />
          <span>Destinations</span>
        </div>
        <section className={styles.pageHeading}>
          <div>
            <p className={styles.eyebrow}>Manage your money</p>
            <PageTitle>Destinations</PageTitle>
            <p className={styles.headingText}>
              Organize your savings and the people you pay from salary splits.
            </p>
          </div>
          {activeTab === "wallets" ? (
            <button
              className={styles.primaryButton}
              onClick={() => setDialogOpen(true)}
              type="button"
            >
              <Plus aria-hidden="true" size={16} />
              Create Wallet
            </button>
          ) : (
            <button
              className={styles.primaryButton}
              onClick={() => {
                setEditingBeneficiary(null);
                setBeneficiaryDialogOpen(true);
              }}
              type="button"
            >
              <Plus aria-hidden="true" size={16} />
              Add beneficiary
            </button>
          )}
        </section>

        <div
          aria-label="Destination types"
          className={styles.tabs}
          role="group"
        >
          <button
            aria-pressed={activeTab === "wallets"}
            className={activeTab === "wallets" ? styles.activeTab : ""}
            onClick={() => setActiveTab("wallets")}
            type="button"
          >
            <WalletCards aria-hidden="true" size={16} />
            Wallets
            <span>{wallets.data?.length ?? 0}</span>
          </button>
          <button
            aria-pressed={activeTab === "beneficiaries"}
            className={activeTab === "beneficiaries" ? styles.activeTab : ""}
            onClick={() => setActiveTab("beneficiaries")}
            type="button"
          >
            <CircleDollarSign aria-hidden="true" size={16} />
            Beneficiaries
            <span>{beneficiaries.data?.length ?? 0}</span>
          </button>
        </div>

        {activeTab === "wallets" ? (
          <>
            <section aria-labelledby="wallets-title" className={styles.section}>
              <div className={styles.sectionHeading}>
                <div>
                  <h2 id="wallets-title">Your Wallets</h2>
                  <p>Track progress toward the things that matter to you.</p>
                </div>
                <span>{wallets.data?.length ?? 0} destinations</span>
              </div>
              {wallets.isPending ? (
                <div className={styles.loading}>Loading Wallets…</div>
              ) : wallets.data?.length ? (
                <div className={styles.walletGrid}>
                  {wallets.data.map((wallet) => {
                    const Icon = walletIcons[wallet.category];
                    const accent =
                      walletAccents[
                        accents.getAccent(wallet.id, wallet.category)
                      ];
                    const progress =
                      wallet.targetAmount && Number(wallet.targetAmount) > 0
                        ? Math.min(
                            100,
                            (Number(wallet.balance) /
                              Number(wallet.targetAmount)) *
                              100,
                          )
                        : null;

                    return (
                      <Link
                        className={styles.walletCard}
                        href={`/destinations/${wallet.id}`}
                        key={wallet.id}
                        style={{
                          backgroundColor: accent.surface,
                          borderColor: accent.border,
                        }}
                      >
                        <div className={styles.walletCardTop}>
                          <span
                            className={styles.walletIcon}
                            style={{ color: accent.icon }}
                          >
                            <Icon aria-hidden="true" size={20} />
                          </span>
                          <span className={styles.categoryPill}>
                            {walletCategoryLabels[wallet.category]}
                          </span>
                        </div>
                        <h3>{wallet.name}</h3>
                        <strong className={styles.walletBalance}>
                          {formatMoney(wallet.balance)}
                        </strong>
                        {wallet.targetAmount ? (
                          <div className={styles.targetArea}>
                            <div>
                              <span>Target</span>
                              <span>{formatMoney(wallet.targetAmount)}</span>
                            </div>
                            <div
                              aria-label={`${Math.round(progress ?? 0)}% of target reached`}
                              className={styles.progressTrack}
                              role="progressbar"
                              aria-valuenow={Math.round(progress ?? 0)}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <span
                                style={{
                                  width: `${progress ?? 0}%`,
                                  backgroundColor: accent.progress,
                                }}
                              />
                            </div>
                            <small>{Math.round(progress ?? 0)}% reached</small>
                          </div>
                        ) : (
                          <p className={styles.noTarget}>No target set</p>
                        )}
                        <div className={styles.walletCardFooter}>
                          <span>View details</span>
                          <ChevronRight aria-hidden="true" size={15} />
                        </div>
                      </Link>
                    );
                  })}
                  <button
                    className={styles.addWalletCard}
                    onClick={() => setDialogOpen(true)}
                    type="button"
                  >
                    <span>
                      <Plus aria-hidden="true" size={19} />
                    </span>
                    <strong>Create a Wallet</strong>
                    <small>Start saving toward a goal</small>
                  </button>
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <span className={styles.emptyIcon}>
                    <WalletCards aria-hidden="true" size={23} />
                  </span>
                  <h3>Your Wallets start here</h3>
                  <p>Create a Wallet to set aside money for a goal.</p>
                  <button
                    className={styles.primaryButton}
                    onClick={() => setDialogOpen(true)}
                    type="button"
                  >
                    <Plus aria-hidden="true" size={16} />
                    Create your first Wallet
                  </button>
                </div>
              )}
            </section>

            <ActivityTable
              activityPage={activityPage}
              activitySearch={activitySearch}
              activitySearchRef={activitySearchRef}
              activityType={activityType}
              onPageChange={setActivityPage}
              onSearchChange={(value) => {
                setActivitySearch(value);
                setActivityPage(1);
              }}
              onTypeChange={(value) => {
                setActivityType(value);
                setActivityPage(1);
              }}
              transactions={transactions.data}
              isLoading={transactions.isPending}
            />
          </>
        ) : (
          <BeneficiaryTable
            beneficiaries={beneficiaries.data ?? []}
            isLoading={beneficiaries.isPending || rules.isPending}
            searchRef={beneficiarySearchRef}
            onDelete={(beneficiary) => {
              setDeleteError("");
              setDeletingBeneficiary(beneficiary);
            }}
            onEdit={(beneficiary) => {
              setEditingBeneficiary(beneficiary);
              setBeneficiaryDialogOpen(true);
            }}
            rules={rules.data ?? []}
          />
        )}
      </div>
      {accents.storageError && (
        <p className={styles.preferenceNotice} role="status">
          {accents.storageError}
        </p>
      )}
      {dialogOpen && (
        <WalletFormDialog
          accent="mint"
          canCreateRule={canCreateRule}
          onClose={() => setDialogOpen(false)}
          onSave={onSaveWallet}
          onSaved={onWalletSaved}
        />
      )}
      {beneficiaryDialogOpen && (
        <BeneficiaryFormDialog
          beneficiary={editingBeneficiary ?? undefined}
          onClose={() => {
            setBeneficiaryDialogOpen(false);
            setEditingBeneficiary(null);
          }}
          onSaved={onBeneficiarySaved}
        />
      )}
      {deletingBeneficiary && (
        <div className={styles.modalBackdrop} role="presentation">
          <section
            aria-labelledby="delete-beneficiary-title"
            aria-modal="true"
            className={styles.dialog}
            role="dialog"
          >
            <h2 id="delete-beneficiary-title">
              Delete {deletingBeneficiary.name}?
            </h2>
            <p className={styles.deletePrompt}>
              This removes the beneficiary and its linked split rule. Future
              salary splits will stop; transfers already in progress may still
              complete. Completed history will remain.
            </p>
            {deleteError && (
              <p className={styles.error} role="alert">
                {deleteError}
              </p>
            )}
            <footer className={styles.dialogActions}>
              <button
                className={styles.secondaryButton}
                disabled={deleteBeneficiary.isPending}
                onClick={() => setDeletingBeneficiary(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className={styles.dangerButton}
                disabled={deleteBeneficiary.isPending}
                onClick={() => void onDeleteBeneficiary()}
                type="button"
              >
                {deleteBeneficiary.isPending
                  ? "Deleting…"
                  : "Delete beneficiary"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}

type ActivityTableProps = {
  activityPage: number;
  activitySearch: string;
  activitySearchRef: RefObject<HTMLInputElement | null>;
  activityType: ActivityType;
  onPageChange: (page: number) => void;
  onSearchChange: (value: string) => void;
  onTypeChange: (value: ActivityType) => void;
  transactions:
    | {
        transactions: Transaction[];
        page: number;
        totalPages: number;
        total: number;
      }
    | undefined;
  isLoading: boolean;
};

function ActivityTable({
  activityPage,
  activitySearch,
  activitySearchRef,
  activityType,
  onPageChange,
  onSearchChange,
  onTypeChange,
  transactions,
  isLoading,
}: ActivityTableProps) {
  const rows = transactions?.transactions ?? [];

  return (
    <section aria-labelledby="activity-title" className={styles.section}>
      <div className={styles.activityHeading}>
        <div>
          <h2 id="activity-title">Wallet Activity</h2>
          <p>Recent activity across your destinations.</p>
        </div>
        <div className={styles.activityTools}>
          <label className={styles.searchField}>
            <Search aria-hidden="true" size={16} />
            <input
              ref={activitySearchRef}
              aria-label="Search wallet activity"
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search activity"
              value={activitySearch}
            />
          </label>
          <select
            aria-label="Filter activity by type"
            className={styles.typeFilter}
            onChange={(event) =>
              onTypeChange(event.target.value as ActivityType)
            }
            value={activityType}
          >
            <option value="">All activity</option>
            <option value="WALLET_ALLOCATION">Wallet allocations</option>
            <option value="WALLET_RETURN">Wallet returns</option>
          </select>
        </div>
      </div>
      {isLoading ? (
        <div className={styles.loading}>Loading activity…</div>
      ) : rows.length ? (
        <>
          <div className={styles.tableScroll}>
            <table className={styles.activityTable}>
              <thead>
                <tr>
                  <th scope="col">Activity</th>
                  <th scope="col">Destination</th>
                  <th scope="col">Date</th>
                  <th scope="col">Status</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((transaction) => {
                  const isCredit =
                    transaction.type === "SALARY_RECEIPT" ||
                    transaction.type === "WALLET_ALLOCATION";
                  return (
                    <tr key={transaction.id}>
                      <td data-label="Activity">
                        <span className={styles.transactionIcon}>
                          {isCredit ? (
                            <ArrowDownLeft aria-hidden="true" size={15} />
                          ) : (
                            <ArrowUpRight aria-hidden="true" size={15} />
                          )}
                        </span>
                        <span className={styles.transactionText}>
                          <strong>{getTransactionTitle(transaction)}</strong>
                          <small>{transaction.reference}</small>
                        </span>
                      </td>
                      <td data-label="Destination">
                        {getTransactionDestination(transaction)}
                      </td>
                      <td data-label="Date">
                        {formatDate(transaction.createdAt)}
                      </td>
                      <td data-label="Status">
                        <span
                          className={`${styles.statusPill} ${
                            styles[`status${transaction.status}`]
                          }`}
                        >
                          {transaction.status.toLowerCase()}
                        </span>
                      </td>
                      <td
                        className={`${styles.amountCell} ${
                          isCredit ? styles.amountIn : styles.amountOut
                        }`}
                        data-label="Amount"
                      >
                        {transaction.amount === null
                          ? "—"
                          : `${isCredit ? "+" : "−"}${formatMoney(transaction.amount)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <footer className={styles.pagination}>
            <span>
              Showing {rows.length} of {transactions?.total ?? 0} activities
            </span>
            <div>
              <button
                aria-label="Previous activity page"
                disabled={activityPage <= 1}
                onClick={() => onPageChange(activityPage - 1)}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={16} />
              </button>
              <span>
                {activityPage} / {Math.max(transactions?.totalPages ?? 1, 1)}
              </span>
              <button
                aria-label="Next activity page"
                disabled={activityPage >= (transactions?.totalPages ?? 1)}
                onClick={() => onPageChange(activityPage + 1)}
                type="button"
              >
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </div>
          </footer>
        </>
      ) : (
        <div className={styles.activityEmpty}>
          <Search aria-hidden="true" size={19} />
          <p>No activity matches these filters.</p>
        </div>
      )}
    </section>
  );
}
