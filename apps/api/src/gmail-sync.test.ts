import { PrismaClient } from '@prisma/client';
import { Queue } from 'bullmq';
import { expect, it, vi } from 'vitest';
import { storeToken } from './gmail.js';
import { startGmailSyncWorker, syncScheduledGmail, syncTrackedGmailThread } from './gmail-sync.js';

const url = process.env.TEST_DATABASE_URL;
const redis = process.env.TEST_REDIS_URL;

it.skipIf(!redis)('shares one scheduler and one global job slot between worker processes', async () => {
  vi.stubEnv('GMAIL_CLIENT_ID', '');
  const db = new PrismaClient();
  const name = `fixture-gmail-${crypto.randomUUID()}`;
  const inspection = new Queue(name, { connection: { url: redis } });
  // BullMQ may emit a final ioredis close error while the disposable queue is
  // being torn down. It is not a workflow failure, but must be observed so
  // Vitest does not classify clean teardown as an unhandled rejection.
  inspection.on('error', () => undefined);
  // BullMQ removes its own listener while closing; retain a terminal observer
  // on the underlying ioredis client for late socket-close rejections.
  (await inspection.client).on('error', () => undefined);
  const processes: Awaited<ReturnType<typeof startGmailSyncWorker>>[] = [];
  try {
    processes.push(await startGmailSyncWorker(db, redis!, name));
    processes.push(await startGmailSyncWorker(db, redis!, name));
    expect(await inspection.getGlobalConcurrency()).toBe(1);
    expect(await inspection.getJobSchedulersCount()).toBe(1);
    expect(await inspection.getJobScheduler('tracked-mailbox-clock')).toMatchObject({ every: 60_000 });
  } finally {
    await Promise.all(processes.map(process => process.close(true)));
    await inspection.obliterate({ force: true });
    // Force-disconnect the disposable inspection client. A graceful ioredis
    // QUIT can reject after Vitest has completed when the Redis service closes
    // the socket concurrently; this test does not need that client anymore.
    inspection.disconnect();
    await db.$disconnect();
    vi.unstubAllEnvs();
  }
});

it.skipIf(!url)('schedules only opted-in tracked threads and deduplicates concurrent or repeated reply evidence', async () => {
  vi.stubEnv('GMAIL_TOKEN_KEY', '43'.repeat(32));
  const db = new PrismaClient({ datasourceUrl: url });
  const users: string[] = [];
  const mailbox = 'candidate@example.test';
  const threadId = crypto.randomUUID();
  const now = new Date();
  const createFixture = async (syncEnabled: boolean) => {
    const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, passwordHash: 'synthetic' } });
    users.push(user.id);
    const connection = await db.gmailConnection.create({ data: { userId: user.id, mailbox,
      encryptedToken: storeToken('authorized-fixture-token', user.id), syncEnabled } });
    const item = await db.application.create({ data: { status: 'applied', subject: 'Engineer application', body: 'Synthetic',
      gmailMailbox: mailbox, gmailThreadId: threadId, gmailMessageId: 'sent', recipient: 'talent@example.test',
      job: { create: { userId: user.id, title: 'Engineer', company: 'Example', location: 'Remote',
        description: 'Synthetic fixture', source: 'manual', fingerprint: crypto.randomUUID() } } } });
    return { user, connection, item };
  };
  const outbound = { id: 'sent', labelIds: ['SENT'] };
  const reply = (id: string) => ({ id, labelIds: ['INBOX'], payload: { headers: [
    { name: 'From', value: 'Talent <talent@example.test>' },
    { name: 'Subject', value: 'Interview invitation' },
  ] } });
  let messages = [outbound, reply('reply-first')];
  const transport = {
    accessToken: vi.fn(async (token: string) => {
      expect(token).toBe('authorized-fixture-token');
      return 'fixture-access';
    }),
    readThread: vi.fn(async (token: string, id: string) => {
      expect(token).toBe('fixture-access');
      expect(id).toBe(threadId);
      return { messages };
    }),
  };
  try {
    const enabled = await createFixture(true);
    const disabled = await createFixture(false);
    // Run a scheduled sweep and a manual check against the same application concurrently.
    await Promise.all([
      syncScheduledGmail(db, { now, transport }),
      syncTrackedGmailThread(db, enabled.item, enabled.connection, { now, transport }),
    ]);
    expect(await db.application.findUniqueOrThrow({ where: { id: enabled.item.id } })).toMatchObject({
      status: 'recruiter_replied', gmailReplyId: 'reply-first', gmailCheckedAt: now,
    });
    expect(await db.application.findUniqueOrThrow({ where: { id: disabled.item.id } })).toMatchObject({
      status: 'applied', gmailReplyId: null, gmailCheckedAt: null,
    });
    const notifications = () => db.notification.count({ where: { userId: enabled.user.id, kind: 'recruiter_reply' } });
    expect(await notifications()).toBe(1);
    const calls = transport.readThread.mock.calls.length;
    await syncScheduledGmail(db, { now: new Date(now.getTime() + 1000), transport });
    expect(transport.readThread.mock.calls.length).toBe(calls);
    messages = [...messages, reply('reply-second')];
    await syncTrackedGmailThread(db, enabled.item, enabled.connection, { transport });
    messages = [outbound, reply('reply-first')];
    await syncTrackedGmailThread(db, enabled.item, enabled.connection, { transport });
    expect(await notifications()).toBe(2);
    expect(await db.application.findUniqueOrThrow({ where: { id: enabled.item.id } })).toMatchObject({
      gmailReplyId: 'reply-second',
    });
    expect(await db.emailMessage.findMany({ where: { thread: { userId: enabled.user.id }, direction: 'inbound' },
      select: { category: true, bodyPreview: true } })).toEqual([
      { category: 'possible_interview', bodyPreview: null }, { category: 'possible_interview', bodyPreview: null },
    ]);
    expect(await db.emailThread.count({ where: { userId: disabled.user.id } })).toBe(0);
  } finally {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
    vi.unstubAllEnvs();
  }
});
