import {
  LedgerEntryDirection,
  LedgerTransactionStatus,
  Prisma,
  PrismaClient,
} from "../../../generated/prisma/client.js";
import { formatMinorUnits } from "../../../shared/domain/minor-units.js";
import type {
  AdminOverview,
  AdminRepository,
  AdminUserDetails,
  AdminUserList,
  AdminUsersQuery,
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

const adminUserDetailSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  phoneNumber: true,
  country: true,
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
  transactions: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: {
      id: true,
      reference: true,
      type: true,
      status: true,
      description: true,
      currency: true,
      createdAt: true,
      postedAt: true,
      beneficiary: { select: { name: true } },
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
              wallet: { select: { name: true } },
              salaryAccount: { select: { bankName: true } },
            },
          },
        },
      },
    },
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
        take: 5,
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
          user: { select: { name: true } },
        },
        orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
        take: 5,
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
    const records = ids.length
      ? await this.prisma.user.findMany({
          where: { id: { in: ids } },
          select: userSummarySelect,
        })
      : [];
    const byId = new Map(records.map((user) => [user.id, user]));
    const users = ids.flatMap((id) => {
      const user = byId.get(id);
      return user ? [toUserSummary(user)] : [];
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
        emailVerified: user.emailVerified,
        phoneNumber: user.phoneNumber,
        country: user.country,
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
      transactions: user.transactions.map((transaction) => {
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

        return {
          id: transaction.id,
          reference: transaction.reference,
          type: transaction.type,
          status: transaction.status,
          description: transaction.description,
          destination,
          currency: transaction.currency,
          amount: amount > 0n ? formatMinorUnits(amount) : null,
          createdAt: transaction.createdAt,
          postedAt: transaction.postedAt,
        };
      }),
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
