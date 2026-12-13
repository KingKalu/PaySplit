import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  updateProfile,
  type UpdateProfileInput,
} from "../api/profile-api";
import { profileQueryKeys } from "../queries/profile-query-keys";

export const useUpdateProfileMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateProfileInput) => updateProfile(input),
    onSuccess: (profile) =>
      queryClient.setQueryData(profileQueryKeys.current, profile),
  });
};
