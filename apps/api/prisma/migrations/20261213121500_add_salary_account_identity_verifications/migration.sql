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

CREATE INDEX "SalaryAccountIdentityVerification_userId_createdAt_idx"
    ON "SalaryAccountIdentityVerification"("userId", "createdAt");
CREATE INDEX "SalaryAccountIdentityVerification_provider_providerReferenc_idx"
    ON "SalaryAccountIdentityVerification"("provider", "providerReference");

ALTER TABLE "SalaryAccountIdentityVerification"
    ADD CONSTRAINT "SalaryAccountIdentityVerification_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
