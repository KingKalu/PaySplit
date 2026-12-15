"use client";

import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Download,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageTitle } from "../../../components/page-title";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { DestinationsNavigation } from "../../destinations/components/destinations-navigation";
import type {
  Transaction,
  TransactionHistoryOptions,
} from "../api/transactions-api";
import { getTransactions } from "../api/transactions-api";
import { useTransactionsQuery } from "../queries/use-transactions-query";
import styles from "./transactions-page.module.css";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 100;

type DestinationFilter = "ALL" | "WALLET" | "BENEFICIARY";
type StatusFilter = "ALL" | Transaction["status"];

const transactionTypeLabels: Record<Transaction["type"], string> = {
  SALARY_RECEIPT: "Salary receipt",
  WALLET_ALLOCATION: "Wallet allocation",
  WALLET_RETURN: "Wallet return",
  BENEFICIARY_TRANSFER: "Beneficiary transfer",
  FEE: "Fee",
  REVERSAL: "Reversal",
  OTHER: "Other",
};

const statusLabels: Record<Transaction["status"], string> = {
  PENDING: "Pending",
  POSTED: "Posted",
  FAILED: "Failed",
};

const formatAmount = (amount: string | null, currency: string): string => {
  if (amount === null) return "—";

  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(amount);
  if (!match) return `${currency} ${amount}`;

  const [, sign, wholePart, fraction] = match;
  const whole = BigInt(`${sign}${wholePart}`);
  const groupedWhole = new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 0,
  }).format(whole);

  return `${currency} ${groupedWhole}${fraction ? `.${fraction}` : ""}`;
};

const formatDateTime = (date: string): string =>
  new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));

const getDestinationName = (transaction: Transaction): string => {
  const destination =
    transaction.destinations.find((item) => item.type === "BENEFICIARY") ??
    transaction.destinations.find((item) => item.type === "WALLET") ??
    transaction.destinations[0] ??
    transaction.sources[0];
  return destination?.name ?? transaction.description ?? "PaySplit";
};

const getDestinationType = (transaction: Transaction): string => {
  const destination =
    transaction.destinations.find((item) => item.type === "BENEFICIARY") ??
    transaction.destinations.find((item) => item.type === "WALLET") ??
    transaction.destinations[0] ??
    transaction.sources[0];
  if (!destination) return "Internal transfer";

  switch (destination.type) {
    case "WALLET":
      return "Wallet";
    case "BENEFICIARY":
      return "Beneficiary";
    case "SALARY_ACCOUNT":
      return "Salary account";
  }

  return "Internal transfer";
};

const getErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message.trim() ? error.message : fallback;

const csvCell = (value: string, protectFormula = true): string => {
  const safeValue =
    protectFormula && /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
};

const createTransactionsCsv = (transactions: Transaction[]): string => {
  const headers = [
    "Reference",
    "Destination",
    "Destination type",
    "Category",
    "Description",
    "Date",
    "Status",
    "Currency",
    "Amount",
  ];
  const rows = transactions.map((transaction) => {
    const amount =
      transaction.amount && /^-?\d+(?:\.\d+)?$/.test(transaction.amount)
        ? transaction.amount
        : "";
    const destinationNames = transaction.destinations
      .map((destination) => destination.name)
      .join(", ");

    return [
      transaction.reference,
      destinationNames || getDestinationName(transaction),
      getDestinationType(transaction),
      transactionTypeLabels[transaction.type],
      transaction.description ?? "",
      transaction.createdAt,
      statusLabels[transaction.status],
      transaction.currency,
      amount,
    ]
      .map((value, index) => csvCell(value, index !== 8))
      .join(",");
  });

  return [headers.map((header) => csvCell(header, false)).join(","), ...rows].join(
    "\r\n",
  );
};

const downloadTransactionsCsv = (
  transactions: Transaction[],
  fileName: string,
) => {
  const blob = new Blob(["\uFEFF", createTransactionsCsv(transactions)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export function TransactionsPage() {
  const currentUser = useCurrentUserQuery();
  const signedIn = currentUser.data !== null && currentUser.data !== undefined;
  const [searchText, setSearchText] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [destinationFilter, setDestinationFilter] =
    useState<DestinationFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [selectedTransaction, setSelectedTransaction] =
    useState<Transaction | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setSearchFilter(searchText.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timeoutId);
  }, [searchText]);

  useEffect(() => {
    if (!selectedTransaction) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedTransaction(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedTransaction]);

  const invalidDateRange = Boolean(startDate && endDate && startDate > endDate);
  const filters = useMemo(() => {
    const filterOptions: Omit<TransactionHistoryOptions, "page" | "limit"> = {
      ...(destinationFilter !== "ALL"
        ? { destinationType: destinationFilter }
        : {}),
      ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(searchFilter ? { search: searchFilter } : {}),
    };
    return filterOptions;
  }, [destinationFilter, endDate, searchFilter, startDate, statusFilter]);
  const queryOptions = useMemo(
    () => ({ ...filters, page, limit: PAGE_SIZE }),
    [filters, page],
  );
  const history = useTransactionsQuery(
    signedIn && !invalidDateRange,
    queryOptions,
  );

  const focusSearch = () => {
    searchInputRef.current?.focus();
    searchInputRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  const downloadStatement = async () => {
    setExportError("");
    setExportMessage("");
    setExporting(true);

    try {
      const firstPage = await getTransactions({
        ...filters,
        page: 1,
        limit: EXPORT_PAGE_SIZE,
      });
      const transactions = [...firstPage.transactions];

      for (let nextPage = 2; nextPage <= firstPage.totalPages; nextPage += 1) {
        const result = await getTransactions({
          ...filters,
          page: nextPage,
          limit: EXPORT_PAGE_SIZE,
        });
        transactions.push(...result.transactions);
      }

      if (transactions.length === 0) {
        setExportMessage("There are no transactions to export.");
        return;
      }

      const fileDate = new Date().toISOString().slice(0, 10);
      downloadTransactionsCsv(transactions, `paysplit-transactions-${fileDate}.csv`);
      setExportMessage(
        `${transactions.length} transaction${transactions.length === 1 ? "" : "s"} exported.`,
      );
    } catch (error) {
      setExportError(
        getErrorMessage(error, "We couldn’t export your transaction statement."),
      );
    } finally {
      setExporting(false);
    }
  };

  const userName = currentUser.data?.name ?? "Customer";

  return (
    <div className={styles.page}>
      <DestinationsNavigation
        activeItem="transactions"
        onSearch={focusSearch}
        userName={userName}
      />
      <main className={styles.content}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
          <Link href="/dashboard">Dashboard</Link>
          <ChevronRight aria-hidden="true" size={14} />
          <span aria-current="page">Transactions</span>
        </nav>

        <div className={styles.pageHeading}>
          <div>
            <p className={styles.eyebrow}>Account activity</p>
            <PageTitle>Transactions</PageTitle>
            <p className={styles.headingText}>
              Review salary receipts, wallet activity, and beneficiary transfers.
            </p>
          </div>
          <button
            className={styles.exportButton}
            disabled={exporting || !signedIn || invalidDateRange}
            onClick={() => void downloadStatement()}
            type="button"
          >
            <Download aria-hidden="true" size={16} />
            {exporting ? "Preparing CSV…" : "Export Statement CSV"}
          </button>
        </div>

        <section aria-labelledby="history-heading" className={styles.historyCard}>
          <div className={styles.cardHeading}>
            <div>
              <h2 id="history-heading">Transaction &amp; Splits History</h2>
              <p>Search and review every movement in your account.</p>
            </div>
            {history.data && (
              <span className={styles.totalCount}>
                {history.data.total.toLocaleString("en-NG")} records
              </span>
            )}
          </div>

          <div className={styles.filters}>
            <label className={styles.searchBox}>
              <Search aria-hidden="true" size={16} />
              <span className={styles.visuallyHidden}>Search transactions</span>
              <input
                ref={searchInputRef}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search reference or description"
                type="search"
                value={searchText}
              />
            </label>

            <div
              aria-label="Filter by destination"
              className={styles.segmented}
              role="group"
            >
              {(
                [
                  ["ALL", "All"],
                  ["WALLET", "Wallet"],
                  ["BENEFICIARY", "Beneficiary"],
                ] as const
              ).map(([value, label]) => (
                <button
                  aria-pressed={destinationFilter === value}
                  className={
                    destinationFilter === value ? styles.segmentActive : ""
                  }
                  key={value}
                  onClick={() => {
                    setDestinationFilter(value);
                    setPage(1);
                  }}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>

            <label className={styles.selectLabel}>
              <span>Status</span>
              <select
                onChange={(event) => {
                  setStatusFilter(event.target.value as StatusFilter);
                  setPage(1);
                }}
                value={statusFilter}
              >
                <option value="ALL">All statuses</option>
                <option value="POSTED">Posted</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
              </select>
            </label>

            <label className={styles.dateLabel}>
              <CalendarDays aria-hidden="true" size={16} />
              <span className={styles.visuallyHidden}>Start date</span>
              <input
                aria-label="Start date"
                max={endDate || undefined}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  setPage(1);
                }}
                type="date"
                value={startDate}
              />
              <span aria-hidden="true">to</span>
              <span className={styles.visuallyHidden}>End date</span>
              <input
                aria-label="End date"
                min={startDate || undefined}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setPage(1);
                }}
                type="date"
                value={endDate}
              />
            </label>
          </div>

          {invalidDateRange && (
            <p className={styles.inlineError} role="alert">
              End date must be on or after the start date.
            </p>
          )}
          {exportError && (
            <p className={styles.inlineError} role="alert">
              {exportError}
            </p>
          )}
          {exportMessage && (
            <p className={styles.inlineMessage} role="status">
              {exportMessage}
            </p>
          )}

          {currentUser.isPending ? (
            <div className={styles.stateMessage} role="status">
              Loading your account…
            </div>
          ) : currentUser.isError ? (
            <div className={styles.stateMessage} role="alert">
              <CircleAlert aria-hidden="true" size={19} />
              <div>
                <strong>We couldn’t verify your account.</strong>
                <p>{getErrorMessage(currentUser.error, "Please try again.")}</p>
              </div>
              <button onClick={() => void currentUser.refetch()} type="button">
                Try again
              </button>
            </div>
          ) : currentUser.data === null ? (
            <div className={styles.stateMessage}>
              <div>
                <strong>Sign in to view your transactions.</strong>
                <p>Your private transaction history is only available to you.</p>
              </div>
              <Link href="/">Sign in</Link>
            </div>
          ) : invalidDateRange ? null : history.isPending ? (
            <div className={styles.stateMessage} role="status">
              Loading transactions…
            </div>
          ) : history.isError ? (
            <div className={styles.stateMessage} role="alert">
              <CircleAlert aria-hidden="true" size={19} />
              <div>
                <strong>We couldn’t load your transactions.</strong>
                <p>{getErrorMessage(history.error, "Please try again.")}</p>
              </div>
              <button onClick={() => void history.refetch()} type="button">
                Try again
              </button>
            </div>
          ) : history.data.transactions.length === 0 ? (
            <div className={styles.stateMessage}>
              <div>
                <strong>No transactions found.</strong>
                <p>Try changing your search or filters.</p>
              </div>
            </div>
          ) : (
            <>
              <div className={styles.tableScroller}>
                <table className={styles.transactionTable}>
                  <thead>
                    <tr>
                      <th scope="col">Reference</th>
                      <th scope="col">Destination</th>
                      <th scope="col">Category</th>
                      <th scope="col">Date</th>
                      <th scope="col">Status</th>
                      <th className={styles.amountColumn} scope="col">
                        Amount
                      </th>
                      <th scope="col">
                        <span className={styles.visuallyHidden}>Details</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.data.transactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td className={styles.referenceCell}>
                          <span>{transaction.reference}</span>
                        </td>
                        <td>
                          <strong className={styles.destinationName}>
                            {getDestinationName(transaction)}
                          </strong>
                          {transaction.description && (
                            <span className={styles.description}>
                              {transaction.description}
                            </span>
                          )}
                        </td>
                        <td>{transactionTypeLabels[transaction.type]}</td>
                        <td className={styles.dateCell}>
                          {formatDateTime(transaction.createdAt)}
                        </td>
                        <td>
                          <span
                            className={`${styles.statusBadge} ${
                              transaction.status === "POSTED"
                                ? styles.statusPosted
                                : transaction.status === "PENDING"
                                  ? styles.statusPending
                                  : styles.statusFailed
                            }`}
                          >
                            {statusLabels[transaction.status]}
                          </span>
                        </td>
                        <td className={styles.amountCell}>
                          {formatAmount(
                            transaction.amount,
                            transaction.currency,
                          )}
                        </td>
                        <td>
                          <button
                            aria-label={`View details for ${transaction.reference}`}
                            className={styles.detailsButton}
                            onClick={() => setSelectedTransaction(transaction)}
                            type="button"
                          >
                            Details
                            <ChevronRight aria-hidden="true" size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className={styles.pagination}>
                <span>
                  Showing{" "}
                  {((history.data.page - 1) * history.data.limit + 1).toLocaleString(
                    "en-NG",
                  )}
                  –
                  {Math.min(
                    history.data.page * history.data.limit,
                    history.data.total,
                  ).toLocaleString("en-NG")}{" "}
                  of {history.data.total.toLocaleString("en-NG")}
                </span>
                <div>
                  <button
                    aria-label="Previous page"
                    disabled={page <= 1}
                    onClick={() => setPage((currentPage) => currentPage - 1)}
                    type="button"
                  >
                    <ChevronLeft aria-hidden="true" size={17} />
                    Previous
                  </button>
                  <span>
                    Page {history.data.page} of {history.data.totalPages}
                  </span>
                  <button
                    aria-label="Next page"
                    disabled={page >= history.data.totalPages}
                    onClick={() => setPage((currentPage) => currentPage + 1)}
                    type="button"
                  >
                    Next
                    <ChevronRight aria-hidden="true" size={17} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {selectedTransaction && (
        <div
          className={styles.drawerBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedTransaction(null);
            }
          }}
        >
          <aside
            aria-labelledby="transaction-details-heading"
            aria-modal="true"
            className={styles.drawer}
            role="dialog"
          >
            <div className={styles.drawerHeader}>
              <div>
                <p>Transaction details</p>
                <h2 id="transaction-details-heading">
                  {transactionTypeLabels[selectedTransaction.type]}
                </h2>
              </div>
              <button
                aria-label="Close transaction details"
                className={styles.closeButton}
                onClick={() => setSelectedTransaction(null)}
                type="button"
              >
                <X aria-hidden="true" size={19} />
              </button>
            </div>

            <div className={styles.amountSummary}>
              <span>Total disbursed amount</span>
              <strong>
                {formatAmount(
                  selectedTransaction.amount,
                  selectedTransaction.currency,
                )}
              </strong>
              <span
                className={`${styles.statusBadge} ${
                  selectedTransaction.status === "POSTED"
                    ? styles.statusPosted
                    : selectedTransaction.status === "PENDING"
                      ? styles.statusPending
                      : styles.statusFailed
                }`}
              >
                {statusLabels[selectedTransaction.status]}
              </span>
            </div>

            <dl className={styles.detailList}>
              <div>
                <dt>Recipient / destination</dt>
                <dd>{getDestinationName(selectedTransaction)}</dd>
              </div>
              <div>
                <dt>Destination type</dt>
                <dd>{getDestinationType(selectedTransaction)}</dd>
              </div>
              <div>
                <dt>Timestamp</dt>
                <dd>{formatDateTime(selectedTransaction.createdAt)}</dd>
              </div>
              <div>
                <dt>Settlement reference</dt>
                <dd>
                  {selectedTransaction.status === "POSTED"
                    ? selectedTransaction.reference
                    : "Not settled"}
                </dd>
              </div>
              {selectedTransaction.postedAt && (
                <div>
                  <dt>Posted at</dt>
                  <dd>{formatDateTime(selectedTransaction.postedAt)}</dd>
                </div>
              )}
              <div>
                <dt>Transaction reference</dt>
                <dd className={styles.breakable}>
                  {selectedTransaction.reference}
                </dd>
              </div>
            </dl>

            {selectedTransaction.description && (
              <div className={styles.descriptionBlock}>
                <span>Description</span>
                <p>{selectedTransaction.description}</p>
              </div>
            )}

            <button
              className={styles.drawerExportButton}
              onClick={() => {
                const fileDate = new Date().toISOString().slice(0, 10);
                downloadTransactionsCsv(
                  [selectedTransaction],
                  `paysplit-transaction-${fileDate}.csv`,
                );
              }}
              type="button"
            >
              <Download aria-hidden="true" size={16} />
              Export transaction CSV
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
