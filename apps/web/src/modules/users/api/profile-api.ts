import { apiClient } from "../../../lib/api/client";

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  phoneNumber: string | null;
  country: string | null;
  expectedSalaryDay: number | null;
  salaryEmployer: string | null;
  monthlySalaryAmount: string | null;
  nextExpectedSalaryDate: string | null;
  createdAt: string;
};

export type UpdateProfileInput = {
  name?: string;
  country?: string;
  phoneNumber?: string | null;
  expectedSalaryDay?: number | null;
  salaryEmployer?: string | null;
  monthlySalaryAmount?: string | null;
  image?: string | null;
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
