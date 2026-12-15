import {
  BeneficiaryCategory,
  LedgerEntryDirection,
  LedgerTransactionStatus,
  LedgerTransactionType,
  Prisma,
  PrismaClient,
  WalletCategory,
} from "../../../generated/prisma/client.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import type {
  AdminOverview,
  AdminRepository,
  AdminUserDetails,
  AdminUserList,
  AdminUsersQuery,
  AdminUserTransaction,
  AdminUserTransactionList,
  AdminUserTransactionsQuery,
  AdminSalaryPaymentList,
  AdminSalaryPaymentQuery,
  AdminSplitExecutionDetail,
  AdminProfile,
} from "../domain/interfaces.js";
import {
  getAdminVerificationStatus,
  maskAccountNumber,
} from "../domain/policy.js";

const userSummarySelect = {
  id: true,
  name: true,
  email: true,
  phoneNumber: true,
  createdAt: true,
  salaryAccounts: {
    where: { provisioningStatus: "ACTIVE" },
    select: { id: true },
  },
  kycVerifications: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { status: true },
  },
} satisfies Prisma.UserSelect;

const adminUsersListSelect = {
  ...userSummarySelect,
  country: true,
  expectedSalaryDay: true,
  monthlySalaryAmount: true,
  salaryAccounts: {
    where: { provisioningStatus: "ACTIVE" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, bankName: true, accountNumber: true },
  },
  kycVerifications: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { status: true, method: true },
  },
} satisfies Prisma.UserSelect;

const adminUserTransactionSelect = {
  id: true,
  reference: true,
  type: true,
  status: true,
  description: true,
  currency: true,
  createdAt: true,
  postedAt: true,
  beneficiary: { select: { name: true, category: true } },
  salaryPayment: { select: { amountPaid: true } },
  splitAllocation: {
    select: {
      destinationName: true,
      requestedAmount: true,
      actualAmount: true,
    },
  },
  entries: {
    select: {
      direction: true,
      amount: true,
      ledgerAccount: {
        select: {
          wallet: { select: { name: true, category: true } },
          salaryAccount: { select: { bankName: true } },
        },
      },
    },
  },
} satisfies Prisma.LedgerTransactionSelect;

const adminUserDetailSelect = {
  id: true,
  name: true,
  email: true,
  image: true,
  emailVerified: true,
  phoneNumber: true,
  country: true,
  expectedSalaryDay: true,
  createdAt: true,
  kycVerifications: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: {
      status: true,
      method: true,
      identifierLast4: true,
      verifiedAt: true,
    },
  },
  salaryAccountIdentityVerifications: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: {
      status: true,
      method: true,
      identifierLast4: true,
      verifiedAt: true,
    },
  },
  salaryAccounts: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      bankName: true,
      bankCode: true,
      accountNumber: true,
      provisioningStatus: true,
      createdAt: true,
    },
  },
  wallets: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      name: true,
      category: true,
      currency: true,
      targetAmount: true,
      createdAt: true,
      ledgerAccount: { select: { id: true } },
    },
  },
  beneficiaries: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      name: true,
      category: true,
      bankName: true,
      accountName: true,
      accountNumber: true,
      createdAt: true,
    },
  },
  splitRules: {
    where: { status: "ACTIVE" },
    select: { id: true },
  },
  splitExecutions: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: {
      id: true,
      reference: true,
      trigger: true,
      status: true,
      currency: true,
      sourceAmount: true,
      createdAt: true,
      completedAt: true,
      allocations: {
        orderBy: [{ priority: "asc" }, { id: "asc" }],
        select: {
          id: true,
          destinationName: true,
          destinationType: true,
          status: true,
          requestedAmount: true,
          actualAmount: true,
        },
      },
    },
  },
  salaryPayments: {
    orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
    take: 50,
    select: {
      id: true,
      transactionReference: true,
      amountPaid: true,
      fee: true,
      currency: true,
      mode: true,
      confirmedAt: true,
    },
  },
} satisfies Prisma.UserSelect;

type UserSummaryRecord = Prisma.UserGetPayload<{
  select: typeof userSummarySelect;
}>;

type AdminUsersListRecord = Prisma.UserGetPayload<{
  select: typeof adminUsersListSelect;
}>;

type AdminUserTransactionRecord = Prisma.LedgerTransactionGetPayload<{
  select: typeof adminUserTransactionSelect;
}>;

const toUserSummary = (user: UserSummaryRecord) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phoneNumber: user.phoneNumber,
  verificationStatus: getAdminVerificationStatus(
    user.kycVerifications[0]?.status,
  ),
  createdAt: user.createdAt,
  salaryAccountCount: user.salaryAccounts.length,
});

const toAdminUsersListSummary = (
  user: AdminUsersListRecord,
  totalSalaryPaid: Array<{ currency: string; amount: string }>,
) => ({
  ...toUserSummary(user),
  country: user.country,
  expectedSalaryDay: user.expectedSalaryDay,
  verificationMethod: user.kycVerifications[0]?.method ?? null,
  monthlySalaryAmount: user.monthlySalaryAmount?.toFixed(2) ?? null,
  salaryAccount: user.salaryAccounts[0]
    ? {
        bankName: user.salaryAccounts[0].bankName,
        accountNumber: maskAccountNumber(user.salaryAccounts[0].accountNumber),
      }
    : null,
  totalSalaryPaid,
});

const toAdminUserTransaction = (
  transaction: AdminUserTransactionRecord,
): AdminUserTransaction => {
  const walletEntry = transaction.entries.find(
    (entry) => entry.ledgerAccount.wallet,
  );
  const salaryAccountEntry = transaction.entries.find(
    (entry) => entry.ledgerAccount.salaryAccount,
  );
  const creditAmount = transaction.entries
    .filter((entry) => entry.direction === LedgerEntryDirection.CREDIT)
    .reduce((total, entry) => total + entry.amount, 0n);
  const debitAmount = transaction.entries
    .filter((entry) => entry.direction === LedgerEntryDirection.DEBIT)
    .reduce((total, entry) => total + entry.amount, 0n);
  const amount =
    transaction.splitAllocation?.actualAmount ??
    transaction.salaryPayment?.amountPaid ??
    transaction.splitAllocation?.requestedAmount ??
    (creditAmount || debitAmount);
  const destination =
    transaction.beneficiary?.name ??
    transaction.splitAllocation?.destinationName ??
    transaction.entries
      .map(
        (entry) =>
          entry.ledgerAccount.wallet?.name ??
          entry.ledgerAccount.salaryAccount?.bankName,
      )
      .find((name) => name !== null && name !== undefined) ??
    transaction.description ??
    "PaySplit";
  const destinationType = transaction.beneficiary
    ? "BENEFICIARY"
    : walletEntry
      ? "WALLET"
      : salaryAccountEntry
        ? "SALARY_ACCOUNT"
        : "OTHER";
  const category =
    transaction.beneficiary?.category ??
    walletEntry?.ledgerAccount.wallet?.category ??
    (transaction.type === "SALARY_RECEIPT" ? "SALARY" : transaction.type);
  const direction =
    salaryAccountEntry?.direction ??
    (transaction.type === "SALARY_RECEIPT" ||
    transaction.type === "WALLET_RETURN"
      ? LedgerEntryDirection.CREDIT
      : LedgerEntryDirection.DEBIT);

  return {
    id: transaction.id,
    reference: transaction.reference,
    type: transaction.type,
    status: transaction.status,
    description: transaction.description,
    destination,
    destinationType,
    category,
    direction,
    currency: transaction.currency,
    amount: amount > 0n ? formatMinorUnits(amount) : null,
    createdAt: transaction.createdAt,
    postedAt: transaction.postedAt,
  };
};

const transactionTypeLabels: Record<LedgerTransactionType, string> = {
  SALARY_RECEIPT: "salary receipt",
  WALLET_ALLOCATION: "wallet allocation",
  WALLET_RETURN: "wallet return",
  BENEFICIARY_TRANSFER: "beneficiary transfer",
  FEE: "fee",
  REVERSAL: "reversal",
  OTHER: "other",
};

const transactionStatusLabels: Record<LedgerTransactionStatus, string> = {
  PENDING: "pending",
  POSTED: "posted success",
  FAILED: "failed",
};

const buildAdminUserTransactionWhere = (
  userId: string,
  query: AdminUserTransactionsQuery,
): Prisma.LedgerTransactionWhereInput => {
  const search = query.search.trim();
  const normalizedSearch = search.toLowerCase();
  const matchingTypes = (
    Object.entries(transactionTypeLabels) as Array<
      [LedgerTransactionType, string]
    >
  )
    .filter(([type, label]) =>
      `${type.toLowerCase()} ${label}`.includes(normalizedSearch),
    )
    .map(([type]) => type);
  const matchingStatuses = (
    Object.entries(transactionStatusLabels) as Array<
      [LedgerTransactionStatus, string]
    >
  )
    .filter(([status, label]) =>
      `${status.toLowerCase()} ${label}`.includes(normalizedSearch),
    )
    .map(([status]) => status);
  const matchingBeneficiaryCategories = Object.values(BeneficiaryCategory).filter(
    (category) =>
      category.toLowerCase().replaceAll("_", " ").includes(normalizedSearch),
  );
  const matchingWalletCategories = Object.values(WalletCategory).filter(
    (category) =>
      category.toLowerCase().replaceAll("_", " ").includes(normalizedSearch),
  );
  const searchFilter: Prisma.LedgerTransactionWhereInput = search
    ? {
        OR: [
          { reference: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
          {
            beneficiary: {
              is: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { category: { in: matchingBeneficiaryCategories } },
                ],
              },
            },
          },
          {
            splitAllocation: {
              is: {
                destinationName: { contains: search, mode: "insensitive" },
              },
            },
          },
          {
            entries: {
              some: {
                ledgerAccount: {
                  is: {
                    OR: [
                      {
                        wallet: {
                          is: {
                            OR: [
                              {
                                name: {
                                  contains: search,
                                  mode: "insensitive",
                                },
                              },
                              {
                                category: { in: matchingWalletCategories },
                              },
                            ],
                          },
                        },
                      },
                      {
                        salaryAccount: {
                          is: {
                            bankName: {
                              contains: search,
                              mode: "insensitive",
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
          ...(matchingTypes.length > 0
            ? [{ type: { in: matchingTypes } }]
            : []),
          ...(matchingStatuses.length > 0
            ? [{ status: { in: matchingStatuses } }]
            : []),
        ],
      }
    : {};

  return {
    userId,
    user: { is: { role: "CUSTOMER" } },
    ...(query.destinationType === "WALLET"
      ? {
          entries: {
            some: {
              ledgerAccount: { is: { wallet: { isNot: null } } },
            },
          },
        }
      : query.destinationType === "BENEFICIARY"
        ? { beneficiary: { isNot: null } }
        : {}),
    ...searchFilter,
  };
};

const latestKycJoin = Prisma.sql`
  LEFT JOIN LATERAL (
    SELECT verification.status
    FROM "KycVerification" AS verification
    WHERE verification."userId" = account.id
    ORDER BY verification."createdAt" DESC, verification.id DESC
    LIMIT 1
  ) AS latest_kyc ON true
`;

const buildUserListFilter = (query: AdminUsersQuery): Prisma.Sql => {
  const search = query.search.trim();
  const searchFilter = search
    ? Prisma.sql`AND (
        account.name ILIKE ${`%${search}%`}
        OR account.email ILIKE ${`%${search}%`}
        OR COALESCE(account."phoneNumber", '') ILIKE ${`%${search}%`}
      )`
    : Prisma.empty;
  const verificationFilter =
    query.verification === "verified"
      ? Prisma.sql`AND latest_kyc.status::text = 'VERIFIED'`
      : query.verification === "unverified"
        ? Prisma.sql`AND latest_kyc.status::text IS DISTINCT FROM 'VERIFIED'`
        : Prisma.empty;

  return Prisma.sql`
    FROM "User" AS account
    ${latestKycJoin}
    WHERE account.role = 'CUSTOMER'
    ${searchFilter}
    ${verificationFilter}
  `;
};

const monthKey = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

export class PrismaAdminRepository implements AdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getOverview(): Promise<AdminOverview> {
    const now = new Date();
    const firstMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1),
    );
    const [
      totalUsers,
      activeSalaryAccounts,
      salaryPaid,
      kycCounts,
      monthlyRows,
      users,
      payments,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: "CUSTOMER" } }),
      this.prisma.salaryAccount.count({
        where: {
          provisioningStatus: "ACTIVE",
          user: { is: { role: "CUSTOMER" } },
        },
      }),
      this.prisma.salaryPayment.aggregate({
        where: { mode: "Live", user: { is: { role: "CUSTOMER" } } },
        _sum: { amountPaid: true },
      }),
      this.prisma.$queryRaw<Array<{ status: string | null; count: string }>>(
        Prisma.sql`
            SELECT latest_kyc.status::text AS status, COUNT(*)::text AS count
            FROM "User" AS account
            ${latestKycJoin}
            WHERE account.role = 'CUSTOMER'
            GROUP BY latest_kyc.status
          `,
      ),
      this.prisma.$queryRaw<Array<{ month: string; amount: string }>>(
        Prisma.sql`
            SELECT
              to_char(date_trunc('month', payment."confirmedAt"), 'YYYY-MM') AS month,
              COALESCE(SUM(payment."amountPaid"), 0)::text AS amount
            FROM "SalaryPayment" AS payment
            INNER JOIN "User" AS account ON account.id = payment."userId"
            WHERE
              payment.mode = 'Live'
              AND account.role = 'CUSTOMER'
              AND payment."confirmedAt" >= ${firstMonth}
            GROUP BY date_trunc('month', payment."confirmedAt")
            ORDER BY date_trunc('month', payment."confirmedAt") ASC
          `,
      ),
      this.prisma.user.findMany({
        where: { role: "CUSTOMER" },
        select: userSummarySelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 7,
      }),
      this.prisma.salaryPayment.findMany({
        where: { mode: "Live", user: { is: { role: "CUSTOMER" } } },
        select: {
          id: true,
          userId: true,
          transactionReference: true,
          amountPaid: true,
          currency: true,
          confirmedAt: true,
          user: { select: { name: true, email: true } },
        },
        orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
        take: 7,
      }),
    ]);

    const counts = new Map(
      kycCounts.map((row) => [row.status, Number(row.count)]),
    );
    const monthlyAmounts = new Map(
      monthlyRows.map((row) => [row.month, BigInt(row.amount)]),
    );
    const monthlySalaryPaid = Array.from({ length: 6 }, (_, index) => {
      const month = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1),
      );
      const key = monthKey(month);

      return {
        month: key,
        amount: formatMinorUnits(monthlyAmounts.get(key) ?? 0n),
      };
    });

    return {
      totalUsers,
      verifiedUsers: counts.get("VERIFIED") ?? 0,
      pendingVerifications: counts.get("PENDING") ?? 0,
      activeSalaryAccounts,
      liveSalaryPaid: formatMinorUnits(salaryPaid._sum.amountPaid ?? 0n),
      monthlySalaryPaid,
      recentUsers: users.map(toUserSummary),
      recentSalaryPayments: payments.map((payment) => ({
        id: payment.id,
        userId: payment.userId,
        userName: payment.user.name,
        userEmail: payment.user.email,
        reference: payment.transactionReference,
        amountPaid: formatMinorUnits(payment.amountPaid),
        currency: payment.currency,
        confirmedAt: payment.confirmedAt,
      })),
    };
  }

  async listUsers(query: AdminUsersQuery): Promise<AdminUserList> {
    const filter = buildUserListFilter(query);
    const offset = (query.page - 1) * query.limit;
    const [countRows, idRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ total: string }>>(
        Prisma.sql`SELECT COUNT(*)::text AS total ${filter}`,
      ),
      this.prisma.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT account.id
          ${filter}
          ORDER BY account."createdAt" DESC, account.id DESC
          LIMIT ${query.limit}
          OFFSET ${offset}
        `,
      ),
    ]);

    const ids = idRows.map(({ id }) => id);
    const [records, salaryPaymentTotals] = ids.length
      ? await Promise.all([
          this.prisma.user.findMany({
            where: { id: { in: ids } },
            select: adminUsersListSelect,
          }),
          this.prisma.salaryPayment.groupBy({
            by: ["userId", "currency"],
            where: { userId: { in: ids }, mode: "Live" },
            _sum: { amountPaid: true },
          }),
        ])
      : [[], []];
    const byId = new Map(records.map((user) => [user.id, user]));
    const salaryTotalsByUser = new Map<
      string,
      Array<{ currency: string; amount: string }>
    >();
    for (const payment of salaryPaymentTotals) {
      const totals = salaryTotalsByUser.get(payment.userId) ?? [];
      totals.push({
        currency: payment.currency,
        amount: formatMinorUnits(payment._sum.amountPaid ?? 0n),
      });
      salaryTotalsByUser.set(payment.userId, totals);
    }
    const users = ids.flatMap((id) => {
      const user = byId.get(id);
      if (!user) return [];

      const totalSalaryPaid = salaryTotalsByUser.get(id) ?? [];
      totalSalaryPaid.sort((left, right) =>
        left.currency.localeCompare(right.currency),
      );
      return [toAdminUsersListSummary(user, totalSalaryPaid)];
    });
    const total = Number(countRows[0]?.total ?? 0);

    return {
      users,
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async findUserDetails(userId: string): Promise<AdminUserDetails | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role: "CUSTOMER" },
      select: adminUserDetailSelect,
    });
    if (!user) {
      return null;
    }

    const ledgerAccountIds = user.wallets.flatMap((wallet) =>
      wallet.ledgerAccount ? [wallet.ledgerAccount.id] : [],
    );
    const walletBalances = ledgerAccountIds.length
      ? await this.prisma.ledgerEntry.groupBy({
          by: ["ledgerAccountId", "direction"],
          where: {
            ledgerAccountId: { in: ledgerAccountIds },
            transaction: {
              is: { status: LedgerTransactionStatus.POSTED },
            },
          },
          _sum: { amount: true },
        })
      : [];
    const balancesByAccount = new Map<string, bigint>();
    for (const balance of walletBalances) {
      const amount = balance._sum.amount ?? 0n;
      const signedAmount =
        balance.direction === LedgerEntryDirection.CREDIT ? amount : -amount;
      balancesByAccount.set(
        balance.ledgerAccountId,
        (balancesByAccount.get(balance.ledgerAccountId) ?? 0n) + signedAmount,
      );
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
        emailVerified: user.emailVerified,
        phoneNumber: user.phoneNumber,
        country: user.country,
        expectedSalaryDay: user.expectedSalaryDay,
        activeSplitRuleCount: user.splitRules.length,
        createdAt: user.createdAt,
        verification: {
          status: getAdminVerificationStatus(user.kycVerifications[0]?.status),
          method: user.kycVerifications[0]?.method ?? null,
          identifierLast4: user.kycVerifications[0]?.identifierLast4 ?? null,
          verifiedAt: user.kycVerifications[0]?.verifiedAt ?? null,
        },
        salaryAccountIdentityVerification: {
          status: getAdminVerificationStatus(
            user.salaryAccountIdentityVerifications[0]?.status,
          ),
          method: user.salaryAccountIdentityVerifications[0]?.method ?? null,
          identifierLast4:
            user.salaryAccountIdentityVerifications[0]?.identifierLast4 ?? null,
          verifiedAt:
            user.salaryAccountIdentityVerifications[0]?.verifiedAt ?? null,
        },
        salaryAccounts: user.salaryAccounts.map((account) => ({
          id: account.id,
          bankName: account.bankName,
          bankCode: account.bankCode,
          accountNumber: maskAccountNumber(account.accountNumber),
          provisioningStatus: account.provisioningStatus,
          createdAt: account.createdAt,
        })),
      },
      splitExecutions: user.splitExecutions.map((execution) => ({
        id: execution.id,
        reference: execution.reference,
        trigger: execution.trigger,
        status: execution.status,
        currency: execution.currency,
        sourceAmount: formatMinorUnits(execution.sourceAmount),
        createdAt: execution.createdAt,
        completedAt: execution.completedAt,
        allocations: execution.allocations.map((allocation) => ({
          id: allocation.id,
          destinationName: allocation.destinationName,
          destinationType: allocation.destinationType,
          status: allocation.status,
          requestedAmount: formatMinorUnits(allocation.requestedAmount),
          actualAmount:
            allocation.actualAmount === null
              ? null
              : formatMinorUnits(allocation.actualAmount),
          currency: execution.currency,
        })),
      })),
      wallets: user.wallets.map((wallet) => ({
        id: wallet.id,
        name: wallet.name,
        category: wallet.category,
        currency: wallet.currency,
        targetAmount: wallet.targetAmount?.toString() ?? null,
        balance: formatMinorUnits(
          wallet.ledgerAccount
            ? (balancesByAccount.get(wallet.ledgerAccount.id) ?? 0n)
            : 0n,
        ),
        createdAt: wallet.createdAt,
      })),
      beneficiaries: user.beneficiaries.map((beneficiary) => ({
        id: beneficiary.id,
        name: beneficiary.name,
        category: beneficiary.category,
        bankName: beneficiary.bankName,
        accountName: beneficiary.accountName,
        accountNumber: maskAccountNumber(beneficiary.accountNumber),
        createdAt: beneficiary.createdAt,
      })),
      salaryPayments: user.salaryPayments.map((payment) => ({
        id: payment.id,
        reference: payment.transactionReference,
        amountPaid: formatMinorUnits(payment.amountPaid),
        fee: formatMinorUnits(payment.fee),
        currency: payment.currency,
        mode: payment.mode,
        confirmedAt: payment.confirmedAt,
      })),
    };
  }

  async listUserTransactions(
    userId: string,
    query: AdminUserTransactionsQuery,
  ): Promise<AdminUserTransactionList> {
    const where = buildAdminUserTransactionWhere(userId, query);
    const skip = (query.page - 1) * query.limit;
    const [total, records] = await Promise.all([
      this.prisma.ledgerTransaction.count({ where }),
      this.prisma.ledgerTransaction.findMany({
        where,
        select: adminUserTransactionSelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: query.limit,
      }),
    ]);

    return {
      transactions: records.map(toAdminUserTransaction),
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async listSalaryPayments(
    query: AdminSalaryPaymentQuery,
  ): Promise<AdminSalaryPaymentList> {
    const search = query.search?.trim();
    const where: Prisma.SalaryPaymentWhereInput = {
      user: {
        is: {
          role: "CUSTOMER",
        },
      },
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.startDate || query.endDate
        ? {
            confirmedAt: {
              ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
              ...(query.endDate
                ? { lte: new Date(`${query.endDate}T23:59:59.999Z`) }
                : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              {
                transactionReference: { contains: search, mode: "insensitive" },
              },
              {
                providerTransactionId: {
                  contains: search,
                  mode: "insensitive",
                },
              },
              {
                user: {
                  is: { name: { contains: search, mode: "insensitive" } },
                },
              },
              {
                user: {
                  is: { email: { contains: search, mode: "insensitive" } },
                },
              },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [total, records] = await Promise.all([
      this.prisma.salaryPayment.count({ where }),
      this.prisma.salaryPayment.findMany({
        where,
        select: {
          id: true,
          userId: true,
          transactionReference: true,
          amountPaid: true,
          currency: true,
          confirmedAt: true,
          user: { select: { name: true } },
        },
        orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
        skip,
        take: query.limit,
      }),
    ]);
    return {
      payments: records.map((payment) => ({
        id: payment.id,
        userId: payment.userId,
        userName: payment.user.name,
        reference: payment.transactionReference,
        amountPaid: formatMinorUnits(payment.amountPaid),
        currency: payment.currency,
        confirmedAt: payment.confirmedAt,
      })),
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async findSplitExecution(
    userId: string,
    executionId: string,
  ): Promise<AdminSplitExecutionDetail | null> {
    const execution = await this.prisma.splitExecution.findFirst({
      where: {
        id: executionId,
        userId,
        user: { is: { role: "CUSTOMER" } },
      },
      include: {
        user: { select: { name: true } },
        allocations: {
          orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        },
      },
    });
    if (!execution) return null;
    return {
      id: execution.id,
      userId: execution.userId,
      userName: execution.user.name,
      reference: execution.reference,
      trigger: execution.trigger,
      status: execution.status,
      currency: execution.currency,
      sourceAmount: formatMinorUnits(execution.sourceAmount),
      availableAmount: formatMinorUnits(execution.availableAmount),
      remainingAmount: formatMinorUnits(execution.remainingAmount),
      createdAt: execution.createdAt,
      completedAt: execution.completedAt,
      allocations: execution.allocations.map((allocation) => ({
        id: allocation.id,
        destinationName: allocation.destinationName,
        destinationType: allocation.destinationType,
        ruleName: allocation.ruleName,
        priority: allocation.priority,
        allocationMethod: allocation.allocationMethod,
        allocationValue: allocation.allocationValue.toString(),
        requestedAmount: formatMinorUnits(allocation.requestedAmount),
        actualAmount:
          allocation.actualAmount === null
            ? null
            : formatMinorUnits(allocation.actualAmount),
        status: allocation.status,
        reason: allocation.skipReason ?? allocation.failureReason,
      })),
    };
  }

  async findAdminProfile(userId: string): Promise<AdminProfile | null> {
    const profile = await this.prisma.user.findFirst({
      where: { id: userId, role: "ADMIN" },
      select: { id: true, name: true, email: true, phoneNumber: true },
    });
    return profile;
  }

  async updateAdminProfile(
    userId: string,
    update: Partial<Pick<AdminProfile, "name" | "phoneNumber">>,
  ): Promise<AdminProfile | null> {
    const result = await this.prisma.user.updateMany({
      where: { id: userId, role: "ADMIN" },
      data: update,
    });
    if (result.count !== 1) return null;
    return this.findAdminProfile(userId);
  }
}
