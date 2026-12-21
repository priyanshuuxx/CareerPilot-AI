import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { runtimeConfig } from './runtime-config.js';
import { startDiscovery } from './discovery.js';
import { purgeExpiredAuditLogs } from './retention.js';
import { gmailConfigured } from './gmail.js';
import { startGmailSyncWorker } from './gmail-sync.js';

export async function notifyDueFollowUps(db: Pick<PrismaClient, 'application' | 'notification'>, now = new Date()) {
  const due = await db.application.findMany({
    where: { followUpAt: { lte: now }, status: { in: ['applied', 'recruiter_replied', 'external_reported'] } },
    select: { id: true, followUpAt: true, job: { select: { userId: true, title: true, company: true } } }, take: 200,
  });
  let created = 0;
  for (const item of due) {
    const message = `Follow-up due for ${item.job.title} at ${item.job.company}.`;
    const existing = await db.notification.findFirst({ where: { userId: item.job.userId, kind: 'follow_up_due', message } });
    if (existing) continue;
    await db.notification.create({ data: { userId: item.job.userId, kind: 'follow_up_due', message } });
    created++;
  }
  return { due: due.length, created };
}

/** Standalone background process for deployments that separate API and workers. */
export async function startWorker() {
  const config = runtimeConfig(process.env);
  if (!config.REDIS_URL) throw new Error('REDIS_URL is required for the worker process');
  const db = new PrismaClient();
  const discovery = await startDiscovery(db, config.REDIS_URL);
  let gmailSync: Awaited<ReturnType<typeof startGmailSyncWorker>> | undefined;
  try {
    if (gmailConfigured()) gmailSync = await startGmailSyncWorker(db, config.REDIS_URL);
  } catch (error) {
    await discovery.close();
    await db.$disconnect();
    throw error;
  }
  const scheduledMaintenance = async () => {
    await purgeExpiredAuditLogs(db);
    await notifyDueFollowUps(db);
  };
  const retention = setInterval(() => { void scheduledMaintenance().catch(error => console.error(JSON.stringify({ event: 'maintenance_failed', error: error instanceof Error ? error.message : 'unknown' }))); }, 24 * 60 * 60 * 1000);
  await scheduledMaintenance().catch(() => {});
  const shutdown = async () => { clearInterval(retention); await Promise.all([discovery.close(), gmailSync?.close()]); await db.$disconnect(); };
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void shutdown(); });
  return { close: shutdown, discovery };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await startWorker();
  console.info(JSON.stringify({ event: 'worker_listening', queue: 'careerpilot-discovery', retention: 'daily' }));
}
