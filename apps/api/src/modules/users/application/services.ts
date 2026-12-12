import type {
  UserProfile,
  UserProfileRepository,
  UserProfileUpdate,
} from "../domain/interfaces.js";

export class UserProfileService {
  constructor(private readonly repository: UserProfileRepository) {}

  getProfile(userId: string): Promise<UserProfile | null> {
    return this.repository.findByUserId(userId);
  }

  updateProfile(
    userId: string,
    update: UserProfileUpdate,
  ): Promise<UserProfile> {
    return this.repository.updateByUserId(userId, update);
  }
}
