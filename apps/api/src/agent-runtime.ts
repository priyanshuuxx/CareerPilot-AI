import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { AgentName } from './agent-budget.js';

/** The bounded, owner-scoped execution context shared by every agent invocation. */
export const toolTraceEntry = z.object({
  tool: z.string().trim().min(1).max(120),
  input: z.record(z.string(), z.unknown()).default({}),
  outputIds: z.array(z.string().max(200)).max(100).default([]),
  outputCount: z.number().int().nonnegative().max(100).optional(),
  durationMs: z.number().int().nonnegative().optional(),
  error: z.string().max(500).optional(),
});
export type ToolTraceEntry = z.infer<typeof toolTraceEntry>;

export function isolatedAgentKey(userId: string, agent: AgentName) {
  return createHash('sha256').update(`${userId}:${agent}`).digest('hex').slice(0, 24);
}

export function runtimeMetadata(userId: string, agent: AgentName, timeoutMs = 30_000) {
  return {
    isolationKey: isolatedAgentKey(userId, agent),
    timeoutMs,
    agent,
    traceVersion: 1,
  } as const;
}

export async function claimAgentExecution(
  db: PrismaClient, userId: string, agent: AgentName, action: string, metadata: Prisma.InputJsonObject,
) {
  const runtime = runtimeMetadata(userId, agent);
  return db.$transaction(async tx => {
    // Serialize claims only. Provider latency never holds a database transaction open.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${runtime.isolationKey}, 0))`;
    const scope = { userId, agent, status: 'running' };
    const startedAt = new Date();
    const expiredAt = new Date(startedAt.getTime() - runtime.timeoutMs - 30_000);
    await tx.agentExecution.updateMany({
      where: { ...scope, startedAt: { lt: expiredAt } },
      data: { status: 'failed', finishedAt: startedAt, error: 'Execution lease expired' },
    });
    if (await tx.agentExecution.findFirst({ where: scope, select: { id: true } })) return null;
    return tx.agentExecution.create({ data: {
      userId, agent, action, status: 'running', startedAt,
      metadata: { ...metadata, runtime, toolTrace: [] },
    } });
  });
}

export function normalizeToolTrace(value: unknown): ToolTraceEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    const parsed = toolTraceEntry.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

export async function withAgentTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error('Agent execution timed out')), timeoutMs); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
