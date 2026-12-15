CREATE TYPE "NotificationType" AS ENUM (
  'SALARY_RECEIVED',
  'TRANSFER_SUCCEEDED',
  'TRANSFER_FAILED',
  'MONTHLY_SPLIT_SUMMARY'
);

CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL');

CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

CREATE TABLE "NotificationPreference" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "salaryReceivedEmail" BOOLEAN NOT NULL DEFAULT true,
  "transferEmail" BOOLEAN NOT NULL DEFAULT true,
  "monthlySummaryEmail" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notification" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "type" "NotificationType" NOT NULL,
  "channel" "NotificationChannel" NOT NULL DEFAULT 'EMAIL',
  "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
  "subject" VARCHAR(200) NOT NULL,
  "body" TEXT NOT NULL,
  "reference" VARCHAR(100) NOT NULL,
  "providerId" TEXT,
  "failureReason" TEXT,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NotificationPreference_userId_key"
ON "NotificationPreference"("userId");
CREATE UNIQUE INDEX "Notification_reference_key"
ON "Notification"("reference");
CREATE INDEX "Notification_userId_createdAt_idx"
ON "Notification"("userId", "createdAt");
CREATE INDEX "Notification_status_createdAt_idx"
ON "Notification"("status", "createdAt");

ALTER TABLE "NotificationPreference"
ADD CONSTRAINT "NotificationPreference_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Notification"
ADD CONSTRAINT "Notification_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
