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

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccountWebhookEvent_providerEventId_key" ON "SalaryAccountWebhookEvent"("providerEventId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccountWebhookEvent_providerTransactionId_key" ON "SalaryAccountWebhookEvent"("providerTransactionId");

-- CreateIndex
CREATE INDEX "SalaryAccountWebhookEvent_providerReference_eventCreatedAt_idx" ON "SalaryAccountWebhookEvent"("providerReference", "eventCreatedAt");

-- CreateIndex
CREATE INDEX "SalaryAccountWebhookEvent_transactionReference_idx" ON "SalaryAccountWebhookEvent"("transactionReference");
