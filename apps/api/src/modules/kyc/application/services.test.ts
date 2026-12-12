import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  IIdentityVerificationProvider,
  IdentityVerificationInput,
} from "../../../shared/domain/identity-verification-provider.js";
import type { KycRepository, KycVerification } from "../domain/interfaces.js";
import { KycService } from "./services.js";

const createVerification = (): KycVerification => ({
  id: "verification-id",
  userId: "user-id",
  method: "NIN",
  status: "PENDING",
  failureReason: null,
  provider: "dojah",
  providerReference: "dojah-reference",
  identifierLast4: "4321",
  verifiedAt: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
});

test("forwards the selfie for matching without persisting the image", async () => {
  let submittedInput: IdentityVerificationInput | undefined;
  let createdInput: Parameters<KycRepository["create"]>[0] | undefined;
  const repository = {
    async create(input: Parameters<KycRepository["create"]>[0]) {
      createdInput = input;
      return { ...createVerification(), ...input };
    },
    async findLatestByUserId() {
      return createVerification();
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity(input: IdentityVerificationInput) {
      submittedInput = input;
      return {
        status: "FAILED",
        failureReason: "The selfie did not match the NIN identity photo.",
        providerReference: "dojah-reference",
      };
    },
  } satisfies IIdentityVerificationProvider;

  const service = new KycService(provider, repository);
  const selfieImage = "base64-selfie";
  await service.submitIdentity("user-id", "NIN", "12345678901", selfieImage);

  assert.equal(submittedInput?.selfieImage, selfieImage);
  assert.equal(createdInput?.identifierLast4, "8901");
  assert.equal(
    createdInput?.failureReason,
    "The selfie did not match the NIN identity photo.",
  );
  assert.equal("selfieImage" in (createdInput ?? {}), false);
});

test("returns the latest verification for status retrieval", async () => {
  const verification = createVerification();
  const repository = {
    async create() {
      return verification;
    },
    async findLatestByUserId(userId: string) {
      assert.equal(userId, verification.userId);
      return verification;
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity() {
      return {
        status: "PENDING",
        failureReason: null,
        providerReference: "dojah-reference",
      };
    },
  } satisfies IIdentityVerificationProvider;

  const service = new KycService(provider, repository);

  assert.equal(
    await service.getLatestStatus(verification.userId),
    verification,
  );
});
