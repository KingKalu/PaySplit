-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "IdentityDocumentType" AS ENUM ('BVN', 'NIN', 'PASSPORT', 'DRIVING_LICENSE');

-- CreateEnum
CREATE TYPE "KycVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'FAILED');

-- CreateEnum
CREATE TYPE "SalaryAccountProvisioningStatus" AS ENUM ('PENDING', 'ACTIVE', 'FAILED', 'DEALLOCATED');

-- CreateEnum
CREATE TYPE "WalletCategory" AS ENUM ('SAVINGS', 'EMERGENCY', 'RENT', 'BILLS', 'EDUCATION', 'TRAVEL', 'INVESTMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "BeneficiaryCategory" AS ENUM ('FAMILY', 'PERSONAL', 'RENT', 'UTILITIES', 'EDUCATION', 'BILLS', 'OTHER');

-- CreateEnum
CREATE TYPE "SplitRuleDestinationType" AS ENUM ('WALLET', 'BENEFICIARY');

-- CreateEnum
CREATE TYPE "SplitRuleAllocationMethod" AS ENUM ('FIXED_AMOUNT', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "SplitRuleStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED');

-- CreateEnum
CREATE TYPE "LedgerAccountType" AS ENUM ('WALLET', 'SALARY_ACCOUNT', 'PROVIDER_CLEARING', 'PLATFORM_FEE', 'EQUITY');

-- CreateEnum
CREATE TYPE "LedgerTransactionType" AS ENUM ('SALARY_RECEIPT', 'WALLET_ALLOCATION', 'WALLET_RETURN', 'BENEFICIARY_TRANSFER', 'FEE', 'REVERSAL', 'OTHER');

-- CreateEnum
CREATE TYPE "LedgerTransactionStatus" AS ENUM ('PENDING', 'POSTED', 'FAILED');

-- CreateEnum
CREATE TYPE "LedgerEntryDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CUSTOMER',
    "phoneNumber" TEXT,
    "image" TEXT,
    "country" TEXT,
    "expectedSalaryDay" INTEGER,
    "salaryEmployer" VARCHAR(100),
    "monthlySalaryAmount" DECIMAL(19,2),
    "bio" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KycVerification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "method" "IdentityDocumentType" NOT NULL,
    "status" "KycVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "provider" TEXT NOT NULL,
    "providerReference" TEXT,
    "identifierLast4" TEXT,
    "identifierFingerprint" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KycVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryAccountIdentityVerification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "method" "IdentityDocumentType" NOT NULL,
    "status" "KycVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "provider" TEXT NOT NULL,
    "providerReference" TEXT,
    "identifierLast4" TEXT,
    "identifierFingerprint" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryAccountIdentityVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "Wallet" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category" "WalletCategory" NOT NULL,
    "targetAmount" DECIMAL(19,2),
    "description" VARCHAR(500),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Beneficiary" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category" "BeneficiaryCategory" NOT NULL,
    "bankCode" VARCHAR(20),
    "bankName" VARCHAR(100) NOT NULL,
    "accountNumber" VARCHAR(20) NOT NULL,
    "accountName" VARCHAR(100) NOT NULL,
    "paymentNarration" VARCHAR(200),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Beneficiary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SplitRule" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "destinationType" "SplitRuleDestinationType" NOT NULL,
    "walletId" UUID,
    "beneficiaryId" UUID,
    "allocationMethod" "SplitRuleAllocationMethod" NOT NULL,
    "allocationValue" DECIMAL(19,4) NOT NULL,
    "priority" INTEGER NOT NULL,
    "status" "SplitRuleStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SplitRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerAccount" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "walletId" UUID,
    "salaryAccountId" UUID,
    "type" "LedgerAccountType" NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerTransaction" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "reference" TEXT NOT NULL,
    "type" "LedgerTransactionType" NOT NULL,
    "status" "LedgerTransactionStatus" NOT NULL DEFAULT 'PENDING',
    "currency" VARCHAR(3) NOT NULL,
    "description" VARCHAR(500),
    "reversalOfId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "postedAt" TIMESTAMP(3),

    CONSTRAINT "LedgerTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" UUID NOT NULL,
    "transactionId" UUID NOT NULL,
    "ledgerAccountId" UUID NOT NULL,
    "direction" "LedgerEntryDirection" NOT NULL,
    "amount" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryAccountWebhookEvent" (
    "id" UUID NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "providerReference" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "providerTransactionId" TEXT NOT NULL,
    "transactionReference" TEXT NOT NULL,
    "transactionStatus" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "amountPaid" BIGINT NOT NULL,
    "fee" BIGINT NOT NULL,
    "currency" TEXT NOT NULL,
    "eventCreatedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalaryAccountWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" UUID NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" UUID NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Verification" (
    "id" UUID NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Verification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "KycVerification_userId_createdAt_idx" ON "KycVerification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "KycVerification_provider_providerReference_idx" ON "KycVerification"("provider", "providerReference");

-- CreateIndex
CREATE INDEX "SalaryAccountIdentityVerification_userId_createdAt_idx" ON "SalaryAccountIdentityVerification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SalaryAccountIdentityVerification_provider_providerReferenc_idx" ON "SalaryAccountIdentityVerification"("provider", "providerReference");

-- CreateIndex
CREATE INDEX "SalaryAccount_userId_createdAt_idx" ON "SalaryAccount"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccount_providerReference_bankCode_key" ON "SalaryAccount"("providerReference", "bankCode");

-- CreateIndex
CREATE INDEX "Wallet_userId_deletedAt_createdAt_idx" ON "Wallet"("userId", "deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "Beneficiary_userId_deletedAt_createdAt_idx" ON "Beneficiary"("userId", "deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "SplitRule_userId_createdAt_idx" ON "SplitRule"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SplitRule_walletId_key" ON "SplitRule"("walletId");

-- CreateIndex
CREATE UNIQUE INDEX "SplitRule_beneficiaryId_key" ON "SplitRule"("beneficiaryId");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_walletId_key" ON "LedgerAccount"("walletId");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_salaryAccountId_key" ON "LedgerAccount"("salaryAccountId");

-- CreateIndex
CREATE INDEX "LedgerAccount_userId_type_idx" ON "LedgerAccount"("userId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerTransaction_reference_key" ON "LedgerTransaction"("reference");

-- CreateIndex
CREATE INDEX "LedgerTransaction_status_createdAt_idx" ON "LedgerTransaction"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LedgerTransaction_userId_createdAt_idx" ON "LedgerTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LedgerTransaction_reversalOfId_idx" ON "LedgerTransaction"("reversalOfId");

-- CreateIndex
CREATE INDEX "LedgerEntry_ledgerAccountId_transactionId_idx" ON "LedgerEntry"("ledgerAccountId", "transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_transactionId_ledgerAccountId_key" ON "LedgerEntry"("transactionId", "ledgerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccountWebhookEvent_providerEventId_key" ON "SalaryAccountWebhookEvent"("providerEventId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccountWebhookEvent_providerTransactionId_key" ON "SalaryAccountWebhookEvent"("providerTransactionId");

-- CreateIndex
CREATE INDEX "SalaryAccountWebhookEvent_providerReference_eventCreatedAt_idx" ON "SalaryAccountWebhookEvent"("providerReference", "eventCreatedAt");

-- CreateIndex
CREATE INDEX "SalaryAccountWebhookEvent_transactionReference_idx" ON "SalaryAccountWebhookEvent"("transactionReference");

-- CreateIndex
CREATE UNIQUE INDEX "Session_token_key" ON "Session"("token");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE INDEX "Verification_identifier_idx" ON "Verification"("identifier");

-- AddForeignKey
ALTER TABLE "KycVerification" ADD CONSTRAINT "KycVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryAccountIdentityVerification" ADD CONSTRAINT "SalaryAccountIdentityVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryAccount" ADD CONSTRAINT "SalaryAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Beneficiary" ADD CONSTRAINT "Beneficiary_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SplitRule" ADD CONSTRAINT "SplitRule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SplitRule" ADD CONSTRAINT "SplitRule_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SplitRule" ADD CONSTRAINT "SplitRule_beneficiaryId_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_salaryAccountId_fkey" FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerTransaction" ADD CONSTRAINT "LedgerTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerTransaction" ADD CONSTRAINT "LedgerTransaction_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "LedgerTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "LedgerTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_ledgerAccountId_fkey" FOREIGN KEY ("ledgerAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
