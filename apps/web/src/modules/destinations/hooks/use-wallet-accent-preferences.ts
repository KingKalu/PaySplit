"use client";

import { useEffect, useState } from "react";
import type { WalletCategory } from "../../wallets/api/wallets-api";

export const walletAccents = {
  mint: {
    label: "Mint",
    surface: "#f0fbf4",
    border: "#bfe8cc",
    icon: "#169447",
    progress: "#25a957",
  },
  blue: {
    label: "Blue",
    surface: "#eff7ff",
    border: "#c5e0fa",
    icon: "#237bc1",
    progress: "#3896df",
  },
  purple: {
    label: "Purple",
    surface: "#f6f1ff",
    border: "#ddd0fb",
    icon: "#7a54c2",
    progress: "#8e6bd3",
  },
  coral: {
    label: "Coral",
    surface: "#fff5f2",
    border: "#f4d0c4",
    icon: "#c56a4c",
    progress: "#db805f",
  },
} as const;

export type WalletAccent = keyof typeof walletAccents;

const isWalletAccent = (value: unknown): value is WalletAccent =>
  typeof value === "string" && Object.hasOwn(walletAccents, value);

const storageKey = (userId: string) => `paysplit-wallet-accents:${userId}`;

const defaultAccentByCategory: Record<WalletCategory, WalletAccent> = {
  SAVINGS: "mint",
  EMERGENCY: "coral",
  RENT: "blue",
  BILLS: "purple",
  EDUCATION: "blue",
  TRAVEL: "mint",
  INVESTMENT: "purple",
  OTHER: "blue",
};

export const useWalletAccentPreferences = (userId?: string) => {
  const [accents, setAccents] = useState<Record<string, WalletAccent>>({});
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    if (!userId) return;

    try {
      const saved = window.localStorage.getItem(storageKey(userId));
      if (!saved) {
        setAccents({});
        setStorageError("");
        return;
      }

      const parsed: unknown = JSON.parse(saved);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        throw new Error("Invalid wallet accent preferences");
      }

      const validAccents = Object.fromEntries(
        Object.entries(parsed).filter(
          (entry): entry is [string, WalletAccent] => isWalletAccent(entry[1]),
        ),
      );
      setAccents(validAccents);
      setStorageError("");
    } catch {
      setAccents({});
      setStorageError("Wallet colours could not be loaded from this device.");
    }
  }, [userId]);

  const saveAccent = (walletId: string, accent: WalletAccent) => {
    const updated = { ...accents, [walletId]: accent };
    setAccents(updated);
    if (!userId) return;

    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(updated));
      setStorageError("");
    } catch {
      setStorageError(
        "Wallet created, but its colour preference could not be saved on this device.",
      );
    }
  };

  const getAccent = (walletId: string, category: WalletCategory) =>
    accents[walletId] ?? defaultAccentByCategory[category];

  return { getAccent, saveAccent, storageError };
};
