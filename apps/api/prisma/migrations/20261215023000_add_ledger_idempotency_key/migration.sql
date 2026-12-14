ALTER TABLE "LedgerTransaction"
ADD COLUMN "idempotencyKey" VARCHAR(255);

CREATE UNIQUE INDEX "LedgerTransaction_userId_idempotencyKey_key"
ON "LedgerTransaction"("userId", "idempotencyKey");
