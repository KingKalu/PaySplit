import { useQuery } from "@tanstack/react-query";
import { getProfile } from "../api/profile-api";
import { profileQueryKeys } from "./profile-query-keys";

export const useProfileQuery = (enabled = true) =>
  useQuery({
    queryKey: profileQueryKeys.current,
    queryFn: getProfile,
    enabled,
    retry: false,
  });
