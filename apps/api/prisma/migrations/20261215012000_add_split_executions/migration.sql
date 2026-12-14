CREATE TYPE "SplitExecutionTrigger" AS ENUM ('AUTOMATIC', 'MANUAL');

CREATE TYPE "SplitExecutionStatus" AS ENUM (
    'QUEUED',
    'PROCESSING',
    'PENDING',
    'SUCCEEDED',
    'PARTIALLY_COMPLETED',
    'FAILED'
);

CREATE TYPE "SplitAllocationStatus" AS ENUM (
    'PENDING',
    'SUCCEEDED',
    'FAILED',
    'SKIPPED',
    'REVERSED'
);

CREATE TABLE "SplitExecution" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "salaryAccountId" UUID NOT NULL,
    "salaryPaymentId" UUID,
    "trigger" "SplitExecutionTrigger" NOT NULL,
    "idempotencyKey" VARCHAR(255) NOT NULL,
    "reference" VARCHAR(100) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "sourceAmount" BIGINT NOT NULL,
    "availableAmount" BIGINT NOT NULL,
    "remainingAmount" BIGINT NOT NULL,
    "status" "SplitExecutionStatus" NOT NULL DEFAULT 'QUEUED',
    "failureReason" VARCHAR(500),
    "leaseExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SplitExecution_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SplitExecution_sourceAmount_nonnegative_check" CHECK ("sourceAmount" >= 0),
    CONSTRAINT "SplitExecution_availableAmount_nonnegative_check" CHECK ("availableAmount" >= 0),
    CONSTRAINT "SplitExecution_remainingAmount_nonnegative_check" CHECK ("remainingAmount" >= 0)
);

CREATE TABLE "SplitAllocation" (
    "id" UUID NOT NULL,
    "executionId" UUID NOT NULL,
    "splitRuleId" UUID,
    "walletId" UUID,
    "beneficiaryId" UUID,
    "destinationType" "SplitRuleDestinationType" NOT NULL,
    "destinationName" VARCHAR(100) NOT NULL,
    "bankCode" VARCHAR(20),
    "bankName" VARCHAR(100),
    "accountNumber" VARCHAR(20),
    "accountName" VARCHAR(100),
    "paymentNarration" VARCHAR(200),
    "ruleName" VARCHAR(100) NOT NULL,
    "allocationMethod" "SplitRuleAllocationMethod" NOT NULL,
    "allocationValue" DECIMAL(19,4) NOT NULL,
    "priority" INTEGER NOT NULL,
    "requestedAmount" BIGINT NOT NULL,
    "availableAmount" BIGINT NOT NULL,
    "actualAmount" BIGINT,
    "providerFee" BIGINT NOT NULL DEFAULT 0,
    "status" "SplitAllocationStatus" NOT NULL DEFAULT 'PENDING',
    "skipReason" TEXT,
    "failureReason" TEXT,
    "providerTransferReference" VARCHAR(100),
    "providerTransferId" TEXT,
    "providerMode" TEXT,
    "ledgerTransactionId" UUID,
    "feeLedgerTransactionId" UUID,
    "reversalLedgerTransactionId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SplitAllocation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SplitAllocation_requestedAmount_nonnegative_check" CHECK ("requestedAmount" >= 0),
    CONSTRAINT "SplitAllocation_availableAmount_nonnegative_check" CHECK ("availableAmount" >= 0),
    CONSTRAINT "SplitAllocation_actualAmount_nonnegative_check" CHECK ("actualAmount" IS NULL OR "actualAmount" >= 0),
    CONSTRAINT "SplitAllocation_providerFee_nonnegative_check" CHECK ("providerFee" >= 0)
);

CREATE UNIQUE INDEX "SplitExecution_salaryPaymentId_key"
ON "SplitExecution"("salaryPaymentId");

CREATE UNIQUE INDEX "SplitExecution_reference_key"
ON "SplitExecution"("reference");

CREATE UNIQUE INDEX "SplitExecution_userId_idempotencyKey_key"
ON "SplitExecution"("userId", "idempotencyKey");

CREATE INDEX "SplitExecution_status_leaseExpiresAt_createdAt_idx"
ON "SplitExecution"("status", "leaseExpiresAt", "createdAt");

CREATE INDEX "SplitExecution_userId_createdAt_idx"
ON "SplitExecution"("userId", "createdAt");

CREATE UNIQUE INDEX "SplitAllocation_providerTransferReference_key"
ON "SplitAllocation"("providerTransferReference");

CREATE UNIQUE INDEX "SplitAllocation_ledgerTransactionId_key"
ON "SplitAllocation"("ledgerTransactionId");

CREATE UNIQUE INDEX "SplitAllocation_feeLedgerTransactionId_key"
ON "SplitAllocation"("feeLedgerTransactionId");

CREATE UNIQUE INDEX "SplitAllocation_reversalLedgerTransactionId_key"
ON "SplitAllocation"("reversalLedgerTransactionId");

CREATE INDEX "SplitAllocation_executionId_priority_createdAt_idx"
ON "SplitAllocation"("executionId", "priority", "createdAt");

CREATE INDEX "SplitAllocation_status_updatedAt_idx"
ON "SplitAllocation"("status", "updatedAt");

ALTER TABLE "SplitExecution"
ADD CONSTRAINT "SplitExecution_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitExecution"
ADD CONSTRAINT "SplitExecution_salaryAccountId_fkey"
FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitExecution"
ADD CONSTRAINT "SplitExecution_salaryPaymentId_fkey"
FOREIGN KEY ("salaryPaymentId") REFERENCES "SalaryPayment"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitAllocation"
ADD CONSTRAINT "SplitAllocation_executionId_fkey"
FOREIGN KEY ("executionId") REFERENCES "SplitExecution"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SplitAllocation"
ADD CONSTRAINT "SplitAllocation_splitRuleId_fkey"
FOREIGN KEY ("splitRuleId") REFERENCES "SplitRule"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SplitAllocation"
ADD CONSTRAINT "SplitAllocation_walletId_fkey"
FOREIGN KEY ("walletId") REFERENCES "Wallet"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SplitAllocation"
ADD CONSTRAINT "SplitAllocation_beneficiaryId_fkey"
FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SplitAllocation"
ADD CONSTRAINT "SplitAllocation_ledgerTransactionId_fkey"
FOREIGN KEY ("ledgerTransactionId") REFERENCES "LedgerTransaction"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitAllocation"
ADD CONSTRAINT "SplitAllocation_feeLedgerTransactionId_fkey"
FOREIGN KEY ("feeLedgerTransactionId") REFERENCES "LedgerTransaction"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitAllocation"
ADD CONSTRAINT "SplitAllocation_reversalLedgerTransactionId_fkey"
FOREIGN KEY ("reversalLedgerTransactionId") REFERENCES "LedgerTransaction"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
