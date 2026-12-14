export const beneficiaryQueryKeys = {
  all: ["beneficiaries"] as const,
  list: ["beneficiaries", "list"] as const,
  detail: (beneficiaryId: string) =>
    ["beneficiaries", "detail", beneficiaryId] as const,
  banks: ["beneficiaries", "banks"] as const,
};
