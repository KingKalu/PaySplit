import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../../../core/http/error-handler.js";
import type { PaymentProvider } from "../../../shared/domain/payment-provider.js";
import type {
  Beneficiary,
  BeneficiaryRepository,
} from "../domain/interfaces.js";
import { BeneficiaryService } from "./services.js";

const beneficiary: Beneficiary = {
  id: "beneficiary-1",
  userId: "user-1",
  name: "Jane",
  category: "FAMILY",
  bankCode: "044",
  bankName: "Access Bank",
  accountNumber: "0123456789",
  accountName: "Jane Doe",
  paymentNarration: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const createRepository = (
  overrides: Partial<BeneficiaryRepository> = {},
): BeneficiaryRepository => ({
  async create(userId, input) {
    return {
      ...beneficiary,
      ...input,
      userId,
      bankCode: input.bankCode ?? null,
      paymentNarration: input.paymentNarration ?? null,
    };
  },
  async findAllByUserId() {
    return [beneficiary];
  },
  async findById() {
    return beneficiary;
  },
  async sumSuccessfulTransfersByUserId() {
    return 12500n;
  },
  async updateById(_userId, _beneficiaryId, update) {
    return { ...beneficiary, ...update };
  },
  async softDeleteById() {
    return true;
  },
  ...overrides,
});

const createProvider = (
  overrides: Partial<PaymentProvider> = {},
): PaymentProvider => ({
  name: "hepaid",
  async provisionVirtualAccount() {
    throw new Error("not used");
  },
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
    return {
      bankCode: "044",
      bankName: "Access Bank",
      accountNumber: "0123456789",
      accountName: "Jane Doe",
    };
  },
  async createBankTransfer() {
    throw new Error("not used");
  },
  async getBankTransfer() {
    throw new Error("not used");
  },
  ...overrides,
});

test("lists banks provided by the payment provider", async () => {
  const banks = [
    { code: "044", name: "Access Bank", logoUrl: null },
    {
      code: "070",
      name: "Fidelity Bank",
      logoUrl: "https://example.com/fidelity.png",
    },
  ];
  const service = new BeneficiaryService(
    createRepository(),
    createProvider({
      async listSupportedBanks() {
        return banks;
      },
    }),
  );

  assert.deepEqual(await service.listSupportedBanks(), banks);
});

test("resolves account details through the payment provider", async () => {
  const input = { bankCode: "044", accountNumber: "0123456789" };
  let receivedInput: typeof input | undefined;
  const service = new BeneficiaryService(
    createRepository(),
    createProvider({
      async resolveBankAccount(received) {
        receivedInput = received;
        return {
          ...received,
          accountName: "Jane Doe",
          bankName: "Access Bank",
        };
      },
    }),
  );

  assert.deepEqual(await service.resolveBankAccount(input), {
    ...input,
    accountName: "Jane Doe",
    bankName: "Access Bank",
  });
  assert.deepEqual(receivedInput, input);
});

test("creates and lists only through the authenticated user's repository scope", async () => {
  const inputs: string[] = [];
  const service = new BeneficiaryService(
    createRepository({
      async create(userId, input) {
        inputs.push(userId);
        return { ...beneficiary, ...input, userId };
      },
      async findAllByUserId(userId) {
        inputs.push(userId);
        return [beneficiary];
      },
    }),
    createProvider(),
  );

  const created = await service.create("user-2", {
    name: "Mom",
    category: "FAMILY",
    bankName: "Access Bank",
    accountNumber: "0123456789",
    accountName: "Jane Doe",
  });
  const listed = await service.list("user-2");

  assert.equal(created.userId, "user-2");
  assert.deepEqual(listed, [beneficiary]);
  assert.deepEqual(inputs, ["user-2", "user-2"]);
});

test("updates and deletes Beneficiaries through the authenticated user's scope", async () => {
  const calls: Array<{ userId: string; beneficiaryId: string }> = [];
  const service = new BeneficiaryService(
    createRepository({
      async updateById(userId, beneficiaryId, update) {
        calls.push({ userId, beneficiaryId });
        return { ...beneficiary, ...update, userId };
      },
      async softDeleteById(userId, beneficiaryId) {
        calls.push({ userId, beneficiaryId });
        return true;
      },
    }),
    createProvider(),
  );

  const updated = await service.update("user-2", beneficiary.id, {
    name: "Updated",
  });
  await service.delete("user-2", beneficiary.id);

  assert.equal(updated.name, "Updated");
  assert.deepEqual(calls, [
    { userId: "user-2", beneficiaryId: beneficiary.id },
    { userId: "user-2", beneficiaryId: beneficiary.id },
  ]);
});

test("returns 404 for beneficiaries outside the authenticated user's ownership", async () => {
  const service = new BeneficiaryService(
    createRepository({
      async findById() {
        return null;
      },
      async updateById() {
        return null;
      },
      async softDeleteById() {
        return false;
      },
    }),
    createProvider(),
  );

  for (const action of [
    () => service.get("another-user", beneficiary.id),
    () => service.update("another-user", beneficiary.id, { name: "Changed" }),
    () => service.delete("another-user", beneficiary.id),
  ]) {
    await assert.rejects(
      action,
      (error: unknown) => error instanceof HttpError && error.status === 404,
    );
  }
});

test("returns only successful allocated transfers in beneficiary details", async () => {
  const service = new BeneficiaryService(
    createRepository({
      async sumSuccessfulTransfersByUserId(userId, beneficiaryId) {
        assert.equal(userId, "user-2");
        assert.equal(beneficiaryId, beneficiary.id);
        return 12500n;
      },
    }),
    createProvider(),
  );

  assert.deepEqual(await service.getDetails("user-2", beneficiary.id), {
    beneficiary,
    totalAllocated: 12500n,
  });
});
