export type AdminVerificationStatus =
  "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED";

export type AdminVerificationFilter = "all" | "verified" | "unverified";

export type AdminUsersQuery = {
  search: string;
  verification: AdminVerificationFilter;
  page: number;
  limit: number;
};

export type AdminUserSummary = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  verificationStatus: AdminVerificationStatus;
  createdAt: Date;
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

export type AdminUserList = {
  users: AdminManagedUserSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AdminSalaryPaymentSummary = {
  id: string;
  userId: string;
  userName: string;
  reference: string;
  amountPaid: string;
  currency: string;
  confirmedAt: Date;
};

export type AdminOverviewSalaryPaymentSummary =
  AdminSalaryPaymentSummary & { userEmail: string };

export type AdminOverview = {
  totalUsers: number;
  verifiedUsers: number;
  pendingVerifications: number;
  activeSalaryAccounts: number;
  liveSalaryPaid: string;
  monthlySalaryPaid: Array<{ month: string; amount: string }>;
  recentUsers: AdminUserSummary[];
  recentSalaryPayments: AdminOverviewSalaryPaymentSummary[];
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
    createdAt: Date;
    verification: {
      status: AdminVerificationStatus;
      method: string | null;
      identifierLast4: string | null;
      verifiedAt: Date | null;
    };
    salaryAccountIdentityVerification: {
      status: AdminVerificationStatus;
      method: string | null;
      identifierLast4: string | null;
      verifiedAt: Date | null;
    };
    salaryAccounts: Array<{
      id: string;
      bankName: string;
      bankCode: string;
      accountNumber: string;
      provisioningStatus: string;
      createdAt: Date;
    }>;
  };
  splitExecutions: Array<{
    id: string;
    reference: string;
    trigger: string;
    status: string;
    currency: string;
    sourceAmount: string;
    createdAt: Date;
    completedAt: Date | null;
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
    createdAt: Date;
  }>;
  beneficiaries: Array<{
    id: string;
    name: string;
    category: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
    createdAt: Date;
  }>;
  salaryPayments: Array<{
    id: string;
    reference: string;
    amountPaid: string;
    fee: string;
    currency: string;
    mode: string;
    confirmedAt: Date;
  }>;
};

export type AdminUserTransaction = {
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
  createdAt: Date;
  postedAt: Date | null;
};

export type AdminUserTransactionsQuery = {
  search: string;
  destinationType: "ALL" | "WALLET" | "BENEFICIARY";
  page: number;
  limit: number;
};

export type AdminUserTransactionList = {
  transactions: AdminUserTransaction[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AdminSalaryPaymentQuery = {
  userId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  page: number;
  limit: number;
};

export type AdminSalaryPaymentList = {
  payments: AdminSalaryPaymentSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AdminSplitExecutionDetail = {
  id: string;
  userId: string;
  userName: string;
  reference: string;
  trigger: string;
  status: string;
  currency: string;
  sourceAmount: string;
  availableAmount: string;
  remainingAmount: string;
  createdAt: Date;
  completedAt: Date | null;
  allocations: Array<{
    id: string;
    destinationName: string;
    destinationType: string;
    ruleName: string;
    priority: number;
    allocationMethod: string;
    allocationValue: string;
    requestedAmount: string;
    actualAmount: string | null;
    status: string;
    reason: string | null;
  }>;
};

export type AdminProfile = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
};

export interface AdminRepository {
  getOverview(): Promise<AdminOverview>;
  listUsers(query: AdminUsersQuery): Promise<AdminUserList>;
  findUserDetails(userId: string): Promise<AdminUserDetails | null>;
  listUserTransactions(
    userId: string,
    query: AdminUserTransactionsQuery,
  ): Promise<AdminUserTransactionList>;
  listSalaryPayments(
    query: AdminSalaryPaymentQuery,
  ): Promise<AdminSalaryPaymentList>;
  findSplitExecution(
    userId: string,
    executionId: string,
  ): Promise<AdminSplitExecutionDetail | null>;
  findAdminProfile(userId: string): Promise<AdminProfile | null>;
  updateAdminProfile(
    userId: string,
    update: Partial<Pick<AdminProfile, "name" | "phoneNumber">>,
  ): Promise<AdminProfile | null>;
}
