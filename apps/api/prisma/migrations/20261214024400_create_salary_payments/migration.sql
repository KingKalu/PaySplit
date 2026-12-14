ALTER TABLE "LedgerAccount"
ADD COLUMN "systemCode" VARCHAR(100);

CREATE UNIQUE INDEX "LedgerAccount_systemCode_key"
ON "LedgerAccount"("systemCode");

CREATE TABLE "SalaryPayment" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "salaryAccountId" UUID NOT NULL,
    "ledgerTransactionId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "providerReference" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "providerTransactionId" TEXT NOT NULL,
    "transactionReference" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "amountPaid" BIGINT NOT NULL,
    "fee" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalaryPayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SalaryPayment_amount_positive_check" CHECK ("amount" > 0),
    CONSTRAINT "SalaryPayment_amountPaid_positive_check" CHECK ("amountPaid" > 0),
    CONSTRAINT "SalaryPayment_fee_nonnegative_check" CHECK ("fee" >= 0)
);

CREATE UNIQUE INDEX "SalaryPayment_ledgerTransactionId_key"
ON "SalaryPayment"("ledgerTransactionId");

CREATE UNIQUE INDEX "SalaryPayment_providerEventId_key"
ON "SalaryPayment"("providerEventId");

CREATE UNIQUE INDEX "SalaryPayment_providerTransactionId_key"
ON "SalaryPayment"("providerTransactionId");

CREATE INDEX "SalaryPayment_userId_confirmedAt_idx"
ON "SalaryPayment"("userId", "confirmedAt");

CREATE INDEX "SalaryPayment_salaryAccountId_confirmedAt_idx"
ON "SalaryPayment"("salaryAccountId", "confirmedAt");

ALTER TABLE "SalaryPayment"
ADD CONSTRAINT "SalaryPayment_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SalaryPayment"
ADD CONSTRAINT "SalaryPayment_salaryAccountId_fkey"
FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SalaryPayment"
ADD CONSTRAINT "SalaryPayment_ledgerTransactionId_fkey"
FOREIGN KEY ("ledgerTransactionId") REFERENCES "LedgerTransaction"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
