ALTER TABLE "Job" ADD COLUMN "sourceBoard" TEXT;
ALTER TABLE "Job" ADD COLUMN "lastSeenAt" TIMESTAMP(3);
ALTER TABLE "Job" ADD COLUMN "withdrawnAt" TIMESTAMP(3);
CREATE INDEX "Job_userId_sourceBoard_idx" ON "Job"("userId", "sourceBoard");
