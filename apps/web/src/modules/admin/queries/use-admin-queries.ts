import { useQuery } from "@tanstack/react-query";
import {
  getAdminOverview,
  getAdminUserDetails,
  getAdminUsers,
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
