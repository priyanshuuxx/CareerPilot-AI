import { PrismaClient } from '@prisma/client';
import { QueueEvents } from 'bullmq';
import { expect, it } from 'vitest';
import { startDiscovery, withdrawnListingKeys } from './discovery.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;

it('identifies absent source listings as withdrawn without touching existing withdrawn rows', () => {
  expect(withdrawnListingKeys([
    { listingKey: 'greenhouse:board:1', withdrawnAt: null },
    { listingKey: 'greenhouse:board:2', withdrawnAt: new Date() },
    { listingKey: null, withdrawnAt: null },
  ], new Set(['greenhouse:board:1']))).toEqual([]);
  expect(withdrawnListingKeys([{ listingKey: 'greenhouse:board:2', withdrawnAt: null }], new Set())).toEqual(['greenhouse:board:2']);
});

it('treats an authorized empty provider response as a withdrawal signal', () => {
  expect(withdrawnListingKeys([{ listingKey: 'greenhouse:board:1', withdrawnAt: null }], new Set())).toEqual(['greenhouse:board:1']);
});

it.skipIf(!databaseUrl || !redisUrl)('retries failed ingestion and persists scheduled imports exactly once', async () => {
  const db = new PrismaClient({ datasourceUrl: databaseUrl! });
  const name = `careerpilot-discovery-test-${crypto.randomUUID()}`;
  const user = await db.user.create({ data: { email: `${name}@example.test`, passwordHash: 'synthetic-worker-fixture', profile: { create: { data: {
    name: 'Fixture', email: 'candidate@example.test', skills: ['React'], locations: ['Remote'], exclusions: [],
  } } } } });
  let fetches = 0;
  const discovery = await startDiscovery(db, redisUrl!, async () => {
    if (++fetches === 1) throw Error('Synthetic upstream timeout');
    return [{ externalId: 'one', title: 'Fixture Engineer', description: 'Required skills: React and TypeScript.', location: 'Remote', url: 'https://example.test/one' }];
  }, name);
  const events = new QueueEvents(name, { connection: { url: redisUrl! } });
  try {
    await events.waitUntilReady();
    // Use a future date to keep the periodic clock from picking up this fixture.
    const nextRun = new Date(Date.now() + 30_000);
    const schedule = await db.discoverySchedule.create({ data: {
      userId: user.id, provider: 'greenhouse', board: 'test', company: 'Fixture Co', hours: 1, nextRun, prepareDrafts: true,
    } });
    const data = { scheduleId: schedule.id, due: nextRun.toISOString() };
    const job = await discovery.queue.add('import', data, { jobId: 'test-run', attempts: 3, backoff: { type: 'exponential', delay: 10 } });
    await job.waitUntilFinished(events, 6000);
    expect(fetches).toBe(2);
    await expect(db.discoveryRun.findUnique({ where: { id: 'test-run' } })).resolves.toMatchObject({ status: 'completed', imported: 1, prepared: 1 });
    const execution = await db.agentExecution.findFirstOrThrow({ where: { userId: user.id, action: 'import_board' }, orderBy: { startedAt: 'desc' } });
    expect(execution.metadata).toMatchObject({ toolTrace: [{ tool: 'fetch_authorized_board', outputCount: 1 }] });
    const stale = await discovery.queue.add('import', data, { jobId: 'stale' });
    await stale.waitUntilFinished(events, 6000);
    expect(fetches).toBe(2);
    expect(await db.job.count({ where: { userId: user.id } })).toBe(1);
    expect(await db.application.count({ where: { job: { userId: user.id }, status: 'awaiting_approval', sentAt: null } })).toBe(1);
    await db.discoverySchedule.update({ where: { id: schedule.id }, data: { enabled: false, stopped: true } });
    const stopped = await discovery.queue.add('import', { scheduleId: schedule.id }, { jobId: 'stopped' });
    await stopped.waitUntilFinished(events, 6000);
    expect(fetches).toBe(2);
  } finally {
    await events.close();
    await discovery.worker.close();
    await discovery.queue.obliterate({ force: true });
    await discovery.queue.close();
    await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
}, 12000);

it.skipIf(!databaseUrl)('refreshes metadata without changing the listing id or creating a second row', async () => {
  const { importBoard } = await import('./discovery.js');
  const db = new PrismaClient({ datasourceUrl: databaseUrl! });
  const owner = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, passwordHash: 'fixture' } });
  try {
    const input = { provider: 'greenhouse', board: 'fixture', company: 'Fixture Co' } as const;
    const data = { externalId: 'once', title: 'Fixture Engineer', description: 'Required skills: React and TypeScript.', location: 'Remote', url: 'https://example.test/once' };
    const initial = await importBoard(db, input, owner.id, async () => [data]);
    const id = initial.jobs[0].id;
    await db.job.update({ where: { id }, data: { saved: true } });
    const date = new Date('2026-12-20T12:00:00Z');
    const second = await importBoard(db, input, owner.id, async () => [{ ...data, sourcePostedAt: date, sourceUpdatedAt: date }]);
    expect(second).toMatchObject({ imported: 0, duplicates: 1, jobs: [] });
    await importBoard(db, input, owner.id, async () => [{ ...data, sourceUpdatedAt: new Date('2026-12-19T12:00:00Z') }]);
    expect(await db.job.findMany({ where: { userId: owner.id } })).toMatchObject([{ id, saved: true, sourcePostedAt: date, sourceUpdatedAt: date }]);
  } finally { await db.user.delete({ where: { id: owner.id } }); await db.$disconnect(); }
});

it.skipIf(!databaseUrl)('deduplicates an ATS board listing against an existing attributed copy for its owner', async () => {
  const { importBoard } = await import('./discovery.js');
  const { listingIdentity } = await import('./job-identity.js');
  const db = new PrismaClient({ datasourceUrl: databaseUrl! });
  const owner = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, passwordHash: 'fixture' } });
  try {
    const storedUrl = 'https://boards.greenhouse.io/fixture/jobs/421?utm_source=manual';
    const date = new Date('2026-12-20T12:00:00Z');
    const vacancy = { title: 'Fixture Engineer', description: 'Required skills: React and TypeScript.', location: 'Remote' };
    const original = await db.job.create({ data: { ...vacancy, userId: owner.id, company: 'Fixture Co',
      fingerprint: 'synthetic-existing', source: 'manual', url: storedUrl, listingKey: listingIdentity(storedUrl), saved: true } });
    const result = await importBoard(db, { provider: 'greenhouse', board: 'fixture', company: 'Fixture Co' }, owner.id, async () => [{
      ...vacancy, externalId: '421', url: 'https://job-boards.greenhouse.io/fixture/jobs/421', sourcePostedAt: date,
    }]);
    expect(result).toMatchObject({ imported: 0, duplicates: 1 });
    expect(await db.job.findMany({ where: { userId: owner.id } })).toEqual([
      expect.objectContaining({ id: original.id, saved: true, source: 'manual', sourcePostedAt: date }),
    ]);
    expect(listingIdentity('https://example.test/fixture/jobs/421')).toBeUndefined();
  } finally { await db.user.delete({ where: { id: owner.id } }); await db.$disconnect(); }
});

it.skipIf(!databaseUrl)('deduplicates equivalent Greenhouse and Lever listings by conservative opportunity identity', async () => {
  const { importBoard } = await import('./discovery.js');
  const db = new PrismaClient({ datasourceUrl: databaseUrl! });
  const owner = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, passwordHash: 'fixture' } });
  try {
    const vacancy = { title: 'Frontend Engineer', description: 'Required skills: React and TypeScript.', location: 'Remote' };
    const greenhouse = await importBoard(db, { provider: 'greenhouse', board: 'fixture', company: 'Fixture Co' }, owner.id, async () => [{
      ...vacancy, externalId: 'gh-421', url: 'https://boards.greenhouse.io/fixture/jobs/421',
    }]);
    const lever = await importBoard(db, { provider: 'lever', board: 'fixture', company: 'Fixture Co' }, owner.id, async () => [{
      ...vacancy, externalId: 'lever-421', url: 'https://jobs.lever.co/fixture/123e4567-e89b-12d3-a456-426614174000',
    }]);
    expect(greenhouse.imported).toBe(1);
    expect(lever).toMatchObject({ imported: 0, duplicates: 1 });
    expect(await db.job.count({ where: { userId: owner.id } })).toBe(1);
  } finally { await db.user.delete({ where: { id: owner.id } }); await db.$disconnect(); }
});
