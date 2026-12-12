export type UserProfile = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string | null;
  image: string | null;
  country: string | null;
  bio: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type UserProfileUpdate = Partial<
  Pick<UserProfile, "name" | "phoneNumber" | "image" | "country" | "bio">
>;

export interface UserProfileRepository {
  findByUserId(userId: string): Promise<UserProfile | null>;
  updateByUserId(
    userId: string,
    update: UserProfileUpdate,
  ): Promise<UserProfile>;
}
