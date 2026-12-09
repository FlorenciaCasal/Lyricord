CREATE TABLE "AccountDeletionRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "revenueCatAppUserId" TEXT NOT NULL,
    "revenueCatStatus" TEXT NOT NULL DEFAULT 'pending',
    "revenueCatAttempts" INTEGER NOT NULL DEFAULT 0,
    "revenueCatNextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revenueCatLastError" TEXT,
    "revenueCatCompletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountDeletionRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DeletedMobileSession" (
    "tokenHash" TEXT NOT NULL,
    "accountDeletionRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeletedMobileSession_pkey" PRIMARY KEY ("tokenHash")
);

CREATE UNIQUE INDEX "AccountDeletionRequest_userId_key" ON "AccountDeletionRequest"("userId");
CREATE INDEX "AccountDeletionRequest_revenueCatStatus_revenueCatNextAttemptAt_idx" ON "AccountDeletionRequest"("revenueCatStatus", "revenueCatNextAttemptAt");
CREATE INDEX "DeletedMobileSession_accountDeletionRequestId_idx" ON "DeletedMobileSession"("accountDeletionRequestId");

ALTER TABLE "DeletedMobileSession" ADD CONSTRAINT "DeletedMobileSession_accountDeletionRequestId_fkey" FOREIGN KEY ("accountDeletionRequestId") REFERENCES "AccountDeletionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
