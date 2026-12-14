import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../../../core/http/error-handler.js";
import { PaymentProviderError } from "../../../shared/domain/payment-provider.js";
import type {
  KycRepository,
  KycVerification,
} from "../../kyc/domain/interfaces.js";
import { createKycIdentifierFingerprint } from "../../../shared/infrastructure/kyc-identifier-fingerprint.js";
import type { PaymentProvider } from "../../../shared/domain/payment-provider.js";
import type {
  CreateSalaryAccountWebhookEvent,
  SalaryAccount,
  SalaryAccountRepository,
} from "../domain/interfaces.js";
import { SalaryAccountService } from "./services.js";

const user = {
  id: "user-1",
  email: "user@example.com",
  name: "Test User",
};
const identifier = "12345678901";
const fingerprintSecret = "test-kyc-identifier-hmac-secret-with-32-chars";

const createKycVerification = (
  overrides: Partial<KycVerification> = {},
): KycVerification => ({
  id: "kyc-1",
  userId: user.id,
  method: "BVN",
  status: "VERIFIED",
  failureReason: null,
  provider: "dojah",
  providerReference: "dojah-1",
  identifierLast4: identifier.slice(-4),
  identifierFingerprint: createKycIdentifierFingerprint(
    "BVN",
    identifier,
    fingerprintSecret,
  ),
  verifiedAt: new Date("2026-01-01T00:00:00.000Z"),
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  ...overrides,
});

const createSalaryAccount = (
  overrides: Partial<SalaryAccount> = {},
): SalaryAccount => ({
  id: "salary-account-1",
  userId: user.id,
  provider: "hepaid",
  providerReference: "salary-reference",
  providerAccountId: "provider-account-1",
  bankCode: "50515",
  bankName: "Test Bank",
  accountNumber: "1234567890",
  provisioningStatus: "ACTIVE",
  failureReason: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  ...overrides,
});

const createProvider = (
  onProvision: PaymentProvider["provisionVirtualAccount"],
): PaymentProvider => ({
  name: "hepaid",
  provisionVirtualAccount: onProvision,
  async createPayment() {
    throw new Error("not used");
  },
  async verifyPayment() {
    throw new Error("not used");
  },
  async listSupportedBanks() {
    return [];
  },
  async resolveBankAccount() {
    throw new Error("not used");
  },
  async createBankTransfer() {
    throw new Error("not used");
  },
  async getBankTransfer() {
    throw new Error("not used");
  },
});

const createKycRepository = (
  latest: KycVerification | null,
  supplementary: KycVerification | null = null,
): KycRepository => ({
  async create() {
    throw new Error("not used");
  },
  async createSalaryAccountIdentityVerification() {
    throw new Error("not used");
  },
  async findLatestByUserId() {
    return latest;
  },
  async findLatestSalaryAccountIdentityVerificationByUserId() {
    return supplementary;
  },
});

test("provisions all provider bank accounts for an eligible user", async () => {
  let submittedIdentity: string | undefined;
  let providerCalls = 0;
  const storedAccount = createSalaryAccount();
  const provider = createProvider(async (input) => {
    providerCalls += 1;
    submittedIdentity = input.identity.number;
    assert.equal(input.identity.type, "BVN");
    assert.equal(input.customer.externalId, user.id);
    assert.equal(input.reference.startsWith("salary-user-1-"), true);
    assert.equal(
      input.idempotencyKey,
      `salary-provision-${user.id}-${createKycIdentifierFingerprint(
        "BVN",
        identifier,
        fingerprintSecret,
      )}`,
    );
    if (providerCalls <= 3) {
      throw new PaymentProviderError(
        "HePaid returned HTTP 503 (temporarily_unavailable)",
        "temporarily_unavailable",
      );
    }
    return {
      providerAccountId: "provider-account-1",
      reference: "salary-reference",
      status: "ACTIVE",
      failureReason: null,
      accounts: [
        {
          bankCode: "50515",
          bankName: "Test Bank",
          accountNumber: "1234567890",
        },
        {
          bankCode: "99999",
          bankName: "Second Test Bank",
          accountNumber: "9876543210",
        },
      ],
    };
  });
  let saved: SalaryAccount[] = [];
  const salaryAccountRepository: SalaryAccountRepository = {
    async findByUserId() {
      return saved;
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany(accounts) {
      saved = accounts.map((account, index) => ({
        ...account,
        id: `salary-account-${index + 1}`,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      }));
      return saved;
    },
    async confirmIncomingPayment() {
      return false;
    },
    async findPaymentsByUserId() {
      return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
    },
  };
  const service = new SalaryAccountService(
    provider,
    salaryAccountRepository,
    createKycRepository(createKycVerification()),
    fingerprintSecret,
  );

  const result = await service.provisionForUser(user, "BVN", identifier);
  assert.equal(result.created, true);
  assert.equal(result.accounts.length, 2);
  assert.equal(result.accounts[0].bankName, "Test Bank");
  assert.equal(result.accounts[1].bankName, "Second Test Bank");
  assert.equal(submittedIdentity, identifier);
  assert.equal(providerCalls, 4);
  assert.equal(JSON.stringify(saved).includes(identifier), false);
});

test("does not retry idempotency conflicts", async () => {
  let providerCalls = 0;
  const service = new SalaryAccountService(
    createProvider(async () => {
      providerCalls += 1;
      throw new PaymentProviderError(
        "HePaid returned HTTP 422 (idempotency_key_reused)",
        "idempotency_key_reused",
      );
    }),
    {
      async findByUserId() {
        return [];
      },
      async findByUserIdWithBalances() {
        return [];
      },
      async createMany() {
        return [];
      },
      async confirmIncomingPayment() {
        return false;
      },
      async findPaymentsByUserId() {
        return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
      },
    },
    createKycRepository(createKycVerification()),
    fingerprintSecret,
  );

  await assert.rejects(
    service.provisionForUser(user, "BVN", identifier),
    (error: unknown) =>
      error instanceof PaymentProviderError &&
      error.providerCode === "idempotency_key_reused",
  );
  assert.equal(providerCalls, 1);
});

test("retries provider-declared failures three times before returning failed status", async () => {
  let providerCalls = 0;
  const idempotencyKeys: string[] = [];
  const service = new SalaryAccountService(
    createProvider(async (input) => {
      providerCalls += 1;
      idempotencyKeys.push(input.idempotencyKey);
      return {
        providerAccountId: `provider-account-${providerCalls}`,
        reference: input.reference,
        status: "FAILED",
        failureReason: "Temporary provider failure",
        accounts: [
          {
            bankCode: "50515",
            bankName: "Test Bank",
            accountNumber: "1234567890",
          },
        ],
      };
    }),
    {
      async findByUserId() {
        return [];
      },
      async findByUserIdWithBalances() {
        return [];
      },
      async createMany(accounts) {
        return accounts.map((account) => ({
          ...account,
          id: "failed-salary-account",
          createdAt: new Date("2026-01-02T00:00:00.000Z"),
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        }));
      },
      async confirmIncomingPayment() {
        return false;
      },
      async findPaymentsByUserId() {
        return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
      },
    },
    createKycRepository(createKycVerification()),
    fingerprintSecret,
  );

  const result = await service.provisionForUser(user, "BVN", identifier);

  assert.equal(providerCalls, 4);
  assert.equal(new Set(idempotencyKeys).size, 4);
  assert.equal(result.accounts[0].provisioningStatus, "FAILED");
});

test("scopes virtual-account idempotency keys to the PaySplit user", async () => {
  const idempotencyKeys: string[] = [];
  const provider = createProvider(async (input) => {
    idempotencyKeys.push(input.idempotencyKey);
    return {
      providerAccountId: "provider-account-1",
      reference: input.reference,
      status: "ACTIVE",
      failureReason: null,
      accounts: [
        {
          bankCode: "50515",
          bankName: "Test Bank",
          accountNumber: "1234567890",
        },
      ],
    };
  });
  const createService = (userId: string) =>
    new SalaryAccountService(
      provider,
      {
        async findByUserId() {
          return [];
        },
        async findByUserIdWithBalances() {
          return [];
        },
        async createMany() {
          return [];
        },
        async confirmIncomingPayment() {
          return false;
        },
        async findPaymentsByUserId() {
          return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
        },
      },
      createKycRepository(createKycVerification({ userId })),
      fingerprintSecret,
    );

  const anotherUser = { ...user, id: "another-user" };
  await createService(user.id).provisionForUser(user, "BVN", identifier);
  await createService(anotherUser.id).provisionForUser(
    anotherUser,
    "BVN",
    identifier,
  );

  assert.equal(idempotencyKeys.length, 2);
  assert.notEqual(idempotencyKeys[0], idempotencyKeys[1]);
});

test("rejects identity values that do not exactly match the verified fingerprint", async () => {
  let providerCalled = false;
  const provider = createProvider(async () => {
    providerCalled = true;
    throw new Error("should not be called");
  });
  const repository: SalaryAccountRepository = {
    async findByUserId() {
      return [];
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany() {
      return [];
    },
    async confirmIncomingPayment() {
      return false;
    },
    async findPaymentsByUserId() {
      return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
    },
  };
  const service = new SalaryAccountService(
    provider,
    repository,
    createKycRepository(createKycVerification()),
    fingerprintSecret,
  );

  await assert.rejects(
    service.provisionForUser(user, "BVN", "98765432101"),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 403 &&
      error.message.includes("does not match"),
  );
  assert.equal(providerCalled, false);
});

test("provisions with a verified supplementary NIN for an international KYC", async () => {
  let submittedIdentity: string | undefined;
  const primaryKyc = createKycVerification({
    method: "PASSPORT",
    identifierFingerprint: null,
  });
  const supplementaryVerification = createKycVerification({
    id: "supplementary-kyc-1",
    method: "NIN",
    identifierFingerprint: createKycIdentifierFingerprint(
      "NIN",
      identifier,
      fingerprintSecret,
    ),
  });
  const storedAccount = createSalaryAccount();
  const provider = createProvider(async (input) => {
    submittedIdentity = input.identity.number;
    assert.equal(input.identity.type, "NIN");
    return {
      providerAccountId: "provider-account-1",
      reference: "salary-reference",
      status: "ACTIVE",
      failureReason: null,
      accounts: [
        {
          bankCode: "50515",
          bankName: "Test Bank",
          accountNumber: "1234567890",
        },
      ],
    };
  });
  const service = new SalaryAccountService(
    provider,
    {
      async findByUserId() {
        return [];
      },
      async findByUserIdWithBalances() {
        return [];
      },
      async createMany(accounts) {
        assert.equal(accounts[0].userId, user.id);
        return [storedAccount];
      },
      async confirmIncomingPayment() {
        return false;
      },
      async findPaymentsByUserId() {
        return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
      },
    },
    createKycRepository(primaryKyc, supplementaryVerification),
    fingerprintSecret,
  );

  const result = await service.provisionForUser(user, "NIN", identifier);

  assert.equal(result.created, true);
  assert.equal(submittedIdentity, identifier);
  assert.equal(result.accounts[0], storedAccount);
  assert.equal(primaryKyc.method, "PASSPORT");
  assert.equal(primaryKyc.status, "VERIFIED");
});

test("rejects supplementary identifiers that differ from their verified proof", async () => {
  let providerCalled = false;
  const repository: SalaryAccountRepository = {
    async findByUserId() {
      return [];
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany() {
      return [];
    },
    async confirmIncomingPayment() {
      return false;
    },
    async findPaymentsByUserId() {
      return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
    },
  };
  const service = new SalaryAccountService(
    createProvider(async () => {
      providerCalled = true;
      throw new Error("should not be called");
    }),
    repository,
    createKycRepository(
      createKycVerification({
        method: "PASSPORT",
        identifierFingerprint: null,
      }),
    ),
    fingerprintSecret,
  );

  await assert.rejects(
    service.provisionForVerifiedIdentity(
      user,
      "NIN",
      "98765432101",
      createKycVerification({
        method: "NIN",
        identifierFingerprint: createKycIdentifierFingerprint(
          "NIN",
          identifier,
          fingerprintSecret,
        ),
      }),
    ),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 403 &&
      error.message.includes("does not match"),
  );
  assert.equal(providerCalled, false);
});

test("returns an existing account without provisioning a duplicate", async () => {
  let providerCalled = false;
  const provider = createProvider(async () => {
    providerCalled = true;
    throw new Error("should not be called");
  });
  const existing = createSalaryAccount();
  const repository: SalaryAccountRepository = {
    async findByUserId() {
      return [existing];
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany() {
      return [];
    },
    async confirmIncomingPayment() {
      return false;
    },
    async findPaymentsByUserId() {
      return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
    },
  };
  const service = new SalaryAccountService(
    provider,
    repository,
    createKycRepository(createKycVerification()),
    fingerprintSecret,
  );

  const result = await service.provisionForUser(user, "BVN", identifier);
  assert.deepEqual(result, { accounts: [existing], created: false });
  assert.equal(providerCalled, false);
});

test("retries provisioning when previous salary accounts have failed", async () => {
  const failedAccount = createSalaryAccount({ provisioningStatus: "FAILED" });
  let submittedIdempotencyKey = "";
  let submittedReference = "";
  const provider = createProvider(async (input) => {
    submittedIdempotencyKey = input.idempotencyKey;
    submittedReference = input.reference;
    return {
      providerAccountId: "provider-account-retry",
      reference: input.reference,
      status: "ACTIVE",
      failureReason: null,
      accounts: [
        {
          bankCode: "50515",
          bankName: "Test Bank",
          accountNumber: "1234567890",
        },
      ],
    };
  });
  const service = new SalaryAccountService(
    provider,
    {
      async findByUserId() {
        return [failedAccount];
      },
      async findByUserIdWithBalances() {
        return [];
      },
      async createMany(accounts) {
        return accounts.map((account) => ({
          ...account,
          id: "salary-account-retry",
          createdAt: new Date("2026-01-02T00:00:00.000Z"),
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        }));
      },
      async confirmIncomingPayment() {
        return false;
      },
      async findPaymentsByUserId() {
        return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
      },
    },
    createKycRepository(createKycVerification()),
    fingerprintSecret,
  );

  const result = await service.provisionForUser(user, "BVN", identifier);

  assert.equal(result.created, true);
  assert.equal(result.accounts[0].provisioningStatus, "ACTIVE");
  assert.equal(submittedIdempotencyKey.endsWith("-1"), true);
  assert.equal(submittedReference.endsWith("-1"), true);
});

test("retrieves salary accounts for the requested user", async () => {
  const existing = createSalaryAccount();
  let requestedUserId = "";
  const repository: SalaryAccountRepository = {
    async findByUserId(userId) {
      requestedUserId = userId;
      return [existing];
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany() {
      return [];
    },
    async confirmIncomingPayment() {
      return false;
    },
    async findPaymentsByUserId() {
      return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
    },
  };
  const service = new SalaryAccountService(
    createProvider(async () => {
      throw new Error("not used");
    }),
    repository,
    createKycRepository(null),
    fingerprintSecret,
  );

  const result = await service.getForUser(user.id);
  assert.deepEqual(result, [existing]);
  assert.equal(requestedUserId, user.id);
});

test("records signed incoming payments through the repository", async () => {
  const event = {
    providerEventId: "event-1",
    eventType: "virtual_account.credited" as const,
    mode: "Test" as const,
    providerReference: "salary-reference",
    providerAccountId: "provider-account-1",
    providerTransactionId: "provider-transaction-1",
    transactionReference: "credit-reference",
    transactionStatus: "Succeeded" as const,
    amount: 10_000n,
    amountPaid: 10_000n,
    fee: 100n,
    currency: "NGN",
    eventCreatedAt: new Date("2026-01-01T00:00:00.000Z"),
    paidAt: new Date("2026-01-01T00:00:00.000Z"),
  };
  let recordedEvent: CreateSalaryAccountWebhookEvent | undefined;
  const repository: SalaryAccountRepository = {
    async findByUserId() {
      return [];
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany() {
      return [];
    },
    async confirmIncomingPayment(receivedEvent) {
      recordedEvent = receivedEvent;
      return true;
    },
    async findPaymentsByUserId() {
      return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
    },
  };
  const service = new SalaryAccountService(
    createProvider(async () => {
      throw new Error("not used");
    }),
    repository,
    createKycRepository(null),
    fingerprintSecret,
  );

  assert.equal(await service.confirmIncomingPayment(event), true);
  assert.deepEqual(recordedEvent, { ...event, provider: "hepaid" });
});

test("retrieves salary payment history for the requested user and page", async () => {
  let request: { userId: string; page: number; limit: number } | undefined;
  const history = {
    payments: [],
    page: 2,
    limit: 10,
    total: 15,
    totalPages: 2,
  };
  const repository: SalaryAccountRepository = {
    async findByUserId() {
      return [];
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany() {
      return [];
    },
    async confirmIncomingPayment() {
      return false;
    },
    async findPaymentsByUserId(userId, page, limit) {
      request = { userId, page, limit };
      return history;
    },
  };
  const service = new SalaryAccountService(
    createProvider(async () => {
      throw new Error("not used");
    }),
    repository,
    createKycRepository(null),
    fingerprintSecret,
  );

  assert.deepEqual(await service.listPayments(user.id, 2, 10), history);
  assert.deepEqual(request, { userId: user.id, page: 2, limit: 10 });
});

test("requires KYC records to have a fingerprint before provisioning", async () => {
  const provider = createProvider(async () => {
    throw new Error("should not be called");
  });
  const repository: SalaryAccountRepository = {
    async findByUserId() {
      return [];
    },
    async findByUserIdWithBalances() {
      return [];
    },
    async createMany() {
      return [];
    },
    async confirmIncomingPayment() {
      return false;
    },
    async findPaymentsByUserId() {
      return { payments: [], page: 1, limit: 50, total: 0, totalPages: 0 };
    },
  };
  const service = new SalaryAccountService(
    provider,
    repository,
    createKycRepository(createKycVerification({ identifierFingerprint: null })),
    fingerprintSecret,
  );

  await assert.rejects(
    service.provisionForUser(user, "BVN", identifier),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
});
