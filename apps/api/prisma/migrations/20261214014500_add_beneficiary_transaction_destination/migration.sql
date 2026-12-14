ALTER TABLE "LedgerTransaction"
ADD COLUMN "beneficiaryId" UUID;

CREATE INDEX "LedgerTransaction_userId_beneficiaryId_createdAt_idx"
ON "LedgerTransaction"("userId", "beneficiaryId", "createdAt");

ALTER TABLE "LedgerTransaction"
ADD CONSTRAINT "LedgerTransaction_beneficiaryId_fkey"
FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LedgerEntry"
ADD CONSTRAINT "LedgerEntry_amount_positive_check"
CHECK ("amount" > 0);
