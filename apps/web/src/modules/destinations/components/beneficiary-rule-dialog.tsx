"use client";

import { useState, type FormEvent } from "react";
import axios from "axios";
import { ModalCloseButton } from "../../../components/modal-close-button";
import { useCreateSplitRuleMutation } from "../../split-rules/mutations/use-create-split-rule-mutation";
import { useUpdateSplitRuleMutation } from "../../split-rules/mutations/use-update-split-rule-mutation";
import type { SplitRule } from "../../split-rules/api/split-rules-api";
import styles from "./destinations-page.module.css";

type BeneficiaryRuleDialogProps = {
  beneficiaryId: string;
  beneficiaryName: string;
  rule?: SplitRule;
  onClose: () => void;
};

const getErrorMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return "We couldn’t save this split rule. Please try again.";
};

export function BeneficiaryRuleDialog({
  beneficiaryId,
  beneficiaryName,
  rule,
  onClose,
}: BeneficiaryRuleDialogProps) {
  const [name, setName] = useState(rule?.name ?? `${beneficiaryName} split`);
  const [allocationMethod, setAllocationMethod] = useState<
    "FIXED_AMOUNT" | "PERCENTAGE"
  >(rule?.allocationMethod ?? "FIXED_AMOUNT");
  const [allocationValue, setAllocationValue] = useState(
    rule?.allocationValue ?? "",
  );
  const [priority, setPriority] = useState(String(rule?.priority ?? 1));
  const [error, setError] = useState("");
  const createRule = useCreateSplitRuleMutation();
  const updateRule = useUpdateSplitRuleMutation(rule?.id ?? "");
  const isSaving = createRule.isPending || updateRule.isPending;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedValue = allocationValue.trim();
    const value = Number(trimmedValue);
    const parsedPriority = Number(priority);
    const decimalPlaces = trimmedValue.split(".")[1]?.length ?? 0;
    if (
      !trimmedName ||
      !/^\d{1,15}(?:\.\d{1,4})?$/.test(trimmedValue) ||
      !Number.isFinite(value) ||
      value <= 0 ||
      (allocationMethod === "PERCENTAGE" && value > 100) ||
      decimalPlaces > 2 ||
      !Number.isInteger(parsedPriority) ||
      parsedPriority < 1 ||
      parsedPriority > 10
    ) {
      setError(
        "Enter a valid allocation (up to 2 decimal places) and priority from 1 to 10.",
      );
      return;
    }

    try {
      if (rule) {
        await updateRule.mutateAsync({
          name: trimmedName,
          allocationMethod,
          allocationValue: allocationValue.trim(),
          priority: parsedPriority,
        });
      } else {
        await createRule.mutateAsync({
          name: trimmedName,
          destinationType: "BENEFICIARY",
          beneficiaryId,
          allocationMethod,
          allocationValue: allocationValue.trim(),
          priority: parsedPriority,
        });
      }
      onClose();
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    }
  };

  return (
    <div
      className={styles.modalBackdrop}
      onClick={isSaving ? undefined : onClose}
      role="presentation"
    >
      <section
        aria-labelledby="beneficiary-rule-dialog-title"
        aria-modal="true"
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <ModalCloseButton
          ariaLabel="Close split rule form"
          disabled={isSaving}
          onClose={onClose}
        />
        <header className={styles.dialogHeader}>
          <span className={styles.dialogIcon} aria-hidden="true">
            <span className={styles.beneficiaryDialogMark}>↗</span>
          </span>
          <h2 id="beneficiary-rule-dialog-title">
            {rule ? "Reconfigure split rule" : "Create split rule"}
          </h2>
          <p>For {beneficiaryName}</p>
        </header>
        <form className={styles.ruleDialogForm} onSubmit={submit}>
          <label className={styles.field}>
            <span>Rule name</span>
            <input
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          <label className={styles.field}>
            <span>Allocation type</span>
            <select
              onChange={(event) =>
                setAllocationMethod(
                  event.target.value as "FIXED_AMOUNT" | "PERCENTAGE",
                )
              }
              value={allocationMethod}
            >
              <option value="FIXED_AMOUNT">Fixed amount</option>
              <option value="PERCENTAGE">Percentage of salary</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>
              {allocationMethod === "FIXED_AMOUNT"
                ? "Amount per salary (₦)"
                : "Percentage of salary (%)"}
            </span>
            <input
              inputMode="decimal"
              onChange={(event) => setAllocationValue(event.target.value)}
              placeholder={
                allocationMethod === "FIXED_AMOUNT" ? "e.g. 15000" : "e.g. 10"
              }
              required
              value={allocationValue}
            />
          </label>
          <label className={styles.field}>
            <span>Priority</span>
            <select
              onChange={(event) => setPriority(event.target.value)}
              value={priority}
            >
              {Array.from({ length: 10 }, (_, index) => index + 1).map(
                (value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ),
              )}
            </select>
          </label>
          <p className={styles.detailCallout}>
            {rule
              ? "Changes update the existing rule. Its current status is unchanged."
              : "New split rules are saved as drafts and will not transfer money until activated."}
          </p>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <footer className={styles.dialogActions}>
            <button
              className={styles.secondaryButton}
              disabled={isSaving}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button className={styles.primaryButton} disabled={isSaving}>
              {isSaving ? "Saving…" : rule ? "Save changes" : "Create rule"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
