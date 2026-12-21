-- Optional semantic index. The deterministic evidence matcher remains the safety gate
-- until an approved embedding provider is configured and independently evaluated.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE "JobEmbedding" (
  "jobId" TEXT PRIMARY KEY REFERENCES "Job"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "model" TEXT NOT NULL,
  "dimensions" INTEGER NOT NULL CHECK ("dimensions" > 0),
  "embedding" vector(384) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "JobEmbedding_userId_idx" ON "JobEmbedding"("userId");
CREATE INDEX "JobEmbedding_embedding_hnsw_idx" ON "JobEmbedding" USING hnsw ("embedding" vector_cosine_ops);
