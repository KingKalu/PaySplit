import type {
  AdminUserTransactionsQuery,
  AdminUsersQuery,
} from "../api/admin-api";

export const adminQueryKeys = {
  all: ["admin"] as const,
  overview: ["admin", "overview"] as const,
  users: (query: AdminUsersQuery) => ["admin", "users", query] as const,
  user: (userId: string) => ["admin", "user", userId] as const,
  userTransactions: (userId: string, query: AdminUserTransactionsQuery) =>
    ["admin", "user", userId, "transactions", query] as const,
};
