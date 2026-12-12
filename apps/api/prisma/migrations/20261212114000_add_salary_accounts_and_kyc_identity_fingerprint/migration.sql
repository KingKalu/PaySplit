ALTER TABLE "KycVerification"
    ADD COLUMN "identifierFingerprint" TEXT;

CREATE TYPE "SalaryAccountProvisioningStatus" AS ENUM (
    'PENDING',
    'ACTIVE',
    'FAILED',
    'DEALLOCATED'
);

CREATE TABLE "SalaryAccount" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "providerReference" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "bankCode" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "provisioningStatus" "SalaryAccountProvisioningStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SalaryAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SalaryAccount_providerReference_bankCode_key"
    ON "SalaryAccount"("providerReference", "bankCode");

CREATE INDEX "SalaryAccount_userId_createdAt_idx"
    ON "SalaryAccount"("userId", "createdAt");

ALTER TABLE "SalaryAccount"
    ADD CONSTRAINT "SalaryAccount_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
