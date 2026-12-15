"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { RefObject } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import type { Beneficiary } from "../../beneficiaries/api/beneficiaries-api";
import type { SplitRule } from "../../split-rules/api/split-rules-api";
import styles from "./destinations-page.module.css";

type StatusFilter = "ALL" | "ACTIVE" | "PAUSED";

type BeneficiaryTableProps = {
  beneficiaries: Beneficiary[];
  rules: SplitRule[];
  isLoading: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  onEdit: (beneficiary: Beneficiary) => void;
  onDelete: (beneficiary: Beneficiary) => void;
};

const categoryLabels: Record<Beneficiary["category"], string> = {
  FAMILY: "Family",
  PERSONAL: "Personal",
  RENT: "Rent",
  UTILITIES: "Utilities",
  EDUCATION: "Education",
  BILLS: "Bills",
  OTHER: "Other",
};

const pageSize = 8;

const getBeneficiaryAccount = (accountNumber: string) => {
  if (/[•*]/.test(accountNumber)) return accountNumber;
  return `••••••${accountNumber.slice(-4)}`;
};

const formatRuleValue = (rule: SplitRule | undefined) => {
  if (!rule) return "No split rule";
  if (rule.status === "PAUSED") return "Paused";
  if (rule.status === "DRAFT") return "Draft rule";
  return rule.allocationMethod === "PERCENTAGE"
    ? `${rule.allocationValue}% of salary`
    : `₦${Number(rule.allocationValue).toLocaleString("en-NG")} per salary`;
};

export function BeneficiaryTable({
  beneficiaries,
  rules,
  isLoading,
  searchRef,
  onEdit,
  onDelete,
}: BeneficiaryTableProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return beneficiaries.filter((beneficiary) => {
      const rule = rules.find(
        (candidate) => candidate.beneficiaryId === beneficiary.id,
      );
      const matchesStatus =
        status === "ALL" ||
        (status === "ACTIVE" && rule?.status === "ACTIVE") ||
        (status === "PAUSED" && rule?.status === "PAUSED");
      const matchesSearch =
        !needle ||
        [
          beneficiary.name,
          beneficiary.category,
          beneficiary.bankName,
          beneficiary.accountNumber,
        ].some((value) => value.toLocaleLowerCase().includes(needle));
      return matchesStatus && matchesSearch;
    });
  }, [beneficiaries, rules, search, status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <section aria-labelledby="beneficiaries-title" className={styles.section}>
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="beneficiaries-title">Your Beneficiaries</h2>
          <p>Manage recipients and the salary splits linked to them.</p>
        </div>
        <span>{beneficiaries.length} recipients</span>
      </div>
      <div className={styles.beneficiaryTools}>
        <label className={styles.searchField}>
          <Search aria-hidden="true" size={16} />
          <input
            ref={searchRef}
            aria-label="Search beneficiaries"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search recipients"
            value={search}
          />
        </label>
        <div
          aria-label="Filter beneficiaries by rule status"
          className={styles.statusFilters}
          role="group"
        >
          {(["ALL", "ACTIVE", "PAUSED"] as const).map((filter) => (
            <button
              aria-pressed={status === filter}
              className={status === filter ? styles.statusFilterActive : ""}
              key={filter}
              onClick={() => {
                setStatus(filter);
                setPage(1);
              }}
              type="button"
            >
              {filter === "ALL"
                ? "All"
                : filter[0] + filter.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className={styles.loading}>Loading beneficiaries…</div>
      ) : rows.length ? (
        <>
          <div className={styles.tableScroll}>
            <table className={styles.beneficiaryTable}>
              <thead>
                <tr>
                  <th scope="col">Recipient</th>
                  <th scope="col">Category</th>
                  <th scope="col">Bank details</th>
                  <th scope="col">Next split</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className={styles.visuallyHidden}>Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((beneficiary) => {
                  const rule = rules.find(
                    (candidate) => candidate.beneficiaryId === beneficiary.id,
                  );
                  const statusLabel = rule?.status ?? "UNLINKED";
                  return (
                    <tr key={beneficiary.id}>
                      <td data-label="Recipient">
                        <span className={styles.beneficiaryIcon}>
                          {beneficiary.name.trim().slice(0, 1).toUpperCase()}
                        </span>
                        <span className={styles.beneficiaryDetails}>
                          <strong>{beneficiary.name}</strong>
                          <small>{beneficiary.accountName}</small>
                        </span>
                      </td>
                      <td data-label="Category">
                        <span className={styles.categoryPill}>
                          {categoryLabels[beneficiary.category]}
                        </span>
                      </td>
                      <td data-label="Bank details">
                        <span className={styles.beneficiaryDetails}>
                          <strong>{beneficiary.bankName}</strong>
                          <small>
                            {getBeneficiaryAccount(beneficiary.accountNumber)}
                          </small>
                        </span>
                      </td>
                      <td data-label="Next split">
                        <span className={styles.nextSplitValue}>
                          {formatRuleValue(rule)}
                        </span>
                      </td>
                      <td data-label="Status">
                        <span
                          className={`${styles.beneficiaryStatus} ${
                            styles[`beneficiaryStatus${statusLabel}`]
                          }`}
                        >
                          {statusLabel === "UNLINKED"
                            ? "Not linked"
                            : statusLabel[0] +
                              statusLabel.slice(1).toLowerCase()}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className={styles.beneficiaryActions}>
                          <Link
                            aria-label={`View ${beneficiary.name}`}
                            className={styles.rowAction}
                            href={`/destinations/beneficiaries/${beneficiary.id}`}
                          >
                            <Eye aria-hidden="true" size={15} />
                          </Link>
                          <button
                            aria-label={`Edit ${beneficiary.name}`}
                            className={styles.rowAction}
                            onClick={() => onEdit(beneficiary)}
                            type="button"
                          >
                            <Pencil aria-hidden="true" size={15} />
                          </button>
                          <button
                            aria-label={`Delete ${beneficiary.name}`}
                            className={`${styles.rowAction} ${styles.rowActionDanger}`}
                            onClick={() => onDelete(beneficiary)}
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
          <footer className={styles.pagination}>
            <span>
              Showing {rows.length} of {filtered.length} beneficiaries
            </span>
            <div>
              <button
                aria-label="Previous beneficiary page"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={16} />
              </button>
              <span>
                {page} / {totalPages}
              </span>
              <button
                aria-label="Next beneficiary page"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
                type="button"
              >
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </div>
          </footer>
        </>
      ) : (
        <div className={styles.activityEmpty}>
          <Search aria-hidden="true" size={19} />
          <p>
            {beneficiaries.length
              ? "No beneficiaries match these filters."
              : "Add a beneficiary to save a recipient for future salary splits."}
          </p>
        </div>
      )}
    </section>
  );
}
