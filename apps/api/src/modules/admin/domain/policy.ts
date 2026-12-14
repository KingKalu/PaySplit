import type { AdminVerificationStatus } from "./interfaces.js";

export const getAdminVerificationStatus = (
  status: string | null | undefined,
): AdminVerificationStatus => {
  if (status === "PENDING" || status === "VERIFIED" || status === "FAILED") {
    return status;
  }

  return "UNVERIFIED";
};

export const maskAccountNumber = (accountNumber: string): string =>
  accountNumber.length <= 4 ? "****" : `****${accountNumber.slice(-4)}`;
