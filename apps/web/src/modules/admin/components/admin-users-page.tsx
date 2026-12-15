"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { PageTitle } from "../../../components/page-title";
import type {
  AdminUserSummary,
  AdminUsersQuery,
} from "../api/admin-api";
import { useAdminUsersQuery } from "../queries/use-admin-queries";
import styles from "./admin.module.css";

const verificationOptions: Array<{
  value: AdminUsersQuery["verification"];
  label: string;
}> = [
  { value: "all", label: "All users" },
  { value: "verified", label: "Verified" },
  { value: "unverified", label: "Unverified" },
];

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));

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

export function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [verification, setVerification] =
    useState<AdminUsersQuery["verification"]>("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const query: AdminUsersQuery = {
    search: debouncedSearch,
    verification,
    page,
    limit: 10,
  };
  const { data, error, isLoading, refetch } = useAdminUsersQuery(query);

  const updateVerification = (value: AdminUsersQuery["verification"]) => {
    setVerification(value);
    setPage(1);
  };

  return (
    <>
      <div className={styles.pageHeading}>
        <div>
          <div className={styles.pageEyebrow}>Administration</div>
          <PageTitle className={styles.pageTitle}>Manage users</PageTitle>
          <p className={styles.pageDescription}>
            Search customer accounts and review their current verification status.
          </p>
        </div>
      </div>

      <div className={styles.tableControls}>
        <label className={styles.searchBox}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email or phone"
            aria-label="Search users"
          />
        </label>
        <div className={styles.segmented} aria-label="Filter by verification status">
          {verificationOptions.map((option) => (
            <button
              type="button"
              key={option.value}
              onClick={() => updateVerification(option.value)}
              className={`${styles.segmentButton} ${verification === option.value ? styles.segmentActive : ""}`}
              aria-pressed={verification === option.value}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <section className={styles.panel}>
        {isLoading ? (
          <div className={styles.stateMessage}>Loading customers...</div>
        ) : error || !data ? (
          <div className={styles.stateMessage}>
            <div>
              <strong>Could not load users</strong>
              <p>Try again in a moment.</p>
              <button type="button" className={styles.secondaryButton} onClick={() => void refetch()}>
                Try again
              </button>
            </div>
          </div>
        ) : data.users.length === 0 ? (
          <div className={styles.stateMessage}>
            <div>
              <strong>No customers found</strong>
              <p>Change your search or verification filter.</p>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Joined</th>
                    <th>Verification</th>
                    <th>Salary accounts</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((user) => (
                    <tr key={user.id}>
                      <td><strong>{user.name}</strong><br />{user.email}</td>
                      <td>{user.phoneNumber ?? "Not provided"}</td>
                      <td>{formatDate(user.createdAt)}</td>
                      <td>
                        <span className={`${styles.statusBadge} ${verificationClass(user.verificationStatus)}`}>
                          {verificationLabel(user.verificationStatus)}
                        </span>
                      </td>
                      <td>{user.salaryAccountCount}</td>
                      <td>
                        <Link className={styles.textLink} href={`/admin/users/${user.id}`}>
                          View details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.pagination}>
              <span>
                Showing {data.total === 0 ? 0 : (data.page - 1) * data.limit + 1}
                {" - "}
                {Math.min(data.page * data.limit, data.total)} of {data.total} customers
              </span>
              <div className={styles.paginationControls}>
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((current) => Math.min(data.totalPages, current + 1))}
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}
