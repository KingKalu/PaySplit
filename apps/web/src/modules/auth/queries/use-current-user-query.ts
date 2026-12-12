import { useQuery } from "@tanstack/react-query";
import { getCurrentUser } from "../api/auth-api";
import { authQueryKeys } from "./auth-query-keys";

export const useCurrentUserQuery = () =>
  useQuery({
    queryKey: authQueryKeys.currentUser,
    queryFn: getCurrentUser,
    retry: false,
  });
