import { PrismaClient } from '@prisma/client';
import { expect, it, vi } from 'vitest';
import { rankSemanticListings } from './semantic-ranking.js';
import { EMBEDDING_DIMENSIONS } from './semantic.js';

it.skipIf(!process.env.TEST_DATABASE_URL)('persists and refreshes owner-scoped vectors and excludes withdrawal', async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
  const addresses = [`${crypto.randomUUID()}@example.test`, `${crypto.randomUUID()}@example.test`];
  const provider = {
    model: 'fixture-orthogonal-vectors',
    embed: vi.fn(async (text: string) => Array.from({ length: EMBEDDING_DIMENSIONS }, (_, index) =>
      Number(index === (text.includes('typescript') ? 0 : 1)))),
  };
  try {
    const [owner, other] = await Promise.all(addresses.map(email => db.user.create({ data: { email, passwordHash: 'fixture' } })));
    const job = (userId: string, description: string, fingerprint: string) => db.job.create({ data: {
      userId, description, fingerprint, title: 'Engineer', location: 'Remote', source: 'fixture', company: 'Synthetic',
    } });
    const [related, unrelated, foreign] = await Promise.all([
      job(owner.id, 'typescript and browser development', 'related'),
      job(owner.id, 'mechanical engineering', 'unrelated'),
      job(other.id, 'typescript and browser development', 'foreign'),
    ]);
    const first = await rankSemanticListings(db, owner.id, provider, 'typescript', [related, unrelated, foreign]);
    expect(first).toEqual([{ jobId: related.id, model: provider.model, score: 1 }, { jobId: unrelated.id, model: provider.model, score: 0 }]);
    provider.embed.mockClear();
    expect(await rankSemanticListings(db, owner.id, provider, 'typescript', [related, unrelated])).toEqual(first);
    expect(provider.embed).toHaveBeenCalledTimes(1);
    const changed = await db.job.update({ where: { id: related.id }, data: { description: 'mechanical engineering' } });
    const withdrawn = await db.job.update({ where: { id: unrelated.id }, data: { withdrawnAt: new Date() } });
    expect(await rankSemanticListings(db, owner.id, provider, 'typescript', [changed, withdrawn])).toEqual([
      { jobId: related.id, model: provider.model, score: 0 },
    ]);
  } finally {
    await db.user.deleteMany({ where: { email: { in: addresses } } });
    await db.$disconnect();
  }
});
