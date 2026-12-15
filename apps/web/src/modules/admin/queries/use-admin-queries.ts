import { useQuery } from "@tanstack/react-query";
import {
  getAdminOverview,
  getAdminUserDetails,
  getAdminUserTransactions,
  getAdminUsers,
  type AdminUserTransactionsQuery,
  type AdminUsersQuery,
} from "../api/admin-api";
import { adminQueryKeys } from "./admin-query-keys";

export const useAdminOverviewQuery = () =>
  useQuery({
    queryKey: adminQueryKeys.overview,
    queryFn: getAdminOverview,
    retry: false,
  });

export const useAdminUsersQuery = (query: AdminUsersQuery) =>
  useQuery({
    queryKey: adminQueryKeys.users(query),
    queryFn: () => getAdminUsers(query),
    retry: false,
  });

export const useAdminUserDetailsQuery = (userId: string) =>
  useQuery({
    queryKey: adminQueryKeys.user(userId),
    queryFn: () => getAdminUserDetails(userId),
    enabled: Boolean(userId),
    retry: false,
  });

export const useAdminUserTransactionsQuery = (
  userId: string,
  query: AdminUserTransactionsQuery,
) =>
  useQuery({
    queryKey: adminQueryKeys.userTransactions(userId, query),
    queryFn: () => getAdminUserTransactions(userId, query),
    enabled: Boolean(userId),
    retry: false,
  });
