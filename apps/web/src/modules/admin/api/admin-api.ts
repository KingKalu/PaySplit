import { apiClient } from "../../../lib/api/client";

export type AdminVerificationStatus =
  "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED";

export type AdminUserSummary = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  verificationStatus: AdminVerificationStatus;
  createdAt: string;
  salaryAccountCount: number;
};

export type AdminManagedUserSummary = AdminUserSummary & {
  country: string | null;
  expectedSalaryDay: number | null;
  verificationMethod: string | null;
  monthlySalaryAmount: string | null;
  salaryAccount: {
    bankName: string;
    accountNumber: string;
  } | null;
  totalSalaryPaid: Array<{
    currency: string;
    amount: string;
  }>;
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
    userEmail: string;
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

export type AdminProfile = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
};

export type AdminUserList = {
  users: AdminManagedUserSummary[];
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
    image: string | null;
    emailVerified: boolean;
    phoneNumber: string | null;
    country: string | null;
    expectedSalaryDay: number | null;
    activeSplitRuleCount: number;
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

export type AdminUserTransactionsQuery = {
  search: string;
  destinationType: "ALL" | "WALLET" | "BENEFICIARY";
  page: number;
  limit: number;
};

export type AdminUserTransactionList = {
  transactions: Array<{
    id: string;
    reference: string;
    type: string;
    status: string;
    description: string | null;
    destination: string;
    destinationType: "WALLET" | "BENEFICIARY" | "SALARY_ACCOUNT" | "OTHER";
    category: string;
    direction: "CREDIT" | "DEBIT";
    currency: string;
    amount: string | null;
    createdAt: string;
    postedAt: string | null;
  }>;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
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

export const getAdminUserTransactions = async (
  userId: string,
  query: AdminUserTransactionsQuery,
): Promise<AdminUserTransactionList> => {
  const { data } = await apiClient.get<AdminUserTransactionList>(
    `/admin/users/${encodeURIComponent(userId)}/transactions`,
    { params: query },
  );
  return data;
};

export const getAdminProfile = async (): Promise<AdminProfile> => {
  const { data } = await apiClient.get<{ profile: AdminProfile }>(
    "/admin/profile",
  );
  return data.profile;
};

export const updateAdminProfile = async (
  input: Partial<Pick<AdminProfile, "name" | "phoneNumber">>,
): Promise<AdminProfile> => {
  const { data } = await apiClient.patch<{ profile: AdminProfile }>(
    "/admin/profile",
    input,
  );
  return data.profile;
};

export const adminSignIn = async (input: {
  email: string;
  password: string;
  rememberMe?: boolean;
}): Promise<void> => {
  await apiClient.post("/admin/auth/sign-in", input);
};

export const requestAdminPasswordReset = async (
  email: string,
): Promise<void> => {
  await apiClient.post("/admin/auth/password-reset/request", { email });
};

export const resetAdminPassword = async (
  token: string,
  newPassword: string,
): Promise<void> => {
  await apiClient.post("/admin/auth/password-reset/reset", {
    token,
    newPassword,
  });
};

export const changeAdminPassword = async (
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  await apiClient.post("/admin/change-password", {
    currentPassword,
    newPassword,
  });
};
