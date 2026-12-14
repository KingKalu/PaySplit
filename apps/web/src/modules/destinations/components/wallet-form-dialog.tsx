"use client";

import { useState, type FormEvent } from "react";
import axios from "axios";
import { ModalCloseButton } from "../../../components/modal-close-button";
import {
  walletAccents,
  type WalletAccent,
} from "../hooks/use-wallet-accent-preferences";
import type {
  CreateWalletInput,
  Wallet,
  WalletCategory,
} from "../../wallets/api/wallets-api";
import styles from "./destinations-page.module.css";

const walletCategories: Array<{ value: WalletCategory; label: string }> = [
  { value: "SAVINGS", label: "Savings" },
  { value: "EMERGENCY", label: "Emergency" },
  { value: "RENT", label: "Rent" },
  { value: "BILLS", label: "Bills" },
  { value: "EDUCATION", label: "Education" },
  { value: "TRAVEL", label: "Travel" },
  { value: "INVESTMENT", label: "Investment" },
  { value: "OTHER", label: "Other" },
];

type WalletFormDialogProps = {
  wallet?: Wallet;
  accent: WalletAccent;
  canCreateRule: boolean;
  onClose: () => void;
  onSave: (
    input: CreateWalletInput,
    accent: WalletAccent,
    createRule: boolean,
  ) => Promise<Wallet>;
  onSaved: (wallet: Wallet, accent: WalletAccent, createRule: boolean) => void;
};

const getErrorMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return "We couldn’t save this Wallet. Please try again.";
};

export function WalletFormDialog({
  wallet,
  accent: initialAccent,
  canCreateRule,
  onClose,
  onSave,
  onSaved,
}: WalletFormDialogProps) {
  const [name, setName] = useState(wallet?.name ?? "");
  const [category, setCategory] = useState<WalletCategory>(
    wallet?.category ?? "SAVINGS",
  );
  const [targetAmount, setTargetAmount] = useState(wallet?.targetAmount ?? "");
  const [hasTargetAmount, setHasTargetAmount] = useState(
    wallet ? wallet.targetAmount !== null : true,
  );
  const [accent, setAccent] = useState<WalletAccent>(initialAccent);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (
    createRule: boolean,
    event?: FormEvent<HTMLFormElement>,
  ) => {
    event?.preventDefault();
    setError("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Enter a name for this Wallet.");
      return;
    }

    const normalizedTarget = targetAmount.trim();
    if (
      hasTargetAmount &&
      (!/^\d{1,15}(?:\.\d{1,2})?$/.test(normalizedTarget) ||
        Number(normalizedTarget) <= 0)
    ) {
      setError("Enter a target greater than zero, with up to two decimals.");
      return;
    }

    setIsSaving(true);
    try {
      const savedWallet = await onSave(
        {
          name: trimmedName,
          category,
          targetAmount: hasTargetAmount ? normalizedTarget : null,
        },
        accent,
        createRule,
      );
      onSaved(savedWallet, accent, createRule);
    } catch (saveError) {
      setError(getErrorMessage(saveError));
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <section
        aria-labelledby="wallet-form-title"
        aria-modal="true"
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <ModalCloseButton
          ariaLabel="Close Wallet form"
          disabled={isSaving}
          onClose={onClose}
        />
        <header className={styles.dialogHeader}>
          <span className={styles.dialogIcon}>
            <span
              aria-hidden="true"
              style={{ backgroundColor: walletAccents[accent].icon }}
            />
          </span>
          <h2 id="wallet-form-title">
            {wallet ? "Edit Wallet" : "Create a Wallet"}
          </h2>
          <p>
            {wallet
              ? "Update your destination details and savings target."
              : "Create a destination for your savings and salary splits."}
          </p>
        </header>
        <form
          className={styles.walletForm}
          onSubmit={(event) => void submit(false, event)}
        >
          <label className={styles.field}>
            <span>Wallet Name</span>
            <input
              autoComplete="off"
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Emergency Fund"
              required
              value={name}
            />
          </label>
          <label className={styles.field}>
            <span>Category</span>
            <select
              onChange={(event) =>
                setCategory(event.target.value as WalletCategory)
              }
              value={category}
            >
              {walletCategories.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>Target Amount (₦)</span>
            <input
              disabled={!hasTargetAmount}
              inputMode="decimal"
              min="0.01"
              onChange={(event) => setTargetAmount(event.target.value)}
              placeholder="e.g. 500,000"
              step="0.01"
              type="number"
              value={targetAmount}
            />
          </label>
          <label className={styles.checkboxField}>
            <input
              checked={!hasTargetAmount}
              onChange={(event) => setHasTargetAmount(!event.target.checked)}
              type="checkbox"
            />
            <span>No targeted amount</span>
          </label>
          <fieldset className={styles.accentPicker}>
            <legend>Accent Color</legend>
            <div>
              {(Object.keys(walletAccents) as WalletAccent[]).map((value) => (
                <button
                  aria-label={`${walletAccents[value].label} accent`}
                  aria-pressed={accent === value}
                  className={styles.accentChoice}
                  key={value}
                  onClick={() => setAccent(value)}
                  style={{ backgroundColor: walletAccents[value].icon }}
                  type="button"
                />
              ))}
            </div>
            <small>Saved as a display preference on this device.</small>
          </fieldset>
          {error && <p className={styles.error}>{error}</p>}
          <footer className={styles.dialogActions}>
            {!wallet && (
              <button
                className={styles.secondaryButton}
                disabled={isSaving || !canCreateRule}
                onClick={() => void submit(true)}
                title={
                  canCreateRule
                    ? undefined
                    : "Complete identity verification before creating a split rule."
                }
                type="button"
              >
                {isSaving ? "Saving…" : "Save & Create Rule"}
              </button>
            )}
            <button
              className={styles.primaryButton}
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Saving…" : wallet ? "Save Changes" : "Save Wallet"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
