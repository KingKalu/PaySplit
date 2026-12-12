CREATE TYPE "BeneficiaryCategory" AS ENUM (
    'FAMILY',
    'PERSONAL',
    'RENT',
    'UTILITIES',
    'EDUCATION',
    'BILLS',
    'OTHER'
);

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

CREATE INDEX "Beneficiary_userId_deletedAt_createdAt_idx"
ON "Beneficiary"("userId", "deletedAt", "createdAt");

ALTER TABLE "Beneficiary"
ADD CONSTRAINT "Beneficiary_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
