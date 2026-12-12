import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  IIdentityVerificationProvider,
  IdentityVerificationWebhookEvent,
} from "../../../shared/domain/identity-verification-provider.js";
import type { KycRepository, KycVerification } from "../domain/interfaces.js";
import { KycService } from "./services.js";

const createVerification = (): KycVerification => ({
  id: "verification-id",
  userId: "user-id",
  method: "NIN",
  status: "PENDING",
  provider: "dojah",
  providerReference: "dojah-reference",
  identifierLast4: "4321",
  verifiedAt: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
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
    async updateStatusByProviderReference() {
      return true;
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity() {
      return { status: "PENDING", providerReference: "dojah-reference" };
    },
    parseWebhook() {
      throw new Error("Not used in this test");
    },
  } satisfies IIdentityVerificationProvider;

  const service = new KycService(provider, repository);

  assert.equal(
    await service.getLatestStatus(verification.userId),
    verification,
  );
});

test("applies authenticated provider events using provider and reference", async () => {
  const event: IdentityVerificationWebhookEvent = {
    providerReference: "dojah-reference",
    method: "NIN",
    status: "VERIFIED",
  };
  let updatedInput:
    | {
        provider: string;
        providerReference: string;
        method?: "BVN" | "NIN";
        status: "PENDING" | "VERIFIED" | "FAILED";
      }
    | undefined;
  const repository = {
    async create() {
      return createVerification();
    },
    async findLatestByUserId() {
      return createVerification();
    },
    async updateStatusByProviderReference(
      input: NonNullable<typeof updatedInput>,
    ) {
      updatedInput = input;
      return true;
    },
  } satisfies KycRepository;
  const provider = {
    name: "dojah",
    async verifyIdentity() {
      return { status: "PENDING", providerReference: "dojah-reference" };
    },
    parseWebhook(): IdentityVerificationWebhookEvent {
      return event;
    },
  } satisfies IIdentityVerificationProvider;

  const service = new KycService(provider, repository);
  const matched = await service.processWebhook(
    Buffer.from("{}"),
    "verified-signature",
  );

  assert.equal(matched, true);
  assert.deepEqual(updatedInput, { provider: "dojah", ...event });
});
