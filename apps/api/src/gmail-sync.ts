import type { Application, GmailConnection, PrismaClient } from '@prisma/client';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { accessToken, gmailConfigured, loadToken, readThread, threadEvidence } from './gmail.js';

export class GmailSyncError extends Error {
  constructor(message: string, readonly status: 409 | 502) { super(message); }
}

type Transport = {
  accessToken: typeof accessToken;
  readThread: typeof readThread;
};
const liveTransport: Transport = { accessToken, readThread };

export async function syncTrackedGmailThread(
  db: PrismaClient, item: Application, connection: GmailConnection, options: {
    now?: Date; scheduled?: boolean; transport?: Transport;
  } = {},
) {
  const { now = new Date(), scheduled = false, transport = liveTransport } = options;
  const { userId, encryptedToken, mailbox } = connection;
  const { gmailThreadId, gmailMessageId, recipient } = item;
  if (!gmailThreadId || !gmailMessageId || !recipient || item.gmailMailbox !== mailbox) {
    throw new GmailSyncError('The application has no verifiable thread for the connected Gmail account', 409);
  }
  if (item.status === 'sending' && item.sentAt && now.getTime() - item.sentAt.getTime() < 60_000) {
    throw new GmailSyncError('A send attempt is still in progress', 409);
  }
  let evidence: ReturnType<typeof threadEvidence>;
  try {
    const token = await transport.accessToken(loadToken(encryptedToken, userId));
    evidence = threadEvidence(await transport.readThread(token, gmailThreadId), gmailMessageId, recipient);
  } catch {
    throw new GmailSyncError('Unable to sync this Gmail thread', 502);
  }
  if (!evidence.delivered) throw new GmailSyncError('The sent message is currently unverified', 409);
  return db.$transaction(async tx => {
    // Claim the application row before writing thread evidence. Concurrent requests then
    // re-read the persisted reply state while the claim holds the row lock.
    const claim = await tx.application.updateMany({
      where: { id: item.id, gmailThreadId, gmailMessageId, gmailMailbox: mailbox,
        job: { userId, user: { gmail: { is: { encryptedToken, ...(scheduled && { syncEnabled: true }) } } } } },
      data: { gmailCheckedAt: now },
    });
    if (!claim.count) throw new GmailSyncError('The application or Gmail connection changed during sync', 409);
    const current = await tx.application.findUniqueOrThrow({ where: { id: item.id } });
    const thread = await tx.emailThread.upsert({
      where: { userId_externalId: { userId, externalId: gmailThreadId } },
      create: { userId, externalId: gmailThreadId, mailbox, subject: current.subject },
      update: {},
    });
    if (thread.mailbox !== mailbox) throw new GmailSyncError('Thread evidence belongs to a different Gmail account', 409);
    await tx.emailMessage.upsert({
      where: { threadId_externalId: { threadId: thread.id, externalId: gmailMessageId } },
      create: { threadId: thread.id, externalId: gmailMessageId, direction: 'outbound',
        subject: current.subject, sentAt: current.sentAt, metadata: { verified: true } },
      update: {},
    });
    const replyId = evidence.replyId;
    const classification = 'Subject-only signal for candidate review';
    const category = evidence.category ?? 'tracked_reply';
    const newReply = replyId ? (await tx.emailMessage.createMany({
      data: [{ threadId: thread.id, externalId: replyId, direction: 'inbound', category, metadata: { classification } }],
      skipDuplicates: true,
    })).count > 0 : false;
    const knownReply = current.gmailReplyId ?? replyId;
    const next = knownReply ? 'recruiter_replied' : 'applied';
    const mayAdvance = ['sending', 'delivery_uncertain', 'applied'].includes(current.status) && current.status !== next;
    const record = await tx.application.update({
      where: { id: current.id }, data: { status: mayAdvance ? next : current.status, emailThreadId: thread.id,
        gmailReplyId: newReply ? replyId : knownReply, ...(mayAdvance && { events: { create: { status: next, source: scheduled ? 'automation' : 'gmail' } } }) },
    });
    if (newReply && current.gmailReplyId !== replyId) {
      await tx.notification.create({ data: { userId, kind: 'recruiter_reply', message: `New recruiter reply for ${current.subject}` } });
      await tx.decisionEvent.create({ data: { jobId: current.jobId, step: 'email_monitoring', outcome: category, detail: { classification, replyId } } });
    }
    return record;
  });
}

const intervalMs = 15 * 60_000;

export async function syncScheduledGmail(db: PrismaClient, options: { now?: Date; transport?: Transport } = {}) {
  const { now = new Date(), transport } = options;
  const summary = { checked: 0, failed: 0 };
  if (!transport && !gmailConfigured()) return summary;
  const applications = await db.application.findMany({
    where: { gmailThreadId: { not: null }, gmailMessageId: { not: null }, gmailMailbox: { not: null }, recipient: { not: null },
      status: { in: ['applied', 'delivery_uncertain', 'sending', 'recruiter_replied', 'shortlisted', 'assessment', 'interview_scheduled'] },
      OR: [{ gmailCheckedAt: null }, { gmailCheckedAt: { lte: new Date(now.getTime() - intervalMs) } }],
      job: { user: { demo: false, gmail: { is: { syncEnabled: true } } } } },
    orderBy: [{ gmailCheckedAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }], take: 25,
    include: { job: { select: { user: { select: { gmail: true } } } } },
  });
  for (const { job, ...item } of applications) {
    const connection = job.user.gmail;
    if (!connection?.syncEnabled) continue;
    try {
      await syncTrackedGmailThread(db, item, connection, { scheduled: true, now, transport });
      summary.checked++;
    } catch {
      // A failed thread should yield its place in the bounded sweep until the next interval.
      await db.application.updateMany({ where: { id: item.id, gmailCheckedAt: item.gmailCheckedAt }, data: { gmailCheckedAt: now } });
      summary.failed++;
    }
  }
  return summary;
}

export async function startGmailSyncWorker(db: PrismaClient, redisUrl: string, name = 'careerpilot-gmail-sync') {
  const connection: ConnectionOptions = { url: redisUrl, connectTimeout: 3000, maxRetriesPerRequest: null };
  const queue = new Queue(name, { connection });
  const reportError = (error: Error) => console.error(JSON.stringify({ event: 'gmail_sync_worker_error', type: error.name }));
  queue.on('error', reportError);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      (async () => {
        await queue.setGlobalConcurrency(1);
        await queue.upsertJobScheduler('tracked-mailbox-clock', { every: 60_000 }, {
          name: 'sync', data: {}, opts: { removeOnComplete: 10, removeOnFail: 20 },
        });
      })(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Gmail sync queue startup timed out')), 5000); }),
    ]);
  } catch (error) {
    await queue.disconnect();
    throw error;
  } finally {
    clearTimeout(timer);
  }
  const worker = new Worker(name, () => syncScheduledGmail(db), { connection });
  worker.on('error', reportError);
  // BullMQ removes its own Redis listeners during close(). Keep an explicit
  // terminal error observer on both clients so a late socket-close rejection
  // cannot become an unhandled process rejection during shutdown.
  void Promise.all([queue.client, worker.client]).then(clients => {
    for (const client of clients) client.on('error', reportError);
  }).catch(reportError);
  return { close: async (force = false) => {
    await worker.close(force);
    if (force) queue.disconnect();
    else await queue.close();
  } };
}
