-- Persist explicit automation policy and structured application evidence.
ALTER TABLE "Application" ADD COLUMN "formAnswers" JSONB;
ALTER TABLE "Application" ADD COLUMN "actionEvidence" JSONB;
ALTER TABLE "Application" ADD COLUMN "policyDecision" JSONB;

CREATE TABLE "AutomationPolicy" (
  "userId" TEXT NOT NULL,
  "autoApprove" BOOLEAN NOT NULL DEFAULT false,
  "allowedChannels" JSONB NOT NULL DEFAULT '[]',
  "maxDailySends" INTEGER NOT NULL DEFAULT 10,
  "requireVerifiedDelivery" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AutomationPolicy_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "AutomationPolicy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
