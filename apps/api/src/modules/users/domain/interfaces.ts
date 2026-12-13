export type UserProfileRecord = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string | null;
  image: string | null;
  country: string | null;
  expectedSalaryDay: number | null;
  salaryEmployer: string | null;
  monthlySalaryAmount: string | null;
  bio: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type UserProfile = UserProfileRecord & {
  nextExpectedSalaryDate: string | null;
};

export type UserProfileUpdate = Partial<
  Pick<
    UserProfileRecord,
    | "name"
    | "phoneNumber"
    | "image"
    | "country"
    | "expectedSalaryDay"
    | "salaryEmployer"
    | "monthlySalaryAmount"
    | "bio"
  >
>;

export interface UserProfileRepository {
  findByUserId(userId: string): Promise<UserProfileRecord | null>;
  updateByUserId(
    userId: string,
    update: UserProfileUpdate,
  ): Promise<UserProfileRecord>;
}
