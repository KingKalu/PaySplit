import { useQuery } from "@tanstack/react-query";
import {
  getDashboardSummary,
  type DashboardPeriod,
} from "../api/dashboard-api";
import { dashboardQueryKeys } from "./dashboard-query-keys";

export const useDashboardSummaryQuery = (
  enabled: boolean,
  period: DashboardPeriod,
) =>
  useQuery({
    queryKey: dashboardQueryKeys.summary(period),
    queryFn: () => getDashboardSummary(period),
    enabled,
    retry: false,
  });
