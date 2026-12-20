-- CreateTable
CREATE TABLE "DiscoverySchedule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "board" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "hours" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "nextRun" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscoverySchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscoveryRun" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "imported" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscoveryRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiscoverySchedule_enabled_nextRun_idx" ON "DiscoverySchedule"("enabled", "nextRun");

-- CreateIndex
CREATE UNIQUE INDEX "DiscoverySchedule_userId_provider_board_key" ON "DiscoverySchedule"("userId", "provider", "board");

-- CreateIndex
CREATE INDEX "DiscoveryRun_scheduleId_createdAt_idx" ON "DiscoveryRun"("scheduleId", "createdAt");

-- AddForeignKey
ALTER TABLE "DiscoverySchedule" ADD CONSTRAINT "DiscoverySchedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscoveryRun" ADD CONSTRAINT "DiscoveryRun_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "DiscoverySchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

