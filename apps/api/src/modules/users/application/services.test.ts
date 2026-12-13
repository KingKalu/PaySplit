import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  UserProfileRecord,
  UserProfileRepository,
} from "../domain/interfaces.js";
import { UserProfileService } from "./services.js";

const profile: UserProfileRecord = {
  id: "user-1",
  name: "Test User",
  email: "user@example.com",
  emailVerified: true,
  phoneNumber: null,
  image: null,
  country: "NG",
  expectedSalaryDay: 28,
  salaryEmployer: null,
  monthlySalaryAmount: null,
  bio: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const createRepository = (
  current: UserProfileRecord | null,
): UserProfileRepository => ({
  async findByUserId() {
    return current;
  },
  async updateByUserId(_userId, update) {
    if (!current) {
      throw new Error("Profile is unavailable");
    }
    return { ...current, ...update };
  },
});

test("adds the calculated next expected salary date to the profile", async () => {
  const service = new UserProfileService(
    createRepository(profile),
    () => new Date("2026-02-01T12:00:00.000Z"),
  );

  const result = await service.getProfile(profile.id);
  assert.equal(result?.expectedSalaryDay, 28);
  assert.equal(result?.nextExpectedSalaryDate, "2026-02-28");
});

test("recalculates the date after the user updates their expected day", async () => {
  const service = new UserProfileService(
    createRepository(profile),
    () => new Date("2026-01-15T12:00:00.000Z"),
  );

  const result = await service.updateProfile(profile.id, {
    expectedSalaryDay: 31,
  });
  assert.equal(result.expectedSalaryDay, 31);
  assert.equal(result.nextExpectedSalaryDate, "2026-01-31");
});

test("returns null for profiles that have not set an expected salary day", async () => {
  const service = new UserProfileService(
    createRepository({ ...profile, expectedSalaryDay: null }),
    () => new Date("2026-01-15T12:00:00.000Z"),
  );

  const result = await service.getProfile(profile.id);
  assert.equal(result?.nextExpectedSalaryDate, null);
});
