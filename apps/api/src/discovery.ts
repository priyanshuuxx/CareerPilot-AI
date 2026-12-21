import type { Prisma, PrismaClient } from '@prisma/client';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { digest } from './auth.js';
import { listingIdentity, opportunityIdentity } from './job-identity.js';
import { getBoard } from './sources.js';
import { prepareDraft } from './quality.js';
import type { ToolTraceEntry } from './agent-runtime.js';
import { nextDiscovery } from './scheduling.js';
import type { Candidate } from './assessment.js';

type Run = { scheduleId: string; due?: string };
type Work = Run | Record<string, never>;
const retry = { attempts: 3, backoff: { type: 'exponential', delay: 3000 }, removeOnComplete: 100, removeOnFail: 100 };
const clockIntervalMs = 60_000;

export function withdrawnListingKeys(existing: { listingKey: string | null; withdrawnAt: Date | null }[], present: Set<string>) {
  return existing.filter(item => item.listingKey && !present.has(item.listingKey) && !item.withdrawnAt).map(item => item.listingKey as string);
}

export async function importBoard(
  db: Pick<Prisma.TransactionClient, 'job'>,
  input: { provider: 'greenhouse' | 'lever'; board: string; company: string },
  userId: string,
  fetchJobs = getBoard,
) {
  const candidates = await fetchJobs(input);
  const records = candidates.flatMap(({ externalId, title, location, description, url, sourcePostedAt, sourceUpdatedAt }) => {
    if (title.trim().length < 2 || description.trim().length < 30 || !/^https?:\/\//i.test(url) || URL.canParse(url) === false) return [];
    return [{ title: title.trim().slice(0, 160), location: location.trim().slice(0, 160),
      description: description.trim().slice(0, 30000), url: url.length <= 2000 ? url : undefined,
      company: input.company, userId, source: input.provider, sourceBoard: input.board, lastSeenAt: new Date(), withdrawnAt: null,
      sourcePostedAt, sourceUpdatedAt, listingKey: listingIdentity(url), fingerprint: digest(JSON.stringify([input.provider, input.board, externalId])) }];
  });
  const canonicalKeys = records.map(record => record.listingKey).filter((key): key is string => Boolean(key));
  const existing = canonicalKeys.length ? await db.job.findMany({
    where: { userId, source: { in: ['manual', 'csv', 'greenhouse', 'lever'] } },
    select: { id: true, title: true, company: true, location: true, url: true, listingKey: true },
  }) : [];
  const existingByOpportunity = new Map(existing.map(job => [opportunityIdentity(job), job])
    .filter((entry): entry is [string, typeof existing[number]] => Boolean(entry[0])));
  const seenOpportunities = new Set<string>();
  const candidatesToInsert = records.filter(record => {
    const opportunity = opportunityIdentity(record);
    if (opportunity && (seenOpportunities.has(opportunity) || existingByOpportunity.has(opportunity))) return false;
    if (opportunity) seenOpportunities.add(opportunity);
    return !existing.some(job => job.listingKey === record.listingKey);
  });
  const jobs = await db.job.createManyAndReturn({ data: candidatesToInsert, skipDuplicates: true });
  const inserted = new Set(jobs.map(job => job.fingerprint));
  for (const record of records) {
    if (inserted.has(record.fingerprint)) continue;
    const key = record.listingKey;
    const opportunity = opportunityIdentity(record);
    const duplicate = (opportunity ? existingByOpportunity.get(opportunity) : undefined)
      ?? (key ? await db.job.findUnique({ where: { userId_listingKey: { userId, listingKey: key } }, select: { id: true } }) : null);
    const where = duplicate ? { userId, id: duplicate.id } : { userId, fingerprint: record.fingerprint };
    if (record.sourcePostedAt) await db.job.updateMany({ where: { ...where, sourcePostedAt: null }, data: { sourcePostedAt: record.sourcePostedAt } });
    if (record.sourceUpdatedAt) await db.job.updateMany({ where: { ...where,
      OR: [{ sourceUpdatedAt: null }, { sourceUpdatedAt: { lt: record.sourceUpdatedAt } }] },
      data: { sourceUpdatedAt: record.sourceUpdatedAt } });
    await db.job.updateMany({ where, data: { lastSeenAt: new Date(), withdrawnAt: null } });
  }
  const present = new Set(records.map(record => record.listingKey).filter((key): key is string => Boolean(key)));
  await db.job.updateMany({ where: { userId, source: input.provider, sourceBoard: input.board,
    ...(present.size ? { listingKey: { not: { in: [...present] } } } : {}), withdrawnAt: null }, data: { withdrawnAt: new Date() } });
  return { imported: jobs.length, duplicates: records.length - jobs.length, skipped: candidates.length - records.length, jobs };
}

export async function startDiscovery(db: PrismaClient, redisUrl: string, fetchJobs: typeof getBoard = getBoard, queueName = 'careerpilot-discovery') {
  const connection: ConnectionOptions = { url: redisUrl, connectTimeout: 3000, maxRetriesPerRequest: null };
  const queue = new Queue<Work, void, string>(queueName, { connection });
  const activeControllers = new Map<string, AbortController>();
  const worker = new Worker<Work, void, string>(queueName, async job => {
    if (job.name === 'tick') {
      const schedules = await db.discoverySchedule.findMany({
        where: { enabled: true, stopped: false, nextRun: { lte: new Date() } }, take: 50, orderBy: { nextRun: 'asc' },
      });
      await queue.addBulk(schedules.map(schedule => ({
        name: 'import', data: { scheduleId: schedule.id, due: schedule.nextRun.toISOString() },
        opts: { ...retry, jobId: `${schedule.id}-${schedule.nextRun.getTime()}`, removeOnFail: true },
      })));
      return;
    }

    if (!('scheduleId' in job.data) || !job.id) return;
    const run = job.data as Run;
    const id = job.id;
    const schedule = await db.discoverySchedule.findUnique({ where: { id: run.scheduleId } });
    if (!schedule || schedule.stopped) return;
    if (run.due && (!schedule.enabled || schedule.nextRun.toISOString() !== run.due)) return;
    const existing = await db.discoveryRun.findUnique({ where: { id } });
    if (existing?.status === 'completed') return;
    await db.discoveryRun.upsert({
      where: { id }, create: { id, status: 'running', scheduleId: schedule.id },
      update: { status: 'running' },
    });
    const execution = await db.agentExecution.create({ data: {
      userId: schedule.userId, agent: 'discovery', action: 'import_board', status: 'running',
      metadata: { scheduleId: schedule.id, runId: id, provider: schedule.provider, board: schedule.board, toolTrace: [] },
    } });
    let toolTrace: ToolTraceEntry[] = [];
    const finishExecution = async (status: string, error?: string) => db.agentExecution.update({
      where: { id: execution.id }, data: { status, error, finishedAt: new Date(), durationMs: Date.now() - execution.startedAt.getTime(),
        metadata: { scheduleId: schedule.id, runId: id, provider: schedule.provider, board: schedule.board, toolTrace } as Prisma.InputJsonValue },
    });
    const controller = new AbortController();
    activeControllers.set(id, controller);
    try {
      // Fetch before starting the database transaction so the remote request holds no locks.
      const provider = schedule.provider === 'greenhouse' ? 'greenhouse' : 'lever';
      const candidates = await fetchJobs({ ...schedule, provider }, fetch, controller.signal);
      await db.$transaction(async tx => {
        const current = await tx.discoverySchedule.findUnique({ where: { id: schedule.id } });
        if (!current || current.stopped) {
          await tx.discoveryRun.updateMany({ where: { id }, data: { status: 'cancelled' } });
          return;
        }
        if (run.due) {
          const updated = await tx.discoverySchedule.updateMany({
            where: { id: schedule.id, enabled: true, stopped: false, nextRun: new Date(run.due) },
            data: { nextRun: nextDiscovery(schedule) },
          });
          if (!updated.count) {
            await tx.discoveryRun.update({ where: { id }, data: { status: 'cancelled' } });
            return;
          }
        }
        const result = await importBoard(tx, { ...schedule, provider }, schedule.userId, async () => candidates);
        toolTrace = [{ tool: 'fetch_authorized_board', input: { provider, board: schedule.board },
          outputIds: result.jobs.map(job => job.id), outputCount: result.jobs.length, durationMs: Date.now() - execution.startedAt.getTime() }];
        let prepared = 0;
        if (current.prepareDrafts) {
          const profile = await tx.profile.findUnique({ where: { userId: schedule.userId } });
          const candidate = profile?.data as unknown as Candidate | undefined;
          if (candidate) for (const job of result.jobs) {
            if (prepared >= 5) break;
            const { report, subject, body } = prepareDraft(candidate, job);
            if (report.classification !== 'potentially_eligible' || report.risk.blocked) continue;
            await tx.application.create({ data: { jobId: job.id, subject, body, matchScore: report.score,
              events: { create: { status: 'awaiting_approval', source: 'automation' } } } });
            prepared++;
          }
        }
        await tx.discoveryRun.update({ where: { id }, data: { status: 'completed', imported: result.imported, prepared, error: null } });
      });
      await finishExecution('completed');
    } catch (error) {
      if (controller.signal.aborted) {
        await db.discoveryRun.updateMany({ where: { id }, data: { status: 'cancelled', error: 'Cancelled by candidate.' } });
        await finishExecution('cancelled', 'Cancelled by candidate.');
        return;
      }
      const terminal = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      await db.$transaction(async tx => {
        await tx.discoveryRun.updateMany({ where: { id }, data: { status: terminal ? 'failed' : 'retrying', error: 'Job board unavailable or the run could not be saved.' } });
        if (terminal && run.due) {
          await tx.discoverySchedule.updateMany({
            where: { id: schedule.id, nextRun: new Date(run.due), enabled: true },
            data: { nextRun: nextDiscovery(schedule) },
          });
        }
      });
      await finishExecution('failed', error instanceof Error ? error.message.slice(0, 500) : 'Discovery failed');
      throw error;
    } finally {
      activeControllers.delete(id);
    }
  }, { connection, concurrency: 2 });
  const logQueueError = (error: Error) => console.error(JSON.stringify({ event: 'discovery_queue_error', type: error.name }));
  queue.on('error', logQueueError);
  worker.on('error', logQueueError);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      queue.upsertJobScheduler('discovery-clock', { every: clockIntervalMs }, {
        name: 'tick', data: {}, opts: { removeOnComplete: true, removeOnFail: 20 },
      }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Redis startup timeout')), 5000); }),
    ]);
  } catch (error) {
    await worker.disconnect();
    await queue.disconnect();
    throw error;
  } finally {
    clearTimeout(timer);
  }
  return { queue, worker, cancel: (runId: string) => activeControllers.get(runId)?.abort(), close: async () => { for (const controller of activeControllers.values()) controller.abort(); await worker.close(); await queue.close(); } };
}
