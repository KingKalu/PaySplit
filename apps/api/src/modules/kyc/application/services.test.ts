import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  IIdentityVerificationProvider,
  IdentityVerificationInput,
} from "../../../shared/domain/identity-verification-provider.js";
import { PaymentProviderError } from "../../../shared/domain/payment-provider.js";
import { createKycIdentifierFingerprint } from "../../../shared/infrastructure/kyc-identifier-fingerprint.js";
import { HttpError } from "../../../core/http/error-handler.js";
import type { KycRepository, KycVerification } from "../domain/interfaces.js";
import { KycService } from "./services.js";

const fingerprintSecret = "test-kyc-identifier-hmac-secret-with-32-chars";
type ProvisioningUser = { id: string; email: string; name: string };
const user = {
  id: "user-id",
  email: "user@example.com",
  name: "Test User",
  emailVerified: true,
};

const createSalaryAccountProvisioner = (
  provisionForUser: (
    user: ProvisioningUser,
    method: "BVN" | "NIN",
    identifier: string,
  ) => Promise<{
    accounts: Array<{
      provisioningStatus: "PENDING" | "ACTIVE" | "FAILED" | "DEALLOCATED";
    }>;
  }> = async () => ({ accounts: [{ provisioningStatus: "ACTIVE" }] }),
) => ({ provisionForUser, provisionForVerifiedIdentity: provisionForUser });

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
    async createSalaryAccountIdentityVerification(
      input: Parameters<
        KycRepository["createSalaryAccountIdentityVerification"]
      >[0],
    ) {
      return { ...createVerification(), ...input };
    },
    async findLatestByUserId() {
      return createVerification();
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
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

  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    createSalaryAccountProvisioner(),
  );
  const selfieImage = "base64-selfie";
  await service.submitIdentity(user, {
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
    async createSalaryAccountIdentityVerification(
      input: Parameters<
        KycRepository["createSalaryAccountIdentityVerification"]
      >[0],
    ) {
      return { ...createVerification(), ...input };
    },
    async findLatestByUserId() {
      return createVerification();
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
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

  let provisionedIdentifier: string | undefined;
  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    createSalaryAccountProvisioner(
      async (_user, method, submittedIdentifier) => {
        assert.equal(method, "NIN");
        provisionedIdentifier = submittedIdentifier;
        return { accounts: [{ provisioningStatus: "ACTIVE" }] };
      },
    ),
  );
  const identifier = "12345678901";
  const submission = await service.submitIdentity(user, {
    method: "NIN",
    identifier,
    selfieImage: "base64-selfie",
  });

  assert.equal(submission.salaryAccountProvisioningStatus, "ACTIVE");
  assert.equal(provisionedIdentifier, identifier);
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
    async createSalaryAccountIdentityVerification(
      input: Parameters<
        KycRepository["createSalaryAccountIdentityVerification"]
      >[0],
    ) {
      return { ...createVerification(), ...input };
    },
    async findLatestByUserId() {
      return createVerification();
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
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

  let provisionerCalled = false;
  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    createSalaryAccountProvisioner(async () => {
      provisionerCalled = true;
      return { accounts: [{ provisioningStatus: "ACTIVE" }] };
    }),
  );
  const submission = await service.submitIdentity(user, {
    method: "PASSPORT",
    documentImage: "base64-document",
    selfieImage: "base64-selfie",
  });

  assert.equal(submission.salaryAccountProvisioningStatus, "BVN_NIN_REQUIRED");
  assert.equal(provisionerCalled, false);
  assert.equal(createdInput?.method, "PASSPORT");
  assert.equal(createdInput?.identifierLast4, "4567");
  assert.equal(
    createdInput?.identifierFingerprint,
    createKycIdentifierFingerprint("PASSPORT", "P1234567", fingerprintSecret),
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
    async createSalaryAccountIdentityVerification() {
      return verification;
    },
    async findLatestByUserId(userId: string) {
      assert.equal(userId, verification.userId);
      return verification;
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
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

  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    createSalaryAccountProvisioner(),
  );

  assert.equal(
    await service.getLatestStatus(verification.userId),
    verification,
  );
});

test("does not provision salary accounts before email verification", async () => {
  const repository = {
    async create(input: Parameters<KycRepository["create"]>[0]) {
      return { ...createVerification(), ...input, status: "VERIFIED" as const };
    },
    async createSalaryAccountIdentityVerification(
      input: Parameters<
        KycRepository["createSalaryAccountIdentityVerification"]
      >[0],
    ) {
      return { ...createVerification(), ...input };
    },
    async findLatestByUserId() {
      return createVerification();
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity() {
      return {
        status: "VERIFIED" as const,
        failureReason: null,
        providerReference: "dojah-reference",
      };
    },
  } satisfies IIdentityVerificationProvider;
  let provisionerCalled = false;
  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    createSalaryAccountProvisioner(async () => {
      provisionerCalled = true;
      return { accounts: [{ provisioningStatus: "ACTIVE" }] };
    }),
  );

  const result = await service.submitIdentity(
    { ...user, emailVerified: false },
    {
      method: "NIN",
      identifier: "12345678901",
      selfieImage: "base64-selfie",
    },
  );

  assert.equal(
    result.salaryAccountProvisioningStatus,
    "EMAIL_VERIFICATION_REQUIRED",
  );
  assert.equal(provisionerCalled, false);
});

test("keeps approved KYC when salary-account provisioning fails", async () => {
  const repository = {
    async create(input: Parameters<KycRepository["create"]>[0]) {
      return { ...createVerification(), ...input, status: "VERIFIED" as const };
    },
    async createSalaryAccountIdentityVerification(
      input: Parameters<
        KycRepository["createSalaryAccountIdentityVerification"]
      >[0],
    ) {
      return { ...createVerification(), ...input };
    },
    async findLatestByUserId() {
      return createVerification();
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity() {
      return {
        status: "VERIFIED" as const,
        failureReason: null,
        providerReference: "dojah-reference",
      };
    },
  } satisfies IIdentityVerificationProvider;
  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    createSalaryAccountProvisioner(async () => {
      throw new PaymentProviderError("Provider unavailable", "unavailable");
    }),
  );

  const result = await service.submitIdentity(user, {
    method: "NIN",
    identifier: "12345678901",
    selfieImage: "base64-selfie",
  });

  assert.equal(result.verification.status, "VERIFIED");
  assert.equal(result.salaryAccountProvisioningStatus, "FAILED");
  assert.equal(result.provisioningProviderError?.providerCode, "unavailable");
});

test("verifies supplementary BVN/NIN separately before provisioning", async () => {
  const identifier = "12345678901";
  const primaryVerification: KycVerification = {
    ...createVerification(),
    method: "PASSPORT",
    status: "VERIFIED",
    identifierFingerprint: createKycIdentifierFingerprint(
      "PASSPORT",
      "P1234567",
      fingerprintSecret,
    ),
  };
  let savedSupplementary:
    | Parameters<KycRepository["createSalaryAccountIdentityVerification"]>[0]
    | undefined;
  let receivedProviderInput: IdentityVerificationInput | undefined;
  let provisionedIdentity:
    | {
        method: "BVN" | "NIN";
        identifier: string;
      }
    | undefined;
  const repository = {
    async create() {
      throw new Error("primary KYC must not be changed");
    },
    async createSalaryAccountIdentityVerification(
      input: NonNullable<typeof savedSupplementary>,
    ) {
      savedSupplementary = input;
      return {
        ...createVerification(),
        ...input,
        id: "supplementary-verification",
      };
    },
    async findLatestByUserId() {
      return primaryVerification;
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity(input: IdentityVerificationInput) {
      receivedProviderInput = input;
      return {
        status: "VERIFIED" as const,
        failureReason: null,
        providerReference: "dojah-supplementary-reference",
      };
    },
  } satisfies IIdentityVerificationProvider;
  const provisioner = {
    async provisionForUser() {
      throw new Error("primary identity provisioning path must not be used");
    },
    async provisionForVerifiedIdentity(
      _accountUser: ProvisioningUser,
      method: "BVN" | "NIN",
      provisionedIdentifier: string,
      verification: KycVerification,
    ) {
      assert.equal(verification.status, "VERIFIED");
      provisionedIdentity = { method, identifier: provisionedIdentifier };
      return { accounts: [{ provisioningStatus: "ACTIVE" as const }] };
    },
  };
  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    provisioner,
  );
  const selfieImage = "base64-selfie";
  const result = await service.submitSalaryAccountIdentity(user, {
    method: "NIN",
    identifier,
    selfieImage,
  });

  assert.equal(receivedProviderInput?.selfieImage, selfieImage);
  assert.equal(provisionedIdentity?.method, "NIN");
  assert.equal(provisionedIdentity?.identifier, identifier);
  assert.equal(result.salaryAccountProvisioningStatus, "ACTIVE");
  assert.equal(result.verification.method, "NIN");
  assert.equal(
    savedSupplementary?.identifierFingerprint,
    createKycIdentifierFingerprint("NIN", identifier, fingerprintSecret),
  );
  assert.equal(JSON.stringify(savedSupplementary).includes(identifier), false);
  assert.equal(primaryVerification.method, "PASSPORT");
  assert.equal(primaryVerification.status, "VERIFIED");
});

test("does not provision when supplementary identity verification fails", async () => {
  const repository = {
    async create() {
      throw new Error("not used");
    },
    async createSalaryAccountIdentityVerification(
      input: Parameters<
        KycRepository["createSalaryAccountIdentityVerification"]
      >[0],
    ) {
      return { ...createVerification(), ...input };
    },
    async findLatestByUserId() {
      return {
        ...createVerification(),
        method: "DRIVING_LICENSE" as const,
        status: "VERIFIED" as const,
      };
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity() {
      return {
        status: "FAILED" as const,
        failureReason: "No matching NIN record was found.",
        providerReference: "dojah-reference",
      };
    },
  } satisfies IIdentityVerificationProvider;
  let provisionerCalled = false;
  const provisioner = {
    async provisionForUser() {
      return { accounts: [] };
    },
    async provisionForVerifiedIdentity() {
      provisionerCalled = true;
      return { accounts: [] };
    },
  };
  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    provisioner,
  );

  const result = await service.submitSalaryAccountIdentity(user, {
    method: "NIN",
    identifier: "12345678901",
    selfieImage: "base64-selfie",
  });

  assert.equal(result.verification.status, "FAILED");
  assert.equal(result.salaryAccountProvisioningStatus, "NOT_STARTED");
  assert.equal(provisionerCalled, false);
});

test("requires email verification before supplementary identity checks", async () => {
  const repository = {
    async create() {
      throw new Error("not used");
    },
    async createSalaryAccountIdentityVerification() {
      throw new Error("not used");
    },
    async findLatestByUserId() {
      return {
        ...createVerification(),
        method: "PASSPORT" as const,
        status: "VERIFIED" as const,
      };
    },
    async findLatestSalaryAccountIdentityVerificationByUserId() {
      return null;
    },
  } satisfies KycRepository;
  let providerCalled = false;
  const provider = {
    name: "dojah",
    async verifyIdentity() {
      providerCalled = true;
      throw new Error("should not be called");
    },
  } satisfies IIdentityVerificationProvider;
  const service = new KycService(
    provider,
    repository,
    fingerprintSecret,
    createSalaryAccountProvisioner(),
  );

  await assert.rejects(
    service.submitSalaryAccountIdentity(
      { ...user, emailVerified: false },
      {
        method: "NIN",
        identifier: "12345678901",
        selfieImage: "base64-selfie",
      },
    ),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 403 &&
      error.message.includes("Verify your email"),
  );
  assert.equal(providerCalled, false);
});
