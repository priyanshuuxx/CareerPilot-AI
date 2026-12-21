import { z } from 'zod';
import { hasPromptInjection } from './prompt-safety.js';

/** A deliberately small, deterministic tool runtime used by AI workflows.
 * Tools are registered by the server, never selected from arbitrary model code.
 * Every invocation is validated, bounded by a timeout, and returns a replayable trace.
 */
export type ToolTrace = {
  tool: string;
  input: unknown;
  outputCount?: number;
  outputIds?: string[];
  durationMs: number;
};

export type SafeToolContext = {
  retrieveEvidence: (ids: string[]) => unknown[] | Promise<unknown[]>;
};

const retrieveInput = z.object({ name: z.literal('retrieve_evidence'), arguments: z.object({ ids: z.array(z.string().min(1).max(120)).min(1).max(8) }) });
type ToolCall = z.infer<typeof retrieveInput>;

async function timeout<T>(promise: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Tool execution timed out')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function executeSafeToolCall(call: unknown, context: SafeToolContext, options: { timeoutMs?: number } = {}): Promise<{ output: unknown[]; trace: ToolTrace }> {
  const parsed = retrieveInput.parse(call) as ToolCall;
  const serialized = JSON.stringify(parsed.arguments);
  if (hasPromptInjection([serialized])) throw new Error('Tool arguments contain instruction-like text');
  const started = Date.now();
  const output = await timeout(Promise.resolve().then(() => context.retrieveEvidence(parsed.arguments.ids)), options.timeoutMs ?? 2_000);
  const ids = output.flatMap(item => item && typeof item === 'object' && 'id' in item && typeof item.id === 'string' ? [item.id] : []);
  return { output, trace: { tool: parsed.name, input: parsed.arguments, outputCount: output.length, outputIds: ids, durationMs: Date.now() - started } };
}

