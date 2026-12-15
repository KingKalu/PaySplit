"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
} from "lucide-react";
import { PageTitle } from "../../../components/page-title";
import type {
  AdminManagedUserSummary,
  AdminUserSummary,
  AdminUsersQuery,
} from "../api/admin-api";
import {
  useAdminOverviewQuery,
  useAdminUsersQuery,
} from "../queries/use-admin-queries";
import styles from "./admin.module.css";

const verificationOptions: Array<{
  value: AdminUsersQuery["verification"];
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "verified", label: "Verified" },
  { value: "unverified", label: "Unverified" },
];

const formatDate = (date: string) => {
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

const formatCurrency = (amount: string, currency: string) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount));

const formatExpectedSalaryDay = (day: number | null) => {
  if (day === null) return "Not set";
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ??
        "th";
  return `${day}${suffix}`;
};

const verificationLabel = (status: AdminUserSummary["verificationStatus"]) => {
  switch (status) {
    case "VERIFIED":
      return "Verified";
    case "PENDING":
      return "Pending";
    case "FAILED":
      return "Failed";
    default:
      return "Unverified";
  }
};

const verificationClass = (status: AdminUserSummary["verificationStatus"]) => {
  switch (status) {
    case "VERIFIED":
      return styles.statusVerified;
    case "PENDING":
      return styles.statusPending;
    case "FAILED":
      return styles.statusFailed;
    default:
      return styles.statusUnverified;
  }
};

const getPageTokens = (currentPage: number, pageCount: number) => {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, pageCount]);
  for (
    let pageNumber = Math.max(2, currentPage - 1);
    pageNumber <= Math.min(pageCount - 1, currentPage + 1);
    pageNumber += 1
  ) {
    pages.add(pageNumber);
  }
  if (currentPage <= 4) {
    for (let pageNumber = 2; pageNumber <= 5; pageNumber += 1) {
      pages.add(pageNumber);
    }
  }
  if (currentPage >= pageCount - 3) {
    for (
      let pageNumber = pageCount - 4;
      pageNumber < pageCount;
      pageNumber += 1
    ) {
      pages.add(pageNumber);
    }
  }

  const orderedPages = [...pages].sort((left, right) => left - right);
  return orderedPages.flatMap((pageNumber, index) => {
    const previousPage = orderedPages[index - 1];
    if (previousPage === undefined) return [pageNumber];
    return [
      ...(pageNumber - previousPage > 1 ? ["ellipsis" as const] : []),
      pageNumber,
    ];
  });
};

const salaryPayUnavailableReason = (user: AdminManagedUserSummary) => {
  const eligibilityIssues = [
    ...(user.verificationStatus !== "VERIFIED" ? ["user is not verified"] : []),
    ...(!user.salaryAccount ? ["no active salary account is provisioned"] : []),
  ];
  const eligibilityMessage = eligibilityIssues.length
    ? `Not eligible: ${eligibilityIssues.join(" and ")}. `
    : "";

  return `${eligibilityMessage}Admin salary pay-ins are disabled until a provider-backed flow is available.`;
};

export function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [verification, setVerification] =
    useState<AdminUsersQuery["verification"]>("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  const query: AdminUsersQuery = {
    search: debouncedSearch,
    verification,
    page,
    limit: 10,
  };
  const usersQuery = useAdminUsersQuery(query);
  const overviewQuery = useAdminOverviewQuery();

  const updateVerification = (value: AdminUsersQuery["verification"]) => {
    setVerification(value);
    setPage(1);
  };

  const overview = overviewQuery.data;
  const verificationRate =
    overview && overview.totalUsers > 0
      ? Math.round((overview.verifiedUsers / overview.totalUsers) * 100)
      : 0;
  const pageTokens = usersQuery.data
    ? getPageTokens(usersQuery.data.page, usersQuery.data.totalPages)
    : [];

  return (
    <div className={styles.userManagerPage}>
      <header className={styles.userManagerHeading}>
        <PageTitle className={styles.usersPageTitle}>Users</PageTitle>
        <nav className={styles.userBreadcrumbs} aria-label="Breadcrumb">
          <Link href="/admin">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Manage Users</span>
        </nav>
      </header>

      <section
        className={styles.manageUsersSummaryGrid}
        aria-label="User summary"
      >
        {overview ? (
          <>
            <SummaryCard
              label="Total Users"
              value={overview.totalUsers.toLocaleString()}
              footnote="Enrolled Employees"
            />
            <SummaryCard
              label="Verified Users"
              value={overview.verifiedUsers.toLocaleString()}
              footnote={`${verificationRate}% verification rate`}
            />
            <SummaryCard
              label="Pending Verification"
              value={overview.pendingVerifications.toLocaleString()}
              footnote="Pending compliance ID review"
            />
          </>
        ) : overviewQuery.isLoading ? (
          <div className={styles.manageUsersSummaryUnavailable}>
            Loading user summary…
          </div>
        ) : (
          <div
            className={styles.manageUsersSummaryUnavailable}
            role="alert"
          >
            <span>Summary unavailable. We could not load user counts.</span>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => void overviewQuery.refetch()}
            >
              Try again
            </button>
          </div>
        )}
      </section>

      <section className={styles.financialActivity}>
        <header className={styles.financialActivityHeader}>
          <h2>All Employee</h2>
          <div className={styles.financialActivityControls}>
            <label className={styles.activitySearch}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search"
                aria-label="Search users by name, email or phone"
              />
            </label>
            <div
              className={styles.activityFilters}
              aria-label="Filter by verification status"
            >
              {verificationOptions.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  onClick={() => updateVerification(option.value)}
                  className={
                    verification === option.value
                      ? styles.activityFilterActive
                      : ""
                  }
                  aria-pressed={verification === option.value}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {usersQuery.isLoading ? (
          <div className={styles.userManagerState}>Loading users…</div>
        ) : usersQuery.error || !usersQuery.data ? (
          <div className={styles.userManagerState} role="alert">
            <div>
              <strong>Could not load users</strong>
              <p>Try again in a moment.</p>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => void usersQuery.refetch()}
              >
                Try again
              </button>
            </div>
          </div>
        ) : usersQuery.data.users.length === 0 ? (
          <div className={styles.userManagerState}>
            <div>
              <strong>No users found</strong>
              <p>Change your search or verification filter.</p>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.activityTableWrap}>
              <table className={`${styles.activityTable} ${styles.manageUsersTable}`}>
                <thead>
                  <tr>
                    <th scope="col">Employee</th>
                    <th scope="col">Country</th>
                    <th scope="col">Date Joined</th>
                    <th scope="col">KYC Verification</th>
                    <th scope="col">Salary Account</th>
                    <th scope="col">Total Amount Paid</th>
                    <th scope="col">Pay Date</th>
                    <th scope="col">Salary Amount</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {usersQuery.data.users.map((user) => {
                    const payUnavailableReason =
                      salaryPayUnavailableReason(user);

                    return (
                      <tr key={user.id}>
                        <td className={styles.manageUsersEmployee}>
                          <strong>{user.name}</strong>
                          <span>{user.email}</span>
                        </td>
                        <td>{user.country ?? "Not set"}</td>
                        <td>{formatDate(user.createdAt)}</td>
                        <td className={styles.manageUsersVerification}>
                          <span
                            className={`${styles.statusBadge} ${verificationClass(user.verificationStatus)}`}
                          >
                            {verificationLabel(user.verificationStatus)}
                          </span>
                          {user.verificationMethod && (
                            <span>{user.verificationMethod}</span>
                          )}
                        </td>
                        <td className={styles.manageUsersAccount}>
                          {user.salaryAccount ? (
                            <>
                              <strong>{user.salaryAccount.bankName}</strong>
                              <span>{user.salaryAccount.accountNumber}</span>
                            </>
                          ) : (
                            <span>No active account</span>
                          )}
                        </td>
                        <td className={styles.manageUsersMoney}>
                          {user.totalSalaryPaid.length > 0 ? (
                            user.totalSalaryPaid.map((total) => (
                              <span key={total.currency}>
                                {formatCurrency(total.amount, total.currency)}
                              </span>
                            ))
                          ) : (
                            <span>{formatCurrency("0", "NGN")}</span>
                          )}
                        </td>
                        <td>{formatExpectedSalaryDay(user.expectedSalaryDay)}</td>
                        <td>
                          {user.monthlySalaryAmount
                            ? formatCurrency(user.monthlySalaryAmount, "NGN")
                            : "Not set"}
                        </td>
                        <td>
                          <div className={styles.manageUsersActions}>
                            <button
                              type="button"
                              className={styles.manageUsersPayButton}
                              disabled
                              title={payUnavailableReason}
                              aria-label={`Pay salary unavailable for ${user.name}. ${payUnavailableReason}`}
                            >
                              Pay salary
                            </button>
                            <Link
                              href={`/admin/users/${user.id}`}
                              className={styles.manageUsersDetailsButton}
                              aria-label={`View details for ${user.name}`}
                              title={`View details for ${user.name}`}
                            >
                              <Eye size={14} aria-hidden="true" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <footer className={styles.activityPagination}>
              <span>
                Showing {usersQuery.data.users.length} of{" "}
                {usersQuery.data.total.toLocaleString()} users
              </span>
              <nav
                className={`${styles.activityPaginationControls} ${styles.manageUsersPaginationControls}`}
                aria-label="User list pages"
              >
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={usersQuery.data.page <= 1}
                  onClick={() =>
                    setPage((current) => Math.max(1, current - 1))
                  }
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                {pageTokens.map((token, index) =>
                  token === "ellipsis" ? (
                    <span
                      key={`ellipsis-${index}`}
                      className={styles.activityPaginationEllipsis}
                      aria-hidden="true"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      type="button"
                      key={token}
                      className={
                        token === usersQuery.data?.page
                          ? styles.activityCurrentPage
                          : ""
                      }
                      aria-label={`Page ${token}`}
                      aria-current={
                        token === usersQuery.data?.page ? "page" : undefined
                      }
                      onClick={() => setPage(token)}
                    >
                      {token}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={usersQuery.data.page >= usersQuery.data.totalPages}
                  onClick={() =>
                    setPage((current) =>
                      Math.min(usersQuery.data?.totalPages ?? current, current + 1),
                    )
                  }
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </nav>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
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
      <span className={styles.userSummaryLabel}>
        {label}
        <ChevronRight size={14} aria-hidden="true" />
      </span>
      <strong className={styles.userSummaryValue}>{value}</strong>
      <span className={styles.userSummaryFootnote}>{footnote}</span>
    </article>
  );
}
