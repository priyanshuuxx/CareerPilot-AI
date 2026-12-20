-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ApplicationStatus" ADD VALUE 'sending';
ALTER TYPE "ApplicationStatus" ADD VALUE 'delivery_uncertain';
ALTER TYPE "ApplicationStatus" ADD VALUE 'applied';
ALTER TYPE "ApplicationStatus" ADD VALUE 'recruiter_replied';

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "attachmentName" TEXT,
ADD COLUMN     "gmailMailbox" TEXT,
ADD COLUMN     "gmailMessageId" TEXT,
ADD COLUMN     "gmailReplyId" TEXT,
ADD COLUMN     "gmailThreadId" TEXT,
ADD COLUMN     "recipient" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "GmailConnection" (
    "userId" TEXT NOT NULL,
    "encryptedToken" TEXT NOT NULL,
    "mailbox" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GmailConnection_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "GmailState" (
    "userId" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "verifier" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GmailState_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "GmailConnection" ADD CONSTRAINT "GmailConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailState" ADD CONSTRAINT "GmailState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

