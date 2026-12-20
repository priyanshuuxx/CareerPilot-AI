import { PrismaClient } from '@prisma/client';
import { QueueEvents } from 'bullmq';
import { expect, it } from 'vitest';
import { startDiscovery } from './discovery.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;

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
