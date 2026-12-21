import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { runtimeConfig } from './runtime-config.js';
import { startDiscovery } from './discovery.js';
import { purgeExpiredAuditLogs } from './retention.js';

/** Standalone background process for deployments that separate API and workers. */
export async function startWorker() {
  const config = runtimeConfig(process.env);
  if (!config.REDIS_URL) throw new Error('REDIS_URL is required for the worker process');
  const db = new PrismaClient();
  const discovery = await startDiscovery(db, config.REDIS_URL);
  const retention = setInterval(() => { void purgeExpiredAuditLogs(db).catch(error => console.error(JSON.stringify({ event: 'retention_failed', error: error instanceof Error ? error.message : 'unknown' }))); }, 24 * 60 * 60 * 1000);
  await purgeExpiredAuditLogs(db).catch(() => {});
  const shutdown = async () => { clearInterval(retention); await discovery.close(); await db.$disconnect(); };
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void shutdown(); });
  return { close: shutdown, discovery };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await startWorker();
  console.info(JSON.stringify({ event: 'worker_listening', queue: 'careerpilot-discovery', retention: 'daily' }));
}
