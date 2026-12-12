import { apiClient } from "../../../lib/api/client";

export type HealthResponse = {
  status: "ok";
};

export const getHealth = async (): Promise<HealthResponse> => {
  const { data } = await apiClient.get<HealthResponse>("/health");
  return data;
};
