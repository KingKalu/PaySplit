"use client";

import axios from "axios";
import { Banknote, Landmark, WalletCards } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ModalCloseButton } from "../../../components/modal-close-button";
import { useBeneficiariesQuery } from "../../beneficiaries/queries/use-beneficiaries-query";
import { useWalletsQuery } from "../../wallets/queries/use-wallets-query";
import { useActivateSplitRuleMutation } from "../mutations/use-activate-split-rule-mutation";
import { useCreateSplitRuleMutation } from "../mutations/use-create-split-rule-mutation";
import { useUpdateSplitRuleMutation } from "../mutations/use-update-split-rule-mutation";
import type { SplitRule } from "../api/split-rules-api";
import styles from "./split-rules-page.module.css";

type SplitRuleFormDialogProps = {
  canActivate: boolean;
  onClose: () => void;
  rule?: SplitRule;
};

type DestinationType = "WALLET" | "BENEFICIARY";
type AllocationMethod = "FIXED_AMOUNT" | "PERCENTAGE";

const getErrorMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return "We couldn’t save this split rule. Please try again.";
};

export function SplitRuleFormDialog({
  canActivate,
  onClose,
  rule,
}: SplitRuleFormDialogProps) {
  const wallets = useWalletsQuery();
  const beneficiaries = useBeneficiariesQuery();
  const createRule = useCreateSplitRuleMutation();
  const activateRule = useActivateSplitRuleMutation();
  const updateRule = useUpdateSplitRuleMutation(rule?.id ?? "");
  const [name, setName] = useState(rule?.name ?? "");
  const [destinationType, setDestinationType] = useState<DestinationType>(
    rule?.destinationType ?? "WALLET",
  );
  const [destinationId, setDestinationId] = useState(
    rule?.walletId ?? rule?.beneficiaryId ?? "",
  );
  const [allocationMethod, setAllocationMethod] = useState<AllocationMethod>(
    rule?.allocationMethod ?? "FIXED_AMOUNT",
  );
  const [allocationValue, setAllocationValue] = useState(
    rule?.allocationValue ?? "",
  );
  const [priority, setPriority] = useState(String(rule?.priority ?? 1));
  const [error, setError] = useState("");
  const [createdDraftId, setCreatedDraftId] = useState("");
  const isSaving =
    createRule.isPending || activateRule.isPending || updateRule.isPending;
  const destinationOptions =
    destinationType === "WALLET"
      ? (wallets.data ?? []).map((wallet) => ({
          id: wallet.id,
          label: wallet.name,
          detail: wallet.balance,
        }))
      : (beneficiaries.data ?? []).map((beneficiary) => ({
          id: beneficiary.id,
          label: beneficiary.name,
          detail: beneficiary.bankName,
        }));
  const destinationQuery =
    destinationType === "WALLET" ? wallets : beneficiaries;
  const destinationLoading = destinationQuery.isLoading;
  const destinationError = destinationQuery.isError;
  const selectedDestinationId =
    destinationId || destinationOptions[0]?.id || "";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedValue = allocationValue.trim();
    const value = Number(trimmedValue);
    const parsedPriority = Number(priority);
    if (
      !trimmedName ||
      !/^\d{1,15}(?:\.\d{1,2})?$/.test(trimmedValue) ||
      !Number.isFinite(value) ||
      value <= 0 ||
      (allocationMethod === "PERCENTAGE" && value > 100) ||
      !Number.isInteger(parsedPriority) ||
      parsedPriority < 1 ||
      parsedPriority > 10 ||
      (!rule && !selectedDestinationId)
    ) {
      setError(
        "Enter a valid rule name, allocation, destination, and priority from 1 to 10.",
      );
      return;
    }

    let draftWasCreated = Boolean(createdDraftId);
    try {
      if (rule) {
        await updateRule.mutateAsync({
          name: trimmedName,
          allocationMethod,
          allocationValue: trimmedValue,
          priority: parsedPriority,
        });
        onClose();
        return;
      }

      let newRuleId = createdDraftId;
      if (!newRuleId) {
        const commonInput = {
            name: trimmedName,
            allocationMethod,
            allocationValue: trimmedValue,
            priority: parsedPriority,
        };
        const created =
          destinationType === "WALLET"
            ? await createRule.mutateAsync({
                ...commonInput,
                destinationType: "WALLET",
                walletId: selectedDestinationId,
              })
            : await createRule.mutateAsync({
                ...commonInput,
                destinationType: "BENEFICIARY",
                beneficiaryId: selectedDestinationId,
              });
        newRuleId = created.id;
        draftWasCreated = true;
      }
      setCreatedDraftId(newRuleId);

      if (!canActivate) {
        onClose();
        return;
      }

      await activateRule.mutateAsync(newRuleId);
      onClose();
    } catch (saveError) {
      setError(
        draftWasCreated
          ? `Rule was created, but activation could not be confirmed: ${getErrorMessage(saveError)}`
          : getErrorMessage(saveError),
      );
    }
  };

  return (
    <div
      className={styles.modalBackdrop}
      onClick={isSaving ? undefined : onClose}
      role="presentation"
    >
      <section
        aria-labelledby="split-rule-dialog-title"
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
          <span className={styles.dialogMark} aria-hidden="true">
            <Banknote size={20} />
          </span>
          <h2 id="split-rule-dialog-title">
            {rule ? "Edit Split Rule" : "Create Split Rule"}
          </h2>
          <p>
            Set how much of each salary should go to this destination.
          </p>
        </header>
        <form className={styles.dialogForm} onSubmit={submit}>
          <label className={styles.field}>
            <span>Rule Name</span>
            <input
              disabled={Boolean(createdDraftId)}
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Monthly rent"
              required
              value={name}
            />
          </label>

          <label className={styles.field}>
            <span>Priority</span>
            <select
              disabled={Boolean(createdDraftId)}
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
            <small>Lower numbers are processed first.</small>
          </label>

          <fieldset className={styles.destinationChoices}>
            <legend>Destination Type</legend>
            <button
              aria-pressed={destinationType === "WALLET"}
              className={
                destinationType === "WALLET" ? styles.choiceSelected : ""
              }
              disabled={Boolean(rule) || Boolean(createdDraftId)}
              onClick={() => {
                setDestinationType("WALLET");
                setDestinationId(wallets.data?.[0]?.id ?? "");
              }}
              type="button"
            >
              <WalletCards aria-hidden="true" size={17} />
              <span>
                <strong>Move to Wallet</strong>
                <small>Allocate funds to your Wallet</small>
              </span>
            </button>
            <button
              aria-pressed={destinationType === "BENEFICIARY"}
              className={
                destinationType === "BENEFICIARY" ? styles.choiceSelected : ""
              }
              disabled={Boolean(rule) || Boolean(createdDraftId)}
              onClick={() => {
                setDestinationType("BENEFICIARY");
                setDestinationId(beneficiaries.data?.[0]?.id ?? "");
              }}
              type="button"
            >
              <Landmark aria-hidden="true" size={17} />
              <span>
                <strong>Send to Beneficiary</strong>
                <small>Transfer funds to a saved beneficiary</small>
              </span>
            </button>
          </fieldset>

          <label className={styles.field}>
            <span>Choose Destination</span>
            <select
              disabled={
                Boolean(rule) ||
                Boolean(createdDraftId) ||
                destinationLoading ||
                destinationError ||
                destinationOptions.length === 0
              }
              onChange={(event) => setDestinationId(event.target.value)}
              required={!rule}
              value={selectedDestinationId}
            >
              {(!destinationOptions.length || destinationLoading) && (
                <option value="">
                  {destinationLoading
                    ? "Loading destinations…"
                    : destinationError
                      ? "Couldn’t load destinations"
                      : "No saved destinations"}
                </option>
              )}
              {destinationOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} · {option.detail}
                </option>
              ))}
            </select>
            {!rule && destinationError && (
              <small role="alert">
                We couldn’t load your destinations. Try refreshing the page.
              </small>
            )}
            {!rule &&
              !destinationError &&
              !destinationLoading &&
              destinationOptions.length === 0 && (
              <small>
                Add a destination on the{" "}
                <a href="/destinations">Destinations page</a> first.
              </small>
              )}
          </label>

          <fieldset className={styles.methodChoices}>
            <legend>Allocation Method</legend>
            <button
              aria-pressed={allocationMethod === "FIXED_AMOUNT"}
              className={
                allocationMethod === "FIXED_AMOUNT" ? styles.methodSelected : ""
              }
              disabled={Boolean(createdDraftId)}
              onClick={() => setAllocationMethod("FIXED_AMOUNT")}
              type="button"
            >
              Fixed Amount
            </button>
            <button
              aria-pressed={allocationMethod === "PERCENTAGE"}
              className={
                allocationMethod === "PERCENTAGE" ? styles.methodSelected : ""
              }
              disabled={Boolean(createdDraftId)}
              onClick={() => setAllocationMethod("PERCENTAGE")}
              type="button"
            >
              Percentage
            </button>
          </fieldset>

          <label className={styles.field}>
            <span>
              {allocationMethod === "FIXED_AMOUNT"
                ? "Amount per salary (₦)"
                : "Percentage of salary (%)"}
            </span>
            <input
              disabled={Boolean(createdDraftId)}
              inputMode="decimal"
              max={allocationMethod === "PERCENTAGE" ? "100" : undefined}
              min="0.01"
              onChange={(event) => setAllocationValue(event.target.value)}
              placeholder={allocationMethod === "FIXED_AMOUNT" ? "50000" : "15"}
              required
              step="0.01"
              value={allocationValue}
            />
          </label>

          <p className={styles.draftNotice}>
            {canActivate
              ? "Activating a rule lets it participate in future salary splits."
              : "You can save this rule as a draft now. Verify your email and identity to activate it."}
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
              {isSaving
                ? "Saving…"
                : rule
                  ? "Save Changes"
                  : createdDraftId
                    ? "Retry Activation"
                    : canActivate
                      ? "Activate Split Rule"
                      : "Save as Draft"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
