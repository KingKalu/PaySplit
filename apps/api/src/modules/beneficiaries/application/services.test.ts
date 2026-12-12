import assert from "node:assert/strict";
import { test } from "node:test";
import type { PaymentProvider } from "../../../shared/domain/payment-provider.js";
import { BeneficiaryService } from "./services.js";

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
