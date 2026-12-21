import { describe, expect, it, vi } from 'vitest';
import { parseAi, runGroundedAi } from './grounded-ai.js';

describe('agent replay traces', () => {
  it('records retrieval tool inputs and output count for replay', async () => {
    const payload = { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ items: [{ title: 'Fit', text: 'React is evidenced.', evidenceIds: ['E1'] }] }) }] }], usage: { input_tokens: 1, output_tokens: 1 } };
    const toolCall = { type: 'function_call', name: 'retrieve_evidence', call_id: 'call_fixture', arguments: '{"ids":["E1"]}' };
    const calls: Record<string, unknown>[] = [];
    const fetcher: typeof fetch = async (_url, init) => {
      calls.push(JSON.parse(String(init?.body)));
      return Response.json(calls.length === 1 ? {
        status: 'completed', output: [toolCall], usage: { input_tokens: 3, output_tokens: 4 },
      } : payload);
    };
    const oldKey = process.env.OPENAI_API_KEY; const oldModel = process.env.OPENAI_MODEL;
    process.env.OPENAI_API_KEY = 'test-key'; process.env.OPENAI_MODEL = 'test-model';
    try {
      const result = await runGroundedAi('eligibility', [{ id: 'E1', text: 'React' }], fetcher);
      expect(result.toolTrace).toEqual([{ tool: 'retrieve_evidence', input: { ids: ['E1'] }, outputCount: 1, outputIds: ['E1'], durationMs: expect.any(Number) }]);
      expect(result).toMatchObject({ inputTokens: 4, outputTokens: 5 });
      expect(JSON.stringify(calls[0])).not.toContain('React');
      expect(calls[1].input).toEqual(expect.arrayContaining([toolCall, {
        type: 'function_call_output', call_id: 'call_fixture', output: '[{"id":"E1","text":"React"}]',
      }]));
      expect(parseAi(payload, [{ id: 'E1', text: 'React' }]).items[0].evidence[0].id).toBe('E1');
    } finally { process.env.OPENAI_API_KEY = oldKey; process.env.OPENAI_MODEL = oldModel; }
  });

  it('rejects an unknown evidence ID before making a second request', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      status: 'completed', output: [{ type: 'function_call', name: 'retrieve_evidence',
        call_id: 'fixture', arguments: '{"ids":["other-owner"]}' }],
    }));
    await expect(runGroundedAi('eligibility', [{ id: 'E1', text: 'React' }], fetcher)).rejects.toThrow('unknown ID');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
