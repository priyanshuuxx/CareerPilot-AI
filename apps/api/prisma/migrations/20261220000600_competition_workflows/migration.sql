-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ApplicationStatus" ADD VALUE 'external_reported';
ALTER TYPE "ApplicationStatus" ADD VALUE 'assessment';
ALTER TYPE "ApplicationStatus" ADD VALUE 'shortlisted';
ALTER TYPE "ApplicationStatus" ADD VALUE 'interview_scheduled';
ALTER TYPE "ApplicationStatus" ADD VALUE 'offer_received';
ALTER TYPE "ApplicationStatus" ADD VALUE 'rejected';
ALTER TYPE "ApplicationStatus" ADD VALUE 'blocked';

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "channel" TEXT,
ADD COLUMN     "followUpAt" TIMESTAMP(3),
ADD COLUMN     "matchScore" INTEGER,
ADD COLUMN     "notes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "resumeId" TEXT,
ADD COLUMN     "submissionReference" TEXT;

-- AlterTable
ALTER TABLE "ApplicationEvent" ADD COLUMN     "note" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'workflow';

-- AlterTable
ALTER TABLE "DiscoveryRun" ADD COLUMN     "error" TEXT,
ADD COLUMN     "prepared" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "DiscoverySchedule" ADD COLUMN     "localTime" TEXT,
ADD COLUMN     "prepareDrafts" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stopped" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'UTC';

-- CreateTable
CREATE TABLE "CompanyCheck" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "status" TEXT NOT NULL,
    "evidence" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecruiterContact" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "jobId" TEXT,
    "name" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "evidence" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecruiterContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecisionEvent" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "detail" JSONB NOT NULL,
    "durationMs" INTEGER,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DecisionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResumeReview" (
    "id" TEXT NOT NULL,
    "resumeId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "artifact" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "ResumeReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CompanyCheck_jobId_createdAt_idx" ON "CompanyCheck"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "RecruiterContact_userId_createdAt_idx" ON "RecruiterContact"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RecruiterContact_userId_company_email_key" ON "RecruiterContact"("userId", "company", "email");

-- CreateIndex
CREATE INDEX "DecisionEvent_jobId_createdAt_idx" ON "DecisionEvent"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "ResumeReview_resumeId_createdAt_idx" ON "ResumeReview"("resumeId", "createdAt");

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyCheck" ADD CONSTRAINT "CompanyCheck_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruiterContact" ADD CONSTRAINT "RecruiterContact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruiterContact" ADD CONSTRAINT "RecruiterContact_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionEvent" ADD CONSTRAINT "DecisionEvent_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeReview" ADD CONSTRAINT "ResumeReview_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeReview" ADD CONSTRAINT "ResumeReview_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

