"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Eye, Search } from "lucide-react";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { useAdminOverviewQuery } from "../queries/use-admin-queries";
import type { AdminUserSummary } from "../api/admin-api";
import styles from "./admin.module.css";

const formatMoney = (amount: string, currency = "NGN") =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount));

const formatShortDate = (date: string) =>
  new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(date));

const formatDashboardDate = (date: Date) => {
  const day = Number(
    new Intl.DateTimeFormat("en-US", {
      day: "numeric",
      timeZone: "Africa/Lagos",
    }).format(date),
  );
  const ordinal =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ??
        "th";
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(date);
  const year = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(date);
  const weekdayAndMonth = dateLabel.replace(`, ${year}`, "");

  return `${weekdayAndMonth} ${day}${ordinal}, ${year}`;
};

const getGreeting = (date: Date) => {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Africa/Lagos",
    }).format(date),
  );

  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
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
      return styles.overviewStatusVerified;
    case "PENDING":
      return styles.overviewStatusPending;
    case "FAILED":
      return styles.overviewStatusFailed;
    default:
      return styles.overviewStatusUnverified;
  }
};

export function AdminOverviewPage() {
  const { data, error, isLoading, refetch } = useAdminOverviewQuery();
  const { data: currentUser } = useCurrentUserQuery();
  const [userSearch, setUserSearch] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");

  if (isLoading) {
    return (
      <div className={styles.overviewStateMessage}>
        Loading admin overview...
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className={styles.overviewStateMessage}>
        <div>
          <strong>Overview unavailable</strong>
          <p>We could not load the latest admin data.</p>
          <button
            type="button"
            className={styles.overviewRetryButton}
            onClick={() => void refetch()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const now = new Date();
  const firstName = currentUser?.name.trim().split(/\s+/)[0] || "Admin";
  const verificationRate =
    data.totalUsers > 0
      ? Math.round((data.verifiedUsers / data.totalUsers) * 100)
      : 0;
  const normalizedUserSearch = userSearch.trim().toLowerCase();
  const normalizedPaymentSearch = paymentSearch.trim().toLowerCase();
  const visibleUsers = data.recentUsers.filter((user) =>
    [user.name, user.email, user.phoneNumber ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(normalizedUserSearch),
  );
  const visiblePayments = data.recentSalaryPayments.filter((payment) =>
    [payment.userName, payment.userEmail, payment.reference, payment.amountPaid]
      .join(" ")
      .toLowerCase()
      .includes(normalizedPaymentSearch),
  );

  return (
    <div className={styles.overviewDashboard}>
      <div className={styles.overviewGreeting}>
        <h1>
          Good {getGreeting(now)}, {firstName}!
        </h1>
        <p>{formatDashboardDate(now)}</p>
      </div>

      <section
        className={styles.overviewStatGrid}
        aria-label="Platform summary"
      >
        <OverviewStatCard
          label="Total Users"
          value={data.totalUsers.toLocaleString()}
          footnote="Enrolled employees"
          actionHref="/admin/users"
          actionLabel="Browse/view all"
        />
        <OverviewStatCard
          label="Verified Users"
          value={data.verifiedUsers.toLocaleString()}
          footnote={`${verificationRate}% verification rate`}
        />
        <OverviewStatCard
          label="Pending Verification"
          value={data.pendingVerifications.toLocaleString()}
          footnote="Pending compliance ID review"
        />
        <OverviewStatCard
          label="Total Salary Paid"
          value={formatMoney(data.liveSalaryPaid)}
          footnote={`${data.activeSalaryAccounts.toLocaleString()} active salary accounts`}
        />
      </section>

      <section className={styles.overviewActivityGrid} aria-label="Recent activity">
        <article className={styles.overviewActivityPanel}>
          <header className={styles.overviewPanelHeader}>
            <h2>Recent Users</h2>
            <label className={styles.overviewSearch}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search recent users"
                placeholder="Search"
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
              />
            </label>
          </header>
          <div className={styles.overviewTableWrap}>
            <table className={styles.overviewTable}>
              <thead>
                <tr>
                  <th scope="col">Employee</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Verification</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleUsers.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <span className={styles.overviewPrimaryText}>
                        {user.name}
                      </span>
                      <span className={styles.overviewSecondaryText}>
                        {user.email}
                      </span>
                    </td>
                    <td>{formatShortDate(user.createdAt)}</td>
                    <td>
                      <span
                        className={`${styles.overviewStatusBadge} ${verificationClass(user.verificationStatus)}`}
                      >
                        {verificationLabel(user.verificationStatus)}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`${styles.overviewStatusBadge} ${
                          user.salaryAccountCount > 0
                            ? styles.overviewStatusActive
                            : styles.overviewStatusNotSet
                        }`}
                      >
                        {user.salaryAccountCount > 0
                          ? "Active"
                          : "Not set"}
                      </span>
                    </td>
                    <td>
                      <Link
                        className={styles.overviewRowAction}
                        href={`/admin/users/${user.id}`}
                        aria-label={`View ${user.name}`}
                      >
                        <Eye size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
                {visibleUsers.length === 0 && (
                  <tr>
                    <td
                      className={styles.overviewEmptyCell}
                      colSpan={5}
                    >
                      {data.recentUsers.length > 0
                        ? "No recent users match your search."
                        : "No customer accounts yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <footer className={styles.overviewPanelFooter}>
            <span>
              Showing {visibleUsers.length} of {data.recentUsers.length} recent
              users
            </span>
            <Link href="/admin/users" className={styles.overviewFooterLink}>
              View Full List <ChevronRight size={14} />
            </Link>
          </footer>
        </article>

        <article className={styles.overviewActivityPanel}>
          <header className={styles.overviewPanelHeader}>
            <h2>Recent Salary payment</h2>
            <label className={styles.overviewSearch}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search recent salary payments"
                placeholder="Search"
                value={paymentSearch}
                onChange={(event) => setPaymentSearch(event.target.value)}
              />
            </label>
          </header>
          <div className={styles.overviewTableWrap}>
            <table className={styles.overviewTable}>
              <thead>
                <tr>
                  <th scope="col">Employee</th>
                  <th scope="col">Pay ID</th>
                  <th scope="col">Status</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {visiblePayments.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <span className={styles.overviewPrimaryText}>
                        {payment.userName}
                      </span>
                      <span className={styles.overviewSecondaryText}>
                        {payment.userEmail}
                      </span>
                    </td>
                    <td className={styles.overviewReference}>
                      {payment.reference}
                    </td>
                    <td>
                      <span
                        className={`${styles.overviewStatusBadge} ${styles.overviewStatusVerified}`}
                      >
                        Completed
                      </span>
                    </td>
                    <td className={styles.overviewPaymentAmount}>
                      -{formatMoney(payment.amountPaid, payment.currency)}
                    </td>
                    <td>
                      <Link
                        className={styles.overviewRowAction}
                        href={`/admin/users/${payment.userId}`}
                        aria-label={`View payment details for ${payment.userName}`}
                      >
                        <Eye size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
                {visiblePayments.length === 0 && (
                  <tr>
                    <td
                      className={styles.overviewEmptyCell}
                      colSpan={5}
                    >
                      {data.recentSalaryPayments.length > 0
                        ? "No recent payments match your search."
                        : "No confirmed live salary payments yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <footer className={styles.overviewPanelFooter}>
            <span>
              Showing {visiblePayments.length} of{" "}
              {data.recentSalaryPayments.length} recent payments
            </span>
            {visiblePayments[0] && (
              <Link
                href={`/admin/users/${visiblePayments[0].userId}`}
                className={styles.overviewFooterLink}
              >
                View payment details <ChevronRight size={14} />
              </Link>
            )}
          </footer>
        </article>
      </section>
    </div>
  );
}

function OverviewStatCard({
  label,
  value,
  footnote,
  actionHref,
  actionLabel,
}: {
  label: string;
  value: string;
  footnote: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <article className={styles.overviewStatCard}>
      <div className={styles.overviewStatLabel}>
        <span>{label}</span>
        <ChevronRight size={14} aria-hidden="true" />
      </div>
      <strong className={styles.overviewStatValue}>{value}</strong>
      <div className={styles.overviewStatFootnote}>
        <span>{footnote}</span>
        {actionHref && actionLabel && (
          <Link href={actionHref}>{actionLabel}</Link>
        )}
      </div>
    </article>
  );
}
