import { apiClient } from "../../../lib/api/client";

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string | null;
  country: string | null;
  expectedSalaryDay: number | null;
  salaryEmployer: string | null;
  monthlySalaryAmount: string | null;
  nextExpectedSalaryDate: string | null;
};

export type UpdateProfileInput = {
  name?: string;
  country?: string;
  phoneNumber?: string | null;
  expectedSalaryDay?: number;
  salaryEmployer?: string;
  monthlySalaryAmount?: string;
};

type UserProfileResponse = {
  user: UserProfile;
};

export const getProfile = async (): Promise<UserProfile> => {
  const { data } = await apiClient.get<UserProfileResponse>("/users/me");
  return data.user;
};

export const updateProfile = async (
  input: UpdateProfileInput,
): Promise<UserProfile> => {
  const { data } = await apiClient.patch<UserProfileResponse>(
    "/users/me",
    input,
  );
  return data.user;
};
