"use client";

import axios from "axios";
import {
  ArrowUpRight,
  Banknote,
  Check,
  ChevronRight,
  CircleAlert,
  Edit3,
  Landmark,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  WalletCards,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { PageTitle } from "../../../components/page-title";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { useBeneficiariesQuery } from "../../beneficiaries/queries/use-beneficiaries-query";
import { DestinationsNavigation } from "../../destinations/components/destinations-navigation";
import { useKycStatusQuery } from "../../kyc/queries/use-kyc-status-query";
import { useProfileQuery } from "../../users/queries/use-profile-query";
import { useWalletsQuery } from "../../wallets/queries/use-wallets-query";
import type { SplitRule } from "../api/split-rules-api";
import { useActivateSplitRuleMutation } from "../mutations/use-activate-split-rule-mutation";
import { useDeleteSplitRuleMutation } from "../mutations/use-delete-split-rule-mutation";
import { usePauseSplitRuleMutation } from "../mutations/use-pause-split-rule-mutation";
import { useResumeSplitRuleMutation } from "../mutations/use-resume-split-rule-mutation";
import { useSplitRulesQuery } from "../queries/use-split-rules-query";
import { SplitRuleFormDialog } from "./split-rule-form-dialog";
import styles from "./split-rules-page.module.css";

type RuleFilter = "ALL" | SplitRule["status"];

const ruleColors = ["#36a9f1", "#172a35", "#8c78d8", "#efa85b", "#60b890"];

const parseMinorUnits = (value: string | null | undefined): bigint | null => {
  const match = value?.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
  const wholeUnits = match?.[1];
  if (!wholeUnits) return null;
  return (
    BigInt(wholeUnits) * 100n +
    BigInt((match[2] ?? "").padEnd(2, "0") || "0")
  );
};

const formatMoney = (value: bigint | string | null | undefined): string => {
  const amount = typeof value === "bigint" ? value : parseMinorUnits(value);
  if (amount === null) return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format((amount + 50n) / 100n);
};

const formatDate = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-NG", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
};

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
};

const getProjectedAllocation = (rule: SplitRule, salary: bigint): bigint => {
  const value = parseMinorUnits(rule.allocationValue);
  if (value === null || value <= 0n) return 0n;
  if (rule.allocationMethod === "FIXED_AMOUNT") return value;
  return (salary * value) / 10_000n;
};

const getProgressPercent = (amount: bigint, baseline: bigint): number => {
  if (baseline <= 0n) return 0;
  if (amount >= baseline) return 100;
  return Number((amount * 10_000n) / baseline) / 100;
};

export function SplitRulesPage() {
  const currentUser = useCurrentUserQuery();
  const isSignedIn = Boolean(currentUser.data);
  const profile = useProfileQuery(isSignedIn);
  const kyc = useKycStatusQuery(isSignedIn);
  const rules = useSplitRulesQuery(isSignedIn);
  const wallets = useWalletsQuery(isSignedIn);
  const beneficiaries = useBeneficiariesQuery(isSignedIn);
  const activateRule = useActivateSplitRuleMutation();
  const pauseRule = usePauseSplitRuleMutation();
  const resumeRule = useResumeSplitRuleMutation();
  const deleteRule = useDeleteSplitRuleMutation();
  const searchRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<RuleFilter>("ALL");
  const [searchText, setSearchText] = useState("");
  const [editingRule, setEditingRule] = useState<SplitRule | undefined>();
  const [showForm, setShowForm] = useState(false);
  const [statusError, setStatusError] = useState("");
  const canActivate =
    currentUser.data?.emailVerified === true &&
    kyc.data?.status === "VERIFIED";
  const busy =
    activateRule.isPending ||
    pauseRule.isPending ||
    resumeRule.isPending ||
    deleteRule.isPending;
  const salary = parseMinorUnits(profile.data?.monthlySalaryAmount);
  const hasSalary = salary !== null && salary > 0n;
  const salaryBaseline = salary ?? 0n;
  const activeRules = useMemo(
    () => (rules.data ?? []).filter((rule) => rule.status === "ACTIVE"),
    [rules.data],
  );
  const projectedTotal = hasSalary
    ? activeRules.reduce(
      (total, rule) => total + getProjectedAllocation(rule, salaryBaseline),
      0n,
      )
    : 0n;
  const remaining =
    hasSalary && salaryBaseline > projectedTotal
    ? salaryBaseline - projectedTotal
    : 0n;
  const progress = hasSalary
    ? getProgressPercent(projectedTotal, salaryBaseline)
    : 0;
  const destinationName = (rule: SplitRule) => {
    if (rule.destinationType === "WALLET") {
      return (
        wallets.data?.find((wallet) => wallet.id === rule.walletId)?.name ??
        "Wallet unavailable"
      );
    }
    return (
      beneficiaries.data?.find(
        (beneficiary) => beneficiary.id === rule.beneficiaryId,
      )?.name ?? "Beneficiary unavailable"
    );
  };
  const visibleRules = useMemo(() => {
    const normalizedSearch = searchText.trim().toLowerCase();
    return (rules.data ?? []).filter((rule) => {
      const matchesStatus = filter === "ALL" || rule.status === filter;
      const matchesSearch =
        !normalizedSearch ||
        rule.name.toLowerCase().includes(normalizedSearch) ||
        destinationName(rule).toLowerCase().includes(normalizedSearch);
      return matchesStatus && matchesSearch;
    });
  }, [filter, rules.data, searchText, wallets.data, beneficiaries.data]);

  const openNewRule = () => {
    setEditingRule(undefined);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingRule(undefined);
  };

  const changeRuleStatus = async (rule: SplitRule) => {
    setStatusError("");
    try {
      if (rule.status === "DRAFT") {
        await activateRule.mutateAsync(rule.id);
      } else if (rule.status === "ACTIVE") {
        await pauseRule.mutateAsync(rule.id);
      } else {
        await resumeRule.mutateAsync(rule.id);
      }
    } catch (error) {
      setStatusError(
        getErrorMessage(error, "We couldn’t update this split rule."),
      );
    }
  };

  const removeRule = async (rule: SplitRule) => {
    if (!window.confirm(`Delete “${rule.name}”? This cannot be undone.`)) {
      return;
    }
    setStatusError("");
    try {
      await deleteRule.mutateAsync(rule.id);
    } catch (error) {
      setStatusError(
        getErrorMessage(error, "We couldn’t delete this split rule."),
      );
    }
  };

  const filterOptions: Array<{ value: RuleFilter; label: string }> = [
    { value: "ALL", label: "All" },
    { value: "ACTIVE", label: "Active" },
    { value: "PAUSED", label: "Paused" },
    { value: "DRAFT", label: "Draft" },
  ];

  return (
    <div className={styles.page}>
      <DestinationsNavigation
        activeItem="split-rules"
        onSearch={() => searchRef.current?.focus()}
        userName={currentUser.data?.name ?? "Customer"}
      />
      <main className={styles.content}>
        <div className={styles.breadcrumbs}>
          <a href="/dashboard">Dashboard</a>
          <ChevronRight aria-hidden="true" size={13} />
          <span>Split Rules</span>
        </div>

        <section className={styles.pageHeading}>
          <div>
            <p className={styles.eyebrow}>Salary management</p>
            <PageTitle>Split Rules</PageTitle>
            <p className={styles.headingText}>
              Manage how your salary is distributed across your destinations.
            </p>
          </div>
          <button
            className={styles.primaryButton}
            onClick={openNewRule}
            type="button"
          >
            <Plus aria-hidden="true" size={17} />
            Create Split Rule
          </button>
        </section>

        <section aria-label="Monthly allocation overview" className={styles.summary}>
          <article className={styles.summaryCard}>
            <span className={styles.metricLabel}>Monthly Salary Baseline</span>
            <strong>
              {hasSalary
                ? formatMoney(salaryBaseline)
                : profile.isLoading
                  ? "Loading…"
                  : profile.isError
                    ? "Unavailable"
                    : "Not set"}
            </strong>
            <small>
              {profile.isError
                ? "We couldn’t load your salary details"
                : "Based on your saved profile details"}
            </small>
          </article>
          <article className={styles.summaryCard}>
            <span className={styles.metricLabel}>Total Allocated</span>
            <strong>{hasSalary ? formatMoney(projectedTotal) : "—"}</strong>
            <small>Projected from active rules per salary</small>
          </article>
          <article className={styles.summaryCard}>
            <span className={styles.metricLabel}>Spend Account Remainder</span>
            <strong>{hasSalary ? formatMoney(remaining) : "—"}</strong>
            <small>
              {hasSalary && projectedTotal > salaryBaseline
                ? "Active rules exceed the salary baseline"
                : "Estimated amount not assigned to a rule"}
            </small>
          </article>
        </section>

        <section className={styles.progressPanel}>
          <div className={styles.progressHeading}>
            <div>
              <h2>Allocation Progress</h2>
              <p>
                {hasSalary
                  ? `${Math.round(progress)}% of monthly salary assigned to active rules`
                  : profile.isError
                    ? "We couldn’t load your monthly salary details."
                    : "Add your monthly salary details to see allocation progress."}
              </p>
            </div>
            <span>{hasSalary ? `${Math.round(progress)}%` : "—"}</span>
          </div>
          <div
            aria-label={
              hasSalary
                ? `${Math.round(progress)} percent of monthly salary assigned`
                : "Monthly salary not set"
            }
            className={styles.progressTrack}
            role="img"
          >
            {hasSalary &&
              activeRules.map((rule, index) => (
                <span
                  key={rule.id}
                  style={{
                    backgroundColor: ruleColors[index % ruleColors.length],
                    width: `${Math.min(
                      100,
                      getProgressPercent(
                        getProjectedAllocation(rule, salaryBaseline),
                        salaryBaseline,
                      ),
                    )}%`,
                  }}
                  title={`${rule.name}: ${formatMoney(
                    getProjectedAllocation(rule, salaryBaseline),
                  )}`}
                />
              ))}
            {hasSalary && (
              <span
                className={styles.progressRemaining}
                style={{
                  width: `${100 - getProgressPercent(
                    projectedTotal,
                    salaryBaseline,
                  )}%`,
                }}
                title={`Unassigned: ${formatMoney(remaining)}`}
              />
            )}
          </div>
          <div className={styles.legend}>
            {activeRules.slice(0, 4).map((rule, index) => (
              <span key={rule.id}>
                <i
                  style={{
                    backgroundColor: ruleColors[index % ruleColors.length],
                  }}
                />
                {rule.name}
              </span>
            ))}
            {hasSalary && (
              <span>
                <i className={styles.remainingLegend} />
                Spend account
              </span>
            )}
          </div>
          {hasSalary && projectedTotal > salaryBaseline && (
            <p className={styles.overAllocated} role="status">
              <CircleAlert aria-hidden="true" size={15} />
              Active rules exceed your monthly baseline by{" "}
              {formatMoney(projectedTotal - salaryBaseline)}.
            </p>
          )}
        </section>

        <section aria-labelledby="rules-list-title" className={styles.rulesPanel}>
          <div className={styles.rulesHeading}>
            <div>
              <h2 id="rules-list-title">All Salary Rules</h2>
              <p>Review and update your salary allocation instructions.</p>
            </div>
            <label className={styles.searchBox}>
              <Search aria-hidden="true" size={16} />
              <input
                aria-label="Search split rules"
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search rules or destinations"
                ref={searchRef}
                value={searchText}
              />
            </label>
          </div>

          <div aria-label="Filter rules by status" className={styles.filters}>
            {filterOptions.map((option) => (
              <button
                aria-pressed={filter === option.value}
                className={filter === option.value ? styles.filterActive : ""}
                key={option.value}
                onClick={() => setFilter(option.value)}
                type="button"
              >
                {option.label}
                {option.value === "ALL" && (
                  <span>{rules.data?.length ?? 0}</span>
                )}
              </button>
            ))}
          </div>

          {(currentUser.isError ||
            profile.isError ||
            kyc.isError ||
            wallets.isError ||
            beneficiaries.isError) && (
            <p className={styles.errorBanner} role="alert">
              <CircleAlert aria-hidden="true" size={16} />
              {currentUser.isError
                ? "We couldn’t confirm your sign-in status."
                : profile.isError
                  ? "We couldn’t load your salary details."
                  : kyc.isError
                    ? "We couldn’t check activation eligibility. Rules can still be saved as drafts."
                    : "We couldn’t load one or more destinations."}
            </p>
          )}
          {statusError && (
            <p className={styles.errorBanner} role="alert">
              <CircleAlert aria-hidden="true" size={16} />
              {statusError}
            </p>
          )}
          {rules.isError && (
            <p className={styles.errorBanner} role="alert">
              <CircleAlert aria-hidden="true" size={16} />
              We couldn’t load your split rules. Refresh the page to try again.
            </p>
          )}
          {rules.isLoading ? (
            <p className={styles.emptyState}>Loading split rules…</p>
          ) : !rules.isError && visibleRules.length === 0 ? (
            <div className={styles.emptyState}>
              <span className={styles.emptyIcon}>
                <Banknote aria-hidden="true" size={21} />
              </span>
              <strong>
                {searchText || filter !== "ALL"
                  ? "No rules match your filters"
                  : "No split rules yet"}
              </strong>
              <p>
                {searchText || filter !== "ALL"
                  ? "Try another search or status filter."
                  : "Create a rule to decide where your salary goes."}
              </p>
              {!rules.data?.length && (
                <button
                  className={styles.secondaryButton}
                  onClick={openNewRule}
                  type="button"
                >
                  <Plus aria-hidden="true" size={15} />
                  Create your first rule
                </button>
              )}
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.rulesTable}>
                <thead>
                  <tr>
                    <th scope="col">Rule Name</th>
                    <th scope="col">Destination</th>
                    <th scope="col">Method</th>
                    <th scope="col">Date Created</th>
                    <th scope="col">Allocated This Month</th>
                    <th scope="col">Status</th>
                    <th scope="col">
                      <span className={styles.srOnly}>Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRules.map((rule, index) => {
                    const isWallet = rule.destinationType === "WALLET";
                    const DestinationIcon = isWallet ? WalletCards : Landmark;
                    const allocationLabel =
                      rule.allocationMethod === "FIXED_AMOUNT"
                        ? `${formatMoney(rule.allocationValue)} fixed`
                        : `${rule.allocationValue}% of salary`;
                    return (
                      <tr key={rule.id}>
                        <td>
                          <span className={styles.ruleName}>{rule.name}</span>
                          <span className={styles.rulePriority}>
                            Priority {rule.priority}
                          </span>
                        </td>
                        <td>
                          <span className={styles.destination}>
                            <i
                              style={{
                                backgroundColor:
                                  ruleColors[index % ruleColors.length],
                              }}
                            />
                            <DestinationIcon
                              aria-hidden="true"
                              size={15}
                            />
                            {destinationName(rule)}
                          </span>
                          <span className={styles.destinationKind}>
                            {isWallet ? "Wallet" : "Beneficiary"}
                          </span>
                        </td>
                        <td>
                          <span className={styles.method}>{allocationLabel}</span>
                        </td>
                        <td>{formatDate(rule.createdAt)}</td>
                        <td className={styles.amount}>
                          {formatMoney(rule.allocatedThisMonth ?? "0.00")}
                        </td>
                        <td>
                          <span
                            className={`${styles.status} ${
                              styles[`status${rule.status}`]
                            }`}
                          >
                            {rule.status === "ACTIVE" && (
                              <Check aria-hidden="true" size={12} />
                            )}
                            {rule.status.toLowerCase()}
                          </span>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              aria-label={
                                rule.status === "ACTIVE"
                                  ? `Pause ${rule.name}`
                                  : rule.status === "PAUSED"
                                    ? `Resume ${rule.name}`
                                    : `Activate ${rule.name}`
                              }
                              className={styles.actionButton}
                              disabled={busy || (!canActivate && rule.status !== "ACTIVE")}
                              onClick={() => void changeRuleStatus(rule)}
                              title={
                                !canActivate && rule.status !== "ACTIVE"
                                  ? "Verify your email and identity to activate"
                                  : undefined
                              }
                              type="button"
                            >
                              {rule.status === "ACTIVE" ? (
                                <Pause aria-hidden="true" size={15} />
                              ) : (
                                <Play aria-hidden="true" size={15} />
                              )}
                            </button>
                            <button
                              aria-label={`Edit ${rule.name}`}
                              className={styles.actionButton}
                              disabled={busy}
                              onClick={() => {
                                setEditingRule(rule);
                                setShowForm(true);
                              }}
                              type="button"
                            >
                              <Edit3 aria-hidden="true" size={15} />
                            </button>
                            <button
                              aria-label={`Delete ${rule.name}`}
                              className={`${styles.actionButton} ${styles.deleteAction}`}
                              disabled={busy}
                              onClick={() => void removeRule(rule)}
                              type="button"
                            >
                              <Trash2 aria-hidden="true" size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <footer className={styles.tableFooter}>
            <span>
              Showing {visibleRules.length} of {rules.data?.length ?? 0} rules
            </span>
            <a href="/destinations">
              Manage destinations <ArrowUpRight aria-hidden="true" size={14} />
            </a>
          </footer>
        </section>
      </main>
      {showForm && (
        <SplitRuleFormDialog
          canActivate={canActivate}
          onClose={closeForm}
          rule={editingRule}
        />
      )}
    </div>
  );
}
