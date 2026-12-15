import type { DashboardPeriod } from "../api/dashboard-api";

export const dashboardQueryKeys = {
  summary: (period: DashboardPeriod) =>
    ["dashboard", "summary", period] as const,
};
