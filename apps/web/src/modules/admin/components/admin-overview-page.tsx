"use client";

import Link from "next/link";
import {
  Activity,
  BadgeCheck,
  Banknote,
  CircleAlert,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageTitle } from "../../../components/page-title";
import { useAdminOverviewQuery } from "../queries/use-admin-queries";
import type { AdminUserSummary } from "../api/admin-api";
import styles from "./admin.module.css";

const formatMoney = (amount: string, currency = "NGN") =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount));

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));

const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en", { month: "short" }).format(
    new Date(`${month}-01T00:00:00.000Z`),
  );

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

export function AdminOverviewPage() {
  const { data, error, isLoading, refetch } = useAdminOverviewQuery();

  if (isLoading) {
    return <div className={styles.stateMessage}>Loading admin overview...</div>;
  }
  if (error || !data) {
    return (
      <div className={styles.stateMessage}>
        <div>
          <strong>Overview unavailable</strong>
          <p>We could not load the latest admin data.</p>
          <button type="button" className={styles.secondaryButton} onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const chartData = data.monthlySalaryPaid.map((item) => ({
    month: monthLabel(item.month),
    amount: Number(item.amount),
  }));
  const hasLivePayments = chartData.some((item) => item.amount > 0);

  return (
    <>
      <div className={styles.pageHeading}>
        <div>
          <div className={styles.pageEyebrow}>Administration</div>
          <PageTitle className={styles.pageTitle}>Overview</PageTitle>
          <p className={styles.pageDescription}>
            Monitor customers, verification, and confirmed live salary activity.
          </p>
        </div>
        <div className={styles.headingActions}>
          <button
            type="button"
            className={styles.disabledAction}
            title="Salary pay-ins are disabled until provider-backed test-pay-in support is approved."
            disabled
          >
            <Banknote size={15} />
            Pay salary
          </button>
        </div>
      </div>
      <div className={styles.notice}>
        <CircleAlert size={15} />
        Salary pay-ins remain disabled until a provider-backed test-pay-in flow is approved.
      </div>

      <section className={styles.statGrid} aria-label="Platform summary">
        <StatCard
          label="Total customers"
          value={data.totalUsers.toLocaleString()}
          footnote="Customer accounts"
          icon={<Users size={16} />}
        />
        <StatCard
          label="Verified customers"
          value={data.verifiedUsers.toLocaleString()}
          footnote="Latest KYC status"
          icon={<BadgeCheck size={16} />}
        />
        <StatCard
          label="Pending verification"
          value={data.pendingVerifications.toLocaleString()}
          footnote="Latest KYC submission"
          icon={<CircleAlert size={16} />}
        />
        <StatCard
          label="Live salary paid"
          value={formatMoney(data.liveSalaryPaid)}
          footnote={`${data.activeSalaryAccounts.toLocaleString()} active salary accounts`}
          icon={<Activity size={16} />}
        />
      </section>

      <section className={styles.overviewGrid}>
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Confirmed live salary pay-ins</h2>
              <p>Monthly totals for the last six months</p>
            </div>
          </div>
          {hasLivePayments ? (
            <div className={styles.chartWrapper}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: -15 }}>
                  <defs>
                    <linearGradient id="salaryArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4384e6" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#4384e6" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#edf1f6" strokeDasharray="3 4" vertical={false} />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#98a4b2", fontSize: 13 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#98a4b2", fontSize: 13 }}
                    tickFormatter={(value: number) => `₦${value.toLocaleString()}`}
                  />
                  <Tooltip
                    formatter={(value) => [formatMoney(String(value ?? 0)), "Salary paid"]}
                    contentStyle={{
                      border: "1px solid #e8edf4",
                      borderRadius: 8,
                      fontSize: 13,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#4384e6"
                    strokeWidth={2}
                    fill="url(#salaryArea)"
                    activeDot={{ r: 4, fill: "#4384e6" }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className={styles.chartEmpty}>
              No confirmed live salary pay-ins to chart yet.
            </div>
          )}
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Recent live pay-ins</h2>
              <p>Provider-confirmed activity only</p>
            </div>
          </div>
          {data.recentSalaryPayments.length > 0 ? (
            <div className={styles.paymentList}>
              {data.recentSalaryPayments.map((payment) => (
                <div className={styles.paymentRow} key={payment.id}>
                  <div className={styles.paymentAvatar}>
                    {payment.userName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className={styles.paymentMeta}>
                    <strong>{payment.userName}</strong>
                    <span>{formatDate(payment.confirmedAt)}</span>
                  </div>
                  <span className={styles.paymentAmount}>
                    {formatMoney(payment.amountPaid, payment.currency)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.stateMessage}>
              No live pay-ins have been confirmed.
            </div>
          )}
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>Recently joined customers</h2>
            <p>Latest customer accounts on PaySplit</p>
          </div>
          <Link className={styles.textLink} href="/admin/users">
            View all
          </Link>
        </div>
        {data.recentUsers.length > 0 ? (
          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Joined</th>
                  <th>Verification</th>
                  <th>Active salary accounts</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.recentUsers.map((user) => (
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
                    <td><Link className={styles.textLink} href={`/admin/users/${user.id}`}>Details</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.stateMessage}>No customer accounts yet.</div>
        )}
      </section>
    </>
  );
}

function StatCard({
  label,
  value,
  footnote,
  icon,
}: {
  label: string;
  value: string;
  footnote: string;
  icon: React.ReactNode;
}) {
  return (
    <article className={styles.statCard}>
      <div className={styles.statTop}>
        <span className={styles.statLabel}>{label}</span>
        <span className={styles.statIcon}>{icon}</span>
      </div>
      <div className={styles.statValue}>{value}</div>
      <div className={styles.statFootnote}>{footnote}</div>
    </article>
  );
}
