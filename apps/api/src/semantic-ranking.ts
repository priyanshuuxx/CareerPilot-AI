import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { createEmbedding, type EmbeddingProvider } from './semantic.js';

type Listing = { id: string; title: string; description: string; withdrawnAt?: Date | null };
const freshnessKey = (job: Listing) => createHash('sha256').update(JSON.stringify([job.title, job.description])).digest('hex');
export const semanticScoreThreshold = 0.4;
export const semanticListingLimit = 20;

export async function rankSemanticListings(db: PrismaClient, userId: string, provider: EmbeddingProvider, candidateText: string, listings: Listing[]) {
  const activeListings = listings.filter(job => !job.withdrawnAt).slice(0, semanticListingLimit);
  if (!candidateText.trim() || !activeListings.length) return [];
  const candidates = activeListings.map(job => ({ ...job, contentKey: freshnessKey(job) }));
  const existing = await db.$queryRaw<{ jobId: string; contentKey: string | null }[]>`
    SELECT "jobId", "contentKey" FROM "JobEmbedding"
    WHERE "userId" = ${userId} AND "model" = ${provider.model}
      AND "jobId" IN (${Prisma.join(candidates.map(job => job.id))})
  `;
  const cached = new Map(existing.map(row => [row.jobId, row.contentKey]));
  for (const job of candidates) {
    if (cached.get(job.id) === job.contentKey) continue;
    const embedding = await createEmbedding(provider, `${job.title}\n${job.description}`);
    // Recheck the source text and tenant at write time in case a source sync refreshed the listing.
    await db.$executeRaw`
      INSERT INTO "JobEmbedding" ("jobId", "userId", "model", "dimensions", "contentKey", "embedding", "updatedAt")
      SELECT "id", "userId", ${embedding.model}, ${embedding.dimensions}, ${job.contentKey}, ${embedding.literal}::vector, NOW()
      FROM "Job" WHERE "id" = ${job.id} AND "userId" = ${userId}
        AND "title" = ${job.title} AND "description" = ${job.description} AND "withdrawnAt" IS NULL
      ON CONFLICT ("jobId") DO UPDATE SET
        "model" = EXCLUDED."model", "dimensions" = EXCLUDED."dimensions",
        "contentKey" = EXCLUDED."contentKey", "embedding" = EXCLUDED."embedding", "updatedAt" = NOW()
      WHERE "JobEmbedding"."userId" = EXCLUDED."userId"
    `;
  }
  const query = await createEmbedding(provider, candidateText);
  const values = Prisma.join(candidates.map(job => Prisma.sql`(${job.id}, ${job.contentKey})`));
  return db.$queryRaw<{ jobId: string; model: string; score: number }[]>`
    SELECT e."jobId", e."model", 1 - (e."embedding" <=> ${query.literal}::vector) AS "score"
    FROM "JobEmbedding" e
    JOIN (VALUES ${values}) snapshot("jobId", "contentKey")
      ON e."jobId" = snapshot."jobId" AND e."contentKey" = snapshot."contentKey"
    JOIN "Job" job ON job."id" = e."jobId" AND job."userId" = ${userId} AND job."withdrawnAt" IS NULL
    WHERE e."userId" = ${userId} AND e."model" = ${query.model}
    ORDER BY e."embedding" <=> ${query.literal}::vector
    LIMIT ${semanticListingLimit}
  `;
}
