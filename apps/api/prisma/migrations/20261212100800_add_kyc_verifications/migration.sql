CREATE TYPE "IdentityDocumentType" AS ENUM ('BVN', 'NIN');

CREATE TYPE "KycVerificationStatus" AS ENUM (
    'PENDING',
    'VERIFIED',
    'FAILED'
);

CREATE TABLE "KycVerification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "method" "IdentityDocumentType" NOT NULL,
    "status" "KycVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT NOT NULL,
    "providerReference" TEXT,
    "identifierLast4" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "KycVerification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "KycVerification_userId_createdAt_idx"
    ON "KycVerification"("userId", "createdAt");

CREATE INDEX "KycVerification_provider_providerReference_idx"
    ON "KycVerification"("provider", "providerReference");

ALTER TABLE "KycVerification"
    ADD CONSTRAINT "KycVerification_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
