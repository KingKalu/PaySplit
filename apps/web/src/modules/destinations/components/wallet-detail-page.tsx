"use client";

import { useRef, useState, type FormEvent, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Edit3,
  Info,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { ModalCloseButton } from "../../../components/modal-close-button";
import { PageTitle } from "../../../components/page-title";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { useKycStatusQuery } from "../../kyc/queries/use-kyc-status-query";
import type { SplitRule } from "../../split-rules/api/split-rules-api";
import { useUpdateSplitRuleMutation } from "../../split-rules/mutations/use-update-split-rule-mutation";
import { useSplitRulesQuery } from "../../split-rules/queries/use-split-rules-query";
import { useTransactionsQuery } from "../../transactions/queries/use-transactions-query";
import type { Transaction } from "../../transactions/api/transactions-api";
import { useUpdateWalletMutation } from "../../wallets/mutations/use-update-wallet-mutation";
import { useWalletQuery } from "../../wallets/queries/use-wallet-query";
import type { CreateWalletInput, Wallet } from "../../wallets/api/wallets-api";
import {
  walletAccents,
  useWalletAccentPreferences,
  type WalletAccent,
} from "../hooks/use-wallet-accent-preferences";
import { DestinationsNavigation } from "./destinations-navigation";
import { WalletFormDialog } from "./wallet-form-dialog";
import styles from "./destinations-page.module.css";

type WalletHistoryDirection = "" | "IN" | "OUT";

const walletCategoryLabels = {
  SAVINGS: "Savings",
  EMERGENCY: "Emergency",
  RENT: "Rent",
  BILLS: "Bills",
  EDUCATION: "Education",
  TRAVEL: "Travel",
  INVESTMENT: "Investment",
  OTHER: "Other",
} as const;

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

const formatDateTime = (value: string | Date | null | undefined) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-NG", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
};

const getTransactionTitle = (transaction: Transaction) =>
  transaction.description ??
  {
    SALARY_RECEIPT: "Salary received",
    WALLET_ALLOCATION: "Split from salary",
    WALLET_RETURN: "Moved to salary",
    BENEFICIARY_TRANSFER: "Beneficiary transfer",
    FEE: "Transaction fee",
    REVERSAL: "Transaction reversal",
    OTHER: "Account activity",
  }[transaction.type];

const getErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
};

type WalletDetailPageProps = {
  walletId: string;
};

export function WalletDetailPage({ walletId }: WalletDetailPageProps) {
  const router = useRouter();
  const currentUser = useCurrentUserQuery();
  const signedIn = Boolean(currentUser.data);
  const walletQuery = useWalletQuery(walletId, signedIn);
  const rules = useSplitRulesQuery(signedIn);
  const kyc = useKycStatusQuery(signedIn);
  const [historySearch, setHistorySearch] = useState("");
  const historySearchRef = useRef<HTMLInputElement>(null);
  const [historyDirection, setHistoryDirection] =
    useState<WalletHistoryDirection>("");
  const [historyPage, setHistoryPage] = useState(1);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false);
  const [ruleError, setRuleError] = useState("");
  const accents = useWalletAccentPreferences(currentUser.data?.id);
  const wallet = walletQuery.data?.wallet;
  const updateWallet = useUpdateWalletMutation(walletId);
  const linkedRule = rules.data?.find(
    (rule) => rule.destinationType === "WALLET" && rule.walletId === walletId,
  );
  const updateRule = useUpdateSplitRuleMutation(linkedRule?.id ?? "");
  const transactions = useTransactionsQuery(signedIn && Boolean(wallet), {
    page: historyPage,
    limit: 8,
    walletId,
    direction: historyDirection || undefined,
    search: historySearch.trim() || undefined,
  });

  if (currentUser.isPending) {
    return <main className={styles.message}>Checking your account…</main>;
  }
  if (currentUser.isError) {
    return (
      <main className={styles.message}>
        <p>We couldn’t load your account.</p>
        <button type="button" onClick={() => void currentUser.refetch()}>
          Try again
        </button>
      </main>
    );
  }
  if (!currentUser.data) {
    return (
      <main className={styles.message}>
        <p>Sign in to view this Wallet.</p>
        <Link href="/">Go to PaySplit</Link>
      </main>
    );
  }
  if (
    walletQuery.isError ||
    rules.isError ||
    kyc.isError ||
    transactions.isError
  ) {
    return (
      <main className={styles.message}>
        <p>We couldn’t load this Wallet. Please try again.</p>
        <button
          type="button"
          onClick={() =>
            void Promise.all([
              walletQuery.refetch(),
              rules.refetch(),
              kyc.refetch(),
              transactions.refetch(),
            ])
          }
        >
          Try again
        </button>
      </main>
    );
  }
  if (walletQuery.isPending || rules.isPending || kyc.isPending) {
    return <main className={styles.message}>Loading Wallet details…</main>;
  }
  if (!wallet) {
    return (
      <main className={styles.message}>
        <p>This Wallet could not be found.</p>
        <Link href="/destinations">Back to Destinations</Link>
      </main>
    );
  }

  const accentName = accents.getAccent(wallet.id, wallet.category);
  const accent = walletAccents[accentName];
  const progress =
    wallet.targetAmount && Number(wallet.targetAmount) > 0
      ? Math.min(
          100,
          (Number(wallet.balance) / Number(wallet.targetAmount)) * 100,
        )
      : null;
  const isKycVerified = kyc.data?.status === "VERIFIED";

  const saveWallet = (input: CreateWalletInput) =>
    updateWallet.mutateAsync(input);
  const onWalletSaved = (savedWallet: Wallet, color: WalletAccent) => {
    accents.saveAccent(savedWallet.id, color);
    setEditDialogOpen(false);
  };
  const openRuleCreation = () => {
    if (!isKycVerified) return;
    router.push(
      `/dashboard?createRuleWalletId=${encodeURIComponent(wallet.id)}`,
    );
  };
  const saveRule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRuleError("");
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const allocationMethod = String(formData.get("allocationMethod") ?? "") as
      "FIXED_AMOUNT" | "PERCENTAGE";
    const allocationValue = String(
      formData.get("allocationValue") ?? "",
    ).trim();
    const priority = Number(formData.get("priority"));
    const amount = Number(allocationValue);

    if (
      !name ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      (allocationMethod === "PERCENTAGE" && amount > 100) ||
      !Number.isInteger(priority) ||
      priority < 1 ||
      priority > 10
    ) {
      setRuleError("Check the rule name, allocation, and priority.");
      return;
    }

    try {
      await updateRule.mutateAsync({
        name,
        allocationMethod,
        allocationValue,
        priority,
      });
      setRuleDialogOpen(false);
    } catch (error) {
      setRuleError(getErrorMessage(error, "We couldn’t update this rule."));
    }
  };

  return (
    <main className={styles.page}>
      <DestinationsNavigation
        onSearch={() => historySearchRef.current?.focus()}
        userName={currentUser.data.name}
      />
      <div className={styles.content}>
        <div className={styles.breadcrumbs}>
          <Link href="/destinations">Destinations</Link>
          <ChevronRight aria-hidden="true" size={14} />
          <span>{wallet.name}</span>
        </div>
        <div className={styles.pageHeading}>
          <Link className={styles.secondaryButton} href="/destinations">
            <ArrowLeft aria-hidden="true" size={15} />
            All destinations
          </Link>
        </div>
        <section
          className={styles.detailHero}
          style={{
            backgroundColor: accent.surface,
            borderColor: accent.border,
          }}
        >
          <div className={styles.detailTitle}>
            <span className={styles.walletIcon} style={{ color: accent.icon }}>
              <WalletCards aria-hidden="true" size={21} />
            </span>
            <div>
              <PageTitle>{wallet.name}</PageTitle>
              <p>
                {walletCategoryLabels[wallet.category]} Wallet · Created{" "}
                {new Intl.DateTimeFormat("en-NG", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                }).format(new Date(wallet.createdAt))}
              </p>
            </div>
          </div>
          <div className={styles.detailActions}>
            <button
              className={styles.secondaryButton}
              onClick={() => setEditDialogOpen(true)}
              type="button"
            >
              <Edit3 aria-hidden="true" size={14} />
              Edit Wallet
            </button>
            <button
              className={styles.secondaryButton}
              disabled
              title="Wallet-to-salary movement is not available yet."
              type="button"
            >
              <ArrowUpRight aria-hidden="true" size={14} />
              Move to salary
            </button>
          </div>
        </section>

        <section aria-label="Wallet summary" className={styles.detailSummary}>
          <article className={styles.detailMetric}>
            <span>Available Balance</span>
            <strong>{formatMoney(wallet.balance)}</strong>
          </article>
          <article className={styles.detailMetric}>
            <span>Total Allocated</span>
            <strong>
              {formatMoney(walletQuery.data.activitySummary.totalAllocated)}
            </strong>
          </article>
          <article className={styles.detailMetric}>
            <span>Total Moved Back</span>
            <strong>
              {formatMoney(walletQuery.data.activitySummary.totalMovedBack)}
            </strong>
          </article>
          <article className={`${styles.detailMetric} ${styles.goalCard}`}>
            <div>
              <span>Goal Progress</span>
              <strong>
                {wallet.targetAmount
                  ? `${Math.round(progress ?? 0)}%`
                  : "No target"}
              </strong>
            </div>
            {wallet.targetAmount ? (
              <>
                <div
                  aria-label={`${Math.round(progress ?? 0)}% of Wallet target reached`}
                  aria-valuenow={Math.round(progress ?? 0)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className={styles.goalBar}
                  role="progressbar"
                >
                  <span
                    style={{
                      width: `${progress ?? 0}%`,
                      backgroundColor: accent.progress,
                    }}
                  />
                </div>
                <span>
                  {formatMoney(wallet.balance)} of{" "}
                  {formatMoney(wallet.targetAmount)} saved
                </span>
              </>
            ) : (
              <span>Set a target amount by editing this Wallet.</span>
            )}
          </article>
        </section>

        <section aria-labelledby="linked-rule-title" className={styles.section}>
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="linked-rule-title">Linked Split Rule</h2>
              <p>Automatic salary allocations directed to this Wallet.</p>
            </div>
            {linkedRule ? (
              <button
                className={styles.secondaryButton}
                onClick={() => setRuleDialogOpen(true)}
                type="button"
              >
                <Edit3 aria-hidden="true" size={13} />
                Reconfigure Rule
              </button>
            ) : (
              <button
                className={styles.secondaryButton}
                disabled={!isKycVerified}
                onClick={openRuleCreation}
                title={
                  isKycVerified
                    ? undefined
                    : "Complete identity verification before creating a split rule."
                }
                type="button"
              >
                Create a Rule
              </button>
            )}
          </div>
          {linkedRule ? (
            <SplitRuleSummary rule={linkedRule} />
          ) : (
            <div className={styles.detailCallout}>
              <Info aria-hidden="true" size={17} />
              <span>
                <strong>No rule is linked to this Wallet.</strong>
                Create a split rule to automatically allocate part of your
                salary here.
              </span>
            </div>
          )}
        </section>

        <WalletHistory
          walletId={wallet.id}
          searchRef={historySearchRef}
          transactions={transactions.data}
          isLoading={transactions.isPending}
          page={historyPage}
          search={historySearch}
          direction={historyDirection}
          onPageChange={setHistoryPage}
          onSearchChange={(value) => {
            setHistorySearch(value);
            setHistoryPage(1);
          }}
          onDirectionChange={(value) => {
            setHistoryDirection(value);
            setHistoryPage(1);
          }}
        />
      </div>
      {accents.storageError && (
        <p className={styles.preferenceNotice} role="status">
          {accents.storageError}
        </p>
      )}
      {editDialogOpen && (
        <WalletFormDialog
          accent={accentName}
          canCreateRule={isKycVerified}
          onClose={() => setEditDialogOpen(false)}
          onSave={saveWallet}
          onSaved={(savedWallet, color) => onWalletSaved(savedWallet, color)}
          wallet={wallet}
        />
      )}
      {ruleDialogOpen && linkedRule && (
        <SplitRuleDialog
          error={ruleError}
          isSaving={updateRule.isPending}
          onClose={() => {
            setRuleDialogOpen(false);
            setRuleError("");
          }}
          onSubmit={(event) => void saveRule(event)}
          rule={linkedRule}
        />
      )}
    </main>
  );
}

function SplitRuleSummary({ rule }: { rule: SplitRule }) {
  const allocation =
    rule.allocationMethod === "PERCENTAGE"
      ? `${rule.allocationValue}% of salary`
      : `${formatMoney(rule.allocationValue)} per split`;
  return (
    <div className={styles.ruleCard}>
      <div>
        <strong>{rule.name}</strong>
        <small>
          {allocation} · Priority {rule.priority}
        </small>
      </div>
      <span className={styles.ruleStatus}>{rule.status.toLowerCase()}</span>
    </div>
  );
}

type WalletHistoryProps = {
  walletId: string;
  searchRef: RefObject<HTMLInputElement | null>;
  transactions:
    | {
        transactions: Transaction[];
        page: number;
        totalPages: number;
        total: number;
      }
    | undefined;
  isLoading: boolean;
  page: number;
  search: string;
  direction: WalletHistoryDirection;
  onPageChange: (page: number) => void;
  onSearchChange: (value: string) => void;
  onDirectionChange: (value: WalletHistoryDirection) => void;
};

function WalletHistory({
  walletId,
  searchRef,
  transactions,
  isLoading,
  page,
  search,
  direction,
  onPageChange,
  onSearchChange,
  onDirectionChange,
}: WalletHistoryProps) {
  const rows = transactions?.transactions ?? [];

  return (
    <section aria-labelledby="wallet-history-title" className={styles.section}>
      <div className={styles.activityHeading}>
        <div>
          <h2 id="wallet-history-title">Wallet History</h2>
          <p>All transactions associated with this Wallet.</p>
        </div>
        <div className={styles.activityTools}>
          <label className={styles.searchField}>
            <CircleDollarSign aria-hidden="true" size={14} />
            <input
              ref={searchRef}
              aria-label="Search Wallet history"
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search history"
              value={search}
            />
          </label>
          <select
            aria-label="Filter Wallet history by direction"
            className={styles.typeFilter}
            onChange={(event) =>
              onDirectionChange(event.target.value as WalletHistoryDirection)
            }
            value={direction}
          >
            <option value="">All activity</option>
            <option value="IN">Money in</option>
            <option value="OUT">Money out</option>
          </select>
        </div>
      </div>
      {isLoading ? (
        <div className={styles.loading}>Loading Wallet history…</div>
      ) : rows.length ? (
        <>
          <div className={styles.tableScroll}>
            <table className={styles.activityTable}>
              <thead>
                <tr>
                  <th scope="col">Activity</th>
                  <th scope="col">Type</th>
                  <th scope="col">Date</th>
                  <th scope="col">Status</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((transaction) => {
                  const isWalletCredit = transaction.destinations.some(
                    (destination) =>
                      destination.type === "WALLET" &&
                      destination.id === walletId,
                  );
                  return (
                    <tr key={transaction.id}>
                      <td data-label="Activity">
                        <span className={styles.transactionIcon}>
                          {isWalletCredit ? (
                            <ArrowDownLeft aria-hidden="true" size={14} />
                          ) : (
                            <ArrowUpRight aria-hidden="true" size={14} />
                          )}
                        </span>
                        <span className={styles.transactionText}>
                          <strong>{getTransactionTitle(transaction)}</strong>
                          <small>{transaction.reference}</small>
                        </span>
                      </td>
                      <td data-label="Type">
                        {transaction.type.toLowerCase().replaceAll("_", " ")}
                      </td>
                      <td data-label="Date">
                        {formatDateTime(transaction.createdAt)}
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
                          isWalletCredit ? styles.amountIn : styles.amountOut
                        }`}
                        data-label="Amount"
                      >
                        {transaction.amount === null
                          ? "—"
                          : `${isWalletCredit ? "+" : "−"}${formatMoney(transaction.amount)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <footer className={styles.pagination}>
            <span>
              Showing {rows.length} of {transactions?.total ?? 0} transactions
            </span>
            <div>
              <button
                aria-label="Previous Wallet history page"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={16} />
              </button>
              <span>
                {page} / {Math.max(transactions?.totalPages ?? 1, 1)}
              </span>
              <button
                aria-label="Next Wallet history page"
                disabled={page >= (transactions?.totalPages ?? 1)}
                onClick={() => onPageChange(page + 1)}
                type="button"
              >
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </div>
          </footer>
        </>
      ) : (
        <div className={styles.activityEmpty}>
          <ShieldCheck aria-hidden="true" size={19} />
          <p>No transactions match this Wallet history filter.</p>
        </div>
      )}
    </section>
  );
}

type SplitRuleDialogProps = {
  error: string;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  rule: SplitRule;
};

function SplitRuleDialog({
  error,
  isSaving,
  onClose,
  onSubmit,
  rule,
}: SplitRuleDialogProps) {
  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <section
        aria-labelledby="rule-dialog-title"
        aria-modal="true"
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <ModalCloseButton
          ariaLabel="Close split rule form"
          disabled={isSaving}
          onClose={onClose}
        />
        <header className={styles.dialogHeader}>
          <h2 id="rule-dialog-title">Reconfigure Split Rule</h2>
          <p>Update how salary is allocated to this Wallet.</p>
        </header>
        <form className={styles.ruleDialogForm} onSubmit={onSubmit}>
          <label className={styles.field}>
            <span>Rule Name</span>
            <input
              defaultValue={rule.name}
              maxLength={100}
              name="name"
              required
            />
          </label>
          <label className={styles.field}>
            <span>Allocation Type</span>
            <select
              defaultValue={rule.allocationMethod}
              name="allocationMethod"
            >
              <option value="FIXED_AMOUNT">Fixed amount</option>
              <option value="PERCENTAGE">Percentage</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Allocation Value</span>
            <input
              defaultValue={rule.allocationValue}
              inputMode="decimal"
              name="allocationValue"
              required
              type="number"
              min="0.01"
              step="0.01"
            />
          </label>
          <label className={styles.field}>
            <span>Priority (1–10)</span>
            <input
              defaultValue={rule.priority}
              max="10"
              min="1"
              name="priority"
              required
              type="number"
            />
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <footer className={styles.dialogActions}>
            <button
              className={styles.secondaryButton}
              disabled={isSaving}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className={styles.primaryButton}
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Saving…" : "Save Rule"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
