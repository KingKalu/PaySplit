import { useQuery } from "@tanstack/react-query";
import { getSplitRules } from "../api/split-rules-api";
import { splitRuleQueryKeys } from "./split-rule-query-keys";

export const useSplitRulesQuery = (enabled = true) =>
  useQuery({
    queryKey: splitRuleQueryKeys.list,
    queryFn: getSplitRules,
    enabled,
    retry: false,
  });
