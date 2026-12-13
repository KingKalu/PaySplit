import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  IIdentityVerificationProvider,
  IdentityVerificationInput,
} from "../../../shared/domain/identity-verification-provider.js";
import { createKycIdentifierFingerprint } from "../../../shared/infrastructure/kyc-identifier-fingerprint.js";
import type { KycRepository, KycVerification } from "../domain/interfaces.js";
import { KycService } from "./services.js";

const fingerprintSecret = "test-kyc-identifier-hmac-secret-with-32-chars";

const createVerification = (): KycVerification => ({
  id: "verification-id",
  userId: "user-id",
  method: "NIN",
  status: "PENDING",
  failureReason: null,
  provider: "dojah",
  providerReference: "dojah-reference",
  identifierLast4: "4321",
  identifierFingerprint: null,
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

  const service = new KycService(provider, repository, fingerprintSecret);
  const selfieImage = "base64-selfie";
  await service.submitIdentity("user-id", {
    method: "NIN",
    identifier: "12345678901",
    selfieImage,
  });

  assert.equal(submittedInput?.selfieImage, selfieImage);
  assert.equal(createdInput?.identifierLast4, "8901");
  assert.equal(
    createdInput?.failureReason,
    "The selfie did not match the NIN identity photo.",
  );
  assert.equal(createdInput?.identifierFingerprint, null);
  assert.equal("selfieImage" in (createdInput ?? {}), false);
});

test("stores a keyed fingerprint for verified KYC without storing the identifier", async () => {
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
    async verifyIdentity() {
      return {
        status: "VERIFIED",
        failureReason: null,
        providerReference: "dojah-reference",
      };
    },
  } satisfies IIdentityVerificationProvider;

  const service = new KycService(provider, repository, fingerprintSecret);
  const identifier = "12345678901";
  await service.submitIdentity("user-id", {
    method: "NIN",
    identifier,
    selfieImage: "base64-selfie",
  });

  assert.equal(
    createdInput?.identifierFingerprint,
    createKycIdentifierFingerprint("NIN", identifier, fingerprintSecret),
  );
  assert.equal(
    createdInput?.identifierFingerprint?.includes(identifier),
    false,
  );
});

test("stores only a fingerprint for a verified international document", async () => {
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
    async verifyIdentity() {
      return {
        status: "VERIFIED",
        failureReason: null,
        providerReference: "dojah-reference",
        verifiedIdentifier: "P1234567",
      };
    },
  } satisfies IIdentityVerificationProvider;

  const service = new KycService(provider, repository, fingerprintSecret);
  await service.submitIdentity("user-id", {
    method: "PASSPORT",
    documentImage: "base64-document",
    selfieImage: "base64-selfie",
  });

  assert.equal(createdInput?.method, "PASSPORT");
  assert.equal(createdInput?.identifierLast4, "4567");
  assert.equal(
    createdInput?.identifierFingerprint,
    createKycIdentifierFingerprint(
      "PASSPORT",
      "P1234567",
      fingerprintSecret,
    ),
  );
  assert.equal("documentImage" in (createdInput ?? {}), false);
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

  const service = new KycService(provider, repository, fingerprintSecret);

  assert.equal(
    await service.getLatestStatus(verification.userId),
    verification,
  );
});
