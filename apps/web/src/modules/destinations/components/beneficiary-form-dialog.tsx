"use client";

import { useState, type FormEvent } from "react";
import axios from "axios";
import { ModalCloseButton } from "../../../components/modal-close-button";
import {
  resolveBankAccount,
  type Beneficiary,
  type BeneficiaryCategory,
  type CreateBeneficiaryInput,
  type ResolvedAccount,
} from "../../beneficiaries/api/beneficiaries-api";
import { useCreateBeneficiaryMutation } from "../../beneficiaries/mutations/use-create-beneficiary-mutation";
import { useUpdateBeneficiaryMutation } from "../../beneficiaries/mutations/use-update-beneficiary-mutation";
import { useSupportedBanksQuery } from "../../beneficiaries/queries/use-supported-banks-query";
import styles from "./destinations-page.module.css";

const categories: Array<{ value: BeneficiaryCategory; label: string }> = [
  { value: "FAMILY", label: "Family" },
  { value: "PERSONAL", label: "Personal" },
  { value: "RENT", label: "Rent" },
  { value: "UTILITIES", label: "Utilities" },
  { value: "EDUCATION", label: "Education" },
  { value: "BILLS", label: "Bills" },
  { value: "OTHER", label: "Other" },
];

type BeneficiaryFormDialogProps = {
  beneficiary?: Beneficiary;
  onClose: () => void;
  onSaved: (beneficiary: Beneficiary, createRule: boolean) => void;
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
};

export function BeneficiaryFormDialog({
  beneficiary,
  onClose,
  onSaved,
}: BeneficiaryFormDialogProps) {
  const [name, setName] = useState(beneficiary?.name ?? "");
  const [category, setCategory] = useState<BeneficiaryCategory>(
    beneficiary?.category ?? "FAMILY",
  );
  const [bankCode, setBankCode] = useState(beneficiary?.bankCode ?? "");
  const [accountNumber, setAccountNumber] = useState("");
  const [paymentNarration, setPaymentNarration] = useState(
    beneficiary?.paymentNarration ?? "",
  );
  const [resolvedAccount, setResolvedAccount] =
    useState<ResolvedAccount | null>(null);
  const [changeBankDetails, setChangeBankDetails] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState("");
  const [lookupError, setLookupError] = useState("");
  const createMutation = useCreateBeneficiaryMutation();
  const updateMutation = useUpdateBeneficiaryMutation(beneficiary?.id ?? "");
  const banksQuery = useSupportedBanksQuery();
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const isCreate = !beneficiary;
  const bankFieldsRequired = isCreate || changeBankDetails;

  const verifyAccount = async () => {
    setLookupError("");
    setResolvedAccount(null);
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
      setLookupError(
        "Choose a bank and enter a valid 10-digit account number.",
      );
      return;
    }

    setIsResolving(true);
    try {
      const account = await resolveBankAccount(bankCode, accountNumber);
      setResolvedAccount(account);
      setName((current) => current || account.accountName);
    } catch (lookupFailure) {
      setLookupError(
        getErrorMessage(
          lookupFailure,
          "We couldn’t verify this account. Please try again.",
        ),
      );
    } finally {
      setIsResolving(false);
    }
  };

  const save = async (
    createRule: boolean,
    event?: FormEvent<HTMLFormElement>,
  ) => {
    event?.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Enter a name for this beneficiary.");
      return;
    }
    if (bankFieldsRequired && !resolvedAccount) {
      setError("Verify the bank account before saving.");
      return;
    }

    try {
      let saved: Beneficiary;
      if (beneficiary) {
        if (changeBankDetails && !resolvedAccount?.bankName) {
          setError("The verified account did not include a bank name.");
          return;
        }
        const update = {
          name: name.trim(),
          category,
          paymentNarration: paymentNarration.trim() || null,
          ...(changeBankDetails && resolvedAccount
            ? {
                bankCode: resolvedAccount.bankCode,
                bankName: resolvedAccount.bankName ?? "",
                accountNumber: resolvedAccount.accountNumber,
                accountName: resolvedAccount.accountName,
              }
            : {}),
        };
        saved = await updateMutation.mutateAsync(update);
      } else {
        if (!resolvedAccount?.bankName) {
          setError("The verified account did not include a bank name.");
          return;
        }
        const input: CreateBeneficiaryInput = {
          name: name.trim(),
          category,
          bankCode: resolvedAccount.bankCode,
          bankName: resolvedAccount.bankName,
          accountNumber: resolvedAccount.accountNumber,
          accountName: resolvedAccount.accountName,
          paymentNarration: paymentNarration.trim() || undefined,
        };
        saved = await createMutation.mutateAsync(input);
      }
      onSaved(saved, createRule);
    } catch (saveError) {
      setError(
        getErrorMessage(
          saveError,
          "We couldn’t save this beneficiary. Please try again.",
        ),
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
        aria-labelledby="beneficiary-form-title"
        aria-modal="true"
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <ModalCloseButton
          ariaLabel="Close beneficiary form"
          disabled={isSaving}
          onClose={onClose}
        />
        <header className={styles.dialogHeader}>
          <span className={styles.dialogIcon} aria-hidden="true">
            <span className={styles.beneficiaryDialogMark}>₦</span>
          </span>
          <h2 id="beneficiary-form-title">
            {beneficiary ? "Edit beneficiary" : "Add beneficiary"}
          </h2>
          <p>
            {beneficiary
              ? "Update recipient details and payment information."
              : "Save a verified recipient for your salary splits."}
          </p>
        </header>
        <form
          className={styles.walletForm}
          onSubmit={(event) => void save(false, event)}
        >
          <label className={styles.field}>
            <span>Recipient name</span>
            <input
              autoComplete="off"
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Ama Mensah"
              required
              value={name}
            />
          </label>

          <label className={styles.field}>
            <span>Category</span>
            <select
              onChange={(event) =>
                setCategory(event.target.value as BeneficiaryCategory)
              }
              value={category}
            >
              {categories.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          {beneficiary && !changeBankDetails && (
            <div className={styles.accountSummary}>
              <span>Verified payment account</span>
              <strong>{beneficiary.accountName}</strong>
              <small>
                {beneficiary.bankName} · {beneficiary.accountNumber}
              </small>
              <button
                className={styles.textButton}
                onClick={() => {
                  setChangeBankDetails(true);
                  setBankCode(beneficiary.bankCode ?? "");
                  setResolvedAccount(null);
                }}
                type="button"
              >
                Change bank details
              </button>
            </div>
          )}

          {bankFieldsRequired && (
            <>
              <label className={styles.field}>
                <span>Bank</span>
                <select
                  onChange={(event) => {
                    setBankCode(event.target.value);
                    setResolvedAccount(null);
                    setLookupError("");
                  }}
                  required
                  value={bankCode}
                >
                  <option value="">Select a bank</option>
                  {banksQuery.data?.map((bank) => (
                    <option key={bank.code} value={bank.code}>
                      {bank.name}
                    </option>
                  ))}
                </select>
              </label>
              {banksQuery.isError && (
                <p className={styles.error} role="alert">
                  Supported banks are unavailable.{" "}
                  <button
                    className={styles.textButton}
                    onClick={() => void banksQuery.refetch()}
                    type="button"
                  >
                    Try again
                  </button>
                </p>
              )}
              <label className={styles.field}>
                <span>Account number (10 digits)</span>
                <input
                  autoComplete="off"
                  inputMode="numeric"
                  maxLength={10}
                  onChange={(event) => {
                    setAccountNumber(
                      event.target.value.replace(/\D/g, "").slice(0, 10),
                    );
                    setResolvedAccount(null);
                    setLookupError("");
                  }}
                  pattern="\d{10}"
                  placeholder="0123456789"
                  required
                  value={accountNumber}
                />
              </label>
              <div className={styles.lookupRow}>
                <button
                  className={styles.textButton}
                  disabled={
                    isResolving ||
                    !bankCode ||
                    !/^\d{10}$/.test(accountNumber) ||
                    banksQuery.isError
                  }
                  onClick={() => void verifyAccount()}
                  type="button"
                >
                  {isResolving ? "Verifying…" : "Verify account"}
                </button>
                {resolvedAccount && (
                  <span className={styles.verifiedAccount}>
                    {resolvedAccount.accountName}
                    <b aria-label="Account verified">✓</b>
                  </span>
                )}
              </div>
              {lookupError && (
                <p className={styles.error} role="alert">
                  {lookupError}
                </p>
              )}
            </>
          )}

          {beneficiary && changeBankDetails && (
            <button
              className={styles.textButton}
              onClick={() => {
                setChangeBankDetails(false);
                setResolvedAccount(null);
                setAccountNumber("");
                setBankCode(beneficiary.bankCode ?? "");
              }}
              type="button"
            >
              Keep existing bank details
            </button>
          )}

          <label className={styles.field}>
            <span>Payment narration (optional)</span>
            <input
              maxLength={200}
              onChange={(event) => setPaymentNarration(event.target.value)}
              placeholder="e.g. monthly rent"
              value={paymentNarration}
            />
          </label>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <footer className={styles.dialogActions}>
            {!beneficiary && (
              <button
                className={styles.secondaryButton}
                disabled={isSaving || isResolving || banksQuery.isError}
                onClick={() => void save(true)}
                type="button"
              >
                {isSaving ? "Saving…" : "Save & Create Rule"}
              </button>
            )}
            <button
              className={styles.primaryButton}
              disabled={
                isSaving ||
                isResolving ||
                (bankFieldsRequired && banksQuery.isError)
              }
              type="submit"
            >
              {isSaving
                ? "Saving…"
                : beneficiary
                  ? "Save changes"
                  : "Save beneficiary"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
