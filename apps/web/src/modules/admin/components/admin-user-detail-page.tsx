"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Banknote, CircleAlert } from "lucide-react";
import { PageTitle } from "../../../components/page-title";
import type { AdminUserDetails } from "../api/admin-api";
import { useAdminUserDetailsQuery } from "../queries/use-admin-queries";
import styles from "./admin.module.css";

const tabs = [
  "Transactions",
  "Split",
  "Wallets",
  "Beneficiaries",
  "Profile & Verification",
] as const;

type UserDetailTab = (typeof tabs)[number];

const formatMoney = (amount: string, currency: string) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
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

const statusClass = (status: string) => {
  if (["VERIFIED", "POSTED", "SUCCEEDED", "ACTIVE"].includes(status)) {
    return styles.statusVerified;
  }
  if (["PENDING", "QUEUED", "PROCESSING"].includes(status)) {
    return styles.statusPending;
  }
  if (["FAILED", "REVERSED", "PARTIALLY_COMPLETED"].includes(status)) {
    return styles.statusFailed;
  }
  return styles.statusUnverified;
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`${styles.statusBadge} ${statusClass(status)}`}>
      {status.replaceAll("_", " ")}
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
    return <div className={styles.stateMessage}>Loading customer details...</div>;
  }
  if (error || !data) {
    return (
      <>
        <Link className={styles.textLink} href="/admin/users">
          <ArrowLeft size={14} /> Back to users
        </Link>
        <div className={styles.stateMessage}>
          <div>
            <strong>Could not load customer</strong>
            <p>The customer may not exist or the request failed.</p>
            <button type="button" className={styles.secondaryButton} onClick={() => void refetch()}>
              Try again
            </button>
          </div>
        </div>
      </>
    );
  }

  const { user } = data;
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.slice(0, 1))
    .join("")
    .toUpperCase();

  return (
    <>
      <div className={styles.pageHeading}>
        <div>
          <Link className={styles.textLink} href="/admin/users">
            <ArrowLeft size={14} /> Back to users
          </Link>
        </div>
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

      <section className={styles.userHeader}>
        <div className={styles.avatar}>{initials || "U"}</div>
        <div className={styles.userTitle}>
          <PageTitle>{user.name}</PageTitle>
          <div className={styles.userMeta}>
            <span>{user.email}</span>
            <span>{user.phoneNumber ?? "No phone number"}</span>
            <span>Joined {formatDate(user.createdAt)}</span>
          </div>
        </div>
        <StatusBadge status={user.verification.status} />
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

      {activeTab === "Transactions" && (
        <TransactionsTab data={data} />
      )}
      {activeTab === "Split" && <SplitTab data={data} />}
      {activeTab === "Wallets" && <WalletsTab data={data} />}
      {activeTab === "Beneficiaries" && <BeneficiariesTab data={data} />}
      {activeTab === "Profile & Verification" && <ProfileTab data={data} />}
    </>
  );
}

function TransactionsTab({ data }: { data: AdminUserDetails }) {
  if (data.transactions.length === 0) {
    return <div className={styles.stateMessage}>No transaction history is available.</div>;
  }

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <div>
          <h2>Transaction history</h2>
          <p>Most recent 50 ledger transactions</p>
        </div>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.dataTable}>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Destination</th>
              <th>Type</th>
              <th>Date</th>
              <th>Status</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.transactions.map((transaction) => (
              <tr key={transaction.id}>
                <td><strong>{transaction.reference}</strong></td>
                <td>{transaction.destination}</td>
                <td>{transaction.type.replaceAll("_", " ")}</td>
                <td>{formatDate(transaction.createdAt)}</td>
                <td><StatusBadge status={transaction.status} /></td>
                <td>{transaction.amount ? formatMoney(transaction.amount, transaction.currency) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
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
