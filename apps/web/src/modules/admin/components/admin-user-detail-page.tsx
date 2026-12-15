"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Search,
  WalletCards,
} from "lucide-react";
import type {
  AdminUserDetails,
  AdminUserTransactionsQuery,
} from "../api/admin-api";
import {
  useAdminUserDetailsQuery,
  useAdminUserTransactionsQuery,
} from "../queries/use-admin-queries";
import styles from "./admin.module.css";

const tabs = [
  "Transactions",
  "Split",
  "Wallets",
  "Beneficiary",
  "Profile & Verification",
] as const;

type UserDetailTab = (typeof tabs)[number];
type ActivityFilter = "ALL" | "WALLET" | "BENEFICIARY";
const TRANSACTIONS_PER_PAGE = 10;

const categoryLabels: Record<string, string> = {
  EMERGENCY: "Emergency",
  FAMILY_SUPPORT: "Family Support",
  FOOD_AND_DRINKS: "Food & Drinks",
  SALARY: "Salary",
  SAVINGS: "Savings",
};

const formatMoney = (amount: string, currency: string) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount));

const formatDate = (date: string | null) =>
  date
    ? new Intl.DateTimeFormat("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(date))
    : "Not available";

const formatShortDate = (date: string) =>
  new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(date));

const formatActivityDate = (date: string) => {
  const datePart = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(date));
  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  })
    .format(new Date(date))
    .replace(" ", "");

  return `${datePart} | ${timePart}`;
};

const formatExpectedSalaryDay = (day: number | null) => {
  if (day === null) return "Not set";
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ??
        "th";
  return `${day}${suffix} of month`;
};

const formatCategory = (category: string) =>
  categoryLabels[category] ??
  category
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const getPageTokens = (
  currentPage: number,
  pageCount: number,
): Array<number | "ellipsis"> => {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", pageCount];
  }
  if (currentPage >= pageCount - 3) {
    return [1, "ellipsis", ...Array.from({ length: 5 }, (_, i) => pageCount - 4 + i)];
  }
  return [
    1,
    "ellipsis",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "ellipsis",
    pageCount,
  ];
};

const statusClass = (status: string) => {
  if (
    ["VERIFIED", "POSTED", "SUCCEEDED", "ACTIVE", "SUCCESS"].includes(
      status.toUpperCase(),
    )
  ) {
    return styles.statusVerified;
  }
  if (["PENDING", "QUEUED", "PROCESSING"].includes(status.toUpperCase())) {
    return styles.statusPending;
  }
  if (
    ["FAILED", "REVERSED", "PARTIALLY_COMPLETED"].includes(status.toUpperCase())
  ) {
    return styles.statusFailed;
  }
  return styles.statusUnverified;
};

function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`${styles.statusBadge} ${statusClass(status)}`}>
      {label ?? status.replaceAll("_", " ")}
    </span>
  );
}

function ModeBadge({ mode }: { mode: string }) {
  const className =
    mode === "Live" ? styles.statusVerified : styles.statusUnverified;
  return <span className={`${styles.statusBadge} ${className}`}>{mode}</span>;
}

export function AdminUserDetailPage({ userId }: { userId: string }) {
  const [activeTab, setActiveTab] = useState<UserDetailTab>("Transactions");
  const { data, error, isLoading, refetch } = useAdminUserDetailsQuery(userId);

  if (isLoading) {
    return (
      <div className={styles.userManagerState}>
        Loading customer details...
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className={styles.userManagerState}>
        <div>
          <strong>Could not load customer</strong>
          <p>The customer may not exist or the request failed.</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => void refetch()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const { user } = data;
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.slice(0, 1))
    .join("")
    .toUpperCase();
  const walletCurrencies = [
    ...new Set(data.wallets.map((wallet) => wallet.currency)),
  ];
  const walletBalanceFootnote =
    walletCurrencies.length === 0
      ? "No wallet balances"
      : walletCurrencies.length === 1
        ? `Cumulative balance: ${walletCurrencies[0]} ${new Intl.NumberFormat(
            "en-NG",
            { minimumFractionDigits: 2, maximumFractionDigits: 2 },
          ).format(
            data.wallets.reduce(
              (total, wallet) => total + Number(wallet.balance),
              0,
            ),
          )}`
        : `Balances across ${walletCurrencies.length} currencies`;
  const beneficiaryCategoryCount = new Set(
    data.beneficiaries.map((beneficiary) => beneficiary.category),
  ).size;

  return (
    <div className={styles.userManagerPage}>
      <div className={styles.userManagerHeading}>
        <h1>Users</h1>
        <nav className={styles.userBreadcrumbs} aria-label="Breadcrumb">
          <Link href="/admin">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <Link href="/admin/users">Manage Users</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{user.name}</span>
        </nav>
      </div>

      <section className={styles.userHeader}>
        <div className={styles.userPhoto}>
          {user.image ? (
            <Image
              src={user.image}
              alt=""
              width={46}
              height={46}
              unoptimized
            />
          ) : (
            <span>{initials || "U"}</span>
          )}
        </div>
        <div className={styles.userTitle}>
          <div className={styles.userNameLine}>
            <h2>{user.name}</h2>
            <StatusBadge
              status={user.verification.status}
              label={
                user.verification.status === "VERIFIED"
                  ? "Verified"
                  : user.verification.status
                      .toLowerCase()
                      .replaceAll("_", " ")
                      .replace(/^\w/, (letter) => letter.toUpperCase())
              }
            />
          </div>
          <div className={styles.userMeta}>
            <span>{user.email}</span>
            <span>Country: {user.country ?? "Not provided"}</span>
            <span>Joined: {formatShortDate(user.createdAt)}</span>
          </div>
        </div>
      </section>

      <section className={styles.userSummaryGrid} aria-label="Customer summary">
        <UserSummaryCard
          label="Active Wallet"
          value={data.wallets.length.toLocaleString()}
          footnote={walletBalanceFootnote}
        />
        <UserSummaryCard
          label="Saved Beneficiaries"
          value={data.beneficiaries.length.toLocaleString()}
          footnote={
            beneficiaryCategoryCount > 0
              ? `Across ${beneficiaryCategoryCount} categories`
              : "No beneficiaries saved"
          }
        />
        <UserSummaryCard
          label="Active Split Rule"
          value={user.activeSplitRuleCount.toLocaleString()}
          footnote="Currently active rules"
        />
        <UserSummaryCard
          label="Expected Salary Date"
          value={formatExpectedSalaryDay(user.expectedSalaryDay)}
          footnote="Saved expected payday"
        />
      </section>

      <nav className={styles.tabs} aria-label="Customer details">
        {tabs.map((tab) => (
          <button
            type="button"
            className={`${styles.tabButton} ${activeTab === tab ? styles.tabActive : ""}`}
            onClick={() => setActiveTab(tab)}
            key={tab}
            aria-pressed={activeTab === tab}
          >
            {tab}
          </button>
        ))}
      </nav>

      {activeTab === "Transactions" && <TransactionsTab userId={user.id} />}
      {activeTab === "Split" && <SplitTab data={data} />}
      {activeTab === "Wallets" && <WalletsTab data={data} />}
      {activeTab === "Beneficiary" && <BeneficiariesTab data={data} />}
      {activeTab === "Profile & Verification" && <ProfileTab data={data} />}
    </div>
  );
}

function TransactionsTab({ userId }: { userId: string }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filter, setFilter] = useState<ActivityFilter>("ALL");
  const [page, setPage] = useState(1);
  const [selectedTransactions, setSelectedTransactions] = useState<Set<string>>(
    new Set(),
  );
  const query: AdminUserTransactionsQuery = {
    search: debouncedSearch,
    destinationType: filter,
    page,
    limit: TRANSACTIONS_PER_PAGE,
  };
  const {
    data: activity,
    error,
    isLoading,
    refetch,
  } = useAdminUserTransactionsQuery(userId, query);
  const pageTransactions = Array.isArray(activity?.transactions)
    ? activity.transactions
    : [];
  const activityUnavailable = Boolean(
    error || !activity || !Array.isArray(activity.transactions),
  );
  const pageCount = Math.max(1, activity?.totalPages ?? 0);
  const currentPage = Math.min(page, pageCount);
  const pageTokens = getPageTokens(currentPage, pageCount);
  const allPageSelected =
    pageTransactions.length > 0 &&
    pageTransactions.every((transaction) =>
      selectedTransactions.has(transaction.id),
    );

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  const togglePageSelection = (checked: boolean) => {
    setSelectedTransactions((current) => {
      const next = new Set(current);
      for (const transaction of pageTransactions) {
        if (checked) next.add(transaction.id);
        else next.delete(transaction.id);
      }
      return next;
    });
  };

  const toggleTransactionSelection = (id: string, checked: boolean) => {
    setSelectedTransactions((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <section className={styles.financialActivity}>
      <header className={styles.financialActivityHeader}>
        <h2>Financial Activity</h2>
        <div className={styles.financialActivityControls}>
          <label className={styles.activitySearch}>
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search financial activity"
              placeholder="Search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <div className={styles.activityFilters} aria-label="Filter activity">
            {(
              [
                ["ALL", "All"],
                ["WALLET", "Wallet"],
                ["BENEFICIARY", "Beneficiary"],
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                className={
                  filter === value ? styles.activityFilterActive : undefined
                }
                onClick={() => {
                  setFilter(value);
                  setPage(1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className={styles.activityTableWrap}>
        <table className={styles.activityTable}>
          <thead>
            <tr>
                <th className={styles.activitySelectCell}>
                  <input
                    type="checkbox"
                    aria-label="Select all activities on this page"
                    checked={allPageSelected}
                    onChange={(event) =>
                      togglePageSelection(event.target.checked)
                    }
                  />
                </th>
              <th>Reference</th>
              <th>Destination</th>
              <th>Category</th>
              <th>Date</th>
              <th>Status</th>
              <th>Amount</th>
              <th aria-label="Details" />
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} className={styles.activityEmptyCell}>
                  Loading activity...
                </td>
              </tr>
            ) : activityUnavailable ? (
              <tr>
                <td colSpan={8} className={styles.activityEmptyCell}>
                  <div className={styles.activityError}>
                    <CircleAlert size={14} aria-hidden="true" />
                    <span>Could not load financial activity.</span>
                    <button type="button" onClick={() => void refetch()}>
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : pageTransactions.map((transaction) => (
              <tr key={transaction.id}>
                <td className={styles.activitySelectCell}>
                  <input
                    type="checkbox"
                    aria-label={`Select transaction ${transaction.reference}`}
                    checked={selectedTransactions.has(transaction.id)}
                    onChange={(event) =>
                      toggleTransactionSelection(
                        transaction.id,
                        event.target.checked,
                      )
                    }
                  />
                </td>
                <td className={styles.activityReference}>
                  {transaction.reference}
                </td>
                <td>
                  <span className={styles.activityDestination}>
                    <span
                      className={`${styles.activityDestinationIcon} ${
                        transaction.destinationType === "BENEFICIARY"
                          ? styles.activityBeneficiaryIcon
                          : transaction.direction === "CREDIT"
                            ? styles.activityCreditIcon
                            : styles.activityWalletIcon
                      }`}
                      aria-hidden="true"
                    >
                      {transaction.destinationType === "BENEFICIARY" ? (
                        <ArrowUpRight size={10} />
                      ) : transaction.direction === "CREDIT" ? (
                        <ArrowDownLeft size={10} />
                      ) : (
                        <WalletCards size={10} />
                      )}
                    </span>
                    <span>{transaction.destination}</span>
                  </span>
                </td>
                <td>
                  <span className={styles.activityCategory}>
                    {formatCategory(transaction.category)}
                  </span>
                </td>
                <td>{formatActivityDate(transaction.createdAt)}</td>
                <td>
                  <StatusBadge
                    status={transaction.status}
                    label={
                      transaction.status === "POSTED"
                        ? "Success"
                        : transaction.status
                            .toLowerCase()
                            .replaceAll("_", " ")
                            .replace(/^\w/, (letter) => letter.toUpperCase())
                    }
                  />
                </td>
                <td
                  className={
                    transaction.amount
                      ? transaction.direction === "CREDIT"
                        ? styles.activityAmountCredit
                        : transaction.destinationType === "BENEFICIARY"
                          ? styles.activityAmountBeneficiary
                          : styles.activityAmountWallet
                      : styles.activityAmountUnavailable
                  }
                >
                  {transaction.amount
                    ? `${transaction.direction === "CREDIT" ? "+" : "-"}${formatMoney(
                        transaction.amount,
                        transaction.currency,
                      )}`
                    : "—"}
                </td>
                <td>
                  <ChevronRight
                    className={styles.activityRowChevron}
                    size={14}
                    aria-hidden="true"
                  />
                </td>
              </tr>
            ))}
            {!isLoading &&
              !activityUnavailable &&
              pageTransactions.length === 0 && (
              <tr>
                <td colSpan={8} className={styles.activityEmptyCell}>
                  {debouncedSearch || filter !== "ALL"
                    ? "No activities match your search or filter."
                    : "No transaction history is available."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer className={styles.activityPagination}>
        <span>
          {activity && !activityUnavailable
            ? `Showing ${
                activity.total === 0
                  ? 0
                  : (currentPage - 1) * activity.limit + 1
              } to ${Math.min(currentPage * activity.limit, activity.total)} of ${activity.total.toLocaleString("en-US")} activity entries`
            : error
                || activity
              ? "Activity unavailable"
              : "Loading activity..."}
        </span>
        <nav
          className={styles.activityPaginationControls}
          aria-label="Activity pagination"
        >
          <button
            type="button"
            aria-label="Previous activity page"
            disabled={!activity || currentPage === 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            <ChevronLeft size={13} />
          </button>
          {pageTokens.map((token, index) =>
            token === "ellipsis" ? (
              <span
                className={styles.activityPaginationEllipsis}
                key={`ellipsis-${index}`}
                aria-hidden="true"
              >
                ...
              </span>
            ) : (
              <button
                type="button"
                key={token}
                aria-label={`Activity page ${token}`}
                aria-current={currentPage === token ? "page" : undefined}
                className={
                  currentPage === token
                    ? styles.activityCurrentPage
                    : undefined
                }
                onClick={() => setPage(token)}
              >
                {token}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next activity page"
            disabled={!activity || currentPage === pageCount}
            onClick={() =>
              setPage((current) => Math.min(pageCount, current + 1))
            }
          >
            <ChevronRight size={13} />
          </button>
        </nav>
      </footer>
    </section>
  );
}

function UserSummaryCard({
  label,
  value,
  footnote,
}: {
  label: string;
  value: string;
  footnote: string;
}) {
  return (
    <article className={styles.userSummaryCard}>
      <div className={styles.userSummaryLabel}>
        <span>{label}</span>
        <ChevronRight size={13} aria-hidden="true" />
      </div>
      <strong className={styles.userSummaryValue}>{value}</strong>
      <span className={styles.userSummaryFootnote}>{footnote}</span>
    </article>
  );
}

function SplitTab({ data }: { data: AdminUserDetails }) {
  if (data.splitExecutions.length === 0) {
    return <div className={styles.stateMessage}>No split execution history is available.</div>;
  }

  return (
    <div className={styles.accountList}>
      {data.splitExecutions.map((execution) => (
        <section className={styles.detailCard} key={execution.id}>
          <div className={styles.panelHeader}>
            <div>
              <h2>{execution.reference}</h2>
              <p>{execution.trigger} split · {formatDate(execution.createdAt)}</p>
            </div>
            <StatusBadge status={execution.status} />
          </div>
          <div className={styles.formActions}>
            <span className={styles.detailLabel}>Salary receipt amount</span>
            <strong className={styles.detailValue}>
              {formatMoney(execution.sourceAmount, execution.currency)}
            </strong>
          </div>
          {execution.allocations.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr><th>Destination</th><th>Type</th><th>Status</th><th>Requested</th><th>Transferred</th></tr>
                </thead>
                <tbody>
                  {execution.allocations.map((allocation) => (
                    <tr key={allocation.id}>
                      <td><strong>{allocation.destinationName}</strong></td>
                      <td>{allocation.destinationType}</td>
                      <td><StatusBadge status={allocation.status} /></td>
                      <td>{formatMoney(allocation.requestedAmount, allocation.currency)}</td>
                      <td>{allocation.actualAmount ? formatMoney(allocation.actualAmount, allocation.currency) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function WalletsTab({ data }: { data: AdminUserDetails }) {
  if (data.wallets.length === 0) {
    return <div className={styles.stateMessage}>This customer has no wallets.</div>;
  }

  return (
    <div className={styles.userDetailGrid}>
      {data.wallets.map((wallet) => (
        <section className={styles.detailCard} key={wallet.id}>
          <div className={styles.panelHeader}>
            <div>
              <h2>{wallet.name}</h2>
              <p>{wallet.category.replaceAll("_", " ")}</p>
            </div>
            <span className={styles.statusBadge + " " + styles.statusVerified}>
              {wallet.currency}
            </span>
          </div>
          <div className={styles.infoGrid}>
            <DetailValue label="Current balance" value={formatMoney(wallet.balance, wallet.currency)} />
            <DetailValue label="Target amount" value={wallet.targetAmount ? formatMoney(wallet.targetAmount, wallet.currency) : "No target"} />
            <DetailValue label="Created" value={formatDate(wallet.createdAt)} />
          </div>
        </section>
      ))}
    </div>
  );
}

function BeneficiariesTab({ data }: { data: AdminUserDetails }) {
  if (data.beneficiaries.length === 0) {
    return <div className={styles.stateMessage}>This customer has no beneficiaries.</div>;
  }

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <div>
          <h2>Saved beneficiaries</h2>
          <p>Account numbers are masked for safety.</p>
        </div>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.dataTable}>
          <thead>
            <tr><th>Beneficiary</th><th>Category</th><th>Bank</th><th>Account name</th><th>Account number</th></tr>
          </thead>
          <tbody>
            {data.beneficiaries.map((beneficiary) => (
              <tr key={beneficiary.id}>
                <td><strong>{beneficiary.name}</strong></td>
                <td>{beneficiary.category.replaceAll("_", " ")}</td>
                <td>{beneficiary.bankName}</td>
                <td>{beneficiary.accountName}</td>
                <td>{beneficiary.accountNumber}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ProfileTab({ data }: { data: AdminUserDetails }) {
  const { user } = data;

  return (
    <div className={styles.userDetailGrid}>
      <section className={styles.detailCard}>
        <h2>Profile</h2>
        <div className={styles.infoGrid}>
          <DetailValue label="Full name" value={user.name} />
          <DetailValue label="Email address" value={user.email} />
          <DetailValue label="Phone number" value={user.phoneNumber ?? "Not provided"} />
          <DetailValue label="Country" value={user.country ?? "Not provided"} />
          <DetailValue label="Email verification" value={user.emailVerified ? "Verified" : "Unverified"} />
          <DetailValue label="Joined" value={formatDate(user.createdAt)} />
        </div>
      </section>
      <section className={styles.detailCard}>
        <h2>Identity verification</h2>
        <div className={styles.infoGrid}>
          <DetailValue label="KYC status" value={user.verification.status} />
          <DetailValue label="Document type" value={user.verification.method ?? "Not provided"} />
          <DetailValue label="Identifier ending" value={user.verification.identifierLast4 ? `****${user.verification.identifierLast4}` : "Not provided"} />
          <DetailValue label="Verified at" value={formatDate(user.verification.verifiedAt)} />
          <DetailValue label="Salary account identity" value={user.salaryAccountIdentityVerification.status} />
          <DetailValue label="Salary identity method" value={user.salaryAccountIdentityVerification.method ?? "Not provided"} />
        </div>
      </section>
      <section className={styles.detailCard}>
        <h2>Salary accounts</h2>
        {user.salaryAccounts.length > 0 ? (
          <div className={styles.accountList}>
            {user.salaryAccounts.map((account) => (
              <div className={styles.accountCard} key={account.id}>
                <div className={styles.accountHeader}>
                  <strong>{account.bankName}</strong>
                  <span>{account.accountNumber} · {account.bankCode}</span>
                </div>
                <span className={styles.accountStatus}>{account.provisioningStatus}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.stateMessage}>No salary accounts found.</div>
        )}
      </section>
      <section className={styles.detailCard}>
        <h2>Confirmed salary receipts</h2>
        {data.salaryPayments.length > 0 ? (
          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead><tr><th>Reference</th><th>Mode</th><th>Confirmed</th><th>Amount paid</th></tr></thead>
              <tbody>
                {data.salaryPayments.map((payment) => (
                  <tr key={payment.id}>
                    <td><strong>{payment.reference}</strong></td>
                    <td><ModeBadge mode={payment.mode} /></td>
                    <td>{formatDate(payment.confirmedAt)}</td>
                    <td>{formatMoney(payment.amountPaid, payment.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.stateMessage}>No salary receipts are recorded.</div>
        )}
      </section>
      <div className={styles.notice}>
        <CircleAlert size={15} />
        Salary pay-in actions remain disabled until a provider-backed test-pay-in flow is approved.
      </div>
    </div>
  );
}

function DetailValue({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className={styles.detailLabel}>{label}</span>
      <span className={styles.detailValue}>{value}</span>
    </div>
  );
}
