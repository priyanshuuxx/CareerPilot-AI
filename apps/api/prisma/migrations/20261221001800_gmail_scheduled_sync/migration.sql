ALTER TABLE "Application" ADD COLUMN "gmailCheckedAt" TIMESTAMP(3);
ALTER TABLE "GmailConnection" ADD COLUMN "syncEnabled" BOOLEAN NOT NULL DEFAULT false;
