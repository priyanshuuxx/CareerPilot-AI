import { describe, expect, it } from 'vitest';
import { isolatedAgentKey, normalizeToolTrace, runtimeMetadata, withAgentTimeout } from './agent-runtime.js';

describe('isolated agent runtime', () => {
  it('creates stable owner-and-agent isolation keys', () => {
    expect(isolatedAgentKey('u1', 'eligibility')).toBe(isolatedAgentKey('u1', 'eligibility'));
    expect(isolatedAgentKey('u1', 'eligibility')).not.toBe(isolatedAgentKey('u2', 'eligibility'));
    expect(runtimeMetadata('u1', 'eligibility')).toMatchObject({ agent: 'eligibility', traceVersion: 1, timeoutMs: 30_000 });
  });
  it('normalizes malformed low-level traces instead of replaying unsafe data', () => {
    expect(normalizeToolTrace([{ tool: 'retrieve', input: { id: 'E1' }, outputIds: ['E1'] }, { nope: true }])).toEqual([
      { tool: 'retrieve', input: { id: 'E1' }, outputIds: ['E1'], outputCount: undefined },
    ]);
  });
  it('bounds a stalled agent invocation', async () => {
    await expect(withAgentTimeout(new Promise(resolve => setTimeout(resolve, 40)), 5)).rejects.toThrow('timed out');
  });
});
