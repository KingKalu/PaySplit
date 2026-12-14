import assert from "node:assert/strict";
import { test } from "node:test";
import { PaymentProviderError } from "../domain/payment-provider.js";
import { HePaidPaymentProvider } from "./hepaid-payment-provider.js";

const provider = new HePaidPaymentProvider(
  "test-secret-key",
  "https://hepaid.test/v1",
);

const withMockFetch = async (
  mockedFetch: typeof fetch,
  run: () => Promise<void>,
): Promise<void> => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockedFetch;

  try {
    await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
};

test("provisions a HePaid virtual account with identity and idempotency", async () => {
  await withMockFetch(
    async (input, init) => {
      assert.equal(input.toString(), "https://hepaid.test/v1/virtual-accounts");
      assert.equal(init?.method, "POST");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("authorization"), "Bearer test-secret-key");
      assert.equal(headers.get("idempotency-key"), "salary-key-1");
      assert.deepEqual(JSON.parse(String(init?.body)), {
        reference: "salary-user-1",
        customer: {
          email: "user@example.com",
          name: "Test User",
          externalId: "user-1",
        },
        currency: "NGN",
        identity: {
          type: "Bvn",
          number: "12345678901",
        },
      });

      return Response.json({
        success: true,
        data: {
          id: "hepaid-account-id",
          reference: "salary-user-1",
          status: "Active",
          failureReason: null,
          accounts: [
            {
              bankCode: "50515",
              bankName: "Test Bank",
              accountNumber: "1234567890",
            },
          ],
        },
        error: null,
      });
    },
    async () => {
      const result = await provider.provisionVirtualAccount({
        reference: "salary-user-1",
        idempotencyKey: "salary-key-1",
        customer: {
          email: "user@example.com",
          name: "Test User",
          externalId: "user-1",
        },
        identity: {
          type: "BVN",
          number: "12345678901",
        },
      });
      assert.deepEqual(result, {
        providerAccountId: "hepaid-account-id",
        reference: "salary-user-1",
        status: "ACTIVE",
        failureReason: null,
        accounts: [
          {
            bankCode: "50515",
            bankName: "Test Bank",
            accountNumber: "1234567890",
          },
        ],
      });
    },
  );
});

test("creates and verifies HePaid transactions", async () => {
  const calls: Array<{ url: string; body: string | undefined }> = [];
  await withMockFetch(
    async (input, init) => {
      calls.push({
        url: input.toString(),
        body: init?.body?.toString(),
      });
      return Response.json({
        success: true,
        data: {
          reference: "payment-1",
          status: calls.length === 1 ? "Pending" : "Succeeded",
          amount: 500000,
          amountPaid: calls.length === 1 ? 0 : 500000,
          currency: "NGN",
          checkoutUrl:
            calls.length === 1 ? "https://checkout.hepaid.test/pay/one" : null,
          failureReason: null,
        },
        error: null,
      });
    },
    async () => {
      assert.deepEqual(
        await provider.createPayment({
          reference: "payment-1",
          idempotencyKey: "payment-key-1",
          amount: 500000,
          currency: "NGN",
          customer: { email: "user@example.com", name: "Test User" },
          callbackUrl: "https://paysplit.test/payment/complete",
        }),
        {
          reference: "payment-1",
          status: "PENDING",
          amount: 500000,
          amountPaid: 0,
          currency: "NGN",
          checkoutUrl: "https://checkout.hepaid.test/pay/one",
          failureReason: null,
        },
      );

      assert.deepEqual(
        await provider.verifyPayment("payment-1", "verify-key-1"),
        {
          reference: "payment-1",
          status: "SUCCEEDED",
          amount: 500000,
          amountPaid: 500000,
          currency: "NGN",
          checkoutUrl: null,
          failureReason: null,
        },
      );
    },
  );

  assert.equal(calls[0].url, "https://hepaid.test/v1/transactions");
  assert.equal(
    calls[1].url,
    "https://hepaid.test/v1/transactions/payment-1/verify",
  );
});

test("lists HePaid supported banks for NGN", async () => {
  await withMockFetch(
    async (input, init) => {
      assert.equal(
        input.toString(),
        "https://hepaid.test/v1/banks?currency=NGN",
      );
      assert.equal(init?.method, "GET");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("authorization"), "Bearer test-secret-key");
      return Response.json({
        success: true,
        data: [
          { code: "044", name: "Access Bank", logoUrl: null },
          {
            code: "070",
            name: "Fidelity Bank",
            logoUrl: "https://example.com/fidelity.png",
          },
        ],
        error: null,
      });
    },
    async () => {
      assert.deepEqual(await provider.listSupportedBanks(), [
        { code: "044", name: "Access Bank", logoUrl: null },
        {
          code: "070",
          name: "Fidelity Bank",
          logoUrl: "https://example.com/fidelity.png",
        },
      ]);
    },
  );
});

test("resolves account names using the HePaid name-enquiry endpoint", async () => {
  await withMockFetch(
    async (input, init) => {
      const url = new URL(input.toString());
      assert.equal(
        url.origin + url.pathname,
        "https://hepaid.test/v1/banks/resolve",
      );
      assert.equal(url.searchParams.get("currency"), "NGN");
      assert.equal(url.searchParams.get("bankCode"), "044");
      assert.equal(url.searchParams.get("accountNumber"), "0123456789");
      assert.equal(init?.method, "GET");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("authorization"), "Bearer test-secret-key");
      return Response.json({
        success: true,
        data: {
          bankCode: "044",
          accountNumber: "0123456789",
          accountName: "JANE DOE",
          bankName: "Access Bank",
        },
        error: null,
      });
    },
    async () => {
      assert.deepEqual(
        await provider.resolveBankAccount({
          bankCode: "044",
          accountNumber: "0123456789",
        }),
        {
          bankCode: "044",
          accountNumber: "0123456789",
          accountName: "JANE DOE",
          bankName: "Access Bank",
        },
      );
    },
  );
});

test("creates idempotent HePaid bank transfers and retrieves their status", async () => {
  const calls: Array<{ url: string; method: string | undefined }> = [];
  await withMockFetch(
    async (input, init) => {
      calls.push({
        url: input.toString(),
        method: init?.method,
      });
      if (init?.method === "POST") {
        const headers = new Headers(init.headers);
        assert.equal(headers.get("idempotency-key"), "split-allocation-1");
        assert.deepEqual(JSON.parse(String(init.body)), {
          reference: "split-transfer-1",
          amount: 12500,
          currency: "NGN",
          recipient: {
            bankCode: "044",
            bankName: "Access Bank",
            accountNumber: "0123456789",
            accountName: "JANE DOE",
          },
          narration: "Monthly savings",
        });
      }
      return Response.json({
        success: true,
        data: {
          id: "hepaid-transfer-1",
          reference: "split-transfer-1",
          mode: "Test",
          status: init?.method === "POST" ? "Pending" : "Succeeded",
          amount: 12500,
          currency: "NGN",
          fee: 100,
          failureReason: null,
          completedAt: init?.method === "POST" ? null : "2026-01-01T00:00:00Z",
          recipient: {
            bankCode: "044",
            bankName: "Access Bank",
            accountNumber: "0123456789",
            accountName: "JANE DOE",
          },
        },
        error: null,
      });
    },
    async () => {
      assert.equal(
        (
          await provider.createBankTransfer({
            reference: "split-transfer-1",
            idempotencyKey: "split-allocation-1",
            amount: 12500,
            currency: "NGN",
            recipient: {
              bankCode: "044",
              bankName: "Access Bank",
              accountNumber: "0123456789",
              accountName: "JANE DOE",
            },
            narration: "Monthly savings",
          })
        ).status,
        "PENDING",
      );
      assert.deepEqual(await provider.getBankTransfer("split-transfer-1"), {
        id: "hepaid-transfer-1",
        reference: "split-transfer-1",
        mode: "Test",
        status: "SUCCEEDED",
        amount: 12500,
        currency: "NGN",
        fee: 100,
        failureReason: null,
        completedAt: new Date("2026-01-01T00:00:00Z"),
      });
    },
  );

  assert.deepEqual(calls, [
    { url: "https://hepaid.test/v1/transfers", method: "POST" },
    {
      url: "https://hepaid.test/v1/transfers/split-transfer-1",
      method: "GET",
    },
  ]);
});

test("surfaces HePaid error codes without including raw provider details", async () => {
  await withMockFetch(
    async () =>
      Response.json(
        {
          success: false,
          data: null,
          error: {
            code: "identity_required",
            message: "Sensitive provider details",
          },
        },
        { status: 422 },
      ),
    async () => {
      await assert.rejects(
        provider.provisionVirtualAccount({
          reference: "salary-user-1",
          idempotencyKey: "salary-key-1",
          customer: {
            email: "user@example.com",
            name: "Test User",
            externalId: "user-1",
          },
          identity: { type: "BVN", number: "12345678901" },
        }),
        (error: unknown) =>
          error instanceof PaymentProviderError &&
          error.message.includes("identity_required") &&
          !error.message.includes("Sensitive provider details") &&
          !error.message.includes("12345678901"),
      );
    },
  );
});
