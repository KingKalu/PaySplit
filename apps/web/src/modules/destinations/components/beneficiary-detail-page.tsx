"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
  ArrowDownLeft,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Edit3,
  History,
  Trash2,
} from "lucide-react";
import { PageTitle } from "../../../components/page-title";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { useDeleteBeneficiaryMutation } from "../../beneficiaries/mutations/use-delete-beneficiary-mutation";
import type { Beneficiary } from "../../beneficiaries/api/beneficiaries-api";
import { useBeneficiaryQuery } from "../../beneficiaries/queries/use-beneficiary-query";
import type { Transaction } from "../../transactions/api/transactions-api";
import { useTransactionsQuery } from "../../transactions/queries/use-transactions-query";
import { useSplitRulesQuery } from "../../split-rules/queries/use-split-rules-query";
import type { SplitRule } from "../../split-rules/api/split-rules-api";
import { BeneficiaryFormDialog } from "./beneficiary-form-dialog";
import { BeneficiaryRuleDialog } from "./beneficiary-rule-dialog";
import { DestinationsNavigation } from "./destinations-navigation";
import styles from "./destinations-page.module.css";

type BeneficiaryDetailPageProps = {
  beneficiaryId: string;
};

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

const getErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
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

const getRuleValue = (rule: SplitRule | undefined) => {
  if (!rule) return "No rule linked";
  return rule.allocationMethod === "PERCENTAGE"
    ? `${rule.allocationValue}% of salary`
    : `${formatMoney(rule.allocationValue)} per salary`;
};

export function BeneficiaryDetailPage({
  beneficiaryId,
}: BeneficiaryDetailPageProps) {
  const router = useRouter();
  const currentUser = useCurrentUserQuery();
  const signedIn = Boolean(currentUser.data);
  const beneficiaryQuery = useBeneficiaryQuery(beneficiaryId, signedIn);
  const rulesQuery = useSplitRulesQuery(signedIn);
  const [historyPage, setHistoryPage] = useState(1);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const historySearchRef = useRef<HTMLElement>(null);
  const deleteMutation = useDeleteBeneficiaryMutation();
  const beneficiary = beneficiaryQuery.data;
  const linkedRule = rulesQuery.data?.find(
    (rule) =>
      rule.destinationType === "BENEFICIARY" &&
      rule.beneficiaryId === beneficiaryId,
  );
  const transactions = useTransactionsQuery(signedIn && Boolean(beneficiary), {
    page: historyPage,
    limit: 8,
    destinationId: beneficiaryId,
    type: "BENEFICIARY_TRANSFER",
  });

  useEffect(() => {
    if (!beneficiary) return;
    if (new URLSearchParams(window.location.search).get("createRule") !== "1") {
      return;
    }
    setRuleDialogOpen(true);
    router.replace(`/destinations/beneficiaries/${beneficiaryId}`, {
      scroll: false,
    });
  }, [beneficiary, beneficiaryId, router]);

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
        <p>Sign in to view this beneficiary.</p>
        <Link href="/">Go to PaySplit</Link>
      </main>
    );
  }

  if (
    beneficiaryQuery.isError ||
    rulesQuery.isError ||
    (beneficiary && transactions.isError)
  ) {
    return (
      <main className={styles.message}>
        <p>
          We couldn’t load this beneficiary.{" "}
          {getErrorMessage(
            beneficiaryQuery.error ?? rulesQuery.error ?? transactions.error,
            "Please try again.",
          )}
        </p>
        <button
          type="button"
          onClick={() =>
            void Promise.all([
              beneficiaryQuery.refetch(),
              rulesQuery.refetch(),
              transactions.refetch(),
            ])
          }
        >
          Try again
        </button>
        <Link href="/destinations?tab=beneficiaries">
          Back to beneficiaries
        </Link>
      </main>
    );
  }

  if (beneficiaryQuery.isPending || rulesQuery.isPending) {
    return <main className={styles.message}>Loading beneficiary details…</main>;
  }
  if (!beneficiary) {
    return (
      <main className={styles.message}>
        <p>This beneficiary could not be found.</p>
        <Link href="/destinations?tab=beneficiaries">
          Back to beneficiaries
        </Link>
      </main>
    );
  }

  const saveBeneficiary = (
    savedBeneficiary: Beneficiary,
    createRule: boolean,
  ) => {
    setEditDialogOpen(false);
    if (createRule) {
      setRuleDialogOpen(true);
      return;
    }
    if (savedBeneficiary.id !== beneficiaryId) {
      router.replace(`/destinations/beneficiaries/${savedBeneficiary.id}`);
    }
  };

  const deleteRecipient = async () => {
    setDeleteError("");
    try {
      await deleteMutation.mutateAsync(beneficiaryId);
      router.push("/destinations?tab=beneficiaries");
    } catch (error) {
      setDeleteError(
        getErrorMessage(error, "We couldn’t delete this beneficiary."),
      );
    }
  };

  const totalPages = Math.max(transactions.data?.totalPages ?? 1, 1);
  const historyRows = transactions.data?.transactions ?? [];

  return (
    <main className={styles.page}>
      <DestinationsNavigation
        onSearch={() =>
          historySearchRef.current?.scrollIntoView({ behavior: "smooth" })
        }
        userName={currentUser.data.name}
      />
      <div className={styles.content}>
        <div className={styles.breadcrumbs}>
          <Link href="/dashboard">Dashboard</Link>
          <ChevronRight aria-hidden="true" size={14} />
          <Link href="/destinations?tab=beneficiaries">Destinations</Link>
          <ChevronRight aria-hidden="true" size={14} />
          <span>{beneficiary.name}</span>
        </div>

        <section className={styles.detailHero}>
          <div className={styles.detailTitle}>
            <span className={styles.beneficiaryIcon}>
              {beneficiary.name.trim().slice(0, 1).toUpperCase()}
            </span>
            <div>
              <PageTitle>{beneficiary.name}</PageTitle>
              <p>
                {beneficiary.bankName} · {beneficiary.category.toLowerCase()}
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
              Edit
            </button>
            <button
              className={styles.primaryButton}
              onClick={() => setRuleDialogOpen(true)}
              type="button"
            >
              <CircleDollarSign aria-hidden="true" size={14} />
              {linkedRule ? "Reconfigure rule" : "Create rule"}
            </button>
            <button
              className={styles.secondaryButton}
              onClick={() => setConfirmDelete(true)}
              type="button"
            >
              <Trash2 aria-hidden="true" size={14} />
              Delete
            </button>
          </div>
        </section>

        <section
          aria-label="Beneficiary summary"
          className={styles.detailSummary}
        >
          <article className={styles.detailMetric}>
            <span>Total allocated</span>
            <strong>{formatMoney(beneficiary.totalAllocated)}</strong>
          </article>
          <article className={styles.detailMetric}>
            <span>Split allocation</span>
            <strong>{getRuleValue(linkedRule)}</strong>
          </article>
          <article className={styles.detailMetric}>
            <span>Rule status</span>
            <strong className={styles.metricStatus}>
              {linkedRule?.status
                ? linkedRule.status[0] +
                  linkedRule.status.slice(1).toLowerCase()
                : "Not linked"}
            </strong>
          </article>
        </section>

        <section
          aria-labelledby="beneficiary-payment-title"
          className={styles.section}
        >
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="beneficiary-payment-title">Payment information</h2>
              <p>Verified recipient details. Account numbers stay masked.</p>
            </div>
          </div>
          <dl className={styles.paymentDetails}>
            <div>
              <dt>Account name</dt>
              <dd>{beneficiary.accountName}</dd>
            </div>
            <div>
              <dt>Bank</dt>
              <dd>{beneficiary.bankName}</dd>
            </div>
            <div>
              <dt>Account number</dt>
              <dd>{beneficiary.accountNumber}</dd>
            </div>
            <div>
              <dt>Payment narration</dt>
              <dd>{beneficiary.paymentNarration || "—"}</dd>
            </div>
          </dl>
        </section>

        <section
          aria-labelledby="beneficiary-linked-rule-title"
          className={styles.section}
        >
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="beneficiary-linked-rule-title">Linked split rule</h2>
              <p>See how salary payments are allocated to this recipient.</p>
            </div>
            {linkedRule && (
              <span
                className={`${styles.beneficiaryStatus} ${
                  styles[`beneficiaryStatus${linkedRule.status}`]
                }`}
              >
                {linkedRule.status[0] +
                  linkedRule.status.slice(1).toLowerCase()}
              </span>
            )}
          </div>
          {linkedRule ? (
            <div className={styles.ruleCard}>
              <div>
                <strong>{linkedRule.name}</strong>
                <small>
                  {getRuleValue(linkedRule)} · Priority {linkedRule.priority}
                </small>
              </div>
              <button
                className={styles.secondaryButton}
                onClick={() => setRuleDialogOpen(true)}
                type="button"
              >
                Reconfigure
              </button>
            </div>
          ) : (
            <div className={styles.emptyInline}>
              <p>No split rule is linked to this beneficiary yet.</p>
              <button
                className={styles.primaryButton}
                onClick={() => setRuleDialogOpen(true)}
                type="button"
              >
                Create split rule
              </button>
            </div>
          )}
        </section>

        <section
          aria-labelledby="beneficiary-transfers-title"
          className={styles.section}
          ref={historySearchRef}
        >
          <div className={styles.activityHeading}>
            <div>
              <h2 id="beneficiary-transfers-title">Transfer history</h2>
              <p>Transfers to this beneficiary.</p>
            </div>
            <div className={styles.activityTools}>
              <span className={styles.historySearchNote}>
                <History aria-hidden="true" size={14} />
                {transactions.data?.total ?? 0} transfers
              </span>
            </div>
          </div>
          {transactions.isPending ? (
            <div className={styles.loading}>Loading transfer history…</div>
          ) : historyRows.length ? (
            <>
              <div className={styles.tableScroll}>
                <table className={styles.activityTable}>
                  <thead>
                    <tr>
                      <th scope="col">Transfer</th>
                      <th scope="col">Reference</th>
                      <th scope="col">Date</th>
                      <th scope="col">Status</th>
                      <th scope="col">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyRows.map((transaction) => (
                      <tr key={transaction.id}>
                        <td data-label="Transfer">
                          <span className={styles.transactionIcon}>
                            <ArrowDownLeft aria-hidden="true" size={15} />
                          </span>
                          <span className={styles.transactionText}>
                            <strong>{getTransactionTitle(transaction)}</strong>
                          </span>
                        </td>
                        <td data-label="Reference">{transaction.reference}</td>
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
                        <td className={styles.amountIn} data-label="Amount">
                          {formatMoney(transaction.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className={styles.pagination}>
                <span>
                  Showing {historyRows.length} of{" "}
                  {transactions.data?.total ?? 0} transfers
                </span>
                <div>
                  <button
                    aria-label="Previous transfer page"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((current) => current - 1)}
                    type="button"
                  >
                    <ChevronLeft aria-hidden="true" size={16} />
                  </button>
                  <span>
                    {historyPage} / {totalPages}
                  </span>
                  <button
                    aria-label="Next transfer page"
                    disabled={historyPage >= totalPages}
                    onClick={() => setHistoryPage((current) => current + 1)}
                    type="button"
                  >
                    <ChevronRight aria-hidden="true" size={16} />
                  </button>
                </div>
              </footer>
            </>
          ) : (
            <div className={styles.activityEmpty}>
              <ArrowDownLeft aria-hidden="true" size={19} />
              <p>No transfers have been made to this beneficiary yet.</p>
            </div>
          )}
        </section>
      </div>

      {editDialogOpen && (
        <BeneficiaryFormDialog
          beneficiary={beneficiary}
          onClose={() => setEditDialogOpen(false)}
          onSaved={saveBeneficiary}
        />
      )}
      {ruleDialogOpen && (
        <BeneficiaryRuleDialog
          beneficiaryId={beneficiary.id}
          beneficiaryName={beneficiary.name}
          onClose={() => setRuleDialogOpen(false)}
          rule={linkedRule}
        />
      )}
      {confirmDelete && (
        <div className={styles.modalBackdrop} role="presentation">
          <section
            aria-labelledby="delete-beneficiary-title"
            aria-modal="true"
            className={styles.dialog}
            role="dialog"
          >
            <h2 id="delete-beneficiary-title">Delete {beneficiary.name}?</h2>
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
                disabled={deleteMutation.isPending}
                onClick={() => setConfirmDelete(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className={styles.dangerButton}
                disabled={deleteMutation.isPending}
                onClick={() => void deleteRecipient()}
                type="button"
              >
                {deleteMutation.isPending ? "Deleting…" : "Delete beneficiary"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}
