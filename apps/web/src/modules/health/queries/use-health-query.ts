import { useQuery } from "@tanstack/react-query";
import { getHealth } from "../api/health-api";

export const useHealthQuery = () =>
  useQuery({
    queryKey: ["health"],
    queryFn: getHealth,
  });
