CREATE TYPE "SplitRuleDestinationType" AS ENUM ('WALLET', 'BENEFICIARY');
CREATE TYPE "SplitRuleAllocationMethod" AS ENUM ('FIXED_AMOUNT', 'PERCENTAGE');
CREATE TYPE "SplitRuleStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED');

ALTER TABLE "User"
ADD COLUMN "salaryEmployer" VARCHAR(100),
ADD COLUMN "monthlySalaryAmount" DECIMAL(19,2),
ADD CONSTRAINT "User_monthlySalaryAmount_positive_check"
CHECK ("monthlySalaryAmount" IS NULL OR "monthlySalaryAmount" > 0);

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

CREATE UNIQUE INDEX "SplitRule_walletId_key" ON "SplitRule"("walletId");
CREATE UNIQUE INDEX "SplitRule_beneficiaryId_key" ON "SplitRule"("beneficiaryId");
CREATE INDEX "SplitRule_userId_createdAt_idx" ON "SplitRule"("userId", "createdAt");

ALTER TABLE "SplitRule"
ADD CONSTRAINT "SplitRule_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitRule"
ADD CONSTRAINT "SplitRule_walletId_fkey"
FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitRule"
ADD CONSTRAINT "SplitRule_beneficiaryId_fkey"
FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitRule"
ADD CONSTRAINT "SplitRule_one_destination_check"
CHECK (
    ("destinationType" = 'WALLET' AND "walletId" IS NOT NULL AND "beneficiaryId" IS NULL)
    OR
    ("destinationType" = 'BENEFICIARY' AND "beneficiaryId" IS NOT NULL AND "walletId" IS NULL)
),
ADD CONSTRAINT "SplitRule_priority_check"
CHECK ("priority" BETWEEN 1 AND 10),
ADD CONSTRAINT "SplitRule_allocationValue_check"
CHECK (
    "allocationValue" > 0
    AND "allocationValue" = trunc("allocationValue", 2)
    AND ("allocationMethod" != 'PERCENTAGE' OR "allocationValue" <= 100)
);
