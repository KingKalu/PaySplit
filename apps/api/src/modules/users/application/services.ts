import type {
  UserProfile,
  UserProfileRecord,
  UserProfileRepository,
  UserProfileUpdate,
} from "../domain/interfaces.js";
import { getNextExpectedSalaryDate } from "../../../shared/domain/expected-salary-date.js";

export class UserProfileService {
  constructor(
    private readonly repository: UserProfileRepository,
    private readonly today: () => Date = () => new Date(),
  ) {}

  async getProfile(userId: string): Promise<UserProfile | null> {
    const profile = await this.repository.findByUserId(userId);
    return profile ? this.withNextExpectedSalaryDate(profile) : null;
  }

  async updateProfile(
    userId: string,
    update: UserProfileUpdate,
  ): Promise<UserProfile> {
    const profile = await this.repository.updateByUserId(userId, update);
    return this.withNextExpectedSalaryDate(profile);
  }

  private withNextExpectedSalaryDate(profile: UserProfileRecord): UserProfile {
    return {
      ...profile,
      nextExpectedSalaryDate: getNextExpectedSalaryDate(
        profile.expectedSalaryDay,
        this.today(),
      ),
    };
  }
}
