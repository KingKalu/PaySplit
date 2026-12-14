import { apiClient } from "../../../lib/api/client";

export type AdminVerificationStatus =
  | "UNVERIFIED"
  | "PENDING"
  | "VERIFIED"
  | "FAILED";

export type AdminUserSummary = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  verificationStatus: AdminVerificationStatus;
  createdAt: string;
  salaryAccountCount: number;
};

export type AdminOverview = {
  totalUsers: number;
  verifiedUsers: number;
  pendingVerifications: number;
  activeSalaryAccounts: number;
  liveSalaryPaid: string;
  monthlySalaryPaid: Array<{ month: string; amount: string }>;
  recentUsers: AdminUserSummary[];
  recentSalaryPayments: Array<{
    id: string;
    userId: string;
    userName: string;
    reference: string;
    amountPaid: string;
    currency: string;
    confirmedAt: string;
  }>;
};

export type AdminUsersQuery = {
  search: string;
  verification: "all" | "verified" | "unverified";
  page: number;
  limit: number;
};

export type AdminUserList = {
  users: AdminUserSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AdminUserDetails = {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    phoneNumber: string | null;
    country: string | null;
    createdAt: string;
    verification: {
      status: AdminVerificationStatus;
      method: string | null;
      identifierLast4: string | null;
      verifiedAt: string | null;
    };
    salaryAccountIdentityVerification: {
      status: AdminVerificationStatus;
      method: string | null;
      identifierLast4: string | null;
      verifiedAt: string | null;
    };
    salaryAccounts: Array<{
      id: string;
      bankName: string;
      bankCode: string;
      accountNumber: string;
      provisioningStatus: string;
      createdAt: string;
    }>;
  };
  transactions: Array<{
    id: string;
    reference: string;
    type: string;
    status: string;
    description: string | null;
    destination: string;
    currency: string;
    amount: string | null;
    createdAt: string;
    postedAt: string | null;
  }>;
  splitExecutions: Array<{
    id: string;
    reference: string;
    trigger: string;
    status: string;
    currency: string;
    sourceAmount: string;
    createdAt: string;
    completedAt: string | null;
    allocations: Array<{
      id: string;
      destinationName: string;
      destinationType: string;
      status: string;
      requestedAmount: string;
      actualAmount: string | null;
      currency: string;
    }>;
  }>;
  wallets: Array<{
    id: string;
    name: string;
    category: string;
    currency: string;
    targetAmount: string | null;
    balance: string;
    createdAt: string;
  }>;
  beneficiaries: Array<{
    id: string;
    name: string;
    category: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
    createdAt: string;
  }>;
  salaryPayments: Array<{
    id: string;
    reference: string;
    amountPaid: string;
    fee: string;
    currency: string;
    mode: string;
    confirmedAt: string;
  }>;
};

export const getAdminOverview = async (): Promise<AdminOverview> => {
  const { data } = await apiClient.get<AdminOverview>("/admin/overview");
  return data;
};

export const getAdminUsers = async (
  query: AdminUsersQuery,
): Promise<AdminUserList> => {
  const { data } = await apiClient.get<AdminUserList>("/admin/users", {
    params: query,
  });
  return data;
};

export const getAdminUserDetails = async (
  userId: string,
): Promise<AdminUserDetails> => {
  const { data } = await apiClient.get<AdminUserDetails>(
    `/admin/users/${encodeURIComponent(userId)}`,
  );
  return data;
};
