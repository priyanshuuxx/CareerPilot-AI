import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { AgentName } from './agent-budget.js';

/** The bounded, owner-scoped execution context shared by every agent invocation. */
export const toolTraceEntry = z.object({
  tool: z.string().trim().min(1).max(120),
  input: z.record(z.string(), z.unknown()).default({}),
  outputIds: z.array(z.string().max(200)).max(100).default([]),
  outputCount: z.number().int().nonnegative().max(100).optional(),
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
