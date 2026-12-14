export const splitExecutionQueryKeys = {
  all: ["split-executions"] as const,
  history: ["split-executions", "history"] as const,
  detail: (id: string) => ["split-executions", "detail", id] as const,
};
