CREATE TABLE "AgentExecution" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "agent" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "durationMs" INTEGER,
  "error" TEXT,
  "metadata" JSONB NOT NULL,
  CONSTRAINT "AgentExecution_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AgentExecution_userId_startedAt_idx" ON "AgentExecution"("userId", "startedAt");
CREATE INDEX "AgentExecution_agent_startedAt_idx" ON "AgentExecution"("agent", "startedAt");
ALTER TABLE "AgentExecution" ADD CONSTRAINT "AgentExecution_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
