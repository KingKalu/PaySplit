import { useQuery } from "@tanstack/react-query";
import { getSplitExecutions } from "../api/split-executions-api";
import { splitExecutionQueryKeys } from "./split-execution-query-keys";

export const useSplitExecutionsQuery = (
  enabled = true,
  page = 1,
  limit = 50,
) =>
  useQuery({
    queryKey: [...splitExecutionQueryKeys.history, page, limit],
    queryFn: () => getSplitExecutions(page, limit),
    enabled,
    retry: false,
  });
